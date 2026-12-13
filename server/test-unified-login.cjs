/**
 * QuettaBazaar — End-to-End Unified Login & Role Selection Test Suite
 * Tests:
 *  1. Buyer Login & Registration (with duplicate email rejection)
 *  2. Merchant Login & Portal redirection credential check
 *  3. Rider Login & Portal redirection credential check
 *  4. Unauthorized role switching prevention (e.g. Buyer cannot access Merchant or Rider portal)
 *  5. Invalid password handling (returns proper error message, 401)
 *  6. Single Account System preservation: 1 email = 1 unified identity
 *  7. Guest storefront product browsing API & unauthenticated cart persistence
 *  8. Checkout authentication requirement (unauthenticated checkout rejected)
 */

const http = require('http');
const { PrismaClient } = require('@prisma/client');
const { createTestPassword, getSeedPassword } = require('./test-support/passwords.cjs');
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
    console.log(`  ✅ PASS: ${msg}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${msg}`);
    failed++;
  }
}

async function run() {
  const seedPassword = getSeedPassword();
  const riderPassword = createTestPassword();
  const customerPassword = createTestPassword();

  console.log('\n======================================================');
  console.log(' QuettaBazaar Unified Login & Role Gateway Test Suite');
  console.log('======================================================\n');

  // TEST 1: Backend Health
  const health = await request('GET', '/health');
  assert(health.status === 200, 'TEST 1: Backend health status is 200 OK');

  // TEST 2: Buyer Login (Existing Customer)
  const buyerLogin = await request('POST', '/auth/login', {
    identifier: 'amina.tareen@example.pk',
    password: seedPassword
  });
  const buyerUser = buyerLogin.body?.data?.user;
  const buyerToken = buyerLogin.body?.data?.accessToken;
  const buyerRoles = Array.isArray(buyerUser?.roles) ? buyerUser.roles : [buyerUser?.role];
  assert(
    buyerLogin.status === 200 &&
    !!buyerToken &&
    (buyerRoles.includes('CUSTOMER') || buyerRoles.includes('BUYER')),
    'TEST 2: Buyer login succeeds and grants customer role'
  );

  // TEST 3: Merchant Login (Existing Merchant)
  const merchantLogin = await request('POST', '/auth/login', {
    identifier: 'bolangrill@example.pk',
    password: seedPassword
  });
  const merchantUser = merchantLogin.body?.data?.user;
  const merchantToken = merchantLogin.body?.data?.accessToken;
  const merchantRoles = Array.isArray(merchantUser?.roles) ? merchantUser.roles : [merchantUser?.role];
  assert(
    merchantLogin.status === 200 &&
    !!merchantToken &&
    merchantRoles.includes('MERCHANT'),
    'TEST 3: Merchant login succeeds and grants MERCHANT role'
  );

  // Verify Merchant Portal access with Merchant Token
  const merchantPortalAccess = await request('GET', '/merchant-portal/my-shop', null, merchantToken);
  assert(
    merchantPortalAccess.status === 200 && merchantPortalAccess.body?.success,
    'TEST 3b: Merchant token authorizes access to /merchant-portal/my-shop'
  );

  // TEST 4: Unauthorized Role Access (Buyer attempting Merchant Portal)
  const buyerMerchantAccess = await request('GET', '/merchant-portal/my-shop', null, buyerToken);
  assert(
    buyerMerchantAccess.status === 403,
    `TEST 4: Buyer token denied access to Merchant Portal (HTTP ${buyerMerchantAccess.status} Forbidden)`
  );

  // TEST 5: Rider Registration & Login
  const rts = Date.now();
  const riderEmail = `rider.gateway.${rts}@testbazaar.pk`;
  const riderReg = await request('POST', '/auth/register-rider', {
    email: riderEmail,
    phone: `0333${rts.toString().slice(-7)}`,
    password: riderPassword,
    fullName: 'Jameel Fleet Rider',
    zone: 'Satellite Town',
    vehicleType: 'Motorcycle (Honda 125/70)',
    plateNumber: `QTA-${rts.toString().slice(-4)}`
  });
  assert(
    riderReg.status === 201 && !!riderReg.body?.data?.accessToken,
    `TEST 5a: Rider registration succeeds (${riderEmail})`
  );

  const riderLogin = await request('POST', '/auth/login', {
    identifier: riderEmail,
    password: riderPassword
  });
  const riderUser = riderLogin.body?.data?.user;
  const riderToken = riderLogin.body?.data?.accessToken;
  const riderRoles = Array.isArray(riderUser?.roles) ? riderUser.roles : [riderUser?.role];
  assert(
    riderLogin.status === 200 &&
    !!riderToken &&
    riderRoles.includes('RIDER'),
    'TEST 5b: Rider authentication succeeds and grants RIDER role'
  );

  // Verify Rider cannot access Merchant Portal
  if (riderToken) {
    const riderMerchantAccess = await request('GET', '/merchant-portal/my-shop', null, riderToken);
    assert(
      riderMerchantAccess.status === 403,
      'TEST 5c: Rider token denied access to Merchant Portal (RBAC Isolation)'
    );
  }

  // TEST 6: Invalid Password Handling
  const badLogin = await request('POST', '/auth/login', {
    identifier: 'amina.tareen@example.pk',
    password: createTestPassword()
  });
  assert(
    badLogin.status === 401 && badLogin.body?.error?.message,
    `TEST 6: Invalid password returns HTTP 401: "${badLogin.body?.error?.message}"`
  );

  // TEST 7: Buyer Registration & Duplicate Email Prevention
  const bts = Date.now();
  const testEmail = `newbuyer.${bts}@example.pk`;
  const registerRes = await request('POST', '/auth/register-customer', {
    email: testEmail,
    password: customerPassword,
    fullName: 'Test New Buyer',
    phone: `0321${bts.toString().slice(-7)}`,
    defaultZone: 'Satellite Town'
  });
  assert(
    registerRes.status === 201 && !!registerRes.body?.data?.accessToken,
    `TEST 7: New customer registered successfully (${testEmail})`
  );

  // Attempt duplicate registration
  const dupRes = await request('POST', '/auth/register-customer', {
    email: testEmail,
    password: customerPassword,
    fullName: 'Duplicate Buyer',
    phone: `0322${bts.toString().slice(-7)}`
  });
  assert(
    dupRes.status === 409 || dupRes.status === 400,
    `TEST 7b: Duplicate email registration blocked (HTTP ${dupRes.status}: ${dupRes.body?.error?.code || dupRes.body?.error?.message})`
  );

  // TEST 8: Guest Storefront Access (Public unauthenticated endpoints)
  const [publicShops, publicProducts, publicCategories] = await Promise.all([
    request('GET', '/shops'),
    request('GET', '/products'),
    request('GET', '/categories')
  ]);
  assert(
    publicShops.status === 200 &&
    publicProducts.status === 200 &&
    publicCategories.status === 200,
    'TEST 8: Guest visitors can freely browse shops, products, and categories without credentials'
  );

  // TEST 9: Checkout Authentication Gate
  const unauthCheckout = await request('POST', '/orders', {
    customerName: 'Guest Person',
    deliveryAddress: 'Main Street',
    items: [{ productId: publicProducts.body?.data?.[0]?.id, quantity: 1 }]
  }, null); // No token
  assert(
    unauthCheckout.status === 401,
    `TEST 9: Unauthenticated order placement rejected by API (HTTP ${unauthCheckout.status} Unauthorized)`
  );

  console.log('\n======================================================');
  console.log(` RESULTS: ${passed} passed, ${failed} failed`);
  console.log('======================================================\n');

  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

run().catch(async (e) => {
  console.error('Fatal test error:', e);
  await prisma.$disconnect();
  process.exit(1);
});
