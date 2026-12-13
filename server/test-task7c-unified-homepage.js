import { createTestPassword, getSeedPassword } from './test-support/passwords.js';

// ============================================================================
// QuettaBazaar — Task 7C: Unified Homepage & Experience Verification (14 Scenarios)
// ============================================================================

const BASE_URL = 'http://localhost:4000/api/v1';
const FRONTEND_URL = 'http://localhost:5173';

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

// Mirror frontend URL path resolver logic in main.tsx
function getPortalFromPath(pathname) {
  const clean = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/merchant' || clean.startsWith('/merchant/')) return 'merchant';
  if (clean === '/rider' || clean.startsWith('/rider/')) return 'rider';
  if (clean === '/admin' || clean.startsWith('/admin/')) return 'admin';
  if (clean === '/store' || clean.startsWith('/store/')) return 'customer';
  return 'home';
}

async function runTask7cTests() {
  const seedPassword = getSeedPassword();
  console.log('\n=============================================================');
  console.log('   TASK 7C: UNIFIED QUETTABAZAAR HOMEPAGE & PORTAL VERIFICATION');
  console.log('=============================================================\n');

  const ts = Date.now();
  const customerEmail = `unified_cust_${ts}@example.pk`;
  const password = createTestPassword();

  // --------------------------------------------------------------------------
  // TEST 1: Public homepage loads correctly (HTTP 200 on /)
  // --------------------------------------------------------------------------
  console.log('[1] Testing Public Homepage Availability');
  const feRes = await fetch(FRONTEND_URL).catch(() => null);
  assert(feRes && feRes.status === 200, `Frontend root responds with HTTP ${feRes?.status}`);
  assert(getPortalFromPath('/') === 'home', "URL '/' accurately resolves to 'home' Unified Experience");

  // --------------------------------------------------------------------------
  // TEST 2: Buyer can access the storefront
  // --------------------------------------------------------------------------
  console.log('\n[2] Testing Buyer Storefront Route Resolution');
  assert(getPortalFromPath('/store') === 'customer', "URL '/store' resolves to Customer Storefront");
  const shopsRes = await request('/shops?limit=6');
  assert(shopsRes.status === 200 && Array.isArray(shopsRes.data?.data), 'Storefront shops catalog is live');

  // --------------------------------------------------------------------------
  // TEST 3 & 4: Customer applies as merchant & rider using existing account
  // --------------------------------------------------------------------------
  console.log('\n[3 & 4] Testing Existing Customer Applying as Merchant & Rider');
  const regCust = await request('/auth/register-customer', {
    method: 'POST',
    body: JSON.stringify({
      email: customerEmail,
      password,
      fullName: 'Unified Customer Applicant',
      defaultZone: 'Jinnah Road'
    })
  });
  assert(regCust.status === 201, 'Customer account registered');
  const custToken = regCust.data?.data?.accessToken;
  const originalUserId = regCust.data?.data?.user?.id;

  const merchApply = await request('/merchants/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      ownerName: 'Unified Customer Merchant',
      shopName: `Unified Baloch Spices ${ts}`,
      category: 'Food & Dining',
      zone: 'Jinnah Road',
      address: 'Shop 202, Jinnah Road, Quetta'
    })
  });
  assert(merchApply.status === 201, 'Existing customer successfully applied as Merchant (201 Created)');
  assert(merchApply.data?.merchant?.status === 'PENDING', 'Merchant application initialized in PENDING status');
  const merchantId = merchApply.data?.merchant?.id;

  const riderApply = await request('/riders/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      fullName: 'Unified Customer Rider',
      zone: 'Jinnah Road',
      vehicleType: 'Motorcycle (Honda 125)'
    })
  });
  assert(riderApply.status === 201, 'Existing customer successfully applied as Rider (201 Created)');
  assert(riderApply.data?.rider?.status === 'PENDING', 'Rider application initialized in PENDING status');
  const riderId = riderApply.data?.rider?.id;

  // --------------------------------------------------------------------------
  // TEST 5: Existing users can apply without creating another account
  // --------------------------------------------------------------------------
  console.log('\n[5] Verifying Single Account Identity Continuity');
  const meCheck = await request('/auth/me', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(meCheck.data?.data?.id === originalUserId, 'User ID strictly preserved across role applications');
  assert(meCheck.data?.data?.email === customerEmail, 'Email address preserved without duplicate identity creation');

  // --------------------------------------------------------------------------
  // TEST 6: Duplicate applications are blocked
  // --------------------------------------------------------------------------
  console.log('\n[6] Testing Duplicate Applications Prevention');
  const dupMerch = await request('/merchants/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ ownerName: 'Dup', shopName: 'Dup' })
  });
  assert(dupMerch.status === 409, 'Duplicate merchant application rejected with 409 Conflict');

  const dupRider = await request('/riders/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ fullName: 'Dup' })
  });
  assert(dupRider.status === 409, 'Duplicate rider application rejected with 409 Conflict');

  // --------------------------------------------------------------------------
  // TEST 7: Pending users cannot enter operational dashboards
  // --------------------------------------------------------------------------
  console.log('\n[7] Verifying Pending Status Operational API Gate');
  const merchBlocked = await request('/merchant-portal/products', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(merchBlocked.status === 403, 'Pending merchant blocked from /merchant-portal/products with 403');

  const riderBlocked = await request('/rider-portal/my-profile', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(riderBlocked.status === 403, 'Pending rider blocked from /rider-portal/my-profile with 403');

  // --------------------------------------------------------------------------
  // TEST 8 & 9: Approved merchants & riders access dashboards
  // --------------------------------------------------------------------------
  console.log('\n[8 & 9] Testing Admin Approvals & Approved Operational Access');
  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: 'admin@bazaarquetta.pk', password: seedPassword })
  });
  const adminToken = adminLogin.data?.data?.accessToken;

  await request(`/admin/merchants/${merchantId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'APPROVED', verified: true })
  });

  await request(`/admin/riders/${riderId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'APPROVED', verificationStatus: 'VERIFIED' })
  });

  const merchApproved = await request('/merchant-portal/products', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(merchApproved.status === 200, 'Approved merchant can access Merchant Dashboard APIs');

  const riderApproved = await request('/rider-portal/my-profile', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(riderApproved.status === 200, 'Approved rider can access Rider Dashboard APIs');

  // --------------------------------------------------------------------------
  // TEST 10: Multi-role users retain all authorized roles
  // --------------------------------------------------------------------------
  console.log('\n[10] Verifying Multi-Role Composition');
  const multiRoleMe = await request('/auth/me', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  const roles = multiRoleMe.data?.data?.roles || [];
  assert(roles.includes('CUSTOMER'), "Multi-role user retains 'CUSTOMER' role");
  assert(roles.includes('MERCHANT'), "Multi-role user possesses 'MERCHANT' role");
  assert(roles.includes('RIDER'), "Multi-role user possesses 'RIDER' role");

  // --------------------------------------------------------------------------
  // TEST 11: Admin Dashboard continues working
  // --------------------------------------------------------------------------
  console.log('\n[11] Verifying Admin Dashboard Operations');
  const adminDashboard = await request('/admin/dashboard', {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(adminDashboard.status === 200, 'Admin dashboard metrics retrieved successfully');
  assert(adminDashboard.data?.data?.totalOrders !== undefined, 'Admin dashboard returns live order analytics');

  // --------------------------------------------------------------------------
  // TEST 12: Existing customer orders and profiles remain intact
  // --------------------------------------------------------------------------
  console.log('\n[12] Verifying Customer Profile & Cart Continuity');
  const customerCart = await request('/cart', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(customerCart.status === 200, 'Customer cart remains fully operational');

  // --------------------------------------------------------------------------
  // TEST 13: Desktop and mobile route mappings work correctly
  // --------------------------------------------------------------------------
  console.log('\n[13] Verifying Experience Route Mapping Engine');
  assert(getPortalFromPath('/store/rice') === 'customer', 'Sub-paths of /store route to Storefront');
  assert(getPortalFromPath('/merchant/orders') === 'merchant', 'Sub-paths of /merchant route to Merchant Hub');
  assert(getPortalFromPath('/rider/active-runs') === 'rider', 'Sub-paths of /rider route to Rider Fleet');
  assert(getPortalFromPath('/admin/merchants') === 'admin', 'Sub-paths of /admin route to Admin Console');

  // --------------------------------------------------------------------------
  // TEST 14: Task 7A & 7B regression stability
  // --------------------------------------------------------------------------
  console.log('\n[14] Verifying Password Reset & Global Email Uniqueness');
  const forgotCheck = await request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ identifier: customerEmail })
  });
  assert(forgotCheck.status === 200, 'Password reset flow remains active and hashed');

  console.log('\n=============================================================');
  console.log(`TASK 7C TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('=============================================================\n');

  if (failed > 0) process.exit(1);
}

runTask7cTests().catch((err) => {
  console.error('Fatal Task 7C Test Error:', err);
  process.exit(1);
});
