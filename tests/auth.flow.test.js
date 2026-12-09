import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('pg', () => {
  const users = new Map();
  const revokedTokens = new Set();
  return {
    default: {
      Pool: class {
        async query(sql, params = []) {
          if (sql.startsWith('select p.*,c.quantity,c.variant_id from cart_items')) return { rows: [] };
          if (sql.startsWith('select 1 from revoked_tokens')) return { rows: revokedTokens.has(params[0]) ? [{}] : [], rowCount: revokedTokens.has(params[0]) ? 1 : 0 };
          if (sql.startsWith('insert into revoked_tokens')) { revokedTokens.add(params[0]); return { rows: [], rowCount: 1 }; }
          if (sql.startsWith('insert into users')) {
            const [id, name, email, password] = params;
            if ([...users.values()].some((user) => user.email === email)) throw Object.assign(new Error('duplicate email'), { code: '23505' });
            const user = { id, name, email, password, role: 'customer', addresses: [] };
            users.set(id, user);
            return { rows: [user] };
          }
          if (sql.includes('where email=$1')) return { rows: [...users.values()].filter((user) => user.email === params[0]) };
          if (sql.includes('where id=$1')) return { rows: users.has(params[0]) ? [users.get(params[0])] : [] };
          throw new Error(`Unexpected query: ${sql}`);
        }
      },
    },
  };
});

let app;
const clientFor = (token) => {
  const withToken = (builder) => token ? builder.set('Authorization', `Bearer ${token}`) : builder;
  return {
    get: (path) => withToken(request(app).get(path)),
    post: (path) => withToken(request(app).post(path)),
  };
};

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'auth-flow-test-secret';
  ({ app } = await import('../backend/local-server.js'));
});

afterEach(() => vi.restoreAllMocks());

describe('registration and login', () => {
  it('keeps the new user signed in and lets them log in again', async () => {
    const email = 'new-user@example.com';
    const password = 'test123456';
    const signup = await request(app).post('/api/auth/signup').send({ name: 'New User', email, password });
    expect(signup.status).toBe(200);
    expect(signup.body.user.email).toBe(email);
    expect(signup.body.accessToken).toBeTruthy();

    let client = clientFor(signup.body.accessToken);
    expect((await client.get('/api/auth/profile')).body.email).toBe(email);
    expect((await client.post('/api/auth/logout')).status).toBe(200);
    expect((await client.get('/api/auth/profile')).status).toBe(401);
    expect((await clientFor().get('/api/auth/profile')).status).toBe(401);

    const login = await request(app).post('/api/auth/login').send({ email, password });
    expect(login.status).toBe(200);
    client = clientFor(login.body.accessToken);
    expect((await client.get('/api/auth/profile')).body.email).toBe(email);
  });

  it('rejects registration with missing fields or a short password', async () => {
    const missingFields = await request(app).post('/api/auth/signup').send({ name: 'Test' });
    const shortPassword = await request(app).post('/api/auth/signup').send({ name: 'Test', email: 'short-password@example.com', password: '12345' });
    expect(missingFields.status).toBe(400);
    expect(shortPassword.status).toBe(400);
  });

  it('rejects duplicate email addresses', async () => {
    const credentials = { name: 'Duplicate Test', email: 'duplicate@example.com', password: 'test123456' };
    expect((await request(app).post('/api/auth/signup').send(credentials)).status).toBe(200);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const duplicate = await request(app).post('/api/auth/signup').send(credentials);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.message).toBe('Already exists');
  });

  it('rejects invalid credentials without creating an authenticated session', async () => {
    const response = await request(app).post('/api/auth/login').send({ email: 'unknown@example.com', password: 'wrong-password' });
    expect(response.status).toBe(401);
    expect((await clientFor().get('/api/auth/profile')).status).toBe(401);
  });

  it('requires a bearer token to access a profile', async () => {
    expect((await request(app).get('/api/auth/profile')).status).toBe(401);
  });

  it('blocks a signed-in customer from admin product actions', async () => {
    const signup = await request(app).post('/api/auth/signup').send({ name: 'Customer', email: 'customer-admin-check@example.com', password: 'test123456' });
    const response = await clientFor(signup.body.accessToken).post('/api/products').send({ name: 'Unauthorized product' });
    expect(response.status).toBe(403);
    expect(response.body.message).toBe('Admin only');
  });

  it('rejects checkout when the signed-in user has an empty cart', async () => {
    const signup = await request(app).post('/api/auth/signup').send({ name: 'Checkout Test', email: 'empty-cart-check@example.com', password: 'test123456' });
    const response = await clientFor(signup.body.accessToken).post('/api/payments/create-checkout-session').send({ shippingAddress: { line1: '1 Test Street' } });
    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Cart empty');
  });

  it('keeps two bearer sessions independent and logout in one session does not affect the other', async () => {
    const first = await request(app).post('/api/auth/signup').send({ name: 'First User', email: 'first-tab@example.com', password: 'test123456' });
    const second = await request(app).post('/api/auth/signup').send({ name: 'Second User', email: 'second-tab@example.com', password: 'test123456' });
    const firstTab = clientFor(first.body.accessToken);
    const secondTab = clientFor(second.body.accessToken);
    expect((await firstTab.get('/api/auth/profile')).body.email).toBe('first-tab@example.com');
    expect((await secondTab.get('/api/auth/profile')).body.email).toBe('second-tab@example.com');
    await firstTab.post('/api/auth/logout');
    expect((await firstTab.get('/api/auth/profile')).status).toBe(401);
    expect((await secondTab.get('/api/auth/profile')).body.email).toBe('second-tab@example.com');
  });
});
