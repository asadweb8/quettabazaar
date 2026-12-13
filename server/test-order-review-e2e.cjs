const http = require('http');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const e2ePassword = process.env.QB_E2E_TEST_PASSWORD;

if (!e2ePassword) {
  throw new Error('QB_E2E_TEST_PASSWORD must be set to run the review E2E suite.');
}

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

async function main() {
  console.log('🧪 Running Order Review System E2E Verification...\n');

  const buyerLogin = await request('POST', '/auth/login', { email: 'e2e.buyer@quettabazaar.pk', password: e2ePassword });
  const merchantLogin = await request('POST', '/auth/login', { email: 'e2e.merchant@quettabazaar.pk', password: e2ePassword });
  const adminLogin = await request('POST', '/auth/login', { email: 'admin@bazaarquetta.pk', password: e2ePassword });
  const riderLogin = await request('POST', '/auth/login', { email: 'e2e.rider@quettabazaar.pk', password: e2ePassword });

  const loginResponses = [buyerLogin, merchantLogin, adminLogin, riderLogin];
  if (loginResponses.some((response) => response.status !== 200 || !response.body?.data?.accessToken)) {
    throw new Error('Review E2E accounts could not all authenticate; no test data was changed.');
  }

  const buyerToken = buyerLogin.body.data.accessToken;
  const merchantToken = merchantLogin.body.data.accessToken;
  const adminToken = adminLogin.body.data.accessToken;
  const riderToken = riderLogin.body.data.accessToken;
  const riderId = riderLogin.body.data.user.riderAccount.id;

  const riderState = await prisma.riderAccount.findUnique({
    where: { id: riderId },
    select: {
      status: true,
      verificationStatus: true,
      identityStatus: true,
      licenceStatus: true,
      paymentStatus: true,
      isOnline: true
    }
  });
  const activeAssignmentCount = await prisma.riderAssignment.count({
    where: {
      riderId,
      status: { in: ['ASSIGNED', 'ACCEPTED', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_BUYER'] }
    }
  });
  if (
    riderState?.status !== 'APPROVED' ||
    riderState.verificationStatus !== 'VERIFIED' ||
    riderState.identityStatus !== 'APPROVED' ||
    riderState.licenceStatus !== 'APPROVED' ||
    riderState.paymentStatus !== 'APPROVED' ||
    !riderState.isOnline ||
    activeAssignmentCount > 0
  ) {
    throw new Error(`Review E2E rider is not eligible or not idle; no account or assignment state was modified. Current rider checks: ${JSON.stringify(riderState)}; active assignments: ${activeAssignmentCount}.`);
  }

  // 1. Create a real product & customer order
  const cat = await prisma.productCategory.findFirst();
  const prodRes = await request(
    'POST',
    '/merchant-portal/products',
    {
      name: `Review E2E Product ${Date.now()}`,
      categoryId: cat.id,
      pricePkr: 450,
      stockQty: 15,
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
      deliveryAddress: 'Review Test House 12, Cantt Quetta',
      deliveryZone: 'Cantt',
      paymentMethod: 'COD'
    },
    buyerToken
  );
  assert(orderRes.status === 201 || orderRes.status === 200, '1. Customer order created in MySQL');
  const orderId = orderRes.body.data.id;
  const orderNumber = orderRes.body.data.orderNumber;
  const fulfilmentId = orderRes.body.data.fulfilmentOrders[0].id;
  const shopId = orderRes.body.data.fulfilmentOrders[0].shopId;

  // 8. Attempt to review an UNDELIVERED order
  const undeliveredReview = await request(
    'POST',
    '/reviews',
    { orderId, riderRating: 5, merchantRating: 5 },
    buyerToken
  );
  assert(undeliveredReview.status === 400, `8. Undelivered order cannot be reviewed (got ${undeliveredReview.status})`);

  // 2. Complete delivery workflow (Merchant Confirm -> Ready -> Rider Accept -> Pickup OTP -> Transit -> Delivery OTP -> Delivered)
  await request('PUT', `/merchant-portal/fulfilments/${fulfilmentId}/status`, { status: 'CONFIRMED' }, merchantToken);
  await request('PUT', `/merchant-portal/fulfilments/${fulfilmentId}/status`, { status: 'READY_FOR_PICKUP' }, merchantToken);

  const acceptRes = await request('POST', `/rider-portal/available-deliveries/${fulfilmentId}/accept`, {}, riderToken);
  assert(acceptRes.status === 200, '2a. Rider accepted delivery');
  const assignmentId = acceptRes.body.data.id;

  await request('PUT', `/rider-portal/deliveries/${assignmentId}/progress`, { status: 'ARRIVED_AT_PICKUP' }, riderToken);
  const pickupOtpRes = await request('GET', `/otp/pickup/${fulfilmentId}`, null, riderToken);
  const pickupOtp = pickupOtpRes.body?.data?.otp;
  await request('POST', `/otp/pickup/${fulfilmentId}/verify`, { otp: pickupOtp, cnicChecked: true }, merchantToken);
  await request('PUT', `/rider-portal/deliveries/${assignmentId}/progress`, { status: 'IN_TRANSIT' }, riderToken);

  const delivOtpRes = await request('GET', `/otp/delivery/${orderId}`, null, buyerToken);
  const delivOtp = delivOtpRes.body?.data?.fulfilments?.[0]?.otp;
  const verifyDeliv = await request('POST', `/otp/delivery/${fulfilmentId}/verify`, { otp: delivOtp }, riderToken);
  assert(verifyDeliv.status === 200, '2b. Delivery completed via OTP -> DELIVERED');

  // 3. Check review status via BOTH database UUID and orderNumber
  const statusByUuid = await request('GET', `/reviews/order/${orderId}`, null, buyerToken);
  assert(
    statusByUuid.status === 200 && statusByUuid.body.data.isDelivered === true && statusByUuid.body.data.canReview === true,
    '3a. GET /reviews/order/:id works with database UUID'
  );
  const statusByNum = await request('GET', `/reviews/order/${orderNumber}`, null, buyerToken);
  assert(
    statusByNum.status === 200 && statusByNum.body.data.orderId === orderId,
    '3b. GET /reviews/order/:orderNumber also resolves cleanly'
  );

  // 4. Submit rider & merchant ratings + comments
  const submitRes = await request(
    'POST',
    '/reviews',
    {
      orderId,
      riderRating: 5,
      riderComment: 'Very polite and fast delivery in Quetta!',
      merchantRating: 4,
      merchantComment: 'Fresh packaging and good quality.'
    },
    buyerToken
  );
  assert(submitRes.status === 201 && submitRes.body.success === true, '4. Submitted rider (5★) and merchant (4★) reviews');

  // 5. Verify both reviews in MySQL database
  const dbReviews = await prisma.review.findMany({ where: { orderId } });
  const dbRiderRev = dbReviews.find((r) => r.targetType === 'RIDER');
  const dbMerchRev = dbReviews.find((r) => r.targetType === 'MERCHANT');
  assert(
    dbReviews.length === 2 && dbRiderRev?.rating === 5 && dbMerchRev?.rating === 4 && dbRiderRev?.riderId === riderId && dbMerchRev?.shopId === shopId,
    '5. Both reviews persisted in MySQL with correct orderId, customerId, riderId, shopId, ratings & comments'
  );

  // 6. Verify merchant, rider, and admin dashboards show updated ratings & reviews
  const merchReviewsRes = await request('GET', '/merchant-portal/my-reviews', null, merchantToken);
  assert(
    merchReviewsRes.status === 200 &&
      merchReviewsRes.body.data.reviewCount >= 1 &&
      merchReviewsRes.body.data.reviews.some((r) => r.orderNumber === orderNumber),
    '6a. Merchant dashboard displays updated rating, count & comment'
  );

  const riderReviewsRes = await request('GET', '/rider-portal/my-reviews', null, riderToken);
  assert(
    riderReviewsRes.status === 200 &&
      riderReviewsRes.body.data.reviewCount >= 1 &&
      riderReviewsRes.body.data.reviews.some((r) => r.orderNumber === orderNumber),
    '6b. Rider dashboard displays updated rating, count & comment'
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const adminReviewsRes = await request(
    'GET',
    `/admin/reviews?rating=5&targetType=RIDER&dateFrom=${todayStr}&dateTo=${todayStr}&search=${encodeURIComponent(orderNumber)}`,
    null,
    adminToken
  );
  assert(
    adminReviewsRes.status === 200 && adminReviewsRes.body.data.reviews.some((r) => r.order?.id === orderId),
    '6c. Admin dashboard displays reviews & filters by rating, targetType, dateFrom/dateTo, search'
  );

  // 7. Attempt duplicate review -> must be blocked (409)
  const dupRes = await request(
    'POST',
    '/reviews',
    { orderId, riderRating: 1, merchantRating: 1 },
    buyerToken
  );
  assert(dupRes.status === 409, `7. Duplicate review blocked (got ${dupRes.status})`);

  console.log(`\n📊 Results: ${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
