# Postman API test suite

The Postman collection contains 179 independently named functional test cases. Import both JSON files into Postman:

- `Thread-Theory-API.postman_collection.json`
- `Thread-Theory-Test.postman_environment.json`

The test environment targets `http://localhost:5011/api`. Port 5011 is intentionally separate from the development app (`5000`/`5001`) so the tests cannot accidentally modify its database.

## Isolated test setup

Run these steps in separate PowerShell terminals from the project root.

1. Start the isolated PostgreSQL test database:

   ```powershell
   docker compose -f compose.test.yaml up -d --wait
   ```

2. Start an API process connected only to that test database:

   ```powershell
   $env:DATABASE_URL = "postgres://thread_test:thread_test@localhost:5434/thread_test"
   $env:JWT_SECRET = "local-postman-test-secret-change-me"
   $env:PORT = "5011"
   $env:ADMIN_EMAIL = "admin@thread.local"
   $env:ADMIN_PASSWORD = "admin123"
   npm start
   ```

   Wait for the API startup message. This process runs migrations and creates the local test admin if it is missing.

3. In another terminal, reset the isolated test database, seed the local admin, coupon customer, and valid test coupon:

   ```powershell
   $env:TEST_DATABASE_URL = "postgres://thread_test:thread_test@localhost:5434/thread_test"
   npm run postman:seed
   ```

4. In Postman, select the imported **Thread Theory - Local Isolated Test DB** environment and run the collection. Run `npm run postman:seed` before every GUI run; it resets only the isolated `thread_test` database. The folder order matters because requests share generated tokens, addresses, order ids, and test product ids. In the Collection Runner, keep request order and disable parallel execution.

5. To run the same collection headlessly after setup:

   ```powershell
   npm run test:postman
   ```

6. Stop the local API with `Ctrl+C`, then stop only the temporary test database:

   ```powershell
   docker compose -f compose.test.yaml stop
   ```

The seeding script refuses database names that do not end in `_test` or `test`. It recreates the schema and sample catalog, then seeds only test accounts and coupon data. Payment and newsletter tests verify the documented simulated behavior; no real charge or email is sent.

## Latest verification

The current collection completed **179 requests and 268 assertions with 0 failures** against the isolated PostgreSQL test database. Requests run sequentially because later scenarios reuse IDs and session tokens created by earlier cases.

## Coverage groups

| Group | Scenarios |
|---|---|
| Health/authentication | Health, registration and login validation, duplicate email, profile, refresh, admin/customer sessions, token revocation |
| Catalog | Featured/recommended lists, category, search, filters, sorting, pagination and missing product |
| Products/admin | Create, read, update, invalid payloads, not found, role restrictions, featured toggle and deletion |
| Cart/inventory | Anonymous access, add/update/remove, invalid quantities, stock boundaries and separate variants |
| Account | Profile validation, default address behavior, wishlist toggles and not found cases |
| Checkout/orders | Coupon validation, required address, simulated checkout, idempotent confirmation, discount totals, ownership, cancellation and tracking |
| Reviews/questions | Purchase-verified review, moderation visibility, duplicate/rating validation and product questions/answers |
| Support/admin | Contact form, contact moderation, subscription/unsubscription, newsletter simulation, customer admin and analytics permissions |

Every request has a named Postman test asserting the expected HTTP status; success cases also assert response fields, permissions, or persisted state where the API exposes it. PostgreSQL integration tests continue to verify database-only invariants and stock transaction rollback.
