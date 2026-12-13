const http = require('http');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { getE2eTestPassword } = require('./test-support/passwords.cjs');

const prisma = new PrismaClient();
const TEST_PASSWORD = getE2eTestPassword();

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

async function ensureRiderUser({ email, phone, fullName, status, verificationStatus, zone, isSuspended = false }) {
  let user = await prisma.user.findUnique({ where: { email }, include: { riderAccount: true } });
  const hash = await bcrypt.hash(TEST_PASSWORD, 10);
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        phone,
        passwordHash: hash,
        role: 'RIDER',
        isActive: true,
        isSuspended,
        roles: { create: { role: 'RIDER' } },
        riderAccount: {
          create: {
            fullName,
            status,
            verificationStatus,
            zone,
            vehicleType: 'Motorcycle',
            plateNumber: `QTA-${Math.floor(1000 + Math.random() * 8999)}`,
            isOnline: true,
            cnicMasked: '54400-****123-1'
          }
        }
      },
      include: { riderAccount: true }
    });
  } else {
    await prisma.user.update({ where: { id: user.id }, data: { isActive: true, isSuspended, isDeleted: false } });
    await prisma.riderAccount.update({
      where: { userId: user.id },
      data: { status, verificationStatus, zone, isOnline: true }
    });
    user = await prisma.user.findUnique({ where: { email }, include: { riderAccount: true } });
  }
  return user;
}

async function main() {
  console.log('🧪 Running FCFS Rider Assignment E2E Verification (16 Scenarios)...\n');

  // Login Buyer, Merchant, Admin, Rider 1
  const buyerLogin = await request('POST', '/auth/login', { email: 'e2e.buyer@quettabazaar.pk', password: TEST_PASSWORD });
  const merchantLogin = await request('POST', '/auth/login', { email: 'e2e.merchant@quettabazaar.pk', password: TEST_PASSWORD });
  const adminLogin = await request('POST', '/auth/login', { email: 'admin@bazaarquetta.pk', password: TEST_PASSWORD });
  const rider1Login = await request('POST', '/auth/login', { email: 'e2e.rider@quettabazaar.pk', password: TEST_PASSWORD });

  const buyerToken = buyerLogin.body.data.accessToken;
  const merchantToken = merchantLogin.body.data.accessToken;
  const adminToken = adminLogin.body.data.accessToken;
  const rider1Token = rider1Login.body.data.accessToken;
  const rider1Id = rider1Login.body.data.user.riderAccount.id;

  // Ensure Rider 1 has no stale active assignments and is online
  await prisma.riderAssignment.updateMany({
    where: { riderId: rider1Id, status: { in: ['ASSIGNED', 'ACCEPTED', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_BUYER'] } },
    data: { status: 'DELIVERED' }
  });
  await request('PUT', '/rider-portal/toggle-online', { isOnline: true }, rider1Token);

  // Create/ensure Rider 2 (approved, different zone), Pending Rider, Suspended Rider
  const r2User = await ensureRiderUser({
    email: 'e2e.rider2@quettabazaar.pk',
    phone: '+923007771122',
    fullName: 'E2E Rider Two',
    status: 'APPROVED',
    verificationStatus: 'VERIFIED',
    zone: 'Sariab Road'
  });
  await prisma.riderAssignment.updateMany({
    where: { riderId: r2User.riderAccount.id, status: { in: ['ASSIGNED', 'ACCEPTED', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_BUYER'] } },
    data: { status: 'DELIVERED' }
  });
  const rider2Login = await request('POST', '/auth/login', { email: 'e2e.rider2@quettabazaar.pk', password: TEST_PASSWORD });
  const rider2Token = rider2Login.body.data.accessToken;

  await ensureRiderUser({
    email: 'e2e.rider.pending@quettabazaar.pk',
    phone: '+923007771133',
    fullName: 'Pending Rider',
    status: 'PENDING',
    verificationStatus: 'PENDING',
    zone: 'Cantt'
  });
  const pendingLogin = await request('POST', '/auth/login', { email: 'e2e.rider.pending@quettabazaar.pk', password: TEST_PASSWORD });
  const pendingToken = pendingLogin.body.data.accessToken;

  await ensureRiderUser({
    email: 'e2e.rider.suspended@quettabazaar.pk',
    phone: '+923007771144',
    fullName: 'Suspended Rider',
    status: 'SUSPENDED',
    verificationStatus: 'VERIFIED',
    zone: 'Cantt',
    isSuspended: true
  });
  const suspLogin = await request('POST', '/auth/login', { email: 'e2e.rider.suspended@quettabazaar.pk', password: TEST_PASSWORD });

  // Create a test product and place an order
  const cat = await prisma.productCategory.findFirst();
  const prodRes = await request(
    'POST',
    '/merchant-portal/products',
    {
      name: `FCFS Test Product ${Date.now()}`,
      categoryId: cat.id,
      pricePkr: 300,
      stockQty: 20,
      inStock: true,
      isActive: true
    },
    merchantToken
  );
  const prodId = prodRes.body.data.id;
  await request('PUT', `/admin/products/${prodId}/moderation`, { approvalStatus: 'APPROVED' }, adminToken);

  const orderRes = await request(
    'POST',
    '/orders',
    {
      items: [{ productId: prodId, quantity: 1 }],
      deliveryAddress: 'Secret House 99, Model Town Quetta',
      deliveryZone: 'Model Town',
      paymentMethod: 'COD'
    },
    buyerToken
  );
  const orderId = orderRes.body.data.id;
  const fulfilmentId = orderRes.body.data.fulfilmentOrders[0].id;

  // Merchant moves order to CONFIRMED -> READY_FOR_PICKUP
  await request('PUT', `/merchant-portal/fulfilments/${fulfilmentId}/status`, { status: 'CONFIRMED' }, merchantToken);
  await request('PUT', `/merchant-portal/fulfilments/${fulfilmentId}/status`, { status: 'READY_FOR_PICKUP' }, merchantToken);

  // SCENARIO 1 & 5: Approved online riders across Quetta see the request & privacy is preserved
  const avail1 = await request('GET', '/rider-portal/available-deliveries', null, rider1Token);
  const found1 = avail1.body?.data?.deliveries?.find((d) => d.fulfilmentOrderId === fulfilmentId);
  assert(
    avail1.status === 200 && Boolean(found1) && !found1.deliveryAddressText && !found1.buyerPhone,
    'Scenario 1 & 5: Approved online rider sees available request without private buyer details'
  );

  // SCENARIO 2: Offline rider cannot accept
  await request('PUT', '/rider-portal/toggle-online', { isOnline: false }, rider1Token);
  const offlineAccept = await request('POST', `/rider-portal/available-deliveries/${fulfilmentId}/accept`, {}, rider1Token);
  assert(offlineAccept.status === 403, 'Scenario 2: Offline rider blocked from accepting (403)');
  await request('PUT', '/rider-portal/toggle-online', { isOnline: true }, rider1Token);

  // SCENARIO 3: Pending rider cannot accept
  const pendingAccept = await request('POST', `/rider-portal/available-deliveries/${fulfilmentId}/accept`, {}, pendingToken);
  assert(pendingAccept.status === 403, 'Scenario 3: Pending rider blocked from accepting (403)');

  // SCENARIO 4: Suspended rider cannot login or accept
  assert(suspLogin.status === 403 || suspLogin.status === 401, 'Scenario 4: Suspended rider blocked from login/accept');

  // SCENARIO 6, 7, 8: Concurrent acceptance race between Rider 1 and Rider 2 (different zone)
  const [race1, race2] = await Promise.all([
    request('POST', `/rider-portal/available-deliveries/${fulfilmentId}/accept`, {}, rider1Token),
    request('POST', `/rider-portal/available-deliveries/${fulfilmentId}/accept`, {}, rider2Token)
  ]);
  const statuses = [race1.status, race2.status].sort();
  assert(
    statuses[0] === 200 && statuses[1] === 409,
    `Scenario 6, 7 & 8: Simultaneous accept race -> 1 winner (200), 1 rejected (409) [got ${statuses.join(', ')}]`
  );

  const winnerToken = race1.status === 200 ? rider1Token : rider2Token;
  const loserToken = race1.status === 200 ? rider2Token : rider1Token;
  const winnerAssignmentId = (race1.status === 200 ? race1 : race2).body.data.id;

  // SCENARIO 11: Assigned rider sees order in My Active Delivery
  const myDelivs = await request('GET', '/rider-portal/my-deliveries', null, winnerToken);
  assert(
    myDelivs.status === 200 && myDelivs.body.data.some((d) => d.id === winnerAssignmentId),
    'Scenario 11: Assigned rider sees order in My Active Delivery'
  );

  // SCENARIO 12: Other riders no longer see the assigned request
  const availLoser = await request('GET', '/rider-portal/available-deliveries', null, loserToken);
  assert(
    availLoser.status === 200 && !availLoser.body.data.deliveries.some((d) => d.fulfilmentOrderId === fulfilmentId),
    'Scenario 12: Other riders no longer see the assigned request'
  );

  // SCENARIO 13: Merchant sees riderAssignment
  const mFulfilments = await request('GET', '/merchant-portal/my-fulfilments', null, merchantToken);
  const mf = mFulfilments.body.data.find((f) => f.id === fulfilmentId);
  assert(Boolean(mf?.riderAssignment), 'Scenario 13: Merchant receives assignment status');

  // SCENARIO 14: Admin can inspect assignment history
  const adminMon = await request('GET', '/admin/deliveries/overview', null, adminToken);
  assert(
    adminMon.status === 200 && adminMon.body.data.recentAssignmentHistory.some((h) => h.fulfilmentOrderId === fulfilmentId),
    'Scenario 14: Admin can inspect assignment history'
  );

  // SCENARIO 16: Rider cancels before pickup -> returns to pool -> other rider accepts
  const cancelRes = await request('POST', `/rider-portal/deliveries/${winnerAssignmentId}/cancel`, { reason: 'Flat tire' }, winnerToken);
  assert(cancelRes.status === 200 && cancelRes.body.data.returnedToPool === true, 'Scenario 16a: Rider cancelled pre-pickup assignment');

  const availAfterCancel = await request('GET', '/rider-portal/available-deliveries', null, loserToken);
  assert(
    availAfterCancel.body.data.deliveries.some((d) => d.fulfilmentOrderId === fulfilmentId),
    'Scenario 16b: Cancelled assignment returned to Available Deliveries pool'
  );

  const reAccept = await request('POST', `/rider-portal/available-deliveries/${fulfilmentId}/accept`, {}, loserToken);
  assert(reAccept.status === 200, 'Scenario 16c: Another eligible rider (from another zone) accepted returned order');
  const activeAssignmentId = reAccept.body.data.id;

  // SCENARIO 15: Existing two-stage OTP workflows still work end-to-end
  await request('PUT', `/rider-portal/deliveries/${activeAssignmentId}/progress`, { status: 'ARRIVED_AT_PICKUP' }, loserToken);
  const pickupOtpRes = await request('GET', `/otp/pickup/${fulfilmentId}`, null, loserToken);
  const pickupOtp = pickupOtpRes.body?.data?.otp;
  assert(Boolean(pickupOtp), 'Scenario 15a: Stage 1 Pickup OTP generated & visible to assigned rider');

  const verifyPickup = await request(
    'POST',
    `/otp/pickup/${fulfilmentId}/verify`,
    { otp: pickupOtp, cnicChecked: true },
    merchantToken
  );
  assert(verifyPickup.status === 200, 'Scenario 15b: Merchant verified Pickup OTP + CNIC -> PICKED_UP');

  // Verify cannot cancel after PICKED_UP
  const postPickupCancel = await request('POST', `/rider-portal/deliveries/${activeAssignmentId}/cancel`, {}, loserToken);
  assert(postPickupCancel.status === 400, 'Scenario 16d: Cannot cancel assignment after parcel is PICKED_UP');

  await request('PUT', `/rider-portal/deliveries/${activeAssignmentId}/progress`, { status: 'IN_TRANSIT' }, loserToken);
  const delivOtpRes = await request('GET', `/otp/delivery/${orderId}`, null, buyerToken);
  const delivOtp = delivOtpRes.body?.data?.fulfilments?.[0]?.otp;
  assert(Boolean(delivOtp), 'Scenario 15c: Stage 2 Delivery OTP generated & visible to buyer');

  const verifyDeliv = await request('POST', `/otp/delivery/${fulfilmentId}/verify`, { otp: delivOtp }, loserToken);
  assert(verifyDeliv.status === 200, 'Scenario 15d: Rider verified Delivery OTP -> DELIVERED');

  // SCENARIO 10: Completed order cannot be accepted
  const acceptCompleted = await request('POST', `/rider-portal/available-deliveries/${fulfilmentId}/accept`, {}, winnerToken);
  assert(acceptCompleted.status === 400, 'Scenario 10: Completed order cannot be accepted (400)');

  // SCENARIO 9: Cancelled order cannot be accepted
  const order2Res = await request(
    'POST',
    '/orders',
    {
      items: [{ productId: prodId, quantity: 1 }],
      deliveryAddress: 'Cancel Test House',
      deliveryZone: 'Cantt',
      paymentMethod: 'COD'
    },
    buyerToken
  );
  const order2Id = order2Res.body.data.id;
  const f2Id = order2Res.body.data.fulfilmentOrders[0].id;
  await request('POST', `/orders/${order2Id}/cancel`, { reason: 'Customer changed mind' }, buyerToken);
  const acceptCancelled = await request('POST', `/rider-portal/available-deliveries/${f2Id}/accept`, {}, winnerToken);
  assert(acceptCancelled.status === 400, 'Scenario 9: Cancelled order cannot be accepted (400)');

  console.log(`\n📊 Results: ${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
