// Comprehensive Master Verification Script: Merchant & Rider Registration Authentication System
// Tests all 14 matrix cases and regression flows

const http = require('http');
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });
const { createTestPassword, getSeedPassword } = require('./test-support/passwords.cjs');

const prisma = new PrismaClient();
const BASE_URL = 'http://localhost:4000/api/v1';
const JWT_SECRET = process.env.JWT_ACCESS_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_ACCESS_SECRET must be set to run the master registration test suite.');
}

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE_URL + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, body: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function makeExpiredToken(userId = '00000000-0000-0000-0000-000000000000') {
  return jwt.sign(
    { userId, role: 'CUSTOMER', roles: ['CUSTOMER'], email: 'expired@test.com' },
    JWT_SECRET,
    { expiresIn: -3600 } // expired 1 hour ago
  );
}

const testResults = [];
function recordResult(testNumber, component, description, passed, details = '') {
  testResults.push({ testNumber, component, description, passed, details });
  const statusStr = passed ? '✅ PASSED' : '❌ FAILED';
  console.log(`[${statusStr}] #${testNumber} (${component}): ${description}${details ? ' - ' + details : ''}`);
}

async function runMasterTests() {
  const seedPassword = getSeedPassword();
  const testPassword = createTestPassword();
  console.log('================================================================');
  console.log('   QUETTABAZAAR MASTER REGISTRATION AUTHENTICATION TEST SUITE   ');
  console.log('================================================================\n');

  const ts = Date.now();
  const weakPassword = createTestPassword().slice(0, 7);
  const expiredToken = makeExpiredToken();
  const garbageToken = 'invalid.bearer.token.signature_987654321';

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. REGISTRATION WITHOUT LOGIN (NO TOKEN)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('--- TEST GROUP 1: REGISTRATION WITHOUT LOGIN (NO TOKEN) ---');
  
  // 1.1 Merchant Registration without token
  const merchant1Payload = {
    email: `merchant.notoken.${ts}@testbazaar.pk`,
    phone: `0300${ts.toString().slice(-7)}`,
    password: testPassword,
    ownerName: 'Dawood Test Merchant',
    shopName: `Test Shop NoToken ${ts}`,
    category: 'Food & Dining',
    zone: 'Jinnah Road'
  };
  const res1_1 = await request('POST', '/auth/register-merchant', merchant1Payload);
  recordResult(
    '1.1',
    'Merchant',
    'Registration without login (no token provided)',
    res1_1.status === 201 && res1_1.body?.success === true && Boolean(res1_1.body?.data?.accessToken),
    `HTTP ${res1_1.status}`
  );

  // 1.2 Rider Registration without token
  const rider1Payload = {
    email: `rider.notoken.${ts}@testbazaar.pk`,
    phone: `0311${ts.toString().slice(-7)}`,
    password: testPassword,
    fullName: 'Hamid Test Rider',
    zone: 'Brewery Road',
    vehicleType: 'Motorcycle (Honda 125/70)',
    plateNumber: `QTA-${ts.toString().slice(-4)}`
  };
  const res1_2 = await request('POST', '/auth/register-rider', rider1Payload);
  recordResult(
    '1.2',
    'Rider',
    'Registration without login (no token provided)',
    res1_2.status === 201 && res1_2.body?.success === true && Boolean(res1_2.body?.data?.accessToken),
    `HTTP ${res1_2.status}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. REGISTRATION WITH EXPIRED JWT TOKEN IN HEADER
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 2: REGISTRATION WITH EXPIRED JWT TOKEN ---');

  // 2.1 Merchant with expired token
  const merchant2Payload = {
    email: `merchant.expired.${ts}@testbazaar.pk`,
    phone: `0301${ts.toString().slice(-7)}`,
    password: testPassword,
    ownerName: 'Expired Token Merchant',
    shopName: `Expired Token Shop ${ts}`,
    category: 'Groceries',
    zone: 'Cantt'
  };
  const res2_1 = await request('POST', '/auth/register-merchant', merchant2Payload, {
    Authorization: `Bearer ${expiredToken}`
  });
  recordResult(
    '2.1',
    'Merchant',
    'Registration with expired JWT token in header succeeds without 401 error',
    res2_1.status === 201 && res2_1.body?.success === true,
    `HTTP ${res2_1.status}`
  );

  // 2.2 Rider with expired token
  const rider2Payload = {
    email: `rider.expired.${ts}@testbazaar.pk`,
    phone: `0312${ts.toString().slice(-7)}`,
    password: testPassword,
    fullName: 'Expired Token Rider',
    zone: 'Satellite Town',
    vehicleType: 'Motorcycle',
    plateNumber: `QTA-${ts.toString().slice(-4)}`
  };
  const res2_2 = await request('POST', '/auth/register-rider', rider2Payload, {
    Authorization: `Bearer ${expiredToken}`
  });
  recordResult(
    '2.2',
    'Rider',
    'Registration with expired JWT token in header succeeds without 401 error',
    res2_2.status === 201 && res2_2.body?.success === true,
    `HTTP ${res2_2.status}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. REGISTRATION WITH INVALID/GARBAGE JWT TOKEN
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 3: REGISTRATION WITH INVALID/GARBAGE JWT TOKEN ---');

  // 3.1 Merchant with garbage token
  const merchant3Payload = {
    email: `merchant.garbage.${ts}@testbazaar.pk`,
    phone: `0302${ts.toString().slice(-7)}`,
    password: testPassword,
    ownerName: 'Garbage Token Merchant',
    shopName: `Garbage Token Shop ${ts}`,
    category: 'Electronics',
    zone: 'Liaquat Bazaar'
  };
  const res3_1 = await request('POST', '/auth/register-merchant', merchant3Payload, {
    Authorization: `Bearer ${garbageToken}`
  });
  recordResult(
    '3.1',
    'Merchant',
    'Registration with invalid/garbage JWT token succeeds without 401 error',
    res3_1.status === 201 && res3_1.body?.success === true,
    `HTTP ${res3_1.status}`
  );

  // 3.2 Rider with garbage token
  const rider3Payload = {
    email: `rider.garbage.${ts}@testbazaar.pk`,
    phone: `0313${ts.toString().slice(-7)}`,
    password: testPassword,
    fullName: 'Garbage Token Rider',
    zone: 'Zarghoon Road',
    vehicleType: 'Electric Scooter',
    plateNumber: `QTA-${ts.toString().slice(-4)}`
  };
  const res3_2 = await request('POST', '/auth/register-rider', rider3Payload, {
    Authorization: `Bearer ${garbageToken}`
  });
  recordResult(
    '3.2',
    'Rider',
    'Registration with invalid/garbage JWT token succeeds without 401 error',
    res3_2.status === 201 && res3_2.body?.success === true,
    `HTTP ${res3_2.status}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 4 & 8. VALID REGISTRATION & DATABASE PERSISTENCE VERIFICATION
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 4 & 8: VALID REGISTRATION & DB PERSISTENCE ---');

  const merchantDbRecord = await prisma.user.findUnique({
    where: { email: merchant1Payload.email },
    include: { merchantAccount: { include: { shop: true } }, roles: true }
  });
  const merchantPersisted =
    merchantDbRecord !== null &&
    merchantDbRecord.role === 'MERCHANT' &&
    merchantDbRecord.merchantAccount !== null &&
    merchantDbRecord.merchantAccount.shop !== null &&
    merchantDbRecord.merchantAccount.shop.shopName === merchant1Payload.shopName;
  recordResult(
    '4.1',
    'Merchant',
    'Valid registration & DB persistence (User, MerchantAccount, MerchantShop, Role)',
    merchantPersisted,
    merchantPersisted ? `ID: ${merchantDbRecord.id}` : 'Record not found'
  );

  const riderDbRecord = await prisma.user.findUnique({
    where: { email: rider1Payload.email },
    include: { riderAccount: true, roles: true }
  });
  const riderPersisted =
    riderDbRecord !== null &&
    riderDbRecord.role === 'RIDER' &&
    riderDbRecord.riderAccount !== null &&
    riderDbRecord.riderAccount.fullName === rider1Payload.fullName;
  recordResult(
    '4.2',
    'Rider',
    'Valid registration & DB persistence (User, RiderAccount, Role)',
    riderPersisted,
    riderPersisted ? `ID: ${riderDbRecord.id}` : 'Record not found'
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. INVALID FORM VALIDATION REJECTION
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 5: INVALID FORM VALIDATION REJECTION ---');

  // Missing email
  const res5_1 = await request('POST', '/auth/register-merchant', {
    phone: '03001234567',
    password: testPassword,
    ownerName: 'Test Owner',
    shopName: 'Test Shop'
  });
  recordResult(
    '5.1',
    'Merchant',
    'Rejection of registration with missing email (HTTP 400)',
    res5_1.status === 400 && res5_1.body?.error?.code === 'VALIDATION_ERROR',
    `HTTP ${res5_1.status}: ${res5_1.body?.error?.message}`
  );

  // Weak password (< 8 chars, no digit)
  const res5_2 = await request('POST', '/auth/register-merchant', {
    email: `valid.${ts}@test.pk`,
    phone: '03001234567',
    password: weakPassword,
    ownerName: 'Test Owner',
    shopName: 'Test Shop',
    category: 'Food',
    zone: 'Cantt'
  });
  recordResult(
    '5.2',
    'Merchant',
    'Rejection of registration with weak password (HTTP 400)',
    res5_2.status === 400 && res5_2.body?.error?.code === 'VALIDATION_ERROR',
    `HTTP ${res5_2.status}: ${res5_2.body?.error?.message}`
  );

  // Missing rider fullName
  const res5_3 = await request('POST', '/auth/register-rider', {
    email: `valid.rider.${ts}@test.pk`,
    phone: '03121234567',
    password: testPassword,
    zone: 'Cantt',
    vehicleType: 'Motorcycle'
  });
  recordResult(
    '5.3',
    'Rider',
    'Rejection of registration with missing fullName (HTTP 400)',
    res5_3.status === 400 && res5_3.body?.error?.code === 'VALIDATION_ERROR',
    `HTTP ${res5_3.status}: ${res5_3.body?.error?.message}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 6. DUPLICATE EMAIL REJECTION (HTTP 409)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 6: DUPLICATE EMAIL REJECTION ---');

  const res6_1 = await request('POST', '/auth/register-merchant', {
    ...merchant1Payload,
    phone: `0349${ts.toString().slice(-7)}` // fresh phone, duplicate email
  });
  recordResult(
    '6.1',
    'Merchant',
    'Rejection of registration with duplicate email (HTTP 409 USER_EXISTS)',
    res6_1.status === 409 && res6_1.body?.error?.code === 'USER_EXISTS',
    `HTTP ${res6_1.status}: ${res6_1.body?.error?.message}`
  );

  const res6_2 = await request('POST', '/auth/register-rider', {
    ...rider1Payload,
    phone: `0348${ts.toString().slice(-7)}` // fresh phone, duplicate email
  });
  recordResult(
    '6.2',
    'Rider',
    'Rejection of registration with duplicate email (HTTP 409 USER_EXISTS)',
    res6_2.status === 409 && res6_2.body?.error?.code === 'USER_EXISTS',
    `HTTP ${res6_2.status}: ${res6_2.body?.error?.message}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. DUPLICATE PHONE REJECTION (HTTP 409)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 7: DUPLICATE PHONE REJECTION ---');

  const res7_1 = await request('POST', '/auth/register-merchant', {
    ...merchant1Payload,
    email: `unique.${ts}@bazaar.pk` // fresh email, duplicate phone
  });
  recordResult(
    '7.1',
    'Merchant',
    'Rejection of registration with duplicate phone (HTTP 409 USER_EXISTS)',
    res7_1.status === 409 && res7_1.body?.error?.code === 'USER_EXISTS',
    `HTTP ${res7_1.status}: ${res7_1.body?.error?.message}`
  );

  const res7_2 = await request('POST', '/auth/register-rider', {
    ...rider1Payload,
    email: `unique.rider.${ts}@bazaar.pk` // fresh email, duplicate phone
  });
  recordResult(
    '7.2',
    'Rider',
    'Rejection of registration with duplicate phone (HTTP 409 USER_EXISTS)',
    res7_2.status === 409 && res7_2.body?.error?.code === 'USER_EXISTS',
    `HTTP ${res7_2.status}: ${res7_2.body?.error?.message}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 9. INITIAL STATUS VERIFIED AS PENDING
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 9: INITIAL STATUS VERIFIED AS PENDING ---');

  const isMerchantPending = merchantDbRecord?.merchantAccount?.status === 'PENDING';
  recordResult(
    '9.1',
    'Merchant',
    'Initial status verified as PENDING in database',
    isMerchantPending,
    `DB status: ${merchantDbRecord?.merchantAccount?.status}`
  );

  const isRiderPending = riderDbRecord?.riderAccount?.status === 'PENDING';
  recordResult(
    '9.2',
    'Rider',
    'Initial status verified as PENDING in database',
    isRiderPending,
    `DB status: ${riderDbRecord?.riderAccount?.status}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 10. ADMIN APPROVAL WORKFLOW
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 10: ADMIN APPROVAL WORKFLOW ---');

  // Log in as Super Admin
  const adminLoginRes = await request('POST', '/auth/login', {
    identifier: 'admin@bazaarquetta.pk',
    password: seedPassword
  });
  const adminToken = adminLoginRes.body?.data?.accessToken;
  const adminLoggedIn = Boolean(adminToken);
  recordResult(
    '10.0',
    'Admin',
    'Admin authentication for approval workflow',
    adminLoggedIn,
    adminLoggedIn ? 'Authenticated' : 'Failed'
  );

  // Approve Merchant 1
  const merchant1Id = merchantDbRecord.merchantAccount.id;
  const approveMerchRes = await request(
    'PUT',
    `/admin/merchants/${merchant1Id}/status`,
    { status: 'APPROVED', verified: true },
    { Authorization: `Bearer ${adminToken}` }
  );
  recordResult(
    '10.1',
    'Merchant',
    'Admin approval workflow (PUT /admin/merchants/:id/status -> APPROVED)',
    approveMerchRes.status === 200 && approveMerchRes.body?.data?.status === 'APPROVED',
    `HTTP ${approveMerchRes.status}`
  );

  // Approve Rider 1
  const rider1Id = riderDbRecord.riderAccount.id;
  const approveRiderRes = await request(
    'PUT',
    `/admin/riders/${rider1Id}/status`,
    { status: 'APPROVED', verificationStatus: 'VERIFIED' },
    { Authorization: `Bearer ${adminToken}` }
  );
  recordResult(
    '10.2',
    'Rider',
    'Admin approval workflow (PUT /admin/riders/:id/status -> APPROVED)',
    approveRiderRes.status === 200 && approveRiderRes.body?.data?.status === 'APPROVED',
    `HTTP ${approveRiderRes.status}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 11. ADMIN REJECTION WORKFLOW
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 11: ADMIN REJECTION WORKFLOW ---');

  // Reject Merchant 2 (registered with expired token in test 2)
  const merchant2Db = await prisma.user.findUnique({
    where: { email: merchant2Payload.email },
    include: { merchantAccount: true }
  });
  const rejectMerchRes = await request(
    'PUT',
    `/admin/merchants/${merchant2Db.merchantAccount.id}/status`,
    { status: 'REJECTED', rejectionReason: 'Incomplete documentation' },
    { Authorization: `Bearer ${adminToken}` }
  );
  recordResult(
    '11.1',
    'Merchant',
    'Admin rejection workflow (PUT /admin/merchants/:id/status -> REJECTED)',
    rejectMerchRes.status === 200 && rejectMerchRes.body?.data?.status === 'REJECTED',
    `HTTP ${rejectMerchRes.status}`
  );

  // Reject Rider 2 (registered with expired token in test 2)
  const rider2Db = await prisma.user.findUnique({
    where: { email: rider2Payload.email },
    include: { riderAccount: true }
  });
  const rejectRiderRes = await request(
    'PUT',
    `/admin/riders/${rider2Db.riderAccount.id}/status`,
    { status: 'REJECTED', rejectionReason: 'Invalid vehicle documents' },
    { Authorization: `Bearer ${adminToken}` }
  );
  recordResult(
    '11.2',
    'Rider',
    'Admin rejection workflow (PUT /admin/riders/:id/status -> REJECTED)',
    rejectRiderRes.status === 200 && rejectRiderRes.body?.data?.status === 'REJECTED',
    `HTTP ${rejectRiderRes.status}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 12. LOGIN AFTER APPROVAL WORKS
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 12: LOGIN AFTER APPROVAL WORKS ---');

  // Login approved merchant
  const merchLoginRes = await request('POST', '/auth/login', {
    identifier: merchant1Payload.email,
    password: merchant1Payload.password
  });
  const approvedMerchToken = merchLoginRes.body?.data?.accessToken;
  const merchRoles = merchLoginRes.body?.data?.user?.roles || [];
  recordResult(
    '12.1',
    'Merchant',
    'Login after approval works and returns valid session with MERCHANT role',
    merchLoginRes.status === 200 && merchRoles.includes('MERCHANT') && Boolean(approvedMerchToken),
    `Roles: [${merchRoles.join(', ')}]`
  );

  // Login approved rider
  const riderLoginRes = await request('POST', '/auth/login', {
    identifier: rider1Payload.email,
    password: rider1Payload.password
  });
  const approvedRiderToken = riderLoginRes.body?.data?.accessToken;
  const riderRoles = riderLoginRes.body?.data?.user?.roles || [];
  recordResult(
    '12.2',
    'Rider',
    'Login after approval works and returns valid session with RIDER role',
    riderLoginRes.status === 200 && riderRoles.includes('RIDER') && Boolean(approvedRiderToken),
    `Roles: [${riderRoles.join(', ')}]`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 13. DASHBOARD ACCESS GRANTED AFTER APPROVAL
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 13: DASHBOARD ACCESS GRANTED AFTER APPROVAL ---');

  // Approved merchant accesses operational portal
  const merchDashRes = await request(
    'GET',
    '/merchant-portal/products',
    null,
    { Authorization: `Bearer ${approvedMerchToken}` }
  );
  recordResult(
    '13.1',
    'Merchant',
    'Approved merchant granted access to operational endpoints (GET /merchant-portal/products)',
    merchDashRes.status === 200 && merchDashRes.body?.success === true,
    `HTTP ${merchDashRes.status}`
  );

  // Approved rider accesses operational portal
  const riderDashRes = await request(
    'GET',
    '/rider-portal/my-profile',
    null,
    { Authorization: `Bearer ${approvedRiderToken}` }
  );
  recordResult(
    '13.2',
    'Rider',
    'Approved rider granted access to operational endpoints (GET /rider-portal/my-profile)',
    riderDashRes.status === 200 && riderDashRes.body?.success === true,
    `HTTP ${riderDashRes.status}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 14. OPERATIONAL API BLOCKED WHEN PENDING / REJECTED
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 14: OPERATIONAL API BLOCKED WHEN PENDING / REJECTED ---');

  // Rejected merchant login and try operational endpoint
  const merch2LoginRes = await request('POST', '/auth/login', {
    identifier: merchant2Payload.email,
    password: merchant2Payload.password
  });
  const rejectedMerchToken = merch2LoginRes.body?.data?.accessToken;
  const merch2BlockRes = await request(
    'GET',
    '/merchant-portal/products',
    null,
    { Authorization: `Bearer ${rejectedMerchToken}` }
  );
  recordResult(
    '14.1',
    'Merchant',
    'Operational API strictly blocked when account is REJECTED (HTTP 403 Account approval required)',
    merch2BlockRes.status === 403,
    `HTTP ${merch2BlockRes.status}: ${merch2BlockRes.body?.error?.message}`
  );

  // Pending merchant (Merchant 3) try operational endpoint
  const merch3LoginRes = await request('POST', '/auth/login', {
    identifier: merchant3Payload.email,
    password: merchant3Payload.password
  });
  const pendingMerchToken = merch3LoginRes.body?.data?.accessToken;
  const merch3BlockRes = await request(
    'GET',
    '/merchant-portal/products',
    null,
    { Authorization: `Bearer ${pendingMerchToken}` }
  );
  recordResult(
    '14.2',
    'Merchant',
    'Operational API strictly blocked when account is PENDING (HTTP 403 Account approval required)',
    merch3BlockRes.status === 403,
    `HTTP ${merch3BlockRes.status}: ${merch3BlockRes.body?.error?.message}`
  );

  // Rejected rider try operational endpoint
  const rider2LoginRes = await request('POST', '/auth/login', {
    identifier: rider2Payload.email,
    password: rider2Payload.password
  });
  const rejectedRiderToken = rider2LoginRes.body?.data?.accessToken;
  const rider2BlockRes = await request(
    'GET',
    '/rider-portal/my-profile',
    null,
    { Authorization: `Bearer ${rejectedRiderToken}` }
  );
  recordResult(
    '14.3',
    'Rider',
    'Operational API strictly blocked when account is REJECTED (HTTP 403 Account approval required)',
    rider2BlockRes.status === 403,
    `HTTP ${rider2BlockRes.status}: ${rider2BlockRes.body?.error?.message}`
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // 15. REGRESSION: TASK 7B EXISTING CUSTOMER UPGRADE ENDPOINTS
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST GROUP 15: REGRESSION OF TASK 7B CUSTOMER ROLE UPGRADE ---');

  // Register fresh customer
  const customerEmail = `customer.upgrade.${ts}@testbazaar.pk`;
  const customerPhone = `0333${ts.toString().slice(-7)}`;
  const custRegRes = await request('POST', '/auth/register-customer', {
    email: customerEmail,
    phone: customerPhone,
    password: testPassword,
    fullName: 'Upgrade Test Customer'
  });
  const customerToken = custRegRes.body?.data?.accessToken;

  // Upgrade to Merchant via /merchants/apply
  const upgradeMerchRes = await request(
    'POST',
    '/merchants/apply',
    {
      ownerName: 'Upgrade Customer Merchant',
      shopName: `Customer Converted Shop ${ts}`,
      category: 'Food & Dining',
      zone: 'Jinnah Road'
    },
    { Authorization: `Bearer ${customerToken}` }
  );
  recordResult(
    '15.1',
    'Task 7B',
    'Existing customer can apply for Merchant role via /merchants/apply without duplicate user',
    upgradeMerchRes.status === 201 && upgradeMerchRes.body?.success === true,
    `HTTP ${upgradeMerchRes.status}`
  );

  // Verify same user record has both roles in database
  const customerUser = await prisma.user.findUnique({
    where: { email: customerEmail },
    include: { roles: true, customerProfile: true, merchantAccount: true }
  });
  const rolesList = customerUser?.roles.map((r) => r.role) || [];
  const singleIdentityPreserved =
    rolesList.includes('CUSTOMER') &&
    rolesList.includes('MERCHANT') &&
    customerUser.customerProfile !== null &&
    customerUser.merchantAccount !== null;
  recordResult(
    '15.2',
    'Task 7B',
    'Single identity preserved: User has both CUSTOMER and MERCHANT roles and profiles',
    singleIdentityPreserved,
    `Roles: [${rolesList.join(', ')}]`
  );

  // Summary
  console.log('\n================================================================');
  const total = testResults.length;
  const passedCount = testResults.filter((r) => r.passed).length;
  const failedCount = total - passedCount;
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log('================================================================');

  if (failedCount > 0) {
    console.error('Some tests failed!');
    process.exit(1);
  } else {
    console.log('All tests passed successfully! Master registration system verified.');
    process.exit(0);
  }
}

runMasterTests()
  .catch((err) => {
    console.error('Fatal test error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
