import crypto from 'crypto';
import { prisma } from './src/lib/prisma.js';
import { hashPassword } from './src/utils/hash.js';
import { createMfaSecret, encryptMfaSecret } from './src/utils/adminMfa.js';

const BASE_URL = 'http://localhost:4000/api/v1';

function generateTotp(secret: string, now = Date.now()): string {
  const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = secret.toUpperCase().replace(/=+$/, '');
  let bits = '';
  for (const ch of clean) {
    const idx = BASE32.indexOf(ch);
    bits += idx.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  const key = Buffer.from(bytes);
  const counter = Math.floor(now / 30000);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', key).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1000000).padStart(6, '0');
}

async function req(
  path: string,
  options: { method?: string; body?: any; token?: string; cookie?: string } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.cookie) headers['Cookie'] = options.cookie;

  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => null);
  const setCookie = res.headers.get('set-cookie') || '';
  return { status: res.status, headers: res.headers, setCookie, data };
}

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, extra?: any) {
  if (cond) {
    console.log(`  PASS: ${label}`);
    passed++;
  } else {
    console.error(`  FAIL: ${label}`, extra ?? '');
    failed++;
  }
}

async function main() {
  const ts = Date.now();
  const testPassword = `SecTest#${crypto.randomBytes(6).toString('hex')}9`;
  const passwordHash = await hashPassword(testPassword);

  const createdUserIds: string[] = [];
  const superSecret = createMfaSecret();
  const adminSecret = createMfaSecret();

  const superEmail = `sec_super_${ts}@quettabazaar.test`;
  const adminEmail = `sec_admin_${ts}@quettabazaar.test`;
  const custEmail = `sec_cust_${ts}@quettabazaar.test`;
  const merchEmail = `sec_merch_${ts}@quettabazaar.test`;
  const riderEmail = `sec_rider_${ts}@quettabazaar.test`;
  const targetEmail = `sec_target_${ts}@quettabazaar.test`;

  try {
    console.log('\n==============================================================');
    console.log('  QUETTABAZAAR ADMIN SECURITY & RBAC VERIFICATION SUITE');
    console.log('==============================================================\n');

    // Provision isolated test users (no existing records touched)
    const superUser = await prisma.user.create({
      data: {
        email: superEmail,
        passwordHash,
        role: 'SUPER_ADMIN',
        isActive: true,
        mfaEnabled: true,
        mfaSecretEnc: encryptMfaSecret(superSecret),
        roles: { create: { role: 'SUPER_ADMIN' } },
        adminAccount: { create: { fullName: 'Sec Super Admin', department: 'Security', isSuperAdmin: true } }
      }
    });
    createdUserIds.push(superUser.id);

    const regularAdmin = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        role: 'ADMIN',
        isActive: true,
        mfaEnabled: true,
        mfaSecretEnc: encryptMfaSecret(adminSecret),
        roles: { create: { role: 'ADMIN' } },
        adminAccount: { create: { fullName: 'Sec Regular Admin', department: 'Ops', isSuperAdmin: false } }
      }
    });
    createdUserIds.push(regularAdmin.id);

    const custUser = await prisma.user.create({
      data: {
        email: custEmail,
        passwordHash,
        role: 'CUSTOMER',
        isActive: true,
        roles: { create: { role: 'CUSTOMER' } },
        customerProfile: { create: { fullName: 'Sec Customer', defaultZone: 'Jinnah Road' } }
      }
    });
    createdUserIds.push(custUser.id);

    const merchUser = await prisma.user.create({
      data: {
        email: merchEmail,
        passwordHash,
        role: 'MERCHANT',
        isActive: true,
        roles: { create: { role: 'MERCHANT' } },
        merchantAccount: {
          create: {
            ownerName: 'Sec Merchant',
            status: 'APPROVED',
            verified: true,
            commissionRate: 12.0
          }
        }
      }
    });
    createdUserIds.push(merchUser.id);

    const riderUser = await prisma.user.create({
      data: {
        email: riderEmail,
        passwordHash,
        role: 'RIDER',
        isActive: true,
        roles: { create: { role: 'RIDER' } },
        riderAccount: {
          create: {
            fullName: 'Sec Rider',
            zone: 'Jinnah Road',
            vehicleType: 'Motorcycle',
            plateNumber: 'QTA-SEC1',
            status: 'APPROVED',
            verificationStatus: 'VERIFIED',
            identityStatus: 'APPROVED',
            licenceStatus: 'APPROVED',
            paymentStatus: 'APPROVED'
          }
        }
      }
    });
    createdUserIds.push(riderUser.id);

    const targetUser = await prisma.user.create({
      data: {
        email: targetEmail,
        passwordHash,
        role: 'CUSTOMER',
        isActive: true,
        roles: { create: { role: 'CUSTOMER' } },
        customerProfile: { create: { fullName: 'Sec Target User', defaultZone: 'Cantt' } }
      }
    });
    createdUserIds.push(targetUser.id);

    // ------------------------------------------------------------------------
    // 1. Prevent Public Admin Registration & Privilege Escalation
    // ------------------------------------------------------------------------
    console.log('[1] Testing Public Admin Registration & Privilege Escalation Blocks');
    for (const ep of ['/auth/register', '/auth/register-customer']) {
      const r1 = await req(ep, {
        method: 'POST',
        body: { email: `esc_${ts}@test.pk`, password: testPassword, fullName: 'Attacker', role: 'ADMIN' }
      });
      assert(r1.status === 403 && r1.data?.error?.code === 'PRIVILEGE_ESCALATION_BLOCKED', `Blocked role=ADMIN on ${ep}`, r1);

      const r2 = await req(ep, {
        method: 'POST',
        body: { email: `esc2_${ts}@test.pk`, password: testPassword, fullName: 'Attacker', role: 'SUPER_ADMIN', isSuperAdmin: true }
      });
      assert(r2.status === 403 && r2.data?.error?.code === 'PRIVILEGE_ESCALATION_BLOCKED', `Blocked role=SUPER_ADMIN on ${ep}`, r2);
    }

    const setupAdminRes = await req('/auth/setup-admin', {
      method: 'POST',
      body: { email: `setup_${ts}@test.pk`, password: testPassword }
    });
    assert(setupAdminRes.status === 404, 'Removed /auth/setup-admin endpoint returns 404', setupAdminRes.status);

    // Log in Customer, Approved Merchant, Approved Rider
    const custLogin = await req('/auth/login', { method: 'POST', body: { email: custEmail, password: testPassword } });
    const merchLogin = await req('/auth/login', { method: 'POST', body: { email: merchEmail, password: testPassword } });
    const riderLogin = await req('/auth/login', { method: 'POST', body: { email: riderEmail, password: testPassword } });

    const custToken = custLogin.data?.data?.accessToken;
    const merchToken = merchLogin.data?.data?.accessToken;
    const riderToken = riderLogin.data?.data?.accessToken;
    assert(Boolean(custToken && merchToken && riderToken), 'Customer, Merchant, and Rider obtained non-admin tokens');

    const applyEsc = await req('/merchants/apply', {
      method: 'POST',
      token: custToken,
      body: { ownerName: 'Esc', shopName: 'Esc Shop', role: 'ADMIN' }
    });
    assert(applyEsc.status === 403 && applyEsc.data?.error?.code === 'PRIVILEGE_ESCALATION_BLOCKED', 'Blocked privilege escalation on /merchants/apply');

    // ------------------------------------------------------------------------
    // 2. Direct API Access Control Across Unauthenticated & Non-Admin Roles
    // ------------------------------------------------------------------------
    console.log('\n[2] Testing Direct Admin API Endpoint Protection');
    const adminEndpoints = [
      '/admin/dashboard',
      '/admin/orders',
      '/admin/users',
      '/admin/riders',
      '/admin/merchants',
      '/admin/customers',
      '/admin/deliveries/overview',
      '/admin/audit-logs',
      '/admin/reviews',
      '/admin/inventory/overview',
      '/admin/payment-configs'
    ];

    for (const ep of adminEndpoints) {
      const unauth = await req(ep);
      assert(unauth.status === 401, `Unauthenticated ${ep} rejected with 401`, unauth.status);
    }

    const forged = await req('/admin/dashboard', { token: 'Bearer.forged.jwt.token' });
    assert(forged.status === 401, 'Forged JWT rejected with 401 on /admin/dashboard');

    for (const [label, tok] of [
      ['CUSTOMER', custToken],
      ['MERCHANT', merchToken],
      ['RIDER', riderToken]
    ] as const) {
      for (const ep of ['/admin/dashboard', '/admin/users', '/admin/merchants', '/admin/riders', '/admin/audit-logs']) {
        const res = await req(ep, { token: tok });
        assert(res.status === 403, `${label} denied access to ${ep} with 403`, res.status);
      }
      const roleGrantAttempt = await req(`/admin/users/${custUser.id}/roles`, {
        method: 'POST',
        token: tok,
        body: { role: 'ADMIN' }
      });
      assert(roleGrantAttempt.status === 403, `${label} blocked from granting ADMIN role with 403`);
    }

    // ------------------------------------------------------------------------
    // 3. Dedicated Admin Login Endpoint, MFA & Non-Admin Rejection
    // ------------------------------------------------------------------------
    console.log('\n[3] Testing Admin Portal Login, MFA Enforcement & Non-Admin Rejection');
    for (const [label, em] of [
      ['CUSTOMER', custEmail],
      ['MERCHANT', merchEmail],
      ['RIDER', riderEmail]
    ] as const) {
      const nonAdminAttempt = await req('/auth/admin/login', {
        method: 'POST',
        body: { identifier: em, password: testPassword }
      });
      assert(
        nonAdminAttempt.status === 403 && nonAdminAttempt.data?.error?.code === 'ADMIN_ACCESS_DENIED',
        `${label} rejected at /auth/admin/login with 403 ADMIN_ACCESS_DENIED`,
        nonAdminAttempt
      );
      assert(!nonAdminAttempt.data?.data?.accessToken, `${label} received no token from /auth/admin/login`);
    }

    // Admin cannot bypass MFA via /auth/login
    const adminUniversalLogin = await req('/auth/login', {
      method: 'POST',
      body: { identifier: superEmail, password: testPassword }
    });
    assert(
      adminUniversalLogin.status === 200 &&
      adminUniversalLogin.data?.data?.mfaRequired === true &&
      !adminUniversalLogin.data?.data?.accessToken,
      'Super Admin /auth/login forces MFA challenge and returns no accessToken'
    );

    // Super Admin dedicated login + wrong MFA + valid MFA
    const superLogin = await req('/auth/admin/login', {
      method: 'POST',
      body: { identifier: superEmail, password: testPassword }
    });
    assert(
      superLogin.status === 200 &&
      superLogin.data?.data?.mfaRequired === true &&
      !superLogin.data?.data?.mfaSecret,
      'Super Admin /auth/admin/login requires MFA and does not expose secret once enrolled'
    );
    const superChallenge = superLogin.data?.data?.mfaChallengeToken;

    const badMfa = await req('/auth/admin/mfa/verify', {
      method: 'POST',
      body: { challengeToken: superChallenge, code: '000000' }
    });
    assert(badMfa.status === 401 && badMfa.data?.error?.code === 'INVALID_MFA_CODE', 'Invalid TOTP MFA code rejected with 401');

    // Verify rotating an admin MFA secret invalidates any pending MFA challenge token
    const pendingAdminEmail = `sec_pending_mfa_${ts}@quettabazaar.test`;
    const oldPendingSecret = createMfaSecret();
    const pendingAdmin = await prisma.user.create({
      data: {
        email: pendingAdminEmail,
        passwordHash,
        role: 'ADMIN',
        isActive: true,
        mfaEnabled: false,
        mfaSecretEnc: encryptMfaSecret(oldPendingSecret),
        roles: { create: { role: 'ADMIN' } },
        adminAccount: { create: { fullName: 'Sec Pending Admin', department: 'Ops', isSuperAdmin: false } }
      }
    });
    createdUserIds.push(pendingAdmin.id);

    const pendingLogin1 = await req('/auth/admin/login', {
      method: 'POST',
      body: { identifier: pendingAdminEmail, password: testPassword }
    });
    assert(
      pendingLogin1.status === 200 &&
      pendingLogin1.data?.data?.mfaEnrollmentRequired === true &&
      Boolean(pendingLogin1.data?.data?.otpauthUrl),
      'Pending admin login returns enrollment otpauthUrl for QR generation'
    );
    const staleChallenge = pendingLogin1.data?.data?.mfaChallengeToken;

    // Rotate secret -> staleChallenge must be rejected
    const rotatedSecret = createMfaSecret();
    await prisma.user.update({
      where: { id: pendingAdmin.id },
      data: { mfaSecretEnc: encryptMfaSecret(rotatedSecret), mfaEnabled: false }
    });

    const staleVerify = await req('/auth/admin/mfa/verify', {
      method: 'POST',
      body: { challengeToken: staleChallenge, code: generateTotp(oldPendingSecret) }
    });
    assert(
      staleVerify.status === 401 && staleVerify.data?.error?.code === 'INVALID_MFA_CHALLENGE',
      'Stale pending MFA challenge invalidated immediately after secret rotation'
    );

    const pendingLogin2 = await req('/auth/admin/login', {
      method: 'POST',
      body: { identifier: pendingAdminEmail, password: testPassword }
    });
    assert(
      pendingLogin2.status === 200 &&
      pendingLogin2.data?.data?.mfaSecret &&
      pendingLogin2.data?.data?.mfaSecret !== oldPendingSecret,
      'Fresh admin sign-in generates a brand-new MFA enrollment secret'
    );
    const freshVerify = await req('/auth/admin/mfa/verify', {
      method: 'POST',
      body: {
        challengeToken: pendingLogin2.data?.data?.mfaChallengeToken,
        code: generateTotp(pendingLogin2.data?.data?.mfaSecret)
      }
    });
    assert(freshVerify.status === 200 && Boolean(freshVerify.data?.data?.accessToken), 'Fresh MFA enrollment succeeds with new secret');

    const superMfa = await req('/auth/admin/mfa/verify', {
      method: 'POST',
      body: { challengeToken: superChallenge, code: generateTotp(superSecret) }
    });
    assert(superMfa.status === 200 && Boolean(superMfa.data?.data?.accessToken), 'Super Admin MFA verification succeeds');
    const superToken = superMfa.data?.data?.accessToken;

    const superDash = await req('/admin/dashboard', { token: superToken });
    assert(superDash.status === 200 && superDash.data?.success === true, 'Super Admin accesses /admin/dashboard after MFA');

    // Regular Admin login + MFA
    const regAdminLogin = await req('/auth/admin/login', {
      method: 'POST',
      body: { identifier: adminEmail, password: testPassword }
    });
    const regAdminMfa = await req('/auth/admin/mfa/verify', {
      method: 'POST',
      body: { challengeToken: regAdminLogin.data?.data?.mfaChallengeToken, code: generateTotp(adminSecret) }
    });
    const regAdminToken = regAdminMfa.data?.data?.accessToken;
    assert(Boolean(regAdminToken), 'Regular ADMIN authenticated via MFA');

    // ------------------------------------------------------------------------
    // 4. Role Isolation & Privilege Escalation Prevention Inside Admin
    // ------------------------------------------------------------------------
    console.log('\n[4] Testing SUPER_ADMIN vs ADMIN Isolation & Role Lifecycle');
    const adminGrantAttempt = await req(`/admin/users/${targetUser.id}/roles`, {
      method: 'POST',
      token: regAdminToken,
      body: { role: 'SUPER_ADMIN' }
    });
    assert(adminGrantAttempt.status === 403, 'Regular ADMIN blocked from granting SUPER_ADMIN role (403)');

    const adminSuspendSuperAttempt = await req(`/admin/users/${superUser.id}/suspend`, {
      method: 'PUT',
      token: regAdminToken,
      body: { isSuspended: true, suspensionReason: 'Escalation test' }
    });
    assert(adminSuspendSuperAttempt.status === 403, 'Regular ADMIN blocked from suspending SUPER_ADMIN (403)');

    const selfSuspend = await req(`/admin/users/${superUser.id}/suspend`, {
      method: 'PUT',
      token: superToken,
      body: { isSuspended: true }
    });
    assert(selfSuspend.status === 403, 'SUPER_ADMIN blocked from suspending self (403)');

    // SUPER_ADMIN grants ADMIN to targetUser -> verifies AdminAccount provisioned + revokes -> verifies primary role & access stripped
    const grantRes = await req(`/admin/users/${targetUser.id}/roles`, {
      method: 'POST',
      token: superToken,
      body: { role: 'ADMIN' }
    });
    assert(grantRes.status === 200, 'SUPER_ADMIN grants ADMIN role to target user');
    const targetAdminAccount = await prisma.adminAccount.findUnique({ where: { userId: targetUser.id } });
    assert(Boolean(targetAdminAccount), 'AdminAccount record automatically provisioned on role grant');

    // Simulate active admin session for targetUser, then revoke ADMIN role -> session must be invalidated immediately
    const targetSec = createMfaSecret();
    await prisma.user.update({
      where: { id: targetUser.id },
      data: { role: 'ADMIN', mfaEnabled: true, mfaSecretEnc: encryptMfaSecret(targetSec) }
    });
    const targetLogin = await req('/auth/admin/login', {
      method: 'POST',
      body: { identifier: targetEmail, password: testPassword }
    });
    const targetMfa = await req('/auth/admin/mfa/verify', {
      method: 'POST',
      body: { challengeToken: targetLogin.data?.data?.mfaChallengeToken, code: generateTotp(targetSec) }
    });
    const targetAdminToken = targetMfa.data?.data?.accessToken;
    assert(Boolean(targetAdminToken), 'Promoted user logged in as ADMIN with MFA');

    const revokeRes = await req(`/admin/users/${targetUser.id}/roles/ADMIN`, {
      method: 'DELETE',
      token: superToken
    });
    assert(revokeRes.status === 200, 'SUPER_ADMIN revokes ADMIN role from target user');

    const targetAfterRevoke = await req('/admin/dashboard', { token: targetAdminToken });
    assert(targetAfterRevoke.status === 401 || targetAfterRevoke.status === 403, 'Revoked admin token immediately denied access', targetAfterRevoke.status);
    const refreshedUserRow = await prisma.user.findUnique({ where: { id: targetUser.id }, select: { role: true } });
    assert(refreshedUserRow?.role === 'CUSTOMER', 'Primary users.role fallback updated away from ADMIN on revocation', refreshedUserRow);

    // ------------------------------------------------------------------------
    // 5. Session Expiration / Logout Revocation
    // ------------------------------------------------------------------------
    console.log('\n[5] Testing Admin Session Revocation & Logout');
    const logoutRes = await req('/auth/logout', { method: 'POST', token: regAdminToken });
    assert(logoutRes.status === 200, 'Regular ADMIN logout returns 200');
    const afterLogout = await req('/admin/dashboard', { token: regAdminToken });
    assert(afterLogout.status === 401, 'Logged-out ADMIN token immediately rejected with 401');

    // ------------------------------------------------------------------------
    // 6. Rate Limiting on Admin Login
    // ------------------------------------------------------------------------
    console.log('\n[6] Testing Admin Login Rate Limiting');
    const rateTarget = `sec_ratelimit_${ts}@quettabazaar.test`;
    let got429 = false;
    for (let i = 1; i <= 7; i++) {
      const attempt = await req('/auth/admin/login', {
        method: 'POST',
        body: { identifier: rateTarget, password: 'WrongPassword123!' }
      });
      if (attempt.status === 429) {
        got429 = true;
        assert(Boolean(attempt.headers.get('retry-after')), 'Rate-limited 429 includes Retry-After header');
        break;
      }
    }
    assert(got429, 'Admin login enforces rate limiting (429 TOO_MANY_REQUESTS) after 5 attempts');

    // ------------------------------------------------------------------------
    // 7. Audit Logging Verification
    // ------------------------------------------------------------------------
    console.log('\n[7] Testing Security Audit Logs Coverage');
    const logsRes = await req('/admin/audit-logs?limit=100', { token: superToken });
    assert(logsRes.status === 200 && Array.isArray(logsRes.data?.data), 'Admin retrieved security audit logs');
    const actions = new Set((logsRes.data?.data || []).map((l: any) => l.action));
    for (const expectedAction of [
      'PRIVILEGE_ESCALATION_ATTEMPT',
      'UNAUTHORIZED_ADMIN_API_TOKEN',
      'UNAUTHORIZED_ADMIN_API_ACCESS',
      'ADMIN_PORTAL_UNAUTHORIZED_ROLE',
      'ADMIN_MFA_FAILED',
      'ADMIN_LOGIN_MFA',
      'ADMIN_LOGOUT',
      'ADMIN_LOGIN_FAILED',
      'ADMIN_LOGIN_RATE_LIMITED',
      'USER_ROLE_GRANTED',
      'USER_ROLE_REVOKED'
    ]) {
      assert(actions.has(expectedAction), `Audit log recorded ${expectedAction}`);
    }

    console.log(`\nSUMMARY: ${passed} passed, ${failed} failed\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    // Cleanup only isolated test records created during this run
    if (createdUserIds.length > 0) {
      await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.adminAuditLog.deleteMany({
        where: {
          OR: [
            { adminUserId: { in: createdUserIds } },
            { targetId: { in: createdUserIds } },
            { details: { contains: String(ts) } }
          ]
        }
      });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
