/**
 * End-to-End Verification: Rider Application -> MySQL -> Admin Dashboard -> Approval/Rejection
 */
const { PrismaClient } = require('@prisma/client');
const { createTestPassword, getSeedPassword } = require('./test-support/passwords.cjs');
const prisma = new PrismaClient();

const API_BASE = 'http://localhost:4000/api/v1';

async function request(method, path, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json };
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

async function run() {
  const adminPassword = getSeedPassword();
  const riderPassword = createTestPassword();
  console.log('\n======================================================');
  console.log(' QuettaBazaar Rider Application -> Admin Flow Tests');
  console.log('======================================================\n');

  // 1. Health Check
  const healthRes = await fetch('http://localhost:4000/api/v1/health');
  assert(healthRes.status === 200, 'TEST 1: Backend API health is 200 OK');

  // 2. Register a brand-new rider
  const ts = Date.now();
  const riderEmail = `new.rider.${ts}@quettabazaar.pk`;
  const riderPhone = `0331${ts.toString().slice(-7)}`;
  const regRes = await request('POST', '/auth/register-rider', {
    email: riderEmail,
    phone: riderPhone,
    password: riderPassword,
    fullName: `Tariq New Rider ${ts.toString().slice(-4)}`,
    zone: 'Satellite Town',
    vehicleType: 'Honda CG 125',
    plateNumber: `QTA-${ts.toString().slice(-4)}`,
    cnicMasked: '54400-1234567-1'
  });

  const riderUser = regRes.body?.data?.user;
  const riderToken = regRes.body?.data?.accessToken;
  const riderId = riderUser?.riderAccount?.id;
  assert(
    regRes.status === 201 &&
      !!riderToken &&
      !!riderId &&
      riderUser?.riderAccount?.status === 'PENDING' &&
      riderUser?.riderAccount?.verificationStatus === 'PENDING',
    `TEST 2: New rider registered with PENDING status (${riderEmail}, id=${riderId})`
  );

  // 3. Verify record exists in MySQL via Prisma
  const dbRider = await prisma.riderAccount.findUnique({
    where: { id: riderId },
    include: { user: true }
  });
  assert(
    !!dbRider &&
      dbRider.status === 'PENDING' &&
      dbRider.verificationStatus === 'PENDING' &&
      dbRider.user?.email === riderEmail,
    'TEST 3: New rider record verified directly in MySQL rider_accounts table'
  );

  // 4. Verify PENDING rider cannot access delivery operations
  const pendingOnlineAttempt = await request(
    'PUT',
    '/rider-portal/toggle-online',
    { isOnline: true },
    riderToken
  );
  assert(
    pendingOnlineAttempt.status === 403,
    `TEST 4: Pending rider blocked from going online (HTTP ${pendingOnlineAttempt.status})`
  );

  // 5. Log in as Admin
  const adminLogin = await request('POST', '/auth/login', {
    identifier: 'admin@bazaarquetta.pk',
    password: adminPassword
  });
  const adminToken = adminLogin.body?.data?.accessToken;
  assert(adminLogin.status === 200 && !!adminToken, 'TEST 5: Admin authenticated successfully');

  // 6. Verify GET /admin/riders?limit=100 returns new rider at the TOP
  const allRidersRes = await request('GET', '/admin/riders?limit=100', null, adminToken);
  const allList = allRidersRes.body?.data || [];
  const foundInAll = allList.find((r) => r.id === riderId);
  assert(
    allRidersRes.status === 200 && !!foundInAll && allList[0]?.id === riderId,
    `TEST 6: GET /admin/riders returns newly submitted rider first (total=${allList.length})`
  );

  // 7. Verify GET /admin/riders?status=PENDING&limit=100 returns new rider AND existing pending riders
  const pendingRidersRes = await request('GET', '/admin/riders?status=PENDING&limit=100', null, adminToken);
  const pendingList = pendingRidersRes.body?.data || [];
  const foundInPending = pendingList.find((r) => r.id === riderId);
  assert(
    pendingRidersRes.status === 200 && !!foundInPending && pendingList.length >= 2,
    `TEST 7: GET /admin/riders?status=PENDING returns new + existing pending riders (count=${pendingList.length})`
  );

  // 8. The legacy status route must reject activation without strict verification
  const directApprovalRes = await request(
    'PUT',
    `/admin/riders/${riderId}/status`,
    { status: 'APPROVED' },
    adminToken
  );
  assert(
    directApprovalRes.status === 409 &&
      directApprovalRes.body?.error?.code === 'RIDER_STRICT_VERIFICATION_REQUIRED',
    'TEST 8: Direct rider approval is rejected unless strict verification is complete'
  );

  // 9. Pending rider remains restricted after the rejected direct approval attempt
  const meRes = await request('GET', '/auth/me', null, riderToken);
  const onlineRes = await request('PUT', '/rider-portal/toggle-online', { isOnline: true }, riderToken);
  assert(
    meRes.status === 200 &&
      meRes.body?.data?.riderAccount?.status === 'PENDING' &&
      meRes.body?.data?.riderAccount?.verificationStatus === 'PENDING' &&
      onlineRes.status === 403,
    'TEST 9: Rider remains PENDING and blocked from delivery after direct approval is rejected'
  );

  // 10. Test Reject workflow on a second new rider
  const ts2 = Date.now() + 1;
  const rejectRiderEmail = `reject.rider.${ts2}@quettabazaar.pk`;
  const reg2 = await request('POST', '/auth/register-rider', {
    email: rejectRiderEmail,
    phone: `0332${ts2.toString().slice(-7)}`,
    password: createTestPassword(),
    fullName: 'Reject Test Rider',
    zone: 'Cantt',
    vehicleType: 'Honda CD 70'
  });
  const rejectRiderId = reg2.body?.data?.user?.riderAccount?.id;
  const rejectRiderToken = reg2.body?.data?.accessToken;

  const rejectRes = await request(
    'PUT',
    `/admin/riders/${rejectRiderId}/status`,
    { status: 'REJECTED', reason: 'Test application rejected for verification workflow check.' },
    adminToken
  );
  const rejectedOnlineAttempt = await request(
    'PUT',
    '/rider-portal/toggle-online',
    { isOnline: true },
    rejectRiderToken
  );
  assert(
    rejectRes.status === 200 &&
      rejectRes.body?.data?.status === 'REJECTED' &&
      rejectRes.body?.data?.verificationStatus === 'REJECTED' &&
      rejectedOnlineAttempt.status === 403,
    'TEST 10: Admin rejection sets REJECTED and blocks delivery access (HTTP 403)'
  );

  await prisma.$disconnect();

  console.log('\n======================================================');
  console.log(` RESULTS: ${passed} passed, ${failed} failed`);
  console.log('======================================================\n');
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Test runner error:', err);
  process.exit(1);
});
