/**
 * Comprehensive End-to-End Verification:
 * QuettaBazaar Rider Registration, Identity Verification, PKR 5,000 Fee,
 * Private Document Security, Strict Activation, Digital ID Card & QR Security.
 */
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');
const { createTestPassword } = require('./test-support/passwords.cjs');

const prisma = new PrismaClient();
const API_BASE = 'http://localhost:4000/api/v1';
const TEST_ADMIN_PASSWORD = process.env.QB_TEST_ADMIN_PASSWORD;
if (!TEST_ADMIN_PASSWORD) {
  throw new Error('QB_TEST_ADMIN_PASSWORD must be set for the rider verification lifecycle test');
}

// Valid 1x1 PNG data URL for secure upload tests
const SAMPLE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function req(method, endpoint, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${endpoint}`, {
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
  const riderPassword = createTestPassword();
  console.log('\n=====================================================================');
  console.log(' QuettaBazaar Rider Verification, Fee & Digital ID Card E2E Suite');
  console.log('=====================================================================\n');

  // Wait briefly for server readiness
  let healthy = false;
  for (let i = 0; i < 10; i++) {
    try {
      const h = await fetch(`${API_BASE}/health`);
      if (h.status === 200) {
        healthy = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 800));
  }
  assert(healthy, 'TEST 1: Backend API health is 200 OK');

  // 2. Register a new rider account
  const ts = Date.now();
  const riderEmail = `full.verify.rider.${ts}@quettabazaar.pk`;
  const riderPhone = `0335${ts.toString().slice(-7)}`;
  const reg = await req('POST', '/auth/register-rider', {
    email: riderEmail,
    phone: riderPhone,
    password: riderPassword,
    fullName: 'Saadullah Kakar',
    zone: 'Satellite Town',
    vehicleType: 'Honda CG 125'
  });
  const riderToken = reg.body?.data?.accessToken;
  const riderId = reg.body?.data?.user?.riderAccount?.id;
  assert(reg.status === 201 && !!riderToken && !!riderId, `TEST 2: Rider account created (${riderEmail})`);

  // 3. Submit full multi-step application (Personal + Identity + Unregistered Motorcycle test)
  const submitRes = await req(
    'POST',
    '/rider-onboarding/submit-application',
    {
      submitMode: 'SUBMIT',
      fullName: 'Saadullah Kakar',
      fatherName: 'Haji Noorullah Kakar',
      dateOfBirth: '1997-04-12',
      residentialAddress: 'House 14, Block B, Satellite Town, Quetta',
      zone: 'Satellite Town',
      profilePhoto: SAMPLE_PNG,
      cnicNumber: '54400-9876543-1',
      cnicFront: SAMPLE_PNG,
      cnicBack: SAMPLE_PNG,
      licenceNumber: `QTA-DL-${ts.toString().slice(-5)}`,
      licenceExpiry: '2030-12-31',
      licenceFront: SAMPLE_PNG,
      licenceBack: SAMPLE_PNG,
      motorcycleMake: 'Honda',
      motorcycleModel: 'CG 125',
      motorcycleYear: 2024,
      isRegistered: false,
      ownershipType: 'PERSONALLY_OWNED'
    },
    riderToken
  );
  assert(
    submitRes.status === 200 &&
      submitRes.body?.data?.status === 'PENDING' &&
      submitRes.body?.data?.age >= 25 &&
      submitRes.body?.data?.flaggedUnregistered === true &&
      String(submitRes.body?.data?.applicationRef).startsWith('QBR-'),
    `TEST 3: Multi-step application saved (Ref=${submitRes.body?.data?.applicationRef}, flaggedUnregistered=true)`
  );

  // 4. Verify MySQL persistence, encrypted CNIC, and private file storage
  const dbRider = await prisma.riderAccount.findUnique({ where: { id: riderId } });
  const privateDir = path.resolve(__dirname, 'private_uploads', 'rider_docs');
  const photoExists = dbRider?.profilePhotoPath && fs.existsSync(path.join(privateDir, dbRider.profilePhotoPath));
  assert(
    !!dbRider &&
      !!dbRider.cnicEncrypted &&
      !dbRider.cnicEncrypted.includes('9876543') &&
    dbRider.cnicMasked === '54400-****543-1' &&
      photoExists,
    'TEST 4: CNIC encrypted (AES-256-GCM), masked in DB, and documents stored in private directory'
  );

  // 5. Verify payment methods are disabled by default & reject payment submission
  // Ensure clean state first (in case previous run enabled EASYPAISA)
  await prisma.paymentMethodConfig.updateMany({ data: { isEnabled: false } });
  const pmRes = await req('GET', '/rider-onboarding/payment-methods');
  const allDisabled = pmRes.body?.data?.methods?.every((m) => m.isEnabled === false && m.accountNumberOrIban === null);
  const blockedPay = await req(
    'POST',
    '/rider-onboarding/submit-payment',
    {
      paymentMethod: 'EASYPAISA',
      transactionId: `TX-${ts}`,
      paymentDate: '2026-11-27',
      receiptImage: SAMPLE_PNG
    },
    riderToken
  );
  assert(
    pmRes.status === 200 && allDisabled && blockedPay.status === 400,
    'TEST 5: Payment methods disabled by default with no invented account numbers & payment submission rejected'
  );

  // 6. Admin logs in, inspects rider details & private document, and checks non-admin RBAC block
  const adminLogin = await req('POST', '/auth/login', {
    identifier: 'admin@bazaarquetta.pk',
    password: TEST_ADMIN_PASSWORD
  });
  const adminToken = adminLogin.body?.data?.accessToken;
  const nonAdminDocAttempt = await fetch(`${API_BASE}/admin/riders/${riderId}/document/cnicFront`, {
    headers: { Authorization: `Bearer ${riderToken}` }
  });
  const adminDetails = await req('GET', `/admin/riders/${riderId}/details`, null, adminToken);
  const adminDocRes = await fetch(`${API_BASE}/admin/riders/${riderId}/document/cnicFront`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(
    nonAdminDocAttempt.status === 403 &&
      adminDetails.status === 200 &&
      adminDetails.body?.data?.cnicFullRestricted === '5440098765431' &&
      adminDocRes.status === 200,
    'TEST 6: Private documents blocked for non-admins (403) and securely viewable by Admin (200)'
  );

  // 7. Admin approves Application + Identity + Licence WITHOUT payment -> Rider must NOT be activated!
  await req(
    'PUT',
    `/admin/riders/${riderId}/verify`,
    { applicationStatus: 'APPROVED', identityStatus: 'APPROVED', licenceStatus: 'APPROVED' },
    adminToken
  );
  const prePayApp = await req('GET', '/rider-onboarding/my-application', null, riderToken);
  const prePayToggle = await req('PUT', '/rider-portal/toggle-online', { isOnline: true }, riderToken);
  assert(
    prePayApp.body?.data?.idCardEligible === false &&
      prePayApp.body?.data?.riderCode === null &&
      prePayToggle.status === 403,
    'TEST 7: Strict activation enforced — without PKR 5,000 fee approval, Rider ID is NOT issued and delivery toggle is blocked (403)'
  );

  // 8. Admin configures official Easypaisa account, rider submits PKR 5,000 payment, Admin approves payment
  await req(
    'PUT',
    '/admin/payment-configs/EASYPAISA',
    {
      isEnabled: true,
      accountTitle: 'QuettaBazaar Official',
      accountNumberOrIban: '03000000000',
      bankOrProviderName: 'Easypaisa Merchant',
      instructions: 'Send PKR 5,000 and upload screenshot.'
    },
    adminToken
  );
  const paySub = await req(
    'POST',
    '/rider-onboarding/submit-payment',
    {
      paymentMethod: 'EASYPAISA',
      transactionId: `EP-${ts}`,
      paymentDate: '2026-11-27',
      receiptImage: SAMPLE_PNG
    },
    riderToken
  );
  const paymentId = paySub.body?.data?.id;
  const payApprove = await req(
    'PUT',
    `/admin/rider-payments/${paymentId}/verify`,
    { decision: 'APPROVED', reviewNotes: 'Verified in Easypaisa statement' },
    adminToken
  );
  // Attempt duplicate payment approval -> must fail with 409
  const dupApprove = await req(
    'PUT',
    `/admin/rider-payments/${paymentId}/verify`,
    { decision: 'APPROVED' },
    adminToken
  );
  assert(
    paySub.status === 201 &&
      payApprove.status === 200 &&
      payApprove.body?.data?.rider?.verificationStatus === 'VERIFIED' &&
      !!payApprove.body?.data?.rider?.riderCode &&
      dupApprove.status === 409,
    `TEST 8: Payment verified, Rider ID (${payApprove.body?.data?.rider?.riderCode}) issued, duplicate payment approval blocked (409)`
  );

  // 9. Activated rider can now go online, and QR verification exposes ONLY safe public fields
  const onlineOk = await req('PUT', '/rider-portal/toggle-online', { isOnline: true }, riderToken);
  const qrToken = payApprove.body?.data?.rider?.qrVerifyToken;
  const qrPublic = await req('GET', `/rider-onboarding/verify-card/${qrToken}`);
  const qrJsonStr = JSON.stringify(qrPublic.body?.data || {});
  assert(
    onlineOk.status === 200 &&
      qrPublic.status === 200 &&
      qrPublic.body?.data?.accountStatus === 'ACTIVE' &&
      !qrJsonStr.includes('54400') &&
      !qrJsonStr.includes(riderPhone) &&
      !qrJsonStr.includes('Satellite Town, Quetta'),
    'TEST 9: Activated rider can go online (200) and public QR endpoint hides CNIC/phone/address'
  );

  // 10. Audit log check + existing rider login continuity
  const auditRes = await req('GET', '/admin/audit-logs', null, adminToken);
  const dedicatedRiderLogin = await req('POST', '/auth/login', {
    identifier: riderEmail,
    password: riderPassword
  });
  // Disable test payment config back to clean default state
  await req('PUT', '/admin/payment-configs/EASYPAISA', { isEnabled: false }, adminToken);

  assert(
    auditRes.status === 200 &&
      Array.isArray(auditRes.body?.data) &&
      auditRes.body.data.length > 0 &&
      dedicatedRiderLogin.status === 200,
    'TEST 10: Admin audit logs recorded and dedicated rider login continues working'
  );

  await prisma.$disconnect();

  console.log('\n=====================================================================');
  console.log(` RESULTS: ${passed} passed, ${failed} failed`);
  console.log('=====================================================================\n');
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Test runner error:', err);
  process.exit(1);
});
