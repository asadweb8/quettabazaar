/**
 * Create all required E2E test accounts directly in DB
 * Run: node seed-e2e-accounts.cjs
 */
'use strict';

const crypto = require('crypto');
const { getE2eTestPassword } = require('./test-support/passwords.cjs');

const BASE = 'http://localhost:4000/api/v1';

async function req(method, path, body, token) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (token) opts.headers['Authorization'] = `Bearer ${token}`;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, data: json };
}

function uid() { return crypto.randomUUID(); }

async function main() {
  console.log('Seeding E2E test accounts via API...\n');
  const pw = getE2eTestPassword();

  // 1. Customer — already created
  const buyerLogin = await req('POST', '/auth/login', { email: 'e2e.buyer@quettabazaar.pk', password: pw });
  const buyerToken = buyerLogin.data?.data?.accessToken;
  console.log('Buyer token:', buyerToken ? '✅' : '❌', buyerLogin.data?.error?.message || '');

  // 2. Try registering rider via API
  const riderReg = await req('POST', '/auth/register-rider', {
    fullName: 'E2E Test Rider',
    email: 'e2e.rider@quettabazaar.pk',
    phone: '03111234567',
    password: pw,
    vehicleType: 'MOTORCYCLE',
    cnic: '5440012345671',
    licenceNumber: 'QTA-2024-E2E',
    zone: 'ZONE_A',
  });
  console.log('Rider register:', riderReg.status, riderReg.data?.error?.message || '');

  // 3. Try registering merchant
  const merchantReg = await req('POST', '/auth/register-merchant', {
    ownerName: 'E2E Test Merchant',
    email: 'e2e.merchant@quettabazaar.pk',
    phone: '03221234567',
    password: pw,
    shopName: 'E2E Test Shop',
    shopAddress: 'Test Street Quetta',
    zone: 'ZONE_A',
    category: 'RESTAURANT',
    description: 'E2E Test',
  });
  console.log('Merchant register:', merchantReg.status, merchantReg.data?.error?.message || '');

  // 4. Test rider login
  const riderLogin = await req('POST', '/auth/login', { email: 'e2e.rider@quettabazaar.pk', password: pw });
  const riderToken = riderLogin.data?.data?.accessToken;
  console.log('Rider login:', riderToken ? '✅' : '❌', riderLogin.data?.error?.message || '');

  // 5. Test merchant login
  const merchantLogin = await req('POST', '/auth/login', { email: 'e2e.merchant@quettabazaar.pk', password: pw });
  const merchantToken = merchantLogin.data?.data?.accessToken;
  console.log('Merchant login:', merchantToken ? '✅' : '❌', merchantLogin.data?.error?.message || '');

  console.log('\nE2E credentials were read from QB_E2E_TEST_PASSWORD and were not printed.');
}

main().catch(console.error);
