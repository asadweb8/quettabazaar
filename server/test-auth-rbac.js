import { createTestPassword, getSeedPassword } from './test-support/passwords.js';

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

function assert(condition, message) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS:\x1b[0m ${message}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL:\x1b[0m ${message}`);
    failed++;
  }
}

async function runTests() {
  const seedPassword = getSeedPassword();
  const setupAdminPassword = createTestPassword();
  const testCustomerPassword = createTestPassword();
  const testMerchantPassword = createTestPassword();
  const testRiderPassword = createTestPassword();
  const resetPassword = createTestPassword();

  console.log('\n=============================================================');
  console.log('   QUETTABAZAAR RBAC & MULTI-PORTAL AUTH VERIFICATION SUITE');
  console.log('=============================================================\n');

  // Test 1: Admin Login
  console.log('[1] Testing Admin Login & Super Admin Setup Block');
  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@bazaarquetta.pk', password: seedPassword })
  });
  assert(adminLogin.status === 200 && adminLogin.data.data?.accessToken, 'Admin login succeeds with 200');
  const adminToken = adminLogin.data?.data?.accessToken;

  // Setup Admin should be blocked because admin already exists
  const setupAdmin = await request('/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify({ email: 'newadmin@bazaarquetta.pk', password: setupAdminPassword, fullName: 'Hacker' })
  });
  const setupCode = setupAdmin.data?.error?.code || setupAdmin.data?.code;
  assert(setupAdmin.status === 403 && setupCode === 'ADMIN_ALREADY_EXISTS', 'setup-admin blocked when Super Admin exists');

  // Test 2: Customer Registration & Login (Phone or Email)
  console.log('\n[2] Testing Customer Registration & Dual-Identifier Login');
  const testCustomerEmail = `customer_${Date.now()}@example.pk`;
  const testCustomerPhone = `+92300${Math.floor(1000000 + Math.random() * 9000000)}`;
  const custReg = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: testCustomerEmail,
      phone: testCustomerPhone,
      password: testCustomerPassword,
      fullName: 'Bibi Gul',
      defaultZone: 'Satellite Town'
    })
  });
  assert(custReg.status === 201 && custReg.data.data?.accessToken, 'Customer registered successfully');
  const custToken = custReg.data?.data?.accessToken;

  // Login via Phone
  const phoneLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: testCustomerPhone, password: testCustomerPassword })
  });
  assert(phoneLogin.status === 200 && phoneLogin.data.data?.user?.email === testCustomerEmail, 'Customer login via phone number succeeds');
  const activeCustToken = phoneLogin.data?.data?.accessToken || custToken;

  // Test 3: Unauthorized Access Prevention (RBAC check)
  console.log('\n[3] Testing RBAC Route Protection');
  const custOnAdmin = await request('/admin/dashboard', {
    headers: { Authorization: `Bearer ${activeCustToken}` }
  });
  assert(custOnAdmin.status === 403, 'Customer token blocked from Admin Dashboard with 403');

  const custOnMerchant = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${activeCustToken}` }
  });
  assert(custOnMerchant.status === 403, 'Customer token blocked from Merchant Portal with 403');

  const adminOnDashboard = await request('/admin/dashboard', {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(adminOnDashboard.status === 200 && adminOnDashboard.data.data?.totalOrders !== undefined, 'Admin token granted access to Admin Dashboard');

  // Test 4: Merchant Application Workflow (PENDING -> Admin Approval -> Portal Access)
  console.log('\n[4] Testing Merchant Application & Approval Lifecycle');
  const testMerchEmail = `merchant_${Date.now()}@example.pk`;
  const merchReg = await request('/auth/register-merchant', {
    method: 'POST',
    body: JSON.stringify({
      email: testMerchEmail,
      phone: `+92333${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: testMerchantPassword,
      ownerName: 'Dawood Achakzai',
      shopName: 'Chaman Dry Fruit House',
      category: 'Other Permitted Products',
      zone: 'Liaquat Bazaar',
      address: 'Shop 44, Liaquat Bazaar, Quetta'
    })
  });
  assert(merchReg.status === 201 && merchReg.data.data?.user?.merchantAccount?.status === 'PENDING', 'Merchant application submitted with status PENDING');
  const merchToken = merchReg.data?.data?.accessToken;
  const merchantAccountId = merchReg.data?.data?.user?.merchantAccount?.id;

  // Attempt operational portal access while PENDING
  const merchBeforeApproval = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${merchToken}` }
  });
  const merchCode = merchBeforeApproval.data?.error?.code || merchBeforeApproval.data?.code;
  assert(merchBeforeApproval.status === 403 && merchCode === 'MERCHANT_PENDING', 'Pending merchant strictly blocked from operational portal');

  // Admin approves merchant
  const approveMerch = await request(`/admin/merchants/${merchantAccountId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'APPROVED', verified: false })
  });
  assert(approveMerch.status === 200 && approveMerch.data.data?.status === 'APPROVED', 'Admin approves merchant application');

  const merchUnverified = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${merchToken}` }
  });
  const merchantVerificationCode = merchUnverified.data?.error?.code || merchUnverified.data?.code;
  assert(merchUnverified.status === 403 && merchantVerificationCode === 'MERCHANT_UNVERIFIED', 'Approved but unverified merchant remains blocked');

  await request(`/admin/merchants/${merchantAccountId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'APPROVED', verified: true })
  });

  // Merchant accesses operational portal after approval
  const merchAfterApproval = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${merchToken}` }
  });
  assert(merchAfterApproval.status === 200 && merchAfterApproval.data.data?.shopName === 'Chaman Dry Fruit House', 'Approved merchant granted full access to operational shop management');

  // Test 5: Rider Application Workflow (PENDING -> Admin Approval -> Portal Access)
  console.log('\n[5] Testing Rider Application & Approval Lifecycle');
  const testRiderEmail = `rider_${Date.now()}@example.pk`;
  const riderReg = await request('/auth/register-rider', {
    method: 'POST',
    body: JSON.stringify({
      email: testRiderEmail,
      phone: `+92313${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: testRiderPassword,
      fullName: 'Hamidullah Khan',
      zone: 'Jinnah Road',
      vehicleType: 'Honda 125',
      plateNumber: 'QTA-9912'
    })
  });
  assert(riderReg.status === 201 && riderReg.data.data?.user?.riderAccount?.status === 'PENDING', 'Rider application submitted with status PENDING');
  const riderToken = riderReg.data?.data?.accessToken;
  const riderAccountId = riderReg.data?.data?.user?.riderAccount?.id;

  // Attempt operational deliveries while PENDING
  const riderBeforeApproval = await request('/rider-portal/my-deliveries', {
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  const riderCode = riderBeforeApproval.data?.error?.code || riderBeforeApproval.data?.code;
  assert(riderBeforeApproval.status === 403 && riderCode === 'RIDER_PENDING', 'Pending rider strictly blocked from delivery operations');

  // Admin approves rider
  const approveRider = await request(`/admin/riders/${riderAccountId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'APPROVED', verificationStatus: 'PENDING' })
  });
  assert(approveRider.status === 200 && approveRider.data.data?.status === 'APPROVED', 'Admin approves rider application');

  const riderUnverified = await request('/rider-portal/my-deliveries', {
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  const riderVerificationCode = riderUnverified.data?.error?.code || riderUnverified.data?.code;
  assert(riderUnverified.status === 403 && riderVerificationCode === 'RIDER_UNVERIFIED', 'Approved but unverified rider remains blocked');

  await request(`/admin/riders/${riderAccountId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'APPROVED', verificationStatus: 'VERIFIED' })
  });

  // Rider accesses deliveries after approval
  const riderAfterApproval = await request('/rider-portal/my-deliveries', {
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  assert(riderAfterApproval.status === 200 && Array.isArray(riderAfterApproval.data.data), 'Approved rider granted access to delivery runs');

  // Test 6: Multi-Role Assignment Support
  console.log('\n[6] Testing Multiple Roles per User');
  const customerUserId = custReg.data?.data?.user?.id;
  const grantMerchantRole = await request(`/admin/users/${customerUserId}/roles`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ role: 'MERCHANT' })
  });
  assert(grantMerchantRole.status === 200, 'Admin successfully granted second role (MERCHANT) to Customer user');

  // Test 7: User Suspension & Immediate Revocation
  console.log('\n[7] Testing Account Suspension & Session Termination');
  const suspendCust = await request(`/admin/users/${customerUserId}/suspend`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ isSuspended: true, suspensionReason: 'Suspicious policy violation.' })
  });
  assert(suspendCust.status === 200 && suspendCust.data.data?.isSuspended === true, 'Admin successfully suspended user account');

  // Existing session token immediately blocked
  const suspendedCall = await request('/cart', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(suspendedCall.status === 401 || suspendedCall.status === 403, 'Suspended user token is immediately revoked/blocked');

  // Login attempt while suspended
  const suspendedLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: testCustomerEmail, password: testCustomerPassword })
  });
  const suspCode = suspendedLogin.data?.error?.code || suspendedLogin.data?.code;
  assert(suspendedLogin.status === 403 && suspCode === 'ACCOUNT_SUSPENDED', 'Login attempt while suspended is blocked with 403 ACCOUNT_SUSPENDED');

  // Test 8: Password Reset Flow
  console.log('\n[8] Testing Forgot Password & Reset Password Workflow');
  const forgot = await request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ identifier: testMerchEmail })
  });
  assert(forgot.status === 200 && forgot.data.resetToken, 'Forgot password generated secure reset token');
  const resetToken = forgot.data.resetToken;

  const reset = await request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token: resetToken, newPassword: resetPassword })
  });
  assert(reset.status === 200, 'Password reset with token succeeded');

  const oldPassLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: testMerchEmail, password: testMerchantPassword })
  });
  assert(oldPassLogin.status === 401, 'Old password rejected with 401');

  const newPassLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: testMerchEmail, password: resetPassword })
  });
  assert(newPassLogin.status === 200, 'New password accepted successfully');

  // Test 9: Logout & Session Revocation
  console.log('\n[9] Testing Logout & Session Expiration');
  const activeMerchToken = newPassLogin.data.data.accessToken;
  const logoutRes = await request('/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${activeMerchToken}` }
  });
  assert(logoutRes.status === 200, 'Logout succeeded and returned 200');

  const afterLogoutCall = await request('/merchant-portal/my-shop', {
    headers: { Authorization: `Bearer ${activeMerchToken}` }
  });
  const logoutCheckCode = afterLogoutCall.data?.error?.code || afterLogoutCall.data?.code;
  assert(
    afterLogoutCall.status === 401 && (logoutCheckCode === 'SESSION_EXPIRED' || logoutCheckCode === 'SESSION_INVALIDATED'),
    `Revoked token blocked with 401 (${logoutCheckCode}) on subsequent request`
  );

  console.log('\n=============================================================');
  console.log(`TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('=============================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch((e) => {
  console.error('Fatal test error:', e);
  process.exit(1);
});
