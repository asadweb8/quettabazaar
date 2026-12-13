import { createTestPassword } from './test-support/passwords.js';

// ============================================================================
// QuettaBazaar — Global Unique Email & Session Management Test Suite
// ============================================================================

const BASE_URL = 'http://localhost:4000/api/v1';

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data };
}

let passed = 0;
let failed = 0;

function assert(condition, message, details = '') {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS:\x1b[0m ${message}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL:\x1b[0m ${message}`);
    if (details) console.error(`         ${details}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n=============================================================');
  console.log('   QUETTABAZAAR GLOBAL UNIQUE EMAIL & AUTH TEST SUITE');
  console.log('=============================================================\n');

  const timestamp = Date.now();
  const testEmail = `global_user_${timestamp}@example.pk`;
  const normalizedMixedEmail = `  GLOBAL_User_${timestamp}@EXAMPLE.PK  `;
  const testPhone = `+92300${Math.floor(1000000 + Math.random() * 9000000)}`;
  const testPassword = createTestPassword();

  // --------------------------------------------------------------------------
  // TEST 1: Register an email through Customer Portal
  // --------------------------------------------------------------------------
  console.log('[1] Testing Customer Registration (with whitespace & mixed case normalization)');
  const regCust = await request('/auth/register-customer', {
    method: 'POST',
    body: JSON.stringify({
      email: normalizedMixedEmail,
      phone: testPhone,
      password: testPassword,
      fullName: 'Global Unique Test User',
      defaultZone: 'Jinnah Road'
    })
  });

  const custSuccess = regCust.status === 201 && regCust.data?.data?.accessToken;
  assert(
    custSuccess,
    'Customer registration succeeded with normalized email',
    JSON.stringify(regCust.data)
  );

  let firstSessionToken = regCust.data?.data?.accessToken;

  // --------------------------------------------------------------------------
  // TEST 2: Attempt registration with the same email through Merchant Portal
  // --------------------------------------------------------------------------
  console.log('\n[2] Testing Duplicate Email Registration via Merchant Portal');
  const regMerchantSameEmail = await request('/auth/register-merchant', {
    method: 'POST',
    body: JSON.stringify({
      email: testEmail.toUpperCase(), // Test case-insensitive collision
      phone: `+92301${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: createTestPassword(),
      ownerName: 'Duplicate Merchant Attempt',
      shopName: 'Duplicate Shop',
      category: 'General Bazaar',
      zone: 'Jinnah Road',
      address: 'Shop 101, Jinnah Road'
    })
  });

  const merchantMsg = regMerchantSameEmail.data?.error?.message || regMerchantSameEmail.data?.message || '';
  const merchantBlocked = regMerchantSameEmail.status === 409 && (
    merchantMsg.includes('already registered') || merchantMsg.includes('log in')
  );
  assert(
    merchantBlocked,
    `Merchant registration blocked for existing email (Status 409): "${merchantMsg}"`,
    JSON.stringify(regMerchantSameEmail.data)
  );

  // --------------------------------------------------------------------------
  // TEST 3: Attempt registration with the same email through Rider Portal
  // --------------------------------------------------------------------------
  console.log('\n[3] Testing Duplicate Email Registration via Rider Portal');
  const regRiderSameEmail = await request('/auth/register-rider', {
    method: 'POST',
    body: JSON.stringify({
      email: testEmail,
      phone: `+92302${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: createTestPassword(),
      fullName: 'Duplicate Rider Attempt',
      zone: 'Jinnah Road'
    })
  });

  const riderMsg = regRiderSameEmail.data?.error?.message || regRiderSameEmail.data?.message || '';
  const riderBlocked = regRiderSameEmail.status === 409 && (
    riderMsg.includes('already registered') || riderMsg.includes('log in')
  );
  assert(
    riderBlocked,
    `Rider registration blocked for existing email (Status 409): "${riderMsg}"`,
    JSON.stringify(regRiderSameEmail.data)
  );

  // --------------------------------------------------------------------------
  // TEST 4: Log in using the correct portal credentials
  // --------------------------------------------------------------------------
  console.log('\n[4] Testing Login with central account system');
  const loginDevice1 = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: testEmail,
      password: testPassword
    })
  });

  const loginSuccess = loginDevice1.status === 200 && loginDevice1.data?.data?.accessToken;
  assert(
    loginSuccess,
    'Login succeeded with verified credentials',
    JSON.stringify(loginDevice1.data)
  );
  if (loginSuccess) {
    firstSessionToken = loginDevice1.data.data.accessToken;
  }

  // Verify access with first session token
  const meCheck1 = await request('/auth/me', {
    method: 'GET',
    headers: { Authorization: `Bearer ${firstSessionToken}` }
  });
  assert(
    meCheck1.status === 200 && meCheck1.data?.data?.email === testEmail.toLowerCase(),
    'First session token can access authorized protected route (/auth/me)'
  );

  // --------------------------------------------------------------------------
  // TEST 5: Attempt access to an unauthorized portal / role-protected route
  // --------------------------------------------------------------------------
  console.log('\n[5] Testing Role-Based Security: Customer accessing Merchant and Admin routes');
  const accessMerchantRoute = await request('/merchant-portal/my-shop', {
    method: 'GET',
    headers: { Authorization: `Bearer ${firstSessionToken}` }
  });
  const merchantDeniedMsg = accessMerchantRoute.data?.error?.message || accessMerchantRoute.data?.message;
  assert(
    accessMerchantRoute.status === 403,
    `Customer token rejected from Merchant Portal route (Status 403): ${merchantDeniedMsg}`
  );

  const accessAdminRoute = await request('/admin/users', {
    method: 'GET',
    headers: { Authorization: `Bearer ${firstSessionToken}` }
  });
  const adminDeniedMsg = accessAdminRoute.data?.error?.message || accessAdminRoute.data?.message;
  assert(
    accessAdminRoute.status === 403,
    `Customer token rejected from Admin Dashboard route (Status 403): ${adminDeniedMsg}`
  );

  // --------------------------------------------------------------------------
  // TEST 6: Log in from a second device and verify the first session is invalidated
  // --------------------------------------------------------------------------
  console.log('\n[6] Testing Single Active Session (Device 2 login invalidates Device 1)');
  const loginDevice2 = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: testEmail,
      password: testPassword
    })
  });

  const secondSessionToken = loginDevice2.data?.data?.accessToken;
  assert(
    loginDevice2.status === 200 && secondSessionToken,
    'Device 2 login succeeds and receives new access token'
  );

  // Now verify that Device 1 token has been invalidated in DB
  const oldSessionCheck = await request('/auth/me', {
    method: 'GET',
    headers: { Authorization: `Bearer ${firstSessionToken}` }
  });

  const oldSessionError = oldSessionCheck.data?.error?.code || oldSessionCheck.data?.code;
  const oldSessionMsg = oldSessionCheck.data?.error?.message || oldSessionCheck.data?.message || '';
  const firstSessionInvalidated = oldSessionCheck.status === 401 && (
    oldSessionError === 'SESSION_INVALIDATED' || oldSessionMsg.includes('logged in elsewhere')
  );
  assert(
    firstSessionInvalidated,
    `First session token is invalidated upon new login (Status 401, ${oldSessionError}): "${oldSessionMsg}"`,
    `Received: ${JSON.stringify(oldSessionCheck.data)}`
  );

  // Verify second session token remains valid and operational
  const newSessionCheck = await request('/auth/me', {
    method: 'GET',
    headers: { Authorization: `Bearer ${secondSessionToken}` }
  });
  assert(
    newSessionCheck.status === 200,
    'Second session token remains active and authorized'
  );

  // --------------------------------------------------------------------------
  // TEST 7: Log out and verify the active session is revoked
  // --------------------------------------------------------------------------
  console.log('\n[7] Testing Logout and Session Revocation');
  const logoutRes = await request('/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${secondSessionToken}` }
  });
  assert(
    logoutRes.status === 200,
    'Logout endpoint succeeds and revokes active session'
  );

  const postLogoutCheck = await request('/auth/me', {
    method: 'GET',
    headers: { Authorization: `Bearer ${secondSessionToken}` }
  });
  const postLogoutMsg = postLogoutCheck.data?.error?.message || postLogoutCheck.data?.message;
  assert(
    postLogoutCheck.status === 401,
    `Post-logout request is rejected (Status 401): "${postLogoutMsg}"`
  );

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log('\n=============================================================');
  console.log(`TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('=============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal Test Execution Error:', err);
  process.exit(1);
});
