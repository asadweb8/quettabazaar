import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.MERCHANT_CNIC_ENCRYPTION_KEY = 'ab'.repeat(32);

const cnicCrypto = await import('../src/modules/merchants/merchantCnicCrypto.js');
const documentStorage = await import('../src/modules/merchants/merchantDocumentStorage.js');
const merchantEligibility = await import('../src/modules/merchants/merchantApplicationEligibility.js');
const riderEligibility = await import('../src/services/riderEligibility.js');
const merchantValidation = await import('../src/modules/auth/auth.validation.js');

function makePng() {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunk = (type: string, data: Buffer) => {
    const header = Buffer.alloc(4);
    header.writeUInt32BE(data.length);
    return Buffer.concat([header, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', Buffer.from([0x78, 0x9c, 0x03, 0x00])),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function makeJpeg() {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00]),
    Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]),
    Buffer.from([0x00, 0xff, 0xd9])
  ]);
}

test('merchant CNIC is encrypted, authenticated, maskable, and fingerprintable', () => {
  const digits = '4210112345671';
  const encrypted = cnicCrypto.encryptMerchantCnic(digits);
  assert.notEqual(encrypted, digits);
  assert.equal(encrypted.includes(digits), false);
  assert.equal(cnicCrypto.decryptMerchantCnic(encrypted), digits);
  assert.equal(cnicCrypto.maskMerchantCnic(digits), '42101-*******-71');
  assert.equal(cnicCrypto.fingerprintMerchantCnic(digits), cnicCrypto.fingerprintMerchantCnic(digits));
  assert.notEqual(cnicCrypto.encryptMerchantCnic(digits), encrypted);
});

test('merchant CNIC rejects invalid numbers and detects ciphertext tampering', () => {
  assert.throws(() => cnicCrypto.normalizeMerchantCnic('not-a-cnic'));
  const encrypted = cnicCrypto.encryptMerchantCnic('4210112345671');
  const tampered = `${encrypted.slice(0, -1)}${encrypted.endsWith('0') ? '1' : '0'}`;
  assert.throws(() => cnicCrypto.decryptMerchantCnic(tampered));
});

test('merchant document validation checks structure, type agreement, and profile image restrictions', () => {
  const png = makePng();
  const jpeg = makeJpeg();
  assert.equal(
    documentStorage.validateMerchantDocumentContent(png, 'image/png', 'PROFILE_PHOTO').mimeType,
    'image/png'
  );
  assert.equal(
    documentStorage.validateMerchantDocumentContent(jpeg, 'image/jpeg', 'CNIC_FRONT').mimeType,
    'image/jpeg'
  );
  assert.throws(() =>
    documentStorage.validateMerchantDocumentContent(png, 'application/pdf', 'CNIC_FRONT')
  );
  assert.throws(() =>
    documentStorage.validateMerchantDocumentContent(Buffer.from('not an image'), 'image/png', 'PROFILE_PHOTO')
  );
  assert.throws(() =>
    documentStorage.validateMerchantDocumentContent(Buffer.alloc(5 * 1024 * 1024 + 1), 'image/png', 'PROFILE_PHOTO')
  );
});

test('merchant application approval requires owner, business, identity, and current approved documents', () => {
  const application = {
    ownerName: 'Test Merchant',
    fatherName: 'Test Parent',
    dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
    residentialAddress: 'House 1, Example Road, Quetta',
    cnicEncrypted: 'encrypted-cnic',
    cnicMasked: '42101-*******-71',
    identityStatus: 'APPROVED',
    businessStatus: 'APPROVED',
    user: { email: 'merchant@example.test', phone: '+923001234567' },
    shop: {
      shopName: 'Example Shop',
      category: 'Food',
      zone: 'Jinnah Road',
      address: 'Shop 1, Example Market, Quetta',
      description: 'A local family-owned food business.',
      contactPhone: '+923001234567',
      openingHours: 'Daily 9:00 AM - 10:00 PM'
    },
    documents: ['PROFILE_PHOTO', 'CNIC_FRONT', 'CNIC_BACK', 'BUSINESS_DOCUMENT'].map((documentType) => ({
      documentType,
      status: 'APPROVED',
      isCurrent: true
    }))
  };

  assert.doesNotThrow(() => merchantEligibility.assertMerchantApplicationVerificationComplete(application));
  assert.throws(
    () => merchantEligibility.assertMerchantApplicationVerificationComplete({
      ...application,
      documents: application.documents.filter((document) => document.documentType !== 'CNIC_BACK')
    }),
    { code: 'MERCHANT_APPLICATION_INCOMPLETE' }
  );
});

test('merchant application schema requires the complete registration details and keeps correction patches partial', () => {
  const completeDetails = {
    ownerName: 'Test Merchant',
    fatherName: 'Test Parent',
    dateOfBirth: '1990-01-01',
    cnicNumber: '4210112345671',
    residentialAddress: 'House 1, Example Road, Quetta',
    shopName: 'Example Shop',
    category: 'Food',
    zone: 'Jinnah Road',
    address: 'Shop 1, Example Market, Quetta',
    description: 'A local family-owned food business.',
    shopPhone: '+923001234567',
    openingHours: 'Daily 9:00 AM - 10:00 PM'
  };

  assert.equal(merchantValidation.merchantApplicationDetailsSchema.safeParse(completeDetails).success, true);
  assert.equal(
    merchantValidation.merchantApplicationDetailsSchema.safeParse({ ...completeDetails, fatherName: undefined }).success,
    false
  );
  assert.deepEqual(
    merchantValidation.merchantApplicationPatchSchema.parse({ openingHours: 'Daily 10:00 AM - 9:00 PM' }),
    { openingHours: 'Daily 10:00 AM - 9:00 PM' }
  );
});

test('rider delivery eligibility requires approved application, identity, licence, and fee', () => {
  const verifiedRider = {
    status: 'APPROVED',
    verificationStatus: 'VERIFIED',
    identityStatus: 'APPROVED',
    licenceStatus: 'APPROVED',
    paymentStatus: 'APPROVED'
  };

  assert.equal(riderEligibility.hasCompleteRiderVerification(verifiedRider), true);
  assert.equal(
    riderEligibility.hasCompleteRiderVerification({ ...verifiedRider, licenceStatus: 'PENDING' }),
    false
  );
  assert.equal(
    riderEligibility.hasCompleteRiderVerification({ ...verifiedRider, paymentStatus: 'NOT_PAID' }),
    false
  );
});
