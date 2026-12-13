/**
 * QuettaBazaar — Inventory Management & Admin User Control E2E Test Suite (20 Scenarios)
 * Run: node test-inventory-admin.cjs
 */

'use strict';

const { createTestPassword, getE2eTestPassword } = require('./test-support/passwords.cjs');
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

function section(title) {
  console.log(`\n${'─'.repeat(65)}`);
  console.log(`  ${title}`);
  console.log('─'.repeat(65));
}

async function main() {
  const testPassword = getE2eTestPassword();
  const buyer2Password = createTestPassword();
  console.log('QuettaBazaar — Inventory & Admin Control E2E Suite (20 Scenarios)');
  console.log(`API: ${BASE}`);

  // Login tokens
  const buyer1 = await req('POST', '/auth/login', { email: 'e2e.buyer@quettabazaar.pk', password: testPassword });
  const buyer1Token = buyer1.data?.data?.accessToken;
  assert('Buyer 1 login', !!buyer1Token);

  // Create/login Buyer 2 for concurrent oversell test
  await req('POST', '/auth/register', {
    fullName: 'E2E Buyer Two',
    email: 'e2e.buyer2@quettabazaar.pk',
    phone: '03005556677',
    password: buyer2Password,
  });
  const buyer2 = await req('POST', '/auth/login', { email: 'e2e.buyer2@quettabazaar.pk', password: buyer2Password });
  const buyer2Token = buyer2.data?.data?.accessToken;
  assert('Buyer 2 login', !!buyer2Token);

  const merchantLogin = await req('POST', '/auth/login', { email: 'e2e.merchant@quettabazaar.pk', password: testPassword });
  let merchantToken = merchantLogin.data?.data?.accessToken;
  assert('Merchant login', !!merchantToken);

  const riderLogin = await req('POST', '/auth/login', { email: 'e2e.rider@quettabazaar.pk', password: testPassword });
  let riderToken = riderLogin.data?.data?.accessToken;
  assert('Rider login', !!riderToken);

  const adminLogin = await req('POST', '/auth/login', { email: 'admin@bazaarquetta.pk', password: testPassword });
  const adminToken = adminLogin.data?.data?.accessToken;
  assert('Admin login', !!adminToken);

  // ── Scenario 1: Merchant creates a product with 15 units ─────────────────────
  section('Scenarios 1–5: Stock Creation, Deduction & Rejection');
  const prodRes = await req('POST', '/merchant-portal/products', {
    name: `Coca-Cola 1.5L E2E ${Date.now()}`,
    sku: `COKE-${Date.now().toString().slice(-5)}`,
    categoryId: '5d94502e-04f4-4fd8-ad81-96590ff6f314',
    description: 'Chilled 1.5L bottle',
    pricePkr: 220,
    stockQty: 15,
    lowStockThreshold: 5,
    inStock: true,
    isActive: true,
  }, merchantToken);
  const productId = prodRes.data?.data?.id;
  assert('1. Merchant creates product with 15 units', prodRes.status === 201 && prodRes.data?.data?.stockQty === 15, JSON.stringify(prodRes.data));

  // ── Scenario 2 & 3: Buyer purchases 3 units -> stock decreases to 12 ─────────
  const order1Res = await req('POST', '/orders', {
    deliveryAddress: 'House 10, Jinnah Road, Quetta',
    deliveryZone: 'ZONE_A',
    paymentMethod: 'COD',
    items: [{ productId, quantity: 3 }],
  }, buyer1Token);
  const order1Id = order1Res.data?.data?.id;
  assert('2. Buyer purchases 3 units', order1Res.status === 201 && !!order1Id, JSON.stringify(order1Res.data));

  const prodAfter1 = await req('GET', `/products/${productId}`);
  assert('3. Stock decreases to 12', prodAfter1.data?.data?.stockQty === 12, `Got ${prodAfter1.data?.data?.stockQty}`);

  // ── Scenario 4 & 5: Buyer attempts > remaining stock -> rejected ─────────────
  const overOrder = await req('POST', '/orders', {
    deliveryAddress: 'House 10, Jinnah Road, Quetta',
    deliveryZone: 'ZONE_A',
    paymentMethod: 'COD',
    items: [{ productId, quantity: 13 }],
  }, buyer1Token);
  assert(
    '4 & 5. Order > remaining stock rejected with clear message',
    overOrder.status === 400 && (overOrder.data?.error?.message || '').includes('Sorry! Only 12 units are currently available.'),
    JSON.stringify(overOrder.data)
  );

  // ── Scenario 6: Two buyers race for the last available units simultaneously ──
  section('Scenario 6: Concurrent Oversell Prevention');
  // Set stock to 5
  await req('POST', `/merchant-portal/products/${productId}/stock`, {
    action: 'SET',
    quantity: 5,
    notes: 'Set to 5 for concurrency test',
  }, merchantToken);

  const [raceA, raceB] = await Promise.all([
    req('POST', '/orders', {
      deliveryAddress: 'Race Address A',
      deliveryZone: 'ZONE_A',
      paymentMethod: 'COD',
      items: [{ productId, quantity: 4 }],
    }, buyer1Token),
    req('POST', '/orders', {
      deliveryAddress: 'Race Address B',
      deliveryZone: 'ZONE_A',
      paymentMethod: 'COD',
      items: [{ productId, quantity: 4 }],
    }, buyer2Token),
  ]);
  const statuses = [raceA.status, raceB.status].sort();
  assert(
    '6. Concurrent race for 4+4 out of 5: exactly one succeeds (201) and one fails (400/409)',
    statuses[0] === 201 && (statuses[1] === 400 || statuses[1] === 409),
    `Statuses: ${statuses.join(', ')}`
  );

  const prodAfterRace = await req('GET', `/products/${productId}`);
  assert('Stock after race is exactly 1 (never negative)', prodAfterRace.data?.data?.stockQty === 1, `Got ${prodAfterRace.data?.data?.stockQty}`);

  // ── Scenario 7: Cancelled eligible order restores stock exactly once ─────────
  section('Scenario 7: Eligible Order Cancellation Restores Stock Once');
  const cancelRes1 = await req('POST', `/orders/${order1Id}/cancel`, { reason: 'Changed mind' }, buyer1Token);
  assert('7a. Cancel order1 (3 units) succeeds', cancelRes1.status === 200, JSON.stringify(cancelRes1.data));

  const prodAfterCancel = await req('GET', `/products/${productId}`);
  assert('7b. Stock restored from 1 to 4', prodAfterCancel.data?.data?.stockQty === 4, `Got ${prodAfterCancel.data?.data?.stockQty}`);

  const cancelRes2 = await req('POST', `/orders/${order1Id}/cancel`, { reason: 'Duplicate cancel' }, buyer1Token);
  assert('7c. Duplicate cancellation rejected (no duplicate restore)', cancelRes2.status === 400, `Got ${cancelRes2.status}`);

  // ── Scenario 8: Out-of-stock products cannot be purchased ────────────────────
  section('Scenarios 8–9: Out-of-Stock Block & Merchant Stock Controls');
  await req('POST', `/merchant-portal/products/${productId}/stock`, {
    action: 'SET',
    quantity: 0,
    notes: 'Simulate sold out',
  }, merchantToken);

  const oosOrder = await req('POST', '/orders', {
    deliveryAddress: 'House 10',
    deliveryZone: 'ZONE_A',
    paymentMethod: 'COD',
    items: [{ productId, quantity: 1 }],
  }, buyer1Token);
  assert('8. Out-of-stock product cannot be purchased', oosOrder.status === 400, JSON.stringify(oosOrder.data));

  // ── Scenario 9: Merchant can update stock (ADD / REDUCE) & view history ──────
  const addRes = await req('POST', `/merchant-portal/products/${productId}/stock`, {
    action: 'ADD',
    quantity: 10,
    notes: 'Restocked 10 units',
  }, merchantToken);
  assert('9a. Merchant adds 10 stock -> 10 units', addRes.status === 200 && addRes.data?.data?.product?.stockQty === 10, JSON.stringify(addRes.data));

  const redRes = await req('POST', `/merchant-portal/products/${productId}/stock`, {
    action: 'REDUCE',
    quantity: 6,
    notes: 'Damaged 6 units',
  }, merchantToken);
  assert('9b. Merchant reduces 6 stock -> 4 units (LOW_STOCK)', redRes.status === 200 && redRes.data?.data?.product?.stockStatus === 'LOW_STOCK', JSON.stringify(redRes.data));

  const histRes = await req('GET', `/merchant-portal/products/${productId}/stock-history`, null, merchantToken);
  assert('9c. Stock movement history recorded', histRes.status === 200 && histRes.data?.data?.history?.length >= 4, `Count: ${histRes.data?.data?.history?.length}`);

  // ── Scenario 10: Admin can view all merchant inventory ───────────────────────
  section('Scenario 10: Admin Inventory Monitoring');
  const invRes = await req('GET', '/admin/inventory/overview?stockStatus=LOW_STOCK', null, adminToken);
  const foundInAdmin = invRes.data?.data?.products?.some(p => p.id === productId);
  assert('10. Admin views merchant inventory & LOW_STOCK filter', invRes.status === 200 && foundInAdmin, JSON.stringify(invRes.data?.data?.summary));

  // ── Scenarios 11–14: Admin Block & Unblock Merchant ──────────────────────────
  section('Scenarios 11–14: Admin Block & Unblock Merchant');
  const merchList = await req('GET', '/admin/merchants?limit=100', null, adminToken);
  const e2eMerchant = merchList.data?.data?.find(m => m.user?.email === 'e2e.merchant@quettabazaar.pk');
  const merchantId = e2eMerchant?.id;
  assert('Found E2E Merchant ID', !!merchantId);

  const blockMerch = await req('POST', `/admin/merchants/${merchantId}/block`, { reason: 'E2E policy test' }, adminToken);
  assert('11. Admin blocks merchant', blockMerch.status === 200);

  const blockedLogin = await req('POST', '/auth/login', { email: 'e2e.merchant@quettabazaar.pk', password: TEST_PW });
  assert('12a. Blocked merchant cannot log in (403)', blockedLogin.status === 403, `Got ${blockedLogin.status}`);

  const blockedApi = await req('GET', '/merchant-portal/products', null, merchantToken);
  assert('12b. Blocked merchant existing session invalidated (401/403)', blockedApi.status === 401 || blockedApi.status === 403, `Got ${blockedApi.status}`);

  const unblockMerch = await req('POST', `/admin/merchants/${merchantId}/unblock`, { reason: 'Resolved' }, adminToken);
  assert('13. Admin unblocks merchant', unblockMerch.status === 200);

  const reloginMerch = await req('POST', '/auth/login', { email: 'e2e.merchant@quettabazaar.pk', password: TEST_PW });
  merchantToken = reloginMerch.data?.data?.accessToken;
  assert('14. Unblocked merchant can log in again (200)', reloginMerch.status === 200 && !!merchantToken);

  // ── Scenarios 15–16: Admin Block & Unblock Rider ─────────────────────────────
  section('Scenarios 15–16: Admin Block Rider');
  const riderList = await req('GET', '/admin/riders?limit=100', null, adminToken);
  const e2eRider = riderList.data?.data?.find(r => r.user?.email === 'e2e.rider@quettabazaar.pk');
  const riderId = e2eRider?.id;

  const blockRider = await req('POST', `/admin/riders/${riderId}/block`, { reason: 'E2E rider block test' }, adminToken);
  assert('15. Admin blocks rider', blockRider.status === 200);

  const blockedRiderApi = await req('GET', '/rider-portal/offers', null, riderToken);
  assert('16. Blocked rider session invalidated / cannot receive assignments (401/403)', blockedRiderApi.status === 401 || blockedRiderApi.status === 403, `Got ${blockedRiderApi.status}`);

  // Restore rider for future tests
  await req('POST', `/admin/riders/${riderId}/unblock`, { reason: 'Restore after E2E' }, adminToken);

  // ── Scenarios 17–19: Admin Soft-Deletes Merchant & Preserves History ─────────
  section('Scenarios 17–19: Soft-Delete Merchant & Preserve Historical Records');
  // Register a disposable merchant to soft-delete cleanly
  const tempEmail = `e2e.delmerch.${Date.now()}@quettabazaar.pk`;
  await req('POST', '/auth/register-merchant', {
    ownerName: 'Disposable Merchant',
    email: tempEmail,
    phone: `0333${Date.now().toString().slice(-7)}`,
    password: TEST_PW,
    shopName: 'Temp Delete Shop',
    shopAddress: 'Quetta',
    zone: 'ZONE_A',
    category: 'RESTAURANT',
  });
  const merchList2 = await req('GET', '/admin/merchants?limit=100', null, adminToken);
  const tempMerch = merchList2.data?.data?.find(m => m.user?.email === tempEmail);
  assert('Created disposable merchant for soft-delete test', !!tempMerch?.id);

  const delMerchRes = await req('DELETE', `/admin/merchants/${tempMerch.id}`, { reason: 'Closed shop' }, adminToken);
  assert('17. Admin soft-deletes merchant', delMerchRes.status === 200);

  const delLogin = await req('POST', '/auth/login', { email: tempEmail, password: TEST_PW });
  assert('18. Soft-deleted merchant cannot log in (401)', delLogin.status === 401, `Got ${delLogin.status}`);

  const ordersIntact = await req('GET', '/admin/orders?limit=20', null, adminToken);
  assert('19. Historical order & payment records remain intact', ordersIntact.status === 200 && ordersIntact.data?.data?.length > 0);

  // ── Scenario 20: Unauthorized Users Blocked from Admin Actions ───────────────
  section('Scenario 20: Role Enforcement on Admin Endpoints');
  const unauth1 = await req('POST', `/admin/merchants/${merchantId}/block`, { reason: 'Hack' }, buyer1Token);
  const unauth2 = await req('GET', '/admin/inventory/overview', null, merchantToken);
  assert('20. Non-admin users receive 403 Forbidden on admin endpoints', unauth1.status === 403 && unauth2.status === 403, `Got ${unauth1.status}, ${unauth2.status}`);

  // ── Summary ──────────────────────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(65));
  console.log('  TEST SUMMARY');
  console.log('═'.repeat(65));
  console.log(`  Total: ${passed + failed}  |  ✅ Passed: ${passed}  |  ❌ Failed: ${failed}`);
  if (failed > 0) {
    console.log('\n  Failed tests:');
    results.filter(r => !r.pass).forEach(r => console.log(`    - ${r.label}${r.detail ? ': ' + r.detail : ''}`));
  }
  console.log('═'.repeat(65));
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
