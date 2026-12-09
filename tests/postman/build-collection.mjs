import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const folders = [];
let current;
let caseCount = 0;

const test = (description, assertion) => `pm.test(${JSON.stringify(description)}, function () { ${assertion} });`;
const add = (name, method, route, status, options = {}) => {
    caseCount += 1;
    const headers = [];
    if (options.auth) headers.push({ key: "Authorization", value: `Bearer {{${options.auth}}}` });
    if (options.body !== undefined) headers.push({ key: "Content-Type", value: "application/json" });
    const scripts = [test(`HTTP ${status}`, `pm.response.to.have.status(${status});`), ...(options.tests || [])];
    const events = [{ listen: "test", script: { type: "text/javascript", exec: scripts } }];
    if (options.pre) events.unshift({ listen: "prerequest", script: { type: "text/javascript", exec: options.pre } });
    const request = {
        method,
        header: headers,
        url: `{{baseUrl}}${route}`,
    };
    if (options.body !== undefined) {
        request.body = { mode: "raw", raw: JSON.stringify(options.body, null, 2), options: { raw: { language: "json" } } };
    }
    current.item.push({
        name: `[TC-${String(caseCount).padStart(3, "0")}] ${name}`,
        request,
        event: events,
    });
};

const folder = (name, fn) => {
    current = { item: [] };
    fn();
    folders.push({ name, item: current.item });
};

const arrayBody = (expr = "pm.response.json()") => test("Response contains JSON array", `pm.expect(${expr}).to.be.an('array');`);
const withAssertion = (label, assertion) => test(label, assertion);
const customer = "customerToken";
const admin = "adminToken";
const fixture = "fixtureToken";
const product = "{{sampleProductId}}";
const unknownId = "99999999-9999-4999-8999-999999999999";
const testAddress = { name: "Postman Test Customer", line1: "1 Test Street", city: "Test City", state: "TS", postalCode: "12345", country: "US", phone: "5550100" };

folder("01 - Health and authentication", () => {
    add("Service health", "GET", "/health", 200, { pre: ["const runId = `${Date.now()}-${Math.floor(Math.random()*1000000)}`; pm.collectionVariables.set('runId',runId); pm.collectionVariables.set('runEmail',`postman-${runId}@example.test`);"], tests: [withAssertion("Database health is OK", "pm.expect(pm.response.json().status).to.eql('ok');")] });
    add("Profile without token", "GET", "/auth/profile", 401);
    add("Profile with malformed bearer token", "GET", "/auth/profile", 401, { auth: "invalidToken" });
    add("Signup without name", "POST", "/auth/signup", 400, { body: { email: "bad-name@example.test", password: "test123456" } });
    add("Signup without email", "POST", "/auth/signup", 400, { body: { name: "Test", password: "test123456" } });
    add("Signup with malformed email", "POST", "/auth/signup", 400, { body: { name: "Test", email: "invalid-email", password: "test123456" } });
    add("Signup without password", "POST", "/auth/signup", 400, { body: { name: "Test", email: "no-password@example.test" } });
    add("Signup with short password", "POST", "/auth/signup", 400, { body: { name: "Test", email: "short-password@example.test", password: "12345" } });
    add("Signup valid customer", "POST", "/auth/signup", 200, {
        body: { name: "Postman Customer", email: "{{runEmail}}", password: "PostmanTest123!" },
        tests: [withAssertion("Creates user and bearer token", "const d=pm.response.json(); pm.expect(d.user.email).to.eql(pm.collectionVariables.get('runEmail')); pm.expect(d.accessToken).to.be.a('string').and.not.empty; pm.collectionVariables.set('customerToken',d.accessToken); pm.collectionVariables.set('customerId',d.user._id);")],
    });
    add("Read authenticated profile", "GET", "/auth/profile", 200, { auth: customer, tests: [withAssertion("Profile belongs to registered customer", "pm.expect(pm.response.json().email).to.eql(pm.collectionVariables.get('runEmail'));")] });
    add("Reject duplicate signup", "POST", "/auth/signup", 409, { body: { name: "Duplicate", email: "{{runEmail}}", password: "PostmanTest123!" } });
    add("Login with wrong password", "POST", "/auth/login", 401, { body: { email: "{{runEmail}}", password: "wrong-password" } });
    add("Login with unknown email", "POST", "/auth/login", 401, { body: { email: "unknown-{{$guid}}@example.test", password: "PostmanTest123!" } });
    add("Login valid customer", "POST", "/auth/login", 200, { body: { email: "{{runEmail}}", password: "PostmanTest123!" }, tests: [withAssertion("Login returns correct customer and token", "const d=pm.response.json(); pm.expect(d.user.email).to.eql(pm.collectionVariables.get('runEmail')); pm.expect(d.accessToken).to.be.a('string'); pm.collectionVariables.set('customerToken',d.accessToken);")] });
    add("Refresh customer token", "POST", "/auth/refresh-token", 200, { auth: customer, tests: [withAssertion("Refresh replaces token without changing user", "const d=pm.response.json(); pm.expect(d.user.email).to.eql(pm.collectionVariables.get('runEmail')); pm.expect(d.accessToken).to.be.a('string'); pm.collectionVariables.set('customerToken',d.accessToken);")] });
    add("Login admin fixture", "POST", "/auth/login", 200, { body: { email: "{{adminEmail}}", password: "{{adminPassword}}" }, tests: [withAssertion("Admin token has admin role", "const d=pm.response.json(); pm.expect(d.user.role).to.eql('admin'); pm.collectionVariables.set('adminToken',d.accessToken); pm.collectionVariables.set('adminId',d.user._id);")] });
    add("Login coupon fixture customer", "POST", "/auth/login", 200, { body: { email: "{{fixtureEmail}}", password: "{{fixturePassword}}" }, tests: [withAssertion("Fixture customer token is returned", "const d=pm.response.json(); pm.expect(d.user.role).to.eql('customer'); pm.collectionVariables.set('fixtureToken',d.accessToken); pm.collectionVariables.set('fixtureId',d.user._id);")] });
});

folder("02 - Catalog, search and product detail", () => {
    add("List products", "GET", "/products", 200, { tests: [withAssertion("Product list has pagination", "const d=pm.response.json(); pm.expect(d.products).to.be.an('array').that.is.not.empty; pm.expect(d.pagination.total).to.be.above(0);")] });
    add("List featured products", "GET", "/products/featured", 200, { tests: [arrayBody()] });
    add("List recommendations", "GET", "/products/recommendations", 200, { tests: [arrayBody()] });
    add("List jeans category", "GET", "/products/category/jeans", 200, { tests: [withAssertion("All results belong to requested category", "pm.expect(pm.response.json().every(p=>p.category==='jeans')).to.eql(true);")] });
    add("Unknown category is empty", "GET", "/products/category/no-such-category", 200, { tests: [withAssertion("Unknown category returns empty list", "pm.expect(pm.response.json()).to.have.length(0);")] });
    add("Filter by category query", "GET", "/products?category=jeans", 200, { tests: [withAssertion("Category filter applied", "pm.expect(pm.response.json().products.every(p=>p.category==='jeans')).to.eql(true);")] });
    add("Filter by minimum price", "GET", "/products?minPrice=80", 200, { tests: [withAssertion("Minimum price filter applied", "pm.expect(pm.response.json().products.every(p=>p.price>=80)).to.eql(true);")] });
    add("Filter by maximum price", "GET", "/products?maxPrice=80", 200, { tests: [withAssertion("Maximum price filter applied", "pm.expect(pm.response.json().products.every(p=>p.price<=80)).to.eql(true);")] });
    add("Search matching keyword", "GET", "/products?search=Denim", 200, { tests: [withAssertion("Matching search has results", "pm.expect(pm.response.json().products.length).to.be.above(0);")] });
    add("Search with no matches", "GET", "/products?search=no-such-product-{{$guid}}", 200, { tests: [withAssertion("No-match search returns empty list", "pm.expect(pm.response.json().products).to.have.length(0);")] });
    add("Filter in-stock products", "GET", "/products?inStock=true", 200, { tests: [withAssertion("Only products in stock are returned", "pm.expect(pm.response.json().products.every(p=>p.stock>0)).to.eql(true);")] });
    for (const [sort, assertion] of [
        ["price_asc", "v.price>=a[i-1].price"], ["price_desc", "v.price<=a[i-1].price"],
        ["name_asc", "a[i-1].name.toLowerCase()<=v.name.toLowerCase()"], ["name_desc", "a[i-1].name.toLowerCase()>=v.name.toLowerCase()"],
    ]) add(`Sort products by ${sort}`, "GET", `/products?sort=${sort}&pageSize=100`, 200, { tests: [withAssertion(`${sort} order is correct`, `const a=pm.response.json().products; pm.expect(a.every((v,i)=>i===0||(${assertion}))).to.eql(true);`)] });
    add("Sort newest first", "GET", "/products?sort=newest", 200, { tests: [withAssertion("Newest sort returns list", "pm.expect(pm.response.json().products).to.be.an('array');")] });
    add("Sort oldest first", "GET", "/products?sort=oldest", 200, { tests: [withAssertion("Oldest sort returns list", "pm.expect(pm.response.json().products).to.be.an('array');")] });
    add("Paginate products", "GET", "/products?page=1&pageSize=3", 200, { tests: [withAssertion("Page size and metadata agree", "const d=pm.response.json(); pm.expect(d.products.length).to.be.at.most(3); pm.expect(d.pagination.page).to.eql(1);")] });
    add("Page beyond final result", "GET", "/products?page=999&pageSize=3", 200, { tests: [withAssertion("Out-of-range page is empty", "const d=pm.response.json(); pm.expect(d.products).to.have.length(0); pm.expect(d.pagination.totalPages).to.be.above(0);")] });
    add("Combined catalog filters", "GET", "/products?category=jeans&minPrice=70&maxPrice=90&inStock=true", 200, { tests: [withAssertion("Every result satisfies all filters", "pm.expect(pm.response.json().products.every(p=>p.category==='jeans'&&p.price>=70&&p.price<=90&&p.stock>0)).to.eql(true);")] });
    add("Read known product", "GET", `/products/${product}`, 200, { tests: [withAssertion("Known product has required fields", "const p=pm.response.json(); pm.expect(p._id).to.eql(pm.environment.get('sampleProductId')); pm.expect(p.price).to.be.a('number');")] });
    add("Read missing product", "GET", `/products/${unknownId}`, 404);
    add("Search case-insensitively", "GET", "/products?search=denim", 200, { tests: [withAssertion("Search is case-insensitive", "pm.expect(pm.response.json().products.length).to.be.above(0);")] });
    add("Invalid page input safely defaults", "GET", "/products?page=abc&pageSize=abc", 200, { tests: [withAssertion("Response retains valid pagination", "pm.expect(pm.response.json().pagination.page).to.eql(1);")] });
});

folder("03 - Admin product management", () => {
    add("Create product with variants", "POST", "/products", 201, {
        auth: admin,
        body: { name: "Postman Variant Item", description: "Created by Postman automated cases", price: 20, stock: 5, lowStockThreshold: 1, image: "/tshirts.jpg", category: "t-shirts", variants: [{ _id: "size-m", name: "M", price: 20, stock: 2 }, { _id: "size-l", name: "L", price: 21, stock: 1 }] },
        tests: [withAssertion("Created product id is saved", "const p=pm.response.json(); pm.expect(p._id).to.be.a('string'); pm.expect(p.variants).to.have.length(2); pm.collectionVariables.set('testProductId',p._id);")],
    });
    add("Read created product", "GET", "/products/{{testProductId}}", 200, { tests: [withAssertion("Created product is persisted", "pm.expect(pm.response.json().name).to.eql('Postman Variant Item');")] });
    add("Update product fields", "PUT", "/products/{{testProductId}}", 200, { auth: admin, body: { name: "Postman Variant Updated", description: "Edited by automated case", price: 24, stock: 5, lowStockThreshold: 2, image: "/tshirts.jpg", category: "jackets", variants: [{ _id: "size-m", name: "M", price: 24, stock: 2 }, { _id: "size-l", name: "L", price: 25, stock: 1 }] }, tests: [withAssertion("Updated fields are returned", "pm.expect(pm.response.json().product).to.include({name:'Postman Variant Updated',price:24,category:'jackets'});")] });
    add("Reject invalid product update", "PUT", "/products/{{testProductId}}", 400, { auth: admin, body: { name: "", description: "", price: -1, stock: -1, image: "", category: "" } });
    add("Missing product update returns 404", "PUT", `/products/${unknownId}`, 404, { auth: admin, body: { name: "Missing", description: "No product", price: 1, stock: 1, image: "/tshirts.jpg", category: "t-shirts" } });
    add("Customer cannot create product", "POST", "/products", 403, { auth: customer, body: { name: "Forbidden", description: "No", price: 1, stock: 1, image: "/tshirts.jpg", category: "t-shirts" } });
    add("Customer cannot update product", "PUT", "/products/{{testProductId}}", 403, { auth: customer, body: { name: "Forbidden", description: "No", price: 1, stock: 1, image: "/tshirts.jpg", category: "t-shirts" } });
    add("Customer cannot toggle product feature", "PATCH", "/products/{{testProductId}}/feature", 403, { auth: customer });
    add("Customer cannot delete product", "DELETE", "/products/{{testProductId}}", 403, { auth: customer });
    add("Admin toggles feature on", "PATCH", "/products/{{testProductId}}/feature", 200, { auth: admin, tests: [withAssertion("Feature flag becomes true", "pm.expect(pm.response.json().isFeatured).to.eql(true);")] });
    add("Admin toggles feature off", "PATCH", "/products/{{testProductId}}/feature", 200, { auth: admin, tests: [withAssertion("Feature flag becomes false", "pm.expect(pm.response.json().isFeatured).to.eql(false);")] });
});

folder("04 - Cart and inventory", () => {
    add("Read cart without login", "GET", "/cart", 401);
    add("Add to cart without login", "POST", "/cart", 401, { body: { productId: product } });
    add("Customer cart starts empty", "GET", "/cart", 200, { auth: customer, tests: [withAssertion("New customer cart is empty", "pm.expect(pm.response.json()).to.have.length(0);")] });
    add("Add available product", "POST", "/cart", 200, { auth: customer, body: { productId: product }, tests: [withAssertion("Added item belongs to requested product", "pm.expect(pm.response.json()[0]._id).to.eql(pm.environment.get('sampleProductId'));")] });
    add("Read cart item", "GET", "/cart", 200, { auth: customer, tests: [withAssertion("Cart quantity starts at one", "pm.expect(pm.response.json()[0].quantity).to.eql(1);")] });
    add("Adding same product increments quantity", "POST", "/cart", 200, { auth: customer, body: { productId: product }, tests: [withAssertion("Duplicate add increments quantity", "pm.expect(pm.response.json()[0].quantity).to.eql(2);")] });
    add("Update cart quantity", "PUT", `/cart/${product}`, 200, { auth: customer, body: { quantity: 3 }, tests: [withAssertion("Quantity is updated", "pm.expect(pm.response.json()[0].quantity).to.eql(3);")] });
    add("Reject zero cart quantity", "PUT", `/cart/${product}`, 400, { auth: customer, body: { quantity: 0 } });
    add("Reject negative cart quantity", "PUT", `/cart/${product}`, 400, { auth: customer, body: { quantity: -2 } });
    add("Reject quantity above inventory", "PUT", `/cart/${product}`, 400, { auth: customer, body: { quantity: 26 } });
    add("Reject unknown variant", "POST", "/cart", 400, { auth: customer, body: { productId: product, variantId: "not-a-variant" } });
    add("Reject missing product in cart", "POST", "/cart", 404, { auth: customer, body: { productId: unknownId } });
    add("Update absent cart line", "PUT", `/cart/${unknownId}`, 404, { auth: customer, body: { quantity: 1 } });
    add("Remove cart item", "DELETE", "/cart", 200, { auth: customer, body: { productId: product } });
    add("Cart is empty after remove", "GET", "/cart", 200, { auth: customer, tests: [withAssertion("Removed line is absent", "pm.expect(pm.response.json()).to.have.length(0);")] });
    add("Removing absent cart line returns 404", "DELETE", "/cart", 404, { auth: customer, body: { productId: product } });
    add("Add medium variant", "POST", "/cart", 200, { auth: customer, body: { productId: "{{testProductId}}", variantId: "size-m" } });
    add("Add large variant as a separate line", "POST", "/cart", 200, { auth: customer, body: { productId: "{{testProductId}}", variantId: "size-l" } });
    add("Variants remain separate cart rows", "GET", "/cart", 200, { auth: customer, tests: [withAssertion("Two variants produce two rows", "const a=pm.response.json(); pm.expect(a).to.have.length(2); pm.expect(a.map(x=>x.variantId)).to.include.members(['size-m','size-l']);")] });
    add("Second medium fits variant inventory", "POST", "/cart", 200, { auth: customer, body: { productId: "{{testProductId}}", variantId: "size-m" } });
    add("Third medium exceeds variant inventory", "POST", "/cart", 400, { auth: customer, body: { productId: "{{testProductId}}", variantId: "size-m" } });
    add("Remove medium variant only", "DELETE", "/cart", 200, { auth: customer, body: { productId: "{{testProductId}}", variantId: "size-m" } });
    add("Large variant remains after medium removal", "GET", "/cart", 200, { auth: customer, tests: [withAssertion("Only the unremoved size remains", "const a=pm.response.json(); pm.expect(a).to.have.length(1); pm.expect(a[0].variantId).to.eql('size-l');")] });
    add("Remove large variant", "DELETE", "/cart", 200, { auth: customer, body: { productId: "{{testProductId}}", variantId: "size-l" } });
    add("Delete created test product", "DELETE", "/products/{{testProductId}}", 200, { auth: admin });
    add("Delete missing product returns 404", "DELETE", `/products/${unknownId}`, 404, { auth: admin });
});

folder("05 - Profile, addresses and wishlist", () => {
    add("Read profile before update", "GET", "/auth/profile", 200, { auth: customer });
    add("Update profile name", "PATCH", "/account/profile", 200, { auth: customer, body: { name: "Postman Updated Customer" } });
    add("Reject blank profile name", "PATCH", "/account/profile", 400, { auth: customer, body: { name: "   " } });
    add("Profile reflects saved name", "GET", "/auth/profile", 200, { auth: customer, tests: [withAssertion("Profile retains successful update", "pm.expect(pm.response.json().name).to.eql('Postman Updated Customer');")] });
    add("Read empty wishlist", "GET", "/account/wishlist", 200, { auth: customer, tests: [withAssertion("Wishlist starts empty", "pm.expect(pm.response.json().products).to.be.an('array');")] });
    add("Add product to wishlist", "PATCH", `/account/wishlist/${product}`, 200, { auth: customer, tests: [withAssertion("Wishlist toggle adds product", "pm.expect(pm.response.json().wishlisted).to.eql(true);")] });
    add("Wishlist includes saved product", "GET", "/account/wishlist", 200, { auth: customer, tests: [withAssertion("Saved product appears in wishlist", "pm.expect(pm.response.json().products.some(p=>p._id===pm.environment.get('sampleProductId'))).to.eql(true);")] });
    add("Toggle product off wishlist", "PATCH", `/account/wishlist/${product}`, 200, { auth: customer, tests: [withAssertion("Second toggle removes product", "pm.expect(pm.response.json().wishlisted).to.eql(false);")] });
    add("Reject unknown wishlist product", "PATCH", `/account/wishlist/${unknownId}`, 404, { auth: customer });
    add("Create default shipping address", "POST", "/account/addresses", 200, { auth: customer, body: testAddress, tests: [withAssertion("Address is stored and set as default", "const d=pm.response.json(); pm.expect(d.addresses).to.have.length(1); pm.expect(d.addresses[0].isDefault).to.eql(true); pm.collectionVariables.set('customerAddressId',d.addresses[0]._id);")] });
    add("Reject incomplete shipping address", "POST", "/account/addresses", 400, { auth: customer, body: { name: "Test", line1: "1 Main" } });
    add("Reject removing unknown address", "DELETE", `/account/addresses/${unknownId}`, 404, { auth: customer });
    add("Remove saved address", "DELETE", "/account/addresses/{{customerAddressId}}", 200, { auth: customer, tests: [withAssertion("Deleted address is absent", "pm.expect(pm.response.json().addresses).to.have.length(0);")] });
});

folder("06 - Coupons, checkout and orders", () => {
    add("Fixture coupon is available", "GET", "/coupons", 200, { auth: fixture, tests: [withAssertion("Fixture has seeded coupon", "const d=pm.response.json(); pm.expect(d.code).to.eql('POSTMAN10'); pm.expect(d.discountPercentage).to.eql(10);")] });
    add("Validate valid coupon", "POST", "/coupons/validate", 200, { auth: fixture, body: { code: "POSTMAN10" }, tests: [withAssertion("Valid coupon percentage is returned", "pm.expect(pm.response.json().discountPercentage).to.eql(10);")] });
    add("Reject unknown coupon", "POST", "/coupons/validate", 404, { auth: fixture, body: { code: "NO-SUCH-COUPON" } });
    add("Checkout empty cart is rejected", "POST", "/payments/create-checkout-session", 400, { auth: fixture, body: { shippingAddress: testAddress } });
    add("Add checkout fixture product", "POST", "/cart", 200, { auth: fixture, body: { productId: product } });
    add("Create coupon fixture address", "POST", "/account/addresses", 200, { auth: fixture, body: testAddress, tests: [withAssertion("Fixture address id is saved", "pm.collectionVariables.set('fixtureAddressId',pm.response.json().addresses[0]._id);")] });
    add("Checkout rejects missing address", "POST", "/payments/create-checkout-session", 400, { auth: fixture, body: { couponCode: "POSTMAN10" } });
    add("Checkout rejects invalid coupon", "POST", "/payments/create-checkout-session", 400, { auth: fixture, body: { shippingAddress: testAddress, couponCode: "BAD-CODE" } });
    add("Create checkout with valid coupon", "POST", "/payments/create-checkout-session", 201, { auth: fixture, body: { shippingAddress: testAddress, couponCode: "POSTMAN10" }, tests: [withAssertion("Checkout returns simulation session", "const d=pm.response.json(); pm.expect(d.paymentMode).to.eql('simulated'); pm.expect(d.sessionId).to.be.a('string'); pm.collectionVariables.set('checkoutSessionId',d.sessionId);")] });
    add("Reject checkout confirmation for another session", "POST", "/payments/checkout-success", 404, { auth: fixture, body: { sessionId: "99999999-9999-4999-8999-999999999999" } });
    add("Confirm simulated payment once", "POST", "/payments/checkout-success", 200, { auth: fixture, body: { sessionId: "{{checkoutSessionId}}" }, tests: [withAssertion("Order id is returned", "const d=pm.response.json(); pm.expect(d.success).to.eql(true); pm.collectionVariables.set('orderId',d.orderId);")] });
    add("Repeat confirmation does not duplicate order", "POST", "/payments/checkout-success", 200, { auth: fixture, body: { sessionId: "{{checkoutSessionId}}" }, tests: [withAssertion("Same order is returned on retry", "pm.expect(pm.response.json().orderId).to.eql(pm.collectionVariables.get('orderId'));")] });
    add("Checkout clears fixture cart", "GET", "/cart", 200, { auth: fixture, tests: [withAssertion("Cart is empty after order", "pm.expect(pm.response.json()).to.have.length(0);")] });
    add("Order total includes coupon discount", "GET", "/orders/{{orderId}}", 200, { auth: fixture, tests: [withAssertion("10 percent discount applied to $79", "pm.expect(Number(pm.response.json().order.totalAmount)).to.eql(71.1);")] });
    add("Customer order list contains own order", "GET", "/orders", 200, { auth: fixture, tests: [withAssertion("Own order is listed", "pm.expect(pm.response.json().orders.some(o=>o._id===pm.collectionVariables.get('orderId'))).to.eql(true);")] });
    add("Another customer cannot read fixture order", "GET", "/orders/{{orderId}}", 404, { auth: customer });
    add("Customer cannot list all admin orders", "GET", "/orders/admin", 403, { auth: customer });
    add("Admin can list all orders", "GET", "/orders/admin", 200, { auth: admin, tests: [withAssertion("Admin order response is an array", "pm.expect(pm.response.json().orders).to.be.an('array');")] });
    add("Reject invalid order status", "PATCH", "/orders/{{orderId}}/status", 400, { auth: admin, body: { status: "teleported" } });
    add("Reject status update for missing order", "PATCH", `/orders/${unknownId}/status`, 404, { auth: admin, body: { status: "shipped" } });
    add("Cancel own processing order", "POST", "/orders/{{orderId}}/cancel", 200, { auth: fixture, tests: [withAssertion("Order is cancelled", "pm.expect(pm.response.json().order.status).to.eql('cancelled');")] });
    add("Cancelled order cannot be cancelled twice", "POST", "/orders/{{orderId}}/cancel", 400, { auth: fixture });
    add("Other customer cannot cancel fixture order", "POST", "/orders/{{orderId}}/cancel", 400, { auth: customer });
    add("Admin cannot move cancelled order to shipped", "PATCH", "/orders/{{orderId}}/status", 409, { auth: admin, body: { status: "shipped" } });
    add("Create second fixture cart line", "POST", "/cart", 200, { auth: fixture, body: { productId: product } });
    add("Create second tracking checkout", "POST", "/payments/create-checkout-session", 201, { auth: fixture, body: { shippingAddress: testAddress }, tests: [withAssertion("Tracking checkout session is saved", "pm.collectionVariables.set('trackingSessionId',pm.response.json().sessionId);")] });
    add("Confirm second tracking order", "POST", "/payments/checkout-success", 200, { auth: fixture, body: { sessionId: "{{trackingSessionId}}" }, tests: [withAssertion("Tracking order id is saved", "pm.collectionVariables.set('trackingOrderId',pm.response.json().orderId);")] });
    add("Admin advances processing order to shipped", "PATCH", "/orders/{{trackingOrderId}}/status", 200, { auth: admin, body: { status: "shipped", trackingNumber: "POSTMAN-TRACK-1", carrier: "Test Carrier" }, tests: [withAssertion("Tracking details are saved", "const o=pm.response.json().order; pm.expect(o.status).to.eql('shipped'); pm.expect(o.trackingNumber).to.eql('POSTMAN-TRACK-1');")] });
    add("Customer cannot cancel shipped order", "POST", "/orders/{{trackingOrderId}}/cancel", 400, { auth: fixture });
    add("Admin advances shipped order to delivered", "PATCH", "/orders/{{trackingOrderId}}/status", 200, { auth: admin, body: { status: "delivered" }, tests: [withAssertion("Order reaches delivered state", "pm.expect(pm.response.json().order.status).to.eql('delivered');")] });
    add("Reject backwards order transition", "PATCH", "/orders/{{trackingOrderId}}/status", 409, { auth: admin, body: { status: "processing" } });
});

folder("07 - Reviews and product questions", () => {
    add("Reject review from non-purchaser", "POST", `/account/reviews/${product}`, 403, { auth: customer, body: { rating: 5, comment: "Not purchased" } });
    add("Reject rating outside one to five", "POST", `/account/reviews/${product}`, 400, { auth: fixture, body: { rating: 6, comment: "Invalid rating" } });
    add("Reject empty review comment", "POST", `/account/reviews/${product}`, 400, { auth: fixture, body: { rating: 5, comment: "  " } });
    add("Create verified pending review", "POST", `/account/reviews/${product}`, 201, { auth: fixture, body: { rating: 5, title: "Good quality", comment: "The item matches the description." }, tests: [withAssertion("Review is pending and verified", "const d=pm.response.json(); pm.expect(d.status).to.eql('pending'); pm.expect(d.verifiedPurchase).to.eql(true); pm.collectionVariables.set('reviewId',d._id);")] });
    add("Reject duplicate review", "POST", `/account/reviews/${product}`, 409, { auth: fixture, body: { rating: 4, comment: "Duplicate review" } });
    add("Pending review is not public", "GET", `/account/reviews/${product}`, 200, { tests: [withAssertion("Pending review is hidden", "const d=pm.response.json(); pm.expect(d.reviews.some(r=>r._id===pm.collectionVariables.get('reviewId'))).to.eql(false);")] });
    add("Customer cannot moderate review", "PATCH", "/reviews/{{reviewId}}", 403, { auth: customer, body: { status: "approved" } });
    add("Reject unknown review status", "PATCH", "/reviews/{{reviewId}}", 400, { auth: admin, body: { status: "featured" } });
    add("Admin approves purchased review", "PATCH", "/reviews/{{reviewId}}", 200, { auth: admin, body: { status: "approved" } });
    add("Approved review is public and verified", "GET", `/account/reviews/${product}`, 200, { tests: [withAssertion("Approved review and average are visible", "const d=pm.response.json(); const r=d.reviews.find(x=>x._id===pm.collectionVariables.get('reviewId')); pm.expect(r).to.exist; pm.expect(r.verifiedPurchase).to.eql(true); pm.expect(d.average).to.eql(5);")] });
    add("Create product question", "POST", `/questions/${product}`, 201, { auth: customer, body: { question: "Does this item have a relaxed fit?" }, tests: [withAssertion("Question is persisted", "pm.collectionVariables.set('questionId',pm.response.json()._id);")] });
    add("Reject blank product question", "POST", `/questions/${product}`, 400, { auth: customer, body: { question: " " } });
    add("Reject question for unknown product", "POST", `/questions/${unknownId}`, 404, { auth: customer, body: { question: "Question" } });
    add("Read product questions", "GET", `/questions/${product}`, 200, { tests: [withAssertion("Submitted question is listed", "pm.expect(pm.response.json().questions.some(q=>q._id===pm.collectionVariables.get('questionId'))).to.eql(true);")] });
    add("Customer cannot answer question", "PATCH", "/questions/{{questionId}}", 403, { auth: customer, body: { answer: "Answer" } });
    add("Reject blank admin answer", "PATCH", "/questions/{{questionId}}", 400, { auth: admin, body: { answer: " " } });
    add("Admin answers question", "PATCH", "/questions/{{questionId}}", 200, { auth: admin, body: { answer: "Yes, it has a relaxed fit." } });
    add("Question response shows admin answer", "GET", `/questions/${product}`, 200, { tests: [withAssertion("Answer is visible to shoppers", "const q=pm.response.json().questions.find(x=>x._id===pm.collectionVariables.get('questionId')); pm.expect(q.answer).to.eql('Yes, it has a relaxed fit.');")] });
    add("Admin rejects a review", "PATCH", "/reviews/{{reviewId}}", 200, { auth: admin, body: { status: "rejected" } });
    add("Rejected review is no longer public", "GET", `/account/reviews/${product}`, 200, { tests: [withAssertion("Rejected review is hidden", "pm.expect(pm.response.json().reviews.some(r=>r._id===pm.collectionVariables.get('reviewId'))).to.eql(false);")] });
    add("Admin deletes rejected review", "DELETE", "/reviews/{{reviewId}}", 200, { auth: admin, tests: [withAssertion("Review delete succeeds", "pm.expect(pm.response.json().success).to.eql(true);")] });
    add("Deleting absent review returns 404", "DELETE", `/reviews/${unknownId}`, 404, { auth: admin });
});

folder("08 - Contact, newsletter and subscriber support", () => {
    add("Reject incomplete contact form", "POST", "/support/contact", 400, { body: { name: "Test", email: "bad", subject: "", message: "" } });
    add("Submit valid contact form", "POST", "/support/contact", 201, { body: { name: "Postman Contact", email: "{{runEmail}}", subject: "Postman test {{runId}}", message: "Automated contact request." }, tests: [withAssertion("Contact id is returned", "pm.expect(pm.response.json().contactId).to.be.a('string'); pm.collectionVariables.set('contactId',pm.response.json().contactId);")] });
    add("Customer cannot view support inbox", "GET", "/support/contact", 403, { auth: customer });
    add("Admin views support inbox", "GET", "/support/contact", 200, { auth: admin, tests: [withAssertion("Submitted contact is listed", "pm.expect(pm.response.json().messages.some(m=>m._id===pm.collectionVariables.get('contactId'))).to.eql(true);")] });
    add("Reject invalid contact status", "PATCH", "/support/contact/{{contactId}}", 400, { auth: admin, body: { status: "closed" } });
    add("Admin resolves contact", "PATCH", "/support/contact/{{contactId}}", 200, { auth: admin, body: { status: "resolved" } });
    add("Reject malformed newsletter email", "POST", "/support/subscribe", 400, { body: { email: "not-an-email" } });
    add("Subscribe valid email", "POST", "/support/subscribe", 201, { body: { email: "postman-{{runId}}@example.test" } });
    add("Repeat subscription is idempotent", "POST", "/support/subscribe", 201, { body: { email: "postman-{{runId}}@example.test" } });
    add("Unsubscribe subscriber", "GET", "/support/unsubscribe?email=postman-{{runId}}%40example.test", 200);
    add("Admin finds unsubscribed subscriber", "GET", "/support/subscribers?search=postman-{{runId}}%40example.test&status=unsubscribed", 200, { auth: admin, tests: [withAssertion("Subscriber has unsubscribed status", "const d=pm.response.json(); const s=d.subscribers[0]; pm.expect(s.status).to.eql('unsubscribed'); pm.collectionVariables.set('subscriberId',s._id);")] });
    add("Reject invalid subscriber status", "PATCH", "/support/subscribers/{{subscriberId}}", 400, { auth: admin, body: { status: "pending" } });
    add("Resubscribe customer from admin", "PATCH", "/support/subscribers/{{subscriberId}}", 200, { auth: admin, body: { status: "subscribed" }, tests: [withAssertion("Subscriber status is subscribed", "pm.expect(pm.response.json().subscriber.status).to.eql('subscribed');")] });
    add("Reject blank newsletter campaign", "POST", "/support/newsletter/send", 400, { auth: admin, body: { subject: "", html: "" } });
    add("Save simulated newsletter campaign", "POST", "/support/newsletter/send", 200, { auth: admin, body: { subject: "Postman test {{runId}} campaign", html: "<p>Automated test only</p>" }, tests: [withAssertion("Campaign is explicitly simulated", "pm.expect(pm.response.json().message).to.include('No email was sent');")] });
    add("Admin customer list is available", "GET", "/account/admin/customers", 200, { auth: admin, tests: [withAssertion("Registered customer is listed", "pm.expect(pm.response.json().customers.some(c=>c.email===pm.collectionVariables.get('runEmail'))).to.eql(true);")] });
    add("Admin reads customer details", "GET", "/account/admin/customers/{{customerId}}", 200, { auth: admin, tests: [withAssertion("Customer detail matches selected id", "pm.expect(pm.response.json().customer._id).to.eql(pm.collectionVariables.get('customerId'));")] });
    add("Missing admin customer returns 404", "GET", `/account/admin/customers/${unknownId}`, 404, { auth: admin });
    add("Reject short admin password reset", "POST", "/account/admin/customers/{{customerId}}/reset-password", 400, { auth: admin, body: { password: "123" } });
    add("Admin resets customer password", "POST", "/account/admin/customers/{{customerId}}/reset-password", 200, { auth: admin, body: { password: "ResetPostman123!" } });
    add("Analytics requires admin role", "GET", "/analytics", 403, { auth: customer });
    add("Admin analytics returns metrics", "GET", "/analytics", 200, { auth: admin, tests: [withAssertion("Analytics contains expected metric fields", "const d=pm.response.json(); pm.expect(d.analyticsData).to.have.property('users'); pm.expect(d.analyticsData).to.have.property('products');")] });
    add("Notifications require authentication", "GET", "/notifications", 401);
    add("Customer can read own notifications", "GET", "/notifications", 200, { auth: customer, tests: [withAssertion("Notification payload is structured", "const d=pm.response.json(); pm.expect(d.notifications).to.be.an('array'); pm.expect(d.unread).to.be.a('number');")] });
    add("Mark notifications read requires login", "PATCH", "/notifications/read-all", 401);
    add("Fixture sees its seeded unread notifications", "GET", "/notifications", 200, { auth: fixture, tests: [withAssertion("Fixture owns two unread notices", "const d=pm.response.json(); pm.expect(d.notifications).to.have.length(2); pm.expect(d.unread).to.eql(2); pm.collectionVariables.set('notificationId',d.notifications[0]._id);")] });
    add("Mark one own notification read", "PATCH", "/notifications/{{notificationId}}/read", 200, { auth: fixture, tests: [withAssertion("Read endpoint confirms success", "pm.expect(pm.response.json().success).to.eql(true);")] });
    add("Other user cannot mark fixture notification read", "PATCH", "/notifications/{{notificationId}}/read", 404, { auth: customer });
    add("Unread count decreases after marking one", "GET", "/notifications", 200, { auth: fixture, tests: [withAssertion("Only one unread notification remains", "pm.expect(pm.response.json().unread).to.eql(1);")] });
    add("Mark all own notifications read", "PATCH", "/notifications/read-all", 200, { auth: fixture, tests: [withAssertion("Bulk read reports success", "pm.expect(pm.response.json().success).to.eql(true);")] });
    add("Unread count is zero after bulk read", "GET", "/notifications", 200, { auth: fixture, tests: [withAssertion("No unread notices remain", "pm.expect(pm.response.json().unread).to.eql(0);")] });
});

folder("09 - Session-specific logout", () => {
    add("Logout revokes current customer token", "POST", "/auth/logout", 200, { auth: customer, tests: [withAssertion("Logout response is returned", "pm.expect(pm.response.json().message).to.eql('Logged out');")] });
    add("Revoked customer token cannot access profile", "GET", "/auth/profile", 401, { auth: customer });
    add("Other tab fixture remains authenticated", "GET", "/auth/profile", 200, { auth: fixture, tests: [withAssertion("Logging out one session does not revoke another", "pm.expect(pm.response.json()._id).to.eql(pm.collectionVariables.get('fixtureId'));")] });
    add("Logout without token is rejected", "POST", "/auth/logout", 401);
});

if (caseCount < 100) throw new Error(`Postman collection has only ${caseCount} cases; at least 100 are required.`);

const collection = {
    info: {
        name: "Thread Theory Store - Functional API Tests (Postman)",
        description: `Automated functional checks for the Thread Theory Store API. Contains ${caseCount} independently named test cases across authentication, catalog, cart, checkout, orders, admin, reviews, questions, and support. Run only against the isolated thread_test database. Payment and newsletter behavior are intentionally simulated.`,
        schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    auth: { type: "noauth" },
    variable: [
        { key: "customerToken", value: "" }, { key: "adminToken", value: "" },
        { key: "fixtureToken", value: "" }, { key: "runId", value: "" },
        { key: "runEmail", value: "" }, { key: "customerId", value: "" },
    ],
    item: folders,
};

const environment = {
    name: "Thread Theory - Local Isolated Test DB",
    values: [
        { key: "baseUrl", value: "http://localhost:5011/api", type: "default", enabled: true },
        { key: "sampleProductId", value: "11111111-1111-4111-8111-111111111111", type: "default", enabled: true },
        { key: "adminEmail", value: "admin@thread.local", type: "default", enabled: true },
        { key: "adminPassword", value: "admin123", type: "secret", enabled: true },
        { key: "fixtureEmail", value: "postman-coupon@example.test", type: "default", enabled: true },
        { key: "fixturePassword", value: "PostmanTest123!", type: "secret", enabled: true },
    ],
    _postman_variable_scope: "environment",
    _postman_exported_at: new Date().toISOString(),
    _postman_exported_using: "Postman/12",
};

await mkdir(directory, { recursive: true });
await writeFile(path.join(directory, "Thread-Theory-API.postman_collection.json"), `${JSON.stringify(collection, null, 2)}\n`);
await writeFile(path.join(directory, "Thread-Theory-Test.postman_environment.json"), `${JSON.stringify(environment, null, 2)}\n`);
console.log(`Generated ${caseCount} Postman test cases.`);
