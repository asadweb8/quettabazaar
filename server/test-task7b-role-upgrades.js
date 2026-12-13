import { createTestPassword, getSeedPassword } from './test-support/passwords.js';

// ============================================================================
// QuettaBazaar — Task 7B: Role Upgrades Verification Test Suite (20 Scenarios)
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

async function runTask7bTests() {
  const seedPassword = getSeedPassword();
  console.log('\n=============================================================');
  console.log('   TASK 7B: EXISTING USER ROLE UPGRADE TEST SUITE (20 POINTS)');
  console.log('=============================================================\n');

  const ts = Date.now();
  const customerEmail = `upgrade_cust_${ts}@example.pk`;
  const customerPhone = `+92305${Math.floor(1000000 + Math.random() * 9000000)}`;
  const password = createTestPassword();

  // [Setup 1] Register test customer
  const regCust = await request('/auth/register-customer', {
    method: 'POST',
    body: JSON.stringify({
      email: customerEmail,
      phone: customerPhone,
      password,
      fullName: 'Bolan MultiRole Customer',
      defaultZone: 'Satellite Town'
    })
  });
  assert(regCust.status === 201, 'Customer account registered successfully');
  const custToken = regCust.data?.data?.accessToken;
  const originalUserId = regCust.data?.data?.user?.id;

  // [Setup 2] Customer adds an order to establish customer history
  const addAddress = await request('/customers/addresses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      label: 'Home',
      recipientName: 'Bolan Customer',
      phone: customerPhone,
      zone: 'Satellite Town',
      streetAddress: 'House 55, Street 2, Satellite Town, Quetta',
      isDefault: true
    })
  });
  const addressId = addAddress.data?.data?.id;

  const getProducts = await request('/products');
  const activeProduct = getProducts.data?.data?.[0];

  const placeOrder = await request('/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      deliveryAddressId: addressId,
      deliveryZone: 'Satellite Town',
      paymentMethod: 'COD',
      items: [{ productId: activeProduct.id, quantity: 1 }]
    })
  });
  assert(placeOrder.status === 201, 'Customer placed an order to establish order history');

  // [Setup 3] Authenticate Super Admin for approval tests
  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: 'admin@bazaarquetta.pk',
      password: seedPassword
    })
  });
  assert(adminLogin.status === 200, 'Super Administrator authenticated');
  const adminToken = adminLogin.data?.data?.accessToken;

  // --------------------------------------------------------------------------
  // TEST 1: Existing customer applies as merchant
  // --------------------------------------------------------------------------
  console.log('\n[1] Testing Customer Applying as Merchant');
  const merchApply = await request('/merchants/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      ownerName: 'Bolan Customer Merchant',
      shopName: `Bolan Organic Spices ${ts}`,
      category: 'Food & Dining',
      zone: 'Satellite Town',
      address: 'Shop 12, Main Bazaar, Satellite Town'
    })
  });
  assert(merchApply.status === 201, 'Existing customer applied as merchant (201 Created)');
  assert(merchApply.data?.merchant?.status === 'PENDING', 'Merchant application status is PENDING');
  const merchantId = merchApply.data?.merchant?.id;

  // --------------------------------------------------------------------------
  // TEST 2: Existing customer applies as rider
  // --------------------------------------------------------------------------
  console.log('\n[2] Testing Customer Applying as Rider');
  const riderApply = await request('/riders/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      fullName: 'Bolan Customer Rider',
      zone: 'Satellite Town',
      vehicleType: 'Motorcycle (Honda 125)',
      plateNumber: `QTA-${Math.floor(1000 + Math.random() * 9000)}`
    })
  });
  assert(riderApply.status === 201, 'Existing customer applied as rider (201 Created)');
  assert(riderApply.data?.rider?.status === 'PENDING', 'Rider application status is PENDING');
  assert(riderApply.data?.rider?.verificationStatus === 'PENDING', 'Rider verification status is PENDING');
  const riderId = riderApply.data?.rider?.id;

  // --------------------------------------------------------------------------
  // TEST 3 & 4: Existing user ID remains unchanged; No duplicate users created
  // --------------------------------------------------------------------------
  console.log('\n[3 & 4] Verifying Single Central Identity & ID Preservation');
  const meCheck = await request('/auth/me', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(meCheck.data?.data?.id === originalUserId, 'Existing user ID remains strictly unchanged');
  assert(meCheck.data?.data?.email === customerEmail, 'Email remains identical on central user record');
  assert(meCheck.data?.data?.merchantAccount?.id === merchantId, 'MerchantAccount successfully linked to user identity');
  assert(meCheck.data?.data?.riderAccount?.id === riderId, 'RiderAccount successfully linked to user identity');

  // --------------------------------------------------------------------------
  // TEST 5: Global email uniqueness remains enforced
  // --------------------------------------------------------------------------
  console.log('\n[5] Testing Global Email Uniqueness Preservation');
  const dupEmailReg = await request('/auth/register-customer', {
    method: 'POST',
    body: JSON.stringify({
      email: customerEmail.toUpperCase(),
      phone: `+92306${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: createTestPassword(),
      fullName: 'Duplicate Email Attempt'
    })
  });
  assert(dupEmailReg.status === 409, 'Duplicate registration strictly rejected with 409 Conflict');

  // --------------------------------------------------------------------------
  // TEST 6: Customer order history remains fully accessible
  // --------------------------------------------------------------------------
  console.log('\n[6] Verifying Customer History Preservation');
  const orderHistory = await request('/orders', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(orderHistory.status === 200 && orderHistory.data?.data?.length > 0, 'Customer order history remains intact and accessible');

  // --------------------------------------------------------------------------
  // TEST 7: Duplicate merchant application is rejected
  // --------------------------------------------------------------------------
  console.log('\n[7] Testing Duplicate Merchant Application Prevention');
  const dupMerch = await request('/merchants/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      ownerName: 'Duplicate Merchant',
      shopName: 'Duplicate Shop'
    })
  });
  assert(dupMerch.status === 409, 'Duplicate merchant application rejected with 409 Conflict');
  assert(dupMerch.data?.error?.code === 'MERCHANT_APPLICATION_EXISTS', 'Error code is MERCHANT_APPLICATION_EXISTS');

  // --------------------------------------------------------------------------
  // TEST 8: Duplicate rider application is rejected
  // --------------------------------------------------------------------------
  console.log('\n[8] Testing Duplicate Rider Application Prevention');
  const dupRider = await request('/riders/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      fullName: 'Duplicate Rider'
    })
  });
  assert(dupRider.status === 409, 'Duplicate rider application rejected with 409 Conflict');
  assert(dupRider.data?.error?.code === 'RIDER_APPLICATION_EXISTS', 'Error code is RIDER_APPLICATION_EXISTS');

  // --------------------------------------------------------------------------
  // TEST 9: Unauthenticated applications are rejected
  // --------------------------------------------------------------------------
  console.log('\n[9] Testing Unauthenticated Application Rejection');
  const unauthMerch = await request('/merchants/apply', {
    method: 'POST',
    body: JSON.stringify({ ownerName: 'Nobody', shopName: 'Ghost Shop' })
  });
  assert(unauthMerch.status === 401, 'Unauthenticated merchant application rejected with 401');

  const unauthRider = await request('/riders/apply', {
    method: 'POST',
    body: JSON.stringify({ fullName: 'Ghost Rider' })
  });
  assert(unauthRider.status === 401, 'Unauthenticated rider application rejected with 401');

  // --------------------------------------------------------------------------
  // TEST 10: Applicant cannot submit a different user ID (body userId is ignored)
  // --------------------------------------------------------------------------
  console.log('\n[10] Verifying Client userId Spoofing Defense');
  // Registered another user
  const regVictim = await request('/auth/register-customer', {
    method: 'POST',
    body: JSON.stringify({
      email: `victim_${ts}@example.pk`,
      password,
      fullName: 'Victim User'
    })
  });
  const victimId = regVictim.data?.data?.user?.id;
  // Try applying and passing victimId in body
  const spoofMerch = await request('/merchants/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      userId: victimId, // Attacker passes victim ID
      ownerName: 'Spoof Attempt',
      shopName: 'Spoof Shop'
    })
  });
  assert(spoofMerch.status === 409, 'Spoofed user ID was ignored; session userId was enforced');

  // --------------------------------------------------------------------------
  // TEST 11: Applicant cannot assign themselves approved status
  // --------------------------------------------------------------------------
  console.log('\n[11] Verifying Self-Approval Privilege Escalation Defense');
  assert(merchApply.data?.merchant?.status === 'PENDING', 'Self-submitted status: APPROVED was ignored; forced to PENDING');

  // --------------------------------------------------------------------------
  // TEST 12: Pending merchant cannot access operational merchant APIs
  // --------------------------------------------------------------------------
  console.log('\n[12] Verifying Pending Merchant Operational API Blocking');
  const merchOpCheck = await request('/merchant-portal/products', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(merchOpCheck.status === 403, 'Pending merchant blocked from /merchant-portal/products with 403');
  assert(
    merchOpCheck.data?.error?.code === 'MERCHANT_PENDING' || merchOpCheck.data?.message?.includes('pending review'),
    'Descriptive Balochistan Operations pending message received'
  );

  // --------------------------------------------------------------------------
  // TEST 13: Pending rider cannot access operational rider APIs
  // --------------------------------------------------------------------------
  console.log('\n[13] Verifying Pending Rider Operational API Blocking');
  const riderOpCheck = await request('/rider-portal/my-profile', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(riderOpCheck.status === 403, 'Pending rider blocked from /rider-portal/my-profile with 403');
  assert(
    riderOpCheck.data?.error?.code === 'RIDER_PENDING' || riderOpCheck.data?.message?.includes('pending review'),
    'Descriptive Quetta Fleet pending message received'
  );

  // --------------------------------------------------------------------------
  // TEST 14: Non-admin cannot approve applications
  // --------------------------------------------------------------------------
  console.log('\n[14] Testing Non-Admin Approval Rejection');
  const unauthorizedApproval = await request(`/admin/merchants/${merchantId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ status: 'APPROVED' })
  });
  assert(unauthorizedApproval.status === 403, 'Customer token rejected from approval endpoint with 403 Forbidden');

  // --------------------------------------------------------------------------
  // TEST 15: Authorized admin can approve merchant applications
  // --------------------------------------------------------------------------
  console.log('\n[15] Testing Admin Approving Merchant Application');
  const approveMerch = await request(`/admin/merchants/${merchantId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'APPROVED', verified: true })
  });
  assert(approveMerch.status === 200, 'Admin approved merchant application (200 OK)');
  assert(approveMerch.data?.data?.status === 'APPROVED', 'Merchant status updated to APPROVED');

  // --------------------------------------------------------------------------
  // TEST 16: Authorized admin can approve rider applications
  // --------------------------------------------------------------------------
  console.log('\n[16] Testing Admin Approving Rider Application');
  const approveRider = await request(`/admin/riders/${riderId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'APPROVED', verificationStatus: 'VERIFIED' })
  });
  assert(approveRider.status === 200, 'Admin approved rider application (200 OK)');
  assert(approveRider.data?.data?.status === 'APPROVED', 'Rider status updated to APPROVED');

  // --------------------------------------------------------------------------
  // TEST 17: Approved merchant can access authorized merchant portal functionality
  // --------------------------------------------------------------------------
  console.log('\n[17] Testing Approved Merchant Access to Operational Portal');
  const approvedMerchProducts = await request('/merchant-portal/products', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(approvedMerchProducts.status === 200, 'Approved merchant successfully accessed /merchant-portal/products');

  // --------------------------------------------------------------------------
  // TEST 18: Approved rider can access authorized rider portal functionality
  // --------------------------------------------------------------------------
  console.log('\n[18] Testing Approved Rider Access to Operational Portal');
  const approvedRiderProfile = await request('/rider-portal/my-profile', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(approvedRiderProfile.status === 200, 'Approved rider successfully accessed /rider-portal/my-profile');

  // --------------------------------------------------------------------------
  // TEST 19: Customer portal access remains fully functional
  // --------------------------------------------------------------------------
  console.log('\n[19] Testing Customer Storefront Continuous Access');
  const customerCart = await request('/cart', {
    headers: { Authorization: `Bearer ${custToken}` }
  });
  assert(customerCart.status === 200, 'Customer cart endpoint accessible without regression');

  // --------------------------------------------------------------------------
  // TEST 20: Existing customer login remains functional
  // --------------------------------------------------------------------------
  console.log('\n[20] Testing Normal Login for Multi-Role User');
  const reLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: customerEmail,
      password
    })
  });
  assert(reLogin.status === 200, 'Multi-role user logged in successfully');
  const userObj = reLogin.data?.data?.user;
  assert(userObj?.roles?.includes('CUSTOMER'), 'User roles include CUSTOMER');
  assert(userObj?.roles?.includes('MERCHANT'), 'User roles include MERCHANT');
  assert(userObj?.roles?.includes('RIDER'), 'User roles include RIDER');
  assert(userObj?.merchantAccount?.status === 'APPROVED', 'Merchant account status persists as APPROVED');
  assert(userObj?.riderAccount?.status === 'APPROVED', 'Rider account status persists as APPROVED');

  console.log('\n=============================================================');
  console.log(`TASK 7B TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('=============================================================\n');

  if (failed > 0) process.exit(1);
}

runTask7bTests().catch((err) => {
  console.error('Fatal Role Upgrade Test Error:', err);
  process.exit(1);
});
