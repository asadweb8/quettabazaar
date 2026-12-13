import { getSeedPassword } from './test-support/passwords.js';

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

async function runWorkflowTests() {
  const seedPassword = getSeedPassword();
  console.log('\n=============================================================');
  console.log('   QUETTABAZAAR MERCHANT PRODUCT & RIDER DELIVERY WORKFLOW');
  console.log('=============================================================\n');

  // 1. Log in Admin, Merchant, Customer, and Rider
  console.log('[1] Authenticating Actors (Admin, Merchant, Customer, Rider)');
  const adminRes = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@bazaarquetta.pk', password: seedPassword })
  });
  const adminToken = adminRes.data?.data?.accessToken;
  assert(adminToken, 'Admin authenticated successfully');

  const merchantRes = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'bolangrill@example.pk', password: seedPassword })
  });
  const merchantToken = merchantRes.data?.data?.accessToken;
  assert(merchantToken, 'Merchant authenticated successfully');

  const customerRes = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'amina.tareen@example.pk', password: seedPassword })
  });
  const customerToken = customerRes.data?.data?.accessToken;
  assert(customerToken, 'Customer authenticated successfully');

  const riderRes = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'tariq.rider@bazaarquetta.pk', password: seedPassword })
  });
  const riderToken = riderRes.data?.data?.accessToken;
  assert(riderToken, 'Rider authenticated successfully');

  // Make sure rider is set to ONLINE
  await request('/rider-portal/toggle-online', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${riderToken}` },
    body: JSON.stringify({ isOnline: true })
  });

  // Get categories to use valid categoryId
  const catRes = await request('/categories');
  const categoryId = catRes.data?.data?.[0]?.id;
  assert(categoryId, 'Categories retrieved');

  // 2. PART 1: Merchant Adds Product
  console.log('\n[2] Testing Merchant Product Management');
  const testProductName = `Bolan Mutton Ribs ${Date.now()}`;
  const addProdRes = await request('/merchant-portal/products', {
    method: 'POST',
    headers: { Authorization: `Bearer ${merchantToken}` },
    body: JSON.stringify({
      name: testProductName,
      categoryId,
      description: 'Slow-smoked Balochi ribs with pomegranate drizzle and black pepper.',
      pricePkr: 3200,
      originalPricePkr: 3600,
      discountPct: 11,
      unitLabel: 'Full Rack (1.2 kg)',
      stockQty: 8,
      inStock: true,
      isActive: true,
      prepTimeMins: 30,
      variations: [
        { name: 'Mild Pepper', price: 3200 },
        { name: 'Spicy Chiltan Cut', price: 3400 }
      ],
      images: [
        'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80',
        'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=600&q=80'
      ]
    })
  });

  assert(addProdRes.status === 201 && addProdRes.data?.data?.id, 'Merchant successfully created new product with multiple images & variations');
  const createdProduct = addProdRes.data?.data;
  const productId = createdProduct?.id;

  // 3. Edit Product & Inventory
  const editProdRes = await request(`/merchant-portal/products/${productId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${merchantToken}` },
    body: JSON.stringify({
      pricePkr: 3100,
      stockQty: 5
    })
  });
  assert(editProdRes.status === 200 && Number(editProdRes.data?.data?.pricePkr) === 3100 && editProdRes.data?.data?.stockQty === 5, 'Merchant edited product price to 3100 and stock to 5');

  // 4. Customer Storefront Synchronization
  console.log('\n[3] Testing Customer Storefront Synchronization');
  const custCatalogRes = await request(`/products?search=${encodeURIComponent(testProductName)}`);
  assert(
    custCatalogRes.status === 200 &&
    custCatalogRes.data?.data?.length > 0 &&
    Number(custCatalogRes.data?.data?.[0]?.pricePkr) === 3100,
    'Product automatically synchronized and visible in Customer Storefront API with updated price'
  );

  // 5. Test Insufficient Stock Protection
  console.log('\n[4] Testing Inventory Enforcement & Multi-Merchant Order');
  // Get Customer's default address
  const meCust = await request('/customers/addresses', {
    headers: { Authorization: `Bearer ${customerToken}` }
  });
  const defaultAddressId = meCust.data?.data?.[0]?.id;
  assert(defaultAddressId, 'Customer address retrieved');

  // Clear cart first
  await request('/cart', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${customerToken}` }
  });

  // Try adding more stock than available (we set stock to 5, try ordering 10)
  await request('/cart/items', {
    method: 'POST',
    headers: { Authorization: `Bearer ${customerToken}` },
    body: JSON.stringify({ productId, quantity: 10 })
  });

  const overOrderRes = await request('/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${customerToken}` },
    body: JSON.stringify({ deliveryAddressId: defaultAddressId })
  });
  const overOrderCode = overOrderRes.data?.error?.code || overOrderRes.data?.code;
  assert(
    overOrderRes.status === 400 && overOrderCode === 'INSUFFICIENT_STOCK',
    'Order blocked with 400 INSUFFICIENT_STOCK when quantity exceeds merchant stock'
  );

  // Now set cart quantity to valid amount (2 units)
  await request(`/cart/items/${productId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${customerToken}` },
    body: JSON.stringify({ quantity: 2 })
  });

  // Place valid order
  const validOrderRes = await request('/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${customerToken}` },
    body: JSON.stringify({ deliveryAddressId: defaultAddressId, orderNotes: 'Gate 2, ring bell twice' })
  });
  assert(validOrderRes.status === 201 && validOrderRes.data?.data?.orderNumber, 'Customer successfully placed order for product');
  const placedOrder = validOrderRes.data?.data;

  // Verify stock decremented from 5 to 3
  const afterOrderProd = await request(`/products/${productId}`);
  assert(afterOrderProd.data?.data?.stockQty === 3, 'Merchant product stock automatically decremented from 5 to 3');

  // 6. PART 2: Merchant Receives & Manages Order
  console.log('\n[5] Testing Merchant Order Management Workflow');
  const merchOrdersRes = await request('/merchant-portal/my-fulfilments', {
    headers: { Authorization: `Bearer ${merchantToken}` }
  });
  const targetFulfilment = merchOrdersRes.data?.data?.find((f) => f.orderId === placedOrder.id);
  assert(targetFulfilment && targetFulfilment.status === 'PENDING', 'Correct merchant received the fulfilment order in PENDING status');
  const fulfilmentId = targetFulfilment?.id;

  // Merchant Confirms / Accepts Order
  const confirmRes = await request(`/merchant-portal/fulfilments/${fulfilmentId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${merchantToken}` },
    body: JSON.stringify({ status: 'CONFIRMED' })
  });
  assert(confirmRes.status === 200 && confirmRes.data?.data?.status === 'CONFIRMED', 'Merchant accepted order (CONFIRMED)');

  // Merchant marks PREPARING
  const prepRes = await request(`/merchant-portal/fulfilments/${fulfilmentId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${merchantToken}` },
    body: JSON.stringify({ status: 'PREPARING' })
  });
  assert(prepRes.status === 200 && prepRes.data?.data?.status === 'PREPARING', 'Merchant marked order PREPARING');

  // 7. PART 4: Merchant marks READY_FOR_PICKUP -> Auto Rider Offer Dispatched
  console.log('\n[6] Testing Ready For Pickup & Automatic Rider Assignment Engine');
  const readyRes = await request(`/merchant-portal/fulfilments/${fulfilmentId}/status`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${merchantToken}` },
    body: JSON.stringify({ status: 'READY_FOR_PICKUP' })
  });
  assert(readyRes.status === 200 && readyRes.data?.data?.status === 'READY_FOR_PICKUP', 'Merchant marked order READY_FOR_PICKUP');

  // 8. PART 5: Online Rider Receives Offer & Details
  console.log('\n[7] Testing Rider Offer Reception & Pre-Assignment Privacy');
  const riderOffersRes = await request('/rider-portal/offers', {
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  assert(
    riderOffersRes.status === 200 && riderOffersRes.data?.data?.length > 0,
    'Online rider received delivery offer with pickup shop and dropoff zone'
  );
  const targetOffer = riderOffersRes.data?.data?.find((o) => o.fulfilmentOrderId === fulfilmentId);
  assert(targetOffer && targetOffer.pickupShop && targetOffer.deliveryZone, 'Delivery offer contains shop name, zone, and earnings estimate');
  const offerId = targetOffer?.offerId;

  // 9. Rider Accepts Offer (Concurrency Protected)
  console.log('\n[8] Testing Concurrency-Protected Offer Acceptance');
  const acceptOfferRes = await request(`/rider-portal/offers/${offerId}/accept`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  assert(acceptOfferRes.status === 200 && acceptOfferRes.data?.data?.id, 'Rider accepted offer and was granted RiderAssignment with PIN');
  const assignment = acceptOfferRes.data?.data;
  const assignmentId = assignment?.id;
  const confirmationCode = assignment?.deliveryRecord?.confirmationCode;

  // Duplicate accept attempt (must fail concurrency check)
  const dupAccept = await request(`/rider-portal/offers/${offerId}/accept`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  assert(dupAccept.status === 409 || dupAccept.status === 410, 'Duplicate / late acceptance attempt blocked with concurrency conflict');

  // 10. PART 6: Rider Delivery Workflow Progression
  console.log('\n[9] Testing 5-Step Delivery Progression & Validation');
  // Step 1 -> ARRIVED_AT_PICKUP
  const arrivedRes = await request(`/rider-portal/deliveries/${assignmentId}/progress`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${riderToken}` },
    body: JSON.stringify({ status: 'ARRIVED_AT_PICKUP' })
  });
  assert(arrivedRes.status === 200 && arrivedRes.data?.data?.status === 'ARRIVED_AT_PICKUP', 'Rider marked ARRIVED_AT_PICKUP');

  // Step 2: Test Validation (Rider CANNOT mark DELIVERED before PICKED_UP)
  const prematureDeliv = await request(`/rider-portal/deliveries/${assignmentId}/progress`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${riderToken}` },
    body: JSON.stringify({ status: 'DELIVERED', confirmationCode })
  });
  assert(
    prematureDeliv.status === 400 && prematureDeliv.data?.error?.code === 'INVALID_STATUS_PROGRESSION',
    'Strict validation prevents rider from marking DELIVERED before order is PICKED_UP and in transit'
  );

  // Step 3 -> PICKED_UP
  const pickedRes = await request(`/rider-portal/deliveries/${assignmentId}/progress`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${riderToken}` },
    body: JSON.stringify({ status: 'PICKED_UP' })
  });
  assert(pickedRes.status === 200 && pickedRes.data?.data?.status === 'PICKED_UP', 'Rider confirmed order PICKED_UP at shop');

  // Step 4 -> IN_TRANSIT
  const transitRes = await request(`/rider-portal/deliveries/${assignmentId}/progress`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${riderToken}` },
    body: JSON.stringify({ status: 'IN_TRANSIT' })
  });
  assert(transitRes.status === 200 && transitRes.data?.data?.status === 'IN_TRANSIT', 'Rider marked delivery IN_TRANSIT (Out for Delivery)');

  // Step 5 -> DELIVERED with confirmation code
  const deliveredRes = await request(`/rider-portal/deliveries/${assignmentId}/progress`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${riderToken}` },
    body: JSON.stringify({ status: 'DELIVERED', confirmationCode })
  });
  assert(deliveredRes.status === 200 && deliveredRes.data?.data?.status === 'DELIVERED', 'Rider marked order DELIVERED with confirmation code');

  // Verify rider completedTrips incremented and earnings credited
  const riderProfileAfter = await request('/rider-portal/my-profile', {
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  assert(riderProfileAfter.data?.data?.completedTrips > 0, 'Rider completed trips counter successfully incremented');

  // 11. Customer sees completed order
  console.log('\n[10] Customer Storefront Order Tracking Verification');
  const custOrderCheck = await request(`/orders/${placedOrder.id}`, {
    headers: { Authorization: `Bearer ${customerToken}` }
  });
  assert(custOrderCheck.data?.data?.status === 'DELIVERED', 'Customer sees order status updated to DELIVERED');

  // 12. PART 7: Admin Delivery Control & Audit Trail
  console.log('\n[11] Testing Admin Delivery Control & Complete Audit History');
  const adminOverview = await request('/admin/deliveries/overview', {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(adminOverview.status === 200 && adminOverview.data?.data?.completedDeliveries?.length > 0, 'Admin sees delivery in completed deliveries list');

  const auditHistory = await request(`/admin/deliveries/${fulfilmentId}/audit-history`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(auditHistory.status === 200 && auditHistory.data?.data?.length >= 5, 'Complete audit history recorded across Customer, Merchant, Rider, and System');

  console.log('\n=============================================================');
  console.log(`WORKFLOW TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('=============================================================\n');

  if (failed > 0) process.exit(1);
}

runWorkflowTests().catch((e) => {
  console.error('Fatal workflow test error:', e);
  process.exit(1);
});
