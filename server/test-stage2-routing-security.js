import { createTestPassword, getSeedPassword } from './test-support/passwords.js';

// ============================================================================
// QuettaBazaar — Stage 2: URL Routing & Permission Enforcement Test Suite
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

// Mirror frontend URL path resolver logic
function getPortalFromPath(pathname) {
  const clean = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/merchant' || clean.startsWith('/merchant/')) return 'merchant';
  if (clean === '/rider' || clean.startsWith('/rider/')) return 'rider';
  if (clean === '/admin' || clean.startsWith('/admin/')) return 'admin';
  return 'customer';
}

async function runStage2Tests() {
  const seedPassword = getSeedPassword();
  const merchantPassword = createTestPassword();
  const riderPassword = createTestPassword();
  const setupAdminPassword = createTestPassword();

  console.log('\n=============================================================');
  console.log('   QUETTABAZAAR STAGE 2: ROUTING & SECURITY VERIFICATION');
  console.log('=============================================================\n');

  // --------------------------------------------------------------------------
  // TEST 1: URL-Based Route Mapping & History Logic
  // --------------------------------------------------------------------------
  console.log('[1] Testing URL Path Router Resolution');
  assert(getPortalFromPath('/') === 'customer', "Path '/' routes to Customer Storefront");
  assert(getPortalFromPath('/store') === 'customer', "Path '/store' routes to Customer Storefront");
  assert(getPortalFromPath('/merchant') === 'merchant', "Path '/merchant' routes to Merchant Hub");
  assert(getPortalFromPath('/merchant/products') === 'merchant', "Path '/merchant/products' routes to Merchant Hub");
  assert(getPortalFromPath('/rider') === 'rider', "Path '/rider' routes to Rider Fleet");
  assert(getPortalFromPath('/rider/active-runs') === 'rider', "Path '/rider/active-runs' routes to Rider Fleet");
  assert(getPortalFromPath('/admin') === 'admin', "Path '/admin' routes to Admin Console");
  assert(getPortalFromPath('/admin/approvals') === 'admin', "Path '/admin/approvals' routes to Admin Console");
  assert(getPortalFromPath('/unknown-path') === 'customer', "Fallback unknown path routes to Customer Storefront");

  // --------------------------------------------------------------------------
  // TEST 2: Role-Based Route Protection (Customer Unauthorized Access Rejection)
  // --------------------------------------------------------------------------
  console.log('\n[2] Testing Role-Based Route Protection (Customer attempting unauthorized portals)');
  const custLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: 'amina.tareen@example.pk', password: seedPassword })
  });
  assert(custLogin.status === 200, 'Customer authenticated successfully');
  const custToken = custLogin.data?.data?.accessToken;

  // Customer attempts access to Merchant Hub protected endpoint
  const custOnMerchant = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(
    custOnMerchant.status === 403,
    `Customer token rejected from /merchant-portal/my-shop with 403: "${custOnMerchant.data?.error?.message || custOnMerchant.data?.message}"`
  );

  // Customer attempts access to Rider Fleet protected endpoint
  const custOnRider = await request('/rider-portal/my-profile', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(
    custOnRider.status === 403,
    `Customer token rejected from /rider-portal/my-profile with 403: "${custOnRider.data?.error?.message || custOnRider.data?.message}"`
  );

  // Customer attempts access to Admin Console protected endpoint
  const custOnAdmin = await request('/admin/users', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(
    custOnAdmin.status === 403,
    `Customer token rejected from /admin/users with 403: "${custOnAdmin.data?.error?.message || custOnAdmin.data?.message}"`
  );

  // --------------------------------------------------------------------------
  // TEST 3: Pending Accounts Approval Gate
  // --------------------------------------------------------------------------
  console.log('\n[3] Testing Pending Approval Gate (Merchant & Rider in PENDING status)');
  const ts = Date.now();

  // Register Pending Merchant
  const regMerchant = await request('/auth/register-merchant', {
    method: 'POST',
    body: JSON.stringify({
      email: `pending_merchant_${ts}@example.pk`,
      phone: `+92305${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: merchantPassword,
      ownerName: 'Pending Owner',
      shopName: 'Pending Store',
      category: 'Food & Dining',
      zone: 'Jinnah Road',
      address: 'Shop 1, Jinnah Road'
    })
  });
  assert(regMerchant.status === 201, 'New merchant registered with initial status PENDING');
  const pendingMerchToken = regMerchant.data?.data?.accessToken;

  // Attempt operational access before approval
  const pendingMerchAccess = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${pendingMerchToken}` }
  });
  const merchPendingCode = pendingMerchAccess.data?.error?.code || pendingMerchAccess.data?.code;
  assert(
    pendingMerchAccess.status === 403 && merchPendingCode === 'MERCHANT_PENDING',
    `Pending merchant strictly blocked with 403 (${merchPendingCode}): "${pendingMerchAccess.data?.error?.message || pendingMerchAccess.data?.message}"`
  );

  // Register Pending Rider
  const regRider = await request('/auth/register-rider', {
    method: 'POST',
    body: JSON.stringify({
      email: `pending_rider_${ts}@example.pk`,
      phone: `+92306${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: riderPassword,
      fullName: 'Pending Rider Courier',
      zone: 'Jinnah Road',
      vehicleType: 'Motorcycle',
      plateNumber: 'QTA-9999'
    })
  });
  assert(regRider.status === 201, 'New rider registered with initial status PENDING');
  const pendingRiderToken = regRider.data?.data?.accessToken;

  // Attempt operational access before approval
  const pendingRiderAccess = await request('/rider-portal/my-profile', {
    headers: { Authorization: `Bearer ${pendingRiderToken}` }
  });
  const riderPendingCode = pendingRiderAccess.data?.error?.code || pendingRiderAccess.data?.code;
  assert(
    pendingRiderAccess.status === 403 && riderPendingCode === 'RIDER_PENDING',
    `Pending rider strictly blocked with 403 (${riderPendingCode}): "${pendingRiderAccess.data?.error?.message || pendingRiderAccess.data?.message}"`
  );

  // --------------------------------------------------------------------------
  // TEST 4: Admin Access Privacy & Bootstrap Lockdown
  // --------------------------------------------------------------------------
  console.log('\n[4] Testing Admin Private Access & Setup Bootstrap Security');
  const setupAttempt = await request('/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify({
      email: 'hacker@example.pk',
      password: setupAdminPassword,
      fullName: 'Unauthorized Admin'
    })
  });
  const setupCode = setupAttempt.data?.error?.code || setupAttempt.data?.code;
  assert(
    setupAttempt.status === 403 && setupCode === 'ADMIN_ALREADY_EXISTS',
    `Public admin registration is blocked (Status 403, ${setupCode})`
  );

  // Authorized Admin access
  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: 'admin@bazaarquetta.pk', password: seedPassword })
  });
  assert(adminLogin.status === 200, 'Super Admin authenticated successfully');
  const adminToken = adminLogin.data?.data?.accessToken;

  const adminUsers = await request('/admin/users?limit=5', {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(adminUsers.status === 200, 'Authorized Admin successfully accessed /admin/users');

  // --------------------------------------------------------------------------
  // TEST 5: Approved Operational Portal Access
  // --------------------------------------------------------------------------
  console.log('\n[5] Testing Authorized Access for Approved Accounts');
  const merchLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: 'bolangrill@example.pk', password: seedPassword })
  });
  assert(merchLogin.status === 200, 'Approved merchant authenticated successfully');
  const merchToken = merchLogin.data?.data?.accessToken;

  const merchShop = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${merchToken}` }
  });
  assert(merchShop.status === 200 && merchShop.data?.data?.shopName, `Approved merchant accessed shop: ${merchShop.data?.data?.shopName}`);

  const riderLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: 'tariq.rider@bazaarquetta.pk', password: seedPassword })
  });
  assert(riderLogin.status === 200, 'Approved rider authenticated successfully');
  const riderToken = riderLogin.data?.data?.accessToken;

  const riderProfile = await request('/rider-portal/my-profile', {
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  assert(riderProfile.status === 200 && riderProfile.data?.data?.fullName, `Approved rider accessed profile: ${riderProfile.data?.data?.fullName}`);

  // --------------------------------------------------------------------------
  // TEST 6: Single Active Session Across All Portals
  // --------------------------------------------------------------------------
  console.log('\n[6] Testing Single Active Session on Portal Re-login');
  const merchLogin2 = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: 'bolangrill@example.pk', password: seedPassword })
  });
  assert(merchLogin2.status === 200, 'Merchant logged in from Device 2');
  const merchToken2 = merchLogin2.data?.data?.accessToken;

  // Device 1 token should now be invalidated
  const oldMerchCall = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${merchToken}` }
  });
  assert(
    oldMerchCall.status === 401,
    `Device 1 token was successfully invalidated (Status 401): "${oldMerchCall.data?.error?.message || oldMerchCall.data?.message}"`
  );

  // Device 2 token works
  const newMerchCall = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${merchToken2}` }
  });
  assert(newMerchCall.status === 200, 'Device 2 token operates properly');

  // --------------------------------------------------------------------------
  // TEST 7: Logout and Session Revocation
  // --------------------------------------------------------------------------
  console.log('\n[7] Testing Logout & Session Revocation');
  const logoutRes = await request('/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${merchToken2}` }
  });
  assert(logoutRes.status === 200, 'Merchant logged out successfully');

  const postLogoutCall = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${merchToken2}` }
  });
  assert(postLogoutCall.status === 401, 'Revoked token rejected with 401 on subsequent requests');

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log('\n=============================================================');
  console.log(`STAGE 2 RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('=============================================================\n');

  if (failed > 0) process.exit(1);
}

runStage2Tests().catch((err) => {
  console.error('Fatal Stage 2 Test Error:', err);
  process.exit(1);
});
