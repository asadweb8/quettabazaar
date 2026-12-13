import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function createMfaSecret(): string {
  const bytes = crypto.randomBytes(20);
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  let secret = '';
  for (let i = 0; i < bits.length; i += 5) {
    secret += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  }
  return secret;
}

function decodeBase32(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/=+$/, '');
  let bits = '';
  for (const char of clean) {
    const value = BASE32.indexOf(char);
    if (value < 0) throw new Error('Invalid MFA secret.');
    bits += value.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function encryptMfaSecret(secret: string): string {
  const key = crypto.createHash('sha256').update(env.JWT_REFRESH_SECRET).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64');
}

export function decryptMfaSecret(value: string): string {
  const data = Buffer.from(value, 'base64');
  const key = crypto.createHash('sha256').update(env.JWT_REFRESH_SECRET).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}

export function verifyTotp(secret: string, code: string, now = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const key = decodeBase32(secret);
  const counter = Math.floor(now / 30000);
  for (let offset = -1; offset <= 1; offset++) {
    const buffer = Buffer.alloc(8);
    buffer.writeBigUInt64BE(BigInt(counter + offset));
    const digest = crypto.createHmac('sha1', key).update(buffer).digest();
    const index = digest[digest.length - 1] & 0x0f;
    const binary = digest.readUInt32BE(index) & 0x7fffffff;
    const expected = String(binary % 1000000).padStart(6, '0');
    if (crypto.timingSafeEqual(Buffer.from(code), Buffer.from(expected))) return true;
  }
  return false;
}

export function secretFingerprint(encryptedSecret: string): string {
  return crypto.createHash('sha256').update(encryptedSecret).digest('hex').slice(0, 16);
}

export function buildOtpAuthUri(email: string, secret: string): string {
  const issuer = 'QuettaBazaar Admin';
  const label = `${issuer}:${email}`;
  return `otpauth://totp/${encodeURIComponent(label)}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function createMfaChallenge(userId: string, encryptedSecret: string): string {
  return jwt.sign(
    { sub: userId, purpose: 'admin-mfa', sec: secretFingerprint(encryptedSecret) },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '10m' }
  );
}

export function verifyMfaChallenge(token: string): { userId: string; sec: string } {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as jwt.JwtPayload;
  if (payload.purpose !== 'admin-mfa' || typeof payload.sub !== 'string' || typeof payload.sec !== 'string') {
    throw new Error('Invalid MFA challenge.');
  }
  return { userId: payload.sub, sec: payload.sec };
}
