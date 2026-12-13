'use strict';

const { randomBytes } = require('node:crypto');

function createTestPassword() {
  return `${randomBytes(24).toString('hex')}Aa1!`;
}

function getSeedPassword() {
  const password = process.env.QB_SEED_PASSWORD;
  if (!password) {
    throw new Error('QB_SEED_PASSWORD must be set to run tests that sign in to seeded accounts.');
  }
  return password;
}

function getE2eTestPassword() {
  const password = process.env.QB_E2E_TEST_PASSWORD;
  if (!password) {
    throw new Error('QB_E2E_TEST_PASSWORD must be set to run tests that sign in to E2E accounts.');
  }
  return password;
}

module.exports = { createTestPassword, getSeedPassword, getE2eTestPassword };
