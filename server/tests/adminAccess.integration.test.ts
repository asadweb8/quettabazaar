import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, test } from 'node:test';
import { prisma } from '../src/lib/prisma.js';

const API = 'http://localhost:4000/api/v1';
const createdUserIds: string[] = [];

async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  return {
    status: response.status,
    body: await response.json().catch(() => null)
  };
}

async function register(path: string, payload: Record<string, string>) {
  const response = await request(path, { method: 'POST', body: JSON.stringify(payload) });
  assert.equal(response.status, 201);
  const user = response.body.data.user;
  createdUserIds.push(user.id);
  return { user, token: response.body.data.accessToken as string };
}

test('admin APIs reject all non-admin roles and expired sessions', async () => {
  const suffix = crypto.randomUUID();
  const password = 'TestPassword42!';
  const customer = await register('/auth/register-customer', {
    email: `admin-security-${suffix}@example.test`,
    password,
    fullName: 'Security Test Customer'
  });
  const merchant = await register('/auth/register-merchant', {
    email: `admin-security-merchant-${suffix}@example.test`,
    phone: `+92300${String(Date.now()).slice(-7)}`,
    password,
    ownerName: 'Security Test Merchant',
    fatherName: 'Security Test Parent',
    dateOfBirth: '1990-01-01',
    cnicNumber: '4210112345671',
    residentialAddress: 'House 1, Security Test Road, Quetta',
    shopName: 'Security Test Shop',
    category: 'Food',
    zone: 'Jinnah Road',
    address: 'Shop 1, Security Test Market, Quetta',
    description: 'A test shop for security integration checks.',
    shopPhone: '+923001234567',
    openingHours: 'Daily 9 AM to 9 PM'
  });
  const rider = await register('/auth/register-rider', {
    email: `admin-security-rider-${suffix}@example.test`,
    phone: `+92301${String(Date.now()).slice(-7)}`,
    password,
    fullName: 'Security Test Rider',
    zone: 'Jinnah Road'
  });

  for (const account of [customer, merchant, rider]) {
    const response = await request('/admin/dashboard', {
      headers: { Authorization: `Bearer ${account.token}` }
    });
    assert.equal(response.status, 403);
  }

  const promotionAttempt = await request(`/admin/users/${customer.user.id}/roles`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${customer.token}` },
    body: JSON.stringify({ role: 'SUPER_ADMIN' })
  });
  assert.equal(promotionAttempt.status, 403);

  const anonymousAdminRequest = await request('/admin/dashboard');
  assert.equal(anonymousAdminRequest.status, 401);

  const publicBootstrapAttempt = await request('/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify({ email: `attacker-${suffix}@example.test`, password, fullName: 'Attacker' })
  });
  assert.equal(publicBootstrapAttempt.status, 404);

  const forgotResponse = await request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ identifier: customer.user.email })
  });
  assert.equal(forgotResponse.status, 200);
  assert.equal(Object.prototype.hasOwnProperty.call(forgotResponse.body, 'resetToken'), false);

  const session = await prisma.session.findUnique({ where: { token: customer.token } });
  assert.ok(session);
  await prisma.session.update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const expiredSessionRequest = await request('/auth/me', {
    headers: { Authorization: `Bearer ${customer.token}` }
  });
  assert.equal(expiredSessionRequest.status, 401);
});

after(async () => {
  if (createdUserIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await prisma.$disconnect();
});
