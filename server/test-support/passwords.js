import { randomBytes } from 'node:crypto';

export function createTestPassword() {
  return `${randomBytes(24).toString('hex')}Aa1!`;
}

export function getSeedPassword() {
  const password = process.env.QB_SEED_PASSWORD;
  if (!password) {
    throw new Error('QB_SEED_PASSWORD must be set to run tests that sign in to seeded accounts.');
  }
  return password;
}
