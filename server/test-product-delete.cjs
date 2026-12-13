const http = require('http');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { getE2eTestPassword } = require('./test-support/passwords.cjs');

const prisma = new PrismaClient();

function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (data) headers['Content-Length'] = Buffer.byteLength(data);

    const req = http.request(
      { hostname: 'localhost', port: 4000, path: `/api/v1${path}`, method, headers },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw) });
          } catch {
            resolve({ status: res.statusCode, body: raw });
          }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    console.log(`  ✅ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${msg}`);
    failed++;
  }
}

async function main() {
  const testPassword = getE2eTestPassword();
  console.log('🧪 Running Product Delete E2E Verification (7 Scenarios)...\n');

  // 1. Login as primary merchant, buyer, and admin
  const m1Login = await request('POST', '/auth/login', {
    email: 'e2e.merchant@quettabazaar.pk',
    password: testPassword
  });
  assert(m1Login.status === 200 && m1Login.body?.data?.accessToken, 'Merchant 1 logged in');
  const m1Token = m1Login.body.data.accessToken;

  const buyerLogin = await request('POST', '/auth/login', {
    email: 'e2e.buyer@quettabazaar.pk',
    password: testPassword
  });
  assert(buyerLogin.status === 200 && buyerLogin.body?.data?.accessToken, 'Buyer logged in');
  const buyerToken = buyerLogin.body.data.accessToken;

  const adminLogin = await request('POST', '/auth/login', {
    email: 'admin@bazaarquetta.pk',
    password: testPassword
  });
  assert(adminLogin.status === 200 && adminLogin.body?.data?.accessToken, 'Admin logged in');
  const adminToken = adminLogin.body.data.accessToken;

  // Ensure a second approved merchant exists for cross-merchant ownership test
  const m2Email = 'e2e.merchant2@quettabazaar.pk';
  let m2Token;
  const m2LoginAttempt = await request('POST', '/auth/login', {
    email: m2Email,
    password: testPassword
  });
  if (m2LoginAttempt.status === 200 && m2LoginAttempt.body?.data?.accessToken) {
    m2Token = m2LoginAttempt.body.data.accessToken;
  } else {
    // Register new merchant via API then set up merchant account directly in DB
    await request('POST', '/auth/register', {
      email: m2Email,
      phone: '+923009998877',
      password: testPassword,
      fullName: 'Second Merchant'
    });
    const u2 = await prisma.user.findUnique({ where: { email: m2Email } });
    if (u2) {
      await prisma.userRoleAssignment.upsert({
        where: { userId_role: { userId: u2.id, role: 'MERCHANT' } },
        update: {},
        create: { userId: u2.id, role: 'MERCHANT' }
      });
      const existing = await prisma.merchantAccount.findUnique({ where: { userId: u2.id } });
      if (!existing) {
        await prisma.merchantAccount.create({
          data: {
            userId: u2.id,
            ownerName: 'Second Merchant',
            status: 'APPROVED',
            verified: true,
            commissionRate: 10,
            shop: {
              create: {
                shopName: 'Second Test Shop',
                zone: 'Jinnah Road',
                address: 'Test Address 2',
                category: 'GROCERY',
                isOpen: true
              }
            }
          }
        });
      }
    }
    const m2Login2 = await request('POST', '/auth/login', {
      email: m2Email,
      password: testPassword
    });
    m2Token = m2Login2.body?.data?.accessToken;
  }
  assert(Boolean(m2Token), 'Merchant 2 logged in');

  // Get a category
  const cat = await prisma.productCategory.findFirst();
  assert(Boolean(cat), 'Found product category');

  // 2. Merchant 1 creates a product and approves it for storefront
  const prodName = `E2E Delete Test Item ${Date.now()}`;
  const createRes = await request(
    'POST',
    '/merchant-portal/products',
    {
      name: prodName,
      categoryId: cat.id,
      description: 'Temporary product for delete E2E verification',
      pricePkr: 250,
      stockQty: 10,
      lowStockThreshold: 2,
      inStock: true,
      isActive: true
    },
    m1Token
  );
  assert(createRes.status === 201 && createRes.body?.data?.id, 'Merchant 1 created test product');
  const prodId = createRes.body.data.id;
  const shopId = createRes.body.data.shopId;

  // Approve product as admin so it appears on public storefront
  const modRes = await request(
    'PUT',
    `/admin/products/${prodId}/moderation`,
    { approvalStatus: 'APPROVED' },
    adminToken
  );
  assert(modRes.status === 200, 'Admin approved test product');

  // Verify it appears in storefront before delete
  const sfBefore = await request('GET', `/products?search=${encodeURIComponent(prodName)}`);
  assert(
    sfBefore.status === 200 && sfBefore.body.data.some((p) => p.id === prodId),
    'Product appears on public storefront before deletion'
  );

  // Place an order for this product so it has OrderItem foreign key references!
  const orderRes = await request(
    'POST',
    '/orders',
    {
      items: [{ productId: prodId, quantity: 2 }],
      deliveryAddress: 'Quetta Cantt Test Street',
      deliveryZone: 'Cantt',
      paymentMethod: 'COD'
    },
    buyerToken
  );
  assert(orderRes.status === 201 && orderRes.body?.data?.id, 'Buyer placed order on test product (creates OrderItem FK)');
  const orderId = orderRes.body.data.id;

  // SCENARIO 4: Other merchant cannot delete Merchant 1's product
  const crossDeleteRes = await request('DELETE', `/merchant-portal/products/${prodId}`, null, m2Token);
  assert(crossDeleteRes.status === 403, 'Scenario 4: Other merchant blocked from deleting product (403 Forbidden)');

  // SCENARIO 1: Merchant 1 can delete their own product (even with existing OrderItem!)
  const delRes = await request('DELETE', `/merchant-portal/products/${prodId}`, null, m1Token);
  assert(delRes.status === 200 && delRes.body?.success === true, 'Scenario 1: Merchant 1 soft-deleted own product with OrderItem history');

  // SCENARIO 2 & 6: Deleted product disappears from My Products and stays gone on refresh
  const myProdsRes = await request('GET', '/merchant-portal/products', null, m1Token);
  assert(
    myProdsRes.status === 200 && !myProdsRes.body.data.some((p) => p.id === prodId),
    'Scenario 2 & 6: Deleted product no longer in GET /merchant-portal/products'
  );

  const myShopRes = await request('GET', '/merchant-portal/my-shop', null, m1Token);
  assert(
    myShopRes.status === 200 && !myShopRes.body.data.products.some((p) => p.id === prodId),
    'Scenario 2 & 6: Deleted product no longer in GET /merchant-portal/my-shop'
  );

  // SCENARIO 3: Deleted product no longer appears in storefront, shop catalog, or cart
  const sfAfter = await request('GET', `/products?search=${encodeURIComponent(prodName)}&includeUnavailable=true`);
  assert(
    sfAfter.status === 200 && !sfAfter.body.data.some((p) => p.id === prodId),
    'Scenario 3a: Deleted product excluded from GET /products'
  );

  const sfDetailAfter = await request('GET', `/products/${prodId}`);
  assert(sfDetailAfter.status === 404, 'Scenario 3b: Deleted product detail returns 404');

  const shopProdsAfter = await request('GET', `/shops/${shopId}/products`);
  assert(
    shopProdsAfter.status === 200 && !shopProdsAfter.body.data.some((p) => p.id === prodId),
    'Scenario 3c: Deleted product excluded from GET /shops/:id/products'
  );

  const addCartAfter = await request('POST', '/cart/items', { productId: prodId, quantity: 1 }, buyerToken);
  assert(addCartAfter.status === 400, 'Scenario 3d: Cannot add deleted product to cart');

  // SCENARIO 5: Existing order history remains intact
  const orderHistoryItem = await prisma.orderItem.findFirst({ where: { orderId, productId: prodId } });
  assert(
    Boolean(orderHistoryItem) && orderHistoryItem.productName === prodName && orderHistoryItem.quantity === 2,
    'Scenario 5: Existing OrderItem historical record remains completely intact'
  );

  // SCENARIO 7: Admin can still inspect historical records, while active inventory excludes deleted product
  const adminInv = await request('GET', '/admin/inventory/overview', null, adminToken);
  assert(
    adminInv.status === 200 && !adminInv.body.data.products.some((p) => p.id === prodId),
    'Scenario 7a: Admin active inventory overview excludes deleted product'
  );

  const adminProds = await request('GET', `/admin/products?search=${encodeURIComponent(prodName)}`, null, adminToken);
  assert(
    adminProds.status === 200 && adminProds.body.data.some((p) => p.id === prodId && p.isDeleted === true),
    'Scenario 7b: Admin can still inspect archived/deleted product record (isDeleted: true)'
  );

  console.log(`\n📊 Results: ${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
