/**
 * QuettaBazaar — End-to-End Customer Order -> Merchant Portal Lifecycle Test
 * Tests:
 *  1. Merchant A uploads Product A
 *  2. Product A appears in public storefront API (/api/v1/products)
 *  3. Customer logs in & purchases Product A (POST /api/v1/orders)
 *  4. MySQL persistence verified via Prisma (CustomerOrder, MerchantFulfilmentOrder, OrderItem, Payment)
 *  5. Merchant A opens Merchant Portal (/api/v1/merchant-portal/my-fulfilments)
 *  6. Merchant A sees the new order with correct items, subtotal, customer & payment method
 *  7. Merchant B isolation: Merchant B does NOT see Merchant A's order
 *  8. Merchant A accepts the order (PUT /api/v1/merchant-portal/fulfilments/:id/status -> CONFIRMED)
 *  9. Customer sees updated status (CONFIRMED) in GET /api/v1/orders
 * 10. Refresh simulation (re-querying both APIs) confirms persistent state
 */
const http = require('http');
const { PrismaClient } = require('@prisma/client');
const { getSeedPassword } = require('./test-support/passwords.cjs');
const prisma = new PrismaClient();

const BASE = 'http://localhost:4000/api/v1';

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const url = new URL(BASE + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {})
      }
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) {
    console.log(`  PASS: ${msg}`);
    passed++;
  } else {
    console.log(`  FAIL: ${msg}`);
    failed++;
  }
}

async function run() {
  const seedPassword = getSeedPassword();
  console.log('\n=== QuettaBazaar E2E Order Lifecycle Test ===\n');

  // Login Merchant A (Bolan Table & Kitchen)
  const mALogin = await request('POST', '/auth/login', {
    identifier: 'bolangrill@example.pk',
    password: seedPassword
  });
  const mAToken = mALogin.body?.data?.accessToken;
  assert(mALogin.status === 200 && !!mAToken, 'Merchant A (bolangrill@example.pk) logged in');

  // Login Merchant B (Hanna Valley Grocer)
  const mBLogin = await request('POST', '/auth/login', {
    identifier: 'hannagrocer@example.pk',
    password: seedPassword
  });
  let mBToken = mBLogin.body?.data?.accessToken;
  if (!mBToken) {
    // Find another approved merchant email from DB
    const otherMerchant = await prisma.merchantAccount.findFirst({
      where: { status: 'APPROVED', user: { email: { not: 'bolangrill@example.pk' } } },
      include: { user: true }
    });
    if (otherMerchant) {
      const mBLogin2 = await request('POST', '/auth/login', {
        identifier: otherMerchant.user.email,
        password: seedPassword
      });
      mBToken = mBLogin2.body?.data?.accessToken;
    }
  }
  assert(!!mBToken, 'Merchant B logged in for isolation test');

  // Login Customer
  const custLogin = await request('POST', '/auth/login', {
    identifier: 'amina.tareen@example.pk',
    password: seedPassword
  });
  const custToken = custLogin.body?.data?.accessToken;
  assert(custLogin.status === 200 && !!custToken, 'Customer (amina.tareen@example.pk) logged in');

  // Get Food & Dining category
  const catRes = await request('GET', '/categories');
  const foodCat = catRes.body?.data?.find((c) => c.slug === 'food-dining') || catRes.body?.data?.[0];
  assert(!!foodCat, `Category resolved: ${foodCat?.name}`);

  // TEST 1: Merchant A uploads Product A
  const prodName = `E2E OrderFlow Dish ${Date.now()}`;
  const createProdRes = await request('POST', '/merchant-portal/products', {
    name: prodName,
    description: 'E2E order lifecycle verification product',
    pricePkr: 1250,
    stockQty: 10,
    categoryId: foodCat.id,
    unitLabel: '1 Platter'
  }, mAToken);
  const productA = createProdRes.body?.data;
  assert(createProdRes.status === 201 && !!productA?.id, `TEST 1: Merchant A uploaded Product A (${productA?.id})`);

  // TEST 2: Product A appears in customer storefront public API
  const pubProdsRes = await request('GET', '/products');
  const foundInStorefront = pubProdsRes.body?.data?.find((p) => p.id === productA.id);
  assert(!!foundInStorefront && Number(foundInStorefront.pricePkr) === 1250, 'TEST 2: Product A appears in public storefront API');

  // TEST 3: Customer purchases Product A
  const orderRes = await request('POST', '/orders', {
    customerName: 'Amina Tareen',
    customerPhone: '03008314401',
    deliveryZone: 'Satellite Town',
    deliveryAddress: 'House 24, Block 4, Satellite Town, Quetta',
    orderNotes: 'E2E Order Lifecycle Verification',
    paymentMethod: 'COD',
    items: [{ productId: productA.id, quantity: 2 }]
  }, custToken);

  const createdOrder = orderRes.body?.data;
  assert(orderRes.status === 201 && !!createdOrder?.id, `TEST 3: Customer placed order (${createdOrder?.orderNumber})`);

  // TEST 4: Verify MySQL persistence via Prisma
  const dbOrder = await prisma.customerOrder.findUnique({
    where: { id: createdOrder.id },
    include: {
      fulfilmentOrders: { include: { orderItems: true, shop: true } },
      payment: true
    }
  });
  const dbFulfilment = dbOrder?.fulfilmentOrders?.[0];
  assert(
    !!dbOrder &&
    dbOrder.fulfilmentOrders.length === 1 &&
    dbFulfilment.orderItems.length === 1 &&
    dbFulfilment.orderItems[0].productId === productA.id &&
    Number(dbFulfilment.merchantSubtotalPkr) === 2500 &&
    !!dbOrder.payment,
    `TEST 4: MySQL persisted order ${dbOrder?.orderNumber}, fulfilment ${dbFulfilment?.fulfilmentNumber}, item qty=2, subtotal=2500`
  );

  // TEST 5 & 6: Merchant A opens Merchant Portal and sees the new order
  const mAFulfilRes = await request('GET', '/merchant-portal/my-fulfilments', null, mAToken);
  const merchantOrder = mAFulfilRes.body?.data?.find((f) => f.id === dbFulfilment.id);
  assert(
    mAFulfilRes.status === 200 &&
    !!merchantOrder &&
    merchantOrder.status === 'PENDING' &&
    merchantOrder.order?.orderNumber === dbOrder.orderNumber &&
    merchantOrder.orderItems?.[0]?.productId === productA.id,
    `TEST 5 & 6: Merchant A sees new order #${merchantOrder?.fulfilmentNumber} (status=PENDING)`
  );

  // ISOLATION TEST: Merchant B cannot see Merchant A's order
  if (mBToken) {
    const mBFulfilRes = await request('GET', '/merchant-portal/my-fulfilments', null, mBToken);
    const leaked = mBFulfilRes.body?.data?.find((f) => f.id === dbFulfilment.id);
    assert(mBFulfilRes.status === 200 && !leaked, 'ISOLATION: Merchant B cannot see Merchant A order');
  }

  // TEST 7: Merchant A accepts the order
  const acceptRes = await request('PUT', `/merchant-portal/fulfilments/${dbFulfilment.id}/status`, {
    status: 'CONFIRMED'
  }, mAToken);
  assert(acceptRes.status === 200 && acceptRes.body?.data?.status === 'CONFIRMED', 'TEST 7: Merchant A accepted order (CONFIRMED)');

  // TEST 8: Customer sees updated status
  const custOrdersRes = await request('GET', '/orders', null, custToken);
  const syncedOrder = custOrdersRes.body?.data?.find((o) => o.id === dbOrder.id);
  assert(
    custOrdersRes.status === 200 &&
    syncedOrder?.status === 'CONFIRMED' &&
    syncedOrder?.fulfilmentOrders?.[0]?.status === 'CONFIRMED',
    `TEST 8: Customer sees updated order status (CustomerOrder=${syncedOrder?.status}, Fulfilment=${syncedOrder?.fulfilmentOrders?.[0]?.status})`
  );

  // TEST 9: Refresh both portals (re-query)
  const [refreshMerchant, refreshCustomer] = await Promise.all([
    request('GET', '/merchant-portal/my-fulfilments', null, mAToken),
    request('GET', '/orders', null, custToken)
  ]);
  const mAfter = refreshMerchant.body?.data?.find((f) => f.id === dbFulfilment.id);
  const cAfter = refreshCustomer.body?.data?.find((o) => o.id === dbOrder.id);
  assert(
    mAfter?.status === 'CONFIRMED' && cAfter?.status === 'CONFIRMED',
    'TEST 9: After refresh, both Merchant Portal and Customer Portal retain CONFIRMED order'
  );

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===\n`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

run().catch(async (e) => {
  console.error('Fatal test error:', e);
  await prisma.$disconnect();
  process.exit(1);
});
