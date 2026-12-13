import crypto from 'crypto';
import { AppError } from '../../middleware/errorHandler.js';

function getMerchantCnicKey(): Buffer {
  const configuredKey = process.env.MERCHANT_CNIC_ENCRYPTION_KEY;
  if (!configuredKey) {
    throw new AppError(
      'Merchant CNIC encryption is not configured.',
      503,
      'MERCHANT_CNIC_ENCRYPTION_NOT_CONFIGURED'
    );
  }
  if (!/^[a-fA-F0-9]{64}$/.test(configuredKey)) {
    throw new AppError(
      'Merchant CNIC encryption configuration is invalid.',
      503,
      'MERCHANT_CNIC_ENCRYPTION_MISCONFIGURED'
    );
  }
  return Buffer.from(configuredKey, 'hex');
}

export function normalizeMerchantCnic(value: string): string {
  if (!/^[0-9 -]+$/.test(value)) {
    throw new AppError('CNIC number must contain only digits and optional separators.', 400, 'INVALID_CNIC');
  }
  const digits = value.replace(/[ -]/g, '');
  if (!/^\d{13}$/.test(digits)) {
    throw new AppError('CNIC number must contain exactly 13 digits.', 400, 'INVALID_CNIC');
  }
  return digits;
}

export function maskMerchantCnic(digits: string): string {
  return `${digits.slice(0, 5)}-*******-${digits.slice(-2)}`;
}

export function encryptMerchantCnic(digits: string): string {
  const key = getMerchantCnicKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from('quettabazaar:merchant-cnic:v1'));
  const ciphertext = Buffer.concat([cipher.update(digits, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${ciphertext.toString('hex')}`;
}

export function decryptMerchantCnic(payload: string): string {
  try {
    const [version, ivHex, tagHex, ciphertextHex, extra] = payload.split(':');
    if (version !== 'v1' || !ivHex || !tagHex || !ciphertextHex || extra !== undefined) {
      throw new Error('Invalid encrypted payload.');
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', getMerchantCnicKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAAD(Buffer.from('quettabazaar:merchant-cnic:v1'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextHex, 'hex')),
      decipher.final()
    ]).toString('utf8');
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('Stored merchant CNIC failed integrity verification.', 500, 'MERCHANT_CNIC_DECRYPTION_FAILED');
  }
}

export function fingerprintMerchantCnic(digits: string): string {
  const lookupKey = Buffer.from(
    crypto.hkdfSync('sha256', getMerchantCnicKey(), Buffer.alloc(0), 'quettabazaar:merchant-cnic-lookup:v1', 32)
  );
  return crypto.createHmac('sha256', lookupKey).update(digits, 'utf8').digest('hex');
}
