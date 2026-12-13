/**
 * QuettaBazaar — Two-Stage OTP + Review System E2E Test Suite
 * Run: node test-otp-system.cjs
 */

'use strict';

const { execSync } = require('child_process');
const { getE2eTestPassword, getSeedPassword } = require('./test-support/passwords.cjs');

const BASE = 'http://localhost:4000/api/v1';

let passed = 0;
let failed = 0;
const results = [];

async function req(method, path, body, token) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (token) opts.headers['Authorization'] = `Bearer ${token}`;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, data: json };
}

function assert(label, condition, detail = '') {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    results.push({ label, pass: true });
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}${detail ? ' — ' + detail : ''}`);
    results.push({ label, pass: false, detail });
    failed++;
  }
}

function containsOtpField(value) {
  if (Array.isArray(value)) return value.some(containsOtpField);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) =>
    ['otp', 'otpHash', 'otpCipher'].includes(key) || containsOtpField(child)
  );
}

function section(title) {
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`  ${title}`);
  console.log('─'.repeat(60));
}

function runSql(sql) {
  return execSync(
    `"C:\\laragon\\bin\\mysql\\mysql-8.0.30-winx64\\bin\\mysql.exe" -u root web-food -N -B -e "${sql}"`,
    { encoding: 'utf8' }
  ).trim();
}

async function main() {
  const testPassword = getE2eTestPassword();
  const seedPassword = getSeedPassword();
  console.log('QuettaBazaar — OTP + Review E2E Test Suite');
  console.log(`API: ${BASE}`);
  console.log(`Time: ${new Date().toISOString()}`);

  // ── 0. Health Check ──────────────────────────────────────────────────────────
  section('0. Health Check');
  const health = await req('GET', '/health');
  assert('API is healthy', health.status === 200, `Got ${health.status}`);

  // ── 1. Authentication ────────────────────────────────────────────────────────
  section('1. Authentication — Login as Buyer, Rider, Merchant, Admin');

  const buyerLogin = await req('POST', '/auth/login', { email: 'e2e.buyer@quettabazaar.pk', password: testPassword });
  const buyerToken = buyerLogin.data?.data?.accessToken;
  assert('Buyer login', !!buyerToken, JSON.stringify(buyerLogin.data));

  const riderLogin = await req('POST', '/auth/login', { email: 'e2e.rider@quettabazaar.pk', password: testPassword });
  const riderToken = riderLogin.data?.data?.accessToken;
  assert('Rider login', !!riderToken, JSON.stringify(riderLogin.data));

  const merchantLogin = await req('POST', '/auth/login', { email: 'e2e.merchant@quettabazaar.pk', password: testPassword });
  const merchantToken = merchantLogin.data?.data?.accessToken;
  assert('Merchant login', !!merchantToken, JSON.stringify(merchantLogin.data));

  const adminLogin = await req('POST', '/auth/login', { email: 'admin@bazaarquetta.pk', password: testPassword });
  const adminToken = adminLogin.data?.data?.accessToken;
  assert('Admin login', !!adminToken, JSON.stringify(adminLogin.data));

  if (!buyerToken || !riderToken || !merchantToken || !adminToken) {
    console.error('Fatal: Cannot proceed without all 4 auth tokens.');
    process.exit(1);
  }

  const otherBuyerLogin = await req('POST', '/auth/login', {
    email: 'amina.tareen@example.pk',
    password: seedPassword
  });
  const otherBuyerToken = otherBuyerLogin.data?.data?.accessToken;

  // ── 2. Create Product & Place Real Order ─────────────────────────────────────
  section('2. Create Product, Place Order & Advance to READY_FOR_PICKUP');

  const prodRes = await req('POST', '/merchant-portal/products', {
    name: `E2E Kebab Platter ${Date.now()}`,
    categoryId: '5d94502e-04f4-4fd8-ad81-96590ff6f314',
    description: 'Fresh E2E test product',
    pricePkr: 850,
    stockQty: 20,
    inStock: true,
    isActive: true,
  }, merchantToken);
  const productId = prodRes.data?.data?.id;
  assert('Merchant creates test product', prodRes.status === 201 && !!productId, JSON.stringify(prodRes.data));

  const orderRes = await req('POST', '/orders', {
    deliveryAddress: 'House 12, Jinnah Road, Quetta',
    deliveryZone: 'ZONE_A',
    customerName: 'Test Buyer E2E',
    customerPhone: '03001234567',
    paymentMethod: 'COD',
    items: [{ productId, quantity: 1 }],
  }, buyerToken);
  const orderId = orderRes.data?.data?.id || orderRes.data?.data?.order?.id;
  const orderNumber = orderRes.data?.data?.orderNumber;
  assert('Buyer places order', (orderRes.status === 201 || orderRes.status === 200) && !!orderId, JSON.stringify(orderRes.data));
  assert('New order has a public tracking reference', Boolean(orderNumber));

  const referenceRes = await req('GET', `/orders/reference/${encodeURIComponent(orderNumber)}`, null, buyerToken);
  assert(
    'Customer can load the order by its public reference',
    referenceRes.status === 200 && referenceRes.data?.data?.id === orderId
  );
  const invalidReferenceRes = await req('GET', '/orders/reference/QB-INVALID-REFERENCE', null, buyerToken);
  assert('Unknown order reference returns not found', invalidReferenceRes.status === 404);
  if (otherBuyerToken) {
    const unauthorizedReferenceRes = await req('GET', `/orders/reference/${encodeURIComponent(orderNumber)}`, null, otherBuyerToken);
    assert('A different customer cannot view this order', unauthorizedReferenceRes.status === 404);
  }

  const assertTrackingEvent = async (status, description) => {
    const response = await req('GET', `/orders/reference/${encodeURIComponent(orderNumber)}`, null, buyerToken);
    const trackedOrder = response.data?.data;
    const fulfilmentHistory = trackedOrder?.fulfilmentOrders?.flatMap((f) => f.statusHistory || []) || [];
    const event = fulfilmentHistory.find((entry) => entry.status === status);
    assert(
      description,
      response.status === 200 && Boolean(event) && Number.isFinite(Date.parse(event.createdAt))
    );
    return trackedOrder;
  };
  await assertTrackingEvent('PENDING', 'Tracking records the actual order-placed event');
  const pendingReviewRes = await req('POST', '/reviews', {
    orderId,
    merchantRating: 5,
    merchantComment: 'Must not be accepted before delivery.',
  }, buyerToken);
  assert('Review is rejected before the order is delivered (400)', pendingReviewRes.status === 400);

  // Find the fulfilment created for this order
  const fulfList = await req('GET', '/merchant-portal/my-fulfilments', null, merchantToken);
  const fulfilment = fulfList.data?.data?.find(f => f.orderId === orderId);
  const fulfilmentOrderId = fulfilment?.id;
  assert('Merchant sees new fulfilment order', !!fulfilmentOrderId, JSON.stringify(fulfList.data?.data?.slice(0, 1)));

  // Advance fulfilment: CONFIRMED -> PREPARING -> READY_FOR_PICKUP
  const cRes = await req('PUT', `/merchant-portal/fulfilments/${fulfilmentOrderId}/status`, { status: 'CONFIRMED' }, merchantToken);
  assert('Merchant CONFIRMED order', cRes.status === 200, JSON.stringify(cRes.data));
  await assertTrackingEvent('CONFIRMED', 'Customer tracking reflects merchant confirmation');

  const pRes = await req('PUT', `/merchant-portal/fulfilments/${fulfilmentOrderId}/status`, { status: 'PREPARING' }, merchantToken);
  assert('Merchant PREPARING order', pRes.status === 200, JSON.stringify(pRes.data));
  await assertTrackingEvent('PREPARING', 'Customer tracking reflects preparation');

  const rRes = await req('PUT', `/merchant-portal/fulfilments/${fulfilmentOrderId}/status`, { status: 'READY_FOR_PICKUP' }, merchantToken);
  assert('Merchant READY_FOR_PICKUP', rRes.status === 200, JSON.stringify(rRes.data));
  await assertTrackingEvent('READY_FOR_PICKUP', 'Customer tracking reflects ready for pickup');

  // Ensure our E2E rider receives an offer for this fulfilment (in case auto-dispatch picked another rider)
  const riderProfile = await req('GET', '/rider-portal/my-profile', null, riderToken);
  const riderId = riderProfile.data?.data?.id;
  let offersRes = await req('GET', '/rider-portal/offers', null, riderToken);
  let offer = offersRes.data?.data?.find(o => o.fulfilmentOrderId === fulfilmentOrderId);

  if (!offer && riderId) {
    // Insert/reassign offer directly to our E2E rider if auto-dispatch assigned someone else
    const offerId = require('crypto').randomUUID();
    runSql(`DELETE FROM delivery_offers WHERE fulfilment_order_id='${fulfilmentOrderId}'; INSERT INTO delivery_offers (id, fulfilment_order_id, rider_id, status, offered_at, expires_at) VALUES ('${offerId}', '${fulfilmentOrderId}', '${riderId}', 'PENDING', UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE));`);
    offersRes = await req('GET', '/rider-portal/offers', null, riderToken);
    offer = offersRes.data?.data?.find(o => o.fulfilmentOrderId === fulfilmentOrderId);
  }
  assert('Rider sees delivery offer', !!offer, JSON.stringify(offersRes.data));

  const acceptRes = await req('POST', `/rider-portal/offers/${offer.offerId}/accept`, {}, riderToken);
  const riderAssignmentId = acceptRes.data?.data?.id || acceptRes.data?.data?.assignment?.id;
  assert('Rider accepts offer', acceptRes.status === 200 && !!riderAssignmentId, JSON.stringify(acceptRes.data));
  const assignedOrder = await assertTrackingEvent('ACCEPTED', 'Customer tracking reflects rider assignment');
  assert(
    'Assigned rider details are available without exposing private file paths',
    Boolean(assignedOrder?.fulfilmentOrders?.[0]?.riderAssignment?.rider?.fullName) &&
      !('profilePhotoPath' in (assignedOrder?.fulfilmentOrders?.[0]?.riderAssignment?.rider || {}))
  );

  // ── 3. Stage 1: Rider Fetches Pickup OTP ───────────────────────────────────
  section('3. Stage 1: Rider Arrives & Fetches Pickup OTP');

  const arriveRes = await req('PUT', `/rider-portal/deliveries/${riderAssignmentId}/progress`, { status: 'ARRIVED_AT_PICKUP' }, riderToken);
  assert('Rider marks ARRIVED_AT_PICKUP', arriveRes.status === 200, JSON.stringify(arriveRes.data));

  // Rider cannot manually mark PICKED_UP
  const manualPickupRes = await req('PUT', `/rider-portal/deliveries/${riderAssignmentId}/progress`, { status: 'PICKED_UP' }, riderToken);
  assert('Rider CANNOT manually mark PICKED_UP (403)', manualPickupRes.status === 403, `Got ${manualPickupRes.status}`);

  const pickupOtpRes = await req('GET', `/otp/pickup/${fulfilmentOrderId}`, null, riderToken);
  const pickupOtp = pickupOtpRes.data?.data?.otp;
  assert('Rider fetches 6-digit Pickup OTP (200)', pickupOtpRes.status === 200 && /^\d{6}$/.test(pickupOtp || ''), `HTTP ${pickupOtpRes.status}`);

  // ── 4. Stage 1: Merchant CNIC Check & Wrong OTP ──────────────────────────────
  section('4. Stage 1: Merchant CNIC Check & Wrong OTP Rejection');

  const noCnicRes = await req('POST', `/otp/pickup/${fulfilmentOrderId}/verify`, { otp: pickupOtp, cnicChecked: false }, merchantToken);
  assert('Merchant verify rejected without CNIC check (400)', noCnicRes.status === 400, JSON.stringify(noCnicRes.data));

  const wrongPickupRes = await req('POST', `/otp/pickup/${fulfilmentOrderId}/verify`, { otp: '000000', cnicChecked: true }, merchantToken);
  assert('Wrong Pickup OTP rejected (400)', wrongPickupRes.status === 400, JSON.stringify(wrongPickupRes.data));

  // ── 5. Stage 1: Merchant Verifies Correct Pickup OTP -> PICKED_UP ────────────
  section('5. Stage 1: Merchant Verifies Correct Pickup OTP -> PICKED_UP');

  const okPickupRes = await req('POST', `/otp/pickup/${fulfilmentOrderId}/verify`, { otp: pickupOtp, cnicChecked: true }, merchantToken);
  assert('Correct Pickup OTP accepted (200)', okPickupRes.status === 200, JSON.stringify(okPickupRes.data));
  assert('Status becomes PICKED_UP', okPickupRes.data?.data?.assignment?.status === 'PICKED_UP', JSON.stringify(okPickupRes.data));
  await assertTrackingEvent('PICKED_UP', 'Customer tracking reflects OTP-verified pickup');

  const earlyDeliveryOtpRes = await req('GET', `/otp/delivery/${orderId}`, null, buyerToken);
  assert(
    'Delivery OTP stays hidden before OUT_FOR_DELIVERY',
    earlyDeliveryOtpRes.status === 200 &&
      earlyDeliveryOtpRes.data?.data?.fulfilments?.every((fulfilment) => !fulfilment.otp)
  );

  // ── 6. Stage 2: Rider IN_TRANSIT -> Buyer Receives Delivery OTP ──────────────
  section('6. Stage 2: Rider IN_TRANSIT -> Buyer Receives Delivery OTP');

  const inTransitRes = await req('PUT', `/rider-portal/deliveries/${riderAssignmentId}/progress`, { status: 'IN_TRANSIT' }, riderToken);
  assert('Rider advances to IN_TRANSIT (200)', inTransitRes.status === 200, JSON.stringify(inTransitRes.data));
  await assertTrackingEvent('IN_TRANSIT', 'Customer tracking reflects out-for-delivery');

  // Rider cannot manually mark DELIVERED
  const manualDelivRes = await req('PUT', `/rider-portal/deliveries/${riderAssignmentId}/progress`, { status: 'DELIVERED' }, riderToken);
  assert('Rider CANNOT manually mark DELIVERED (403)', manualDelivRes.status === 403, `Got ${manualDelivRes.status}`);

  const deliveryOtpRes = await req('GET', `/otp/delivery/${orderId}`, null, buyerToken);
  let deliveryOtp = deliveryOtpRes.data?.data?.fulfilments?.[0]?.otp;
  assert('Buyer fetches 6-digit Delivery OTP (200)', deliveryOtpRes.status === 200 && /^\d{6}$/.test(deliveryOtp || ''), `HTTP ${deliveryOtpRes.status}`);

  const cooldownRes = await req('POST', `/otp/delivery/${fulfilmentOrderId}/resend`, {}, buyerToken);
  assert('Delivery OTP resend observes the cooldown (429)', cooldownRes.status === 429, `HTTP ${cooldownRes.status}`);

  runSql(`UPDATE fulfilment_otps SET expires_at=DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE fulfilment_order_id='${fulfilmentOrderId}' AND stage='DELIVERY';`);
  const expiredOtpRes = await req('GET', `/otp/delivery/${orderId}`, null, buyerToken);
  assert(
    'Expired Delivery OTP is hidden from the buyer',
    expiredOtpRes.status === 200 &&
      expiredOtpRes.data?.data?.fulfilments?.every((fulfilment) => !fulfilment.otp)
  );
  const expiredVerifyRes = await req('POST', `/otp/delivery/${fulfilmentOrderId}/verify`, { otp: deliveryOtp }, riderToken);
  assert(
    'Expired Delivery OTP cannot complete delivery',
    expiredVerifyRes.status === 400 && expiredVerifyRes.data?.error?.code === 'OTP_EXPIRED'
  );

  runSql(`UPDATE fulfilment_otps SET resend_available_at=DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE fulfilment_order_id='${fulfilmentOrderId}' AND stage='DELIVERY';`);
  const resendRes = await req('POST', `/otp/delivery/${fulfilmentOrderId}/resend`, {}, buyerToken);
  assert('Authorized buyer can request a replacement Delivery OTP', resendRes.status === 200, `HTTP ${resendRes.status}`);
  const refreshedDeliveryOtpRes = await req('GET', `/otp/delivery/${orderId}`, null, buyerToken);
  deliveryOtp = refreshedDeliveryOtpRes.data?.data?.fulfilments?.[0]?.otp;
  assert(
    'Replacement Delivery OTP is visible to the buyer',
    refreshedDeliveryOtpRes.status === 200 && /^\d{6}$/.test(deliveryOtp || ''),
    `HTTP ${refreshedDeliveryOtpRes.status}`
  );
  const deliveryOtpRecordCount = Number(runSql(`SELECT COUNT(*) FROM fulfilment_otps WHERE fulfilment_order_id='${fulfilmentOrderId}' AND stage='DELIVERY';`));
  assert('Resend updates the existing Delivery OTP record', deliveryOtpRecordCount === 1);
  assert(
    'Delivery OTP is returned only for the OUT_FOR_DELIVERY fulfilment',
    refreshedDeliveryOtpRes.data?.data?.fulfilments?.[0]?.status === 'OUT_FOR_DELIVERY'
  );
  assert('Pickup & Delivery OTPs are independent', deliveryOtp !== pickupOtp);

  const trackingAfterOtpRes = await req('GET', `/orders/reference/${encodeURIComponent(orderNumber)}`, null, buyerToken);
  assert(
    'Order tracking response does not expose OTP fields',
    trackingAfterOtpRes.status === 200 && !containsOtpField(trackingAfterOtpRes.data)
  );

  if (otherBuyerToken) {
    const otherBuyerOtpRes = await req('GET', `/otp/delivery/${orderId}`, null, otherBuyerToken);
    assert('Another buyer cannot access the Delivery OTP (404)', otherBuyerOtpRes.status === 404, `HTTP ${otherBuyerOtpRes.status}`);
  }

  const notifRes = await req('GET', '/customers/notifications', null, buyerToken);
  assert('Buyer notification includes Delivery OTP alert', notifRes.status === 200 && Array.isArray(notifRes.data?.data) && notifRes.data.data.some((notification) => notification.type === 'DELIVERY_OTP'), `HTTP ${notifRes.status}`);

  const browserTrackingPauseMs = Math.max(
    0,
    Math.min(Number(process.env.E2E_BROWSER_TRACKING_PAUSE_MS) || 0, 120000)
  );
  if (browserTrackingPauseMs > 0) {
    console.log(`BROWSER_TRACKING_ORDER=${orderNumber}`);
    console.log('Pausing for buyer tracking-page browser verification; OTP values are not logged.');
    await new Promise((resolve) => setTimeout(resolve, browserTrackingPauseMs));
  }

  // ── 7. Stage 2: Rider Verifies Delivery OTP -> DELIVERED ─────────────────────
  section('7. Stage 2: Rider Verifies Delivery OTP -> DELIVERED');

  const wrongDelivRes = await req('POST', `/otp/delivery/${fulfilmentOrderId}/verify`, { otp: '111111' }, riderToken);
  assert('Wrong Delivery OTP rejected (400)', wrongDelivRes.status === 400, JSON.stringify(wrongDelivRes.data));

  const okDelivRes = await req('POST', `/otp/delivery/${fulfilmentOrderId}/verify`, { otp: deliveryOtp }, riderToken);
  assert('Correct Delivery OTP accepted (200)', okDelivRes.status === 200, JSON.stringify(okDelivRes.data));
  assert('Status becomes DELIVERED', okDelivRes.data?.data?.assignment?.status === 'DELIVERED' || okDelivRes.data?.data?.fulfilmentStatus === 'DELIVERED', JSON.stringify(okDelivRes.data));
  await assertTrackingEvent('DELIVERED', 'Customer tracking reflects OTP-verified delivery');
  const deliveredOtpRes = await req('GET', `/otp/delivery/${orderId}`, null, buyerToken);
  assert(
    'Delivery OTP is hidden after DELIVERED',
    deliveredOtpRes.status === 200 &&
      deliveredOtpRes.data?.data?.fulfilments?.every((fulfilment) => !fulfilment.otp)
  );
  const reviewStatusByReference = await req('GET', `/reviews/order/${encodeURIComponent(orderNumber)}`, null, buyerToken);
  assert(
    'Review status resolves the public order reference',
    reviewStatusByReference.status === 200 &&
      reviewStatusByReference.data?.data?.orderId === orderId &&
      reviewStatusByReference.data?.data?.isDelivered
  );

  // ── 8. Security: Reuse, Role Enforcement & History Audit ─────────────────────
  section('8. Security: OTP Reuse, Role Enforcement & Audit History');

  const reuseRes = await req('POST', `/otp/delivery/${fulfilmentOrderId}/verify`, { otp: deliveryOtp }, riderToken);
  assert('Used Delivery OTP cannot be reused (400/409)', reuseRes.status === 400 || reuseRes.status === 409, JSON.stringify(reuseRes.data));

  const riderBuyerOtp = await req('GET', `/otp/delivery/${orderId}`, null, riderToken);
  assert('Rider cannot fetch Buyer Delivery OTP (403)', riderBuyerOtp.status === 403, `Got ${riderBuyerOtp.status}`);

  const merchDelivVerify = await req('POST', `/otp/delivery/${fulfilmentOrderId}/verify`, { otp: deliveryOtp }, merchantToken);
  assert('Merchant cannot verify Delivery OTP (403)', merchDelivVerify.status === 403, `Got ${merchDelivVerify.status}`);

  const histRes = await req('GET', `/otp/history/${fulfilmentOrderId}`, null, merchantToken);
  const histStr = JSON.stringify(histRes.data);
  assert('Audit history never exposes plaintext OTPs', histRes.status === 200 && !histStr.includes(pickupOtp) && !histStr.includes(deliveryOtp), histStr);

  // ── 9. Review System — Submit, Duplicate Check & Portal Reads ────────────────
  section('9. Review System — Submit, Validation & Portal Reads');

  const merchRevRes = await req('POST', '/reviews', {
    orderId: orderNumber,
    merchantRating: 5,
    merchantComment: 'Excellent shop! E2E test review.',
  }, buyerToken);
  assert('Buyer submits 5-star Merchant review (201)', merchRevRes.status === 201, JSON.stringify(merchRevRes.data));

  const dupMerchRes = await req('POST', '/reviews', {
    orderId: orderNumber,
    merchantRating: 2,
    merchantComment: 'Duplicate test',
  }, buyerToken);
  assert('Duplicate Merchant review rejected (409)', dupMerchRes.status === 409, `Got ${dupMerchRes.status}`);

  const riderRevRes = await req('POST', '/reviews', {
    orderId,
    riderRating: 4,
    riderComment: 'Fast delivery! E2E test rider review.',
  }, buyerToken);
  assert('Buyer submits 4-star Rider review (201)', riderRevRes.status === 201, JSON.stringify(riderRevRes.data));

  const badRatingRes = await req('POST', '/reviews', {
    orderId,
    riderRating: 10,
    riderComment: 'Out of range',
  }, buyerToken);
  assert('Out-of-range rating (10) rejected (400)', badRatingRes.status === 400, `Got ${badRatingRes.status}`);

  const riderRevList = await req('GET', '/rider-portal/my-reviews', null, riderToken);
  assert('Rider portal returns reviews & calculated average', riderRevList.status === 200 && riderRevList.data?.data?.reviewCount >= 1, JSON.stringify(riderRevList.data));

  const merchRevList = await req('GET', '/merchant-portal/my-reviews', null, merchantToken);
  assert(
    'Merchant portal shows the submitted order review',
    merchRevList.status === 200 &&
      merchRevList.data?.data?.reviews?.some((review) =>
        review.orderNumber === orderNumber &&
        review.rating === 5 &&
        review.comment === 'Excellent shop! E2E test review.'
      ),
    JSON.stringify(merchRevList.data)
  );

  const adminRevList = await req('GET', '/admin/reviews', null, adminToken);
  assert('Admin portal lists all reviews', adminRevList.status === 200, JSON.stringify(adminRevList.data));

  // ── Summary ──────────────────────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(60));
  console.log('  TEST SUMMARY');
  console.log('═'.repeat(60));
  console.log(`  Total: ${passed + failed}  |  ✅ Passed: ${passed}  |  ❌ Failed: ${failed}`);
  if (failed > 0) {
    console.log('\n  Failed tests:');
    results.filter(r => !r.pass).forEach(r => {
      console.log(`    - ${r.label}${r.detail ? ': ' + r.detail : ''}`);
    });
  }
  console.log('═'.repeat(60));
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
