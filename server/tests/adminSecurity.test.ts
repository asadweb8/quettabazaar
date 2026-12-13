import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';

const mfa = await import('../src/utils/adminMfa.js');

function decodeBase32(secret: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of secret) bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(parseInt(bits.slice(index, index + 8), 2));
  }
  return Buffer.from(bytes);
}

function totp(secret: string, timestamp: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(timestamp / 30000)));
  const digest = crypto.createHmac('sha1', decodeBase32(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

test('administrator MFA secret is encrypted and round-trips securely', () => {
  const secret = mfa.createMfaSecret();
  const encrypted = mfa.encryptMfaSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(mfa.decryptMfaSecret(encrypted), secret);
});

test('administrator TOTP accepts a valid code and rejects invalid input', () => {
  const secret = mfa.createMfaSecret();
  const now = 1_800_000_000_000;
  assert.equal(mfa.verifyTotp(secret, totp(secret, now), now), true);
  assert.equal(mfa.verifyTotp(secret, 'abcdef', now), false);
  assert.equal(mfa.verifyTotp(secret, '0000000', now), false);
});

test('MFA challenge is bound to an administrator user ID', () => {
  const token = mfa.createMfaChallenge('administrator-id');
  assert.equal(mfa.verifyMfaChallenge(token), 'administrator-id');
  assert.throws(() => mfa.verifyMfaChallenge('invalid-token'));
});
