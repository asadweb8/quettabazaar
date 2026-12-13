import crypto from 'crypto';
import { prisma } from '../../lib/prisma.js';
import { hashPassword, comparePassword } from '../../utils/hash.js';
import { generateApplicationRef } from '../../services/riderVerificationService.js';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../../utils/jwt.js';
import { AppError } from '../../middleware/errorHandler.js';
import { registerMerchantSchema, registerRiderSchema } from './auth.validation.js';
import {
  buildOtpAuthUri,
  createMfaChallenge,
  createMfaSecret,
  decryptMfaSecret,
  encryptMfaSecret,
  secretFingerprint,
  verifyMfaChallenge,
  verifyTotp
} from '../../utils/adminMfa.js';
import { recordAdminAudit } from '../../services/riderVerificationService.js';
import {
  createAuthenticatedMerchantApplication,
  createPublicMerchantApplication
} from '../merchants/merchantApplication.service.js';

export class AuthService {
  /**
   * Universal Login supporting Email OR Phone Number
   */
  static async login(data: {
    email?: string;
    phone?: string;
    identifier?: string;
    password: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const rawIdentifier = (data.identifier || data.email || data.phone || '').trim();
    if (!rawIdentifier) {
      throw new AppError('Email or phone number is required.', 400, 'MISSING_IDENTIFIER');
    }
    if (!data.password) {
      throw new AppError('Password is required.', 400, 'MISSING_PASSWORD');
    }

    // Match by email or phone
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: rawIdentifier.toLowerCase() },
          { phone: rawIdentifier }
        ]
      },
      include: {
        roles: true,
        customerProfile: true,
        merchantAccount: { include: { shop: true } },
        riderAccount: true,
        adminAccount: true
      }
    });

    if (!user || !user.isActive || user.isDeleted) {
      throw new AppError('Invalid credentials or account has been deleted/deactivated.', 401, 'INVALID_CREDENTIALS');
    }

    if (user.isSuspended) {
      throw new AppError(
        `Account has been blocked/suspended: ${user.suspensionReason || 'Contact platform administration.'}`,
        403,
        'ACCOUNT_SUSPENDED'
      );
    }

    const isMatch = await comparePassword(data.password, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid email/phone or password.', 401, 'INVALID_CREDENTIALS');
    }

    // Determine all active roles
    const allRoles = Array.from(new Set([user.role, ...user.roles.map((r) => r.role)]));
    const isAdmin = allRoles.some((role) => role === 'ADMIN' || role === 'SUPER_ADMIN');

    if (isAdmin) {
      if (!user.adminAccount) {
        await recordAdminAudit({
          adminUserId: user.id,
          action: 'ADMIN_PROFILE_MISSING_BLOCK',
          targetType: 'USER',
          targetId: user.id,
          details: 'Admin role present without provisioned AdminAccount.',
          ipAddress: data.ipAddress
        }).catch(() => {});
        throw new AppError('Administrator profile is not provisioned for this account.', 403, 'ADMIN_ACCESS_DENIED');
      }

      let encryptedSecret = user.mfaSecretEnc;
      if (!encryptedSecret) {
        encryptedSecret = encryptMfaSecret(createMfaSecret());
        await prisma.user.update({
          where: { id: user.id },
          data: { mfaSecretEnc: encryptedSecret, mfaEnabled: false }
        });
      }

      const mfaChallengeToken = createMfaChallenge(user.id, encryptedSecret);
      if (!user.mfaEnabled) {
        const secret = decryptMfaSecret(encryptedSecret);
        return {
          mfaRequired: true,
          mfaEnrollmentRequired: true,
          mfaChallengeToken,
          mfaSecret: secret,
          otpauthUrl: buildOtpAuthUri(user.email, secret),
          user: { id: user.id, email: user.email }
        };
      }

      return {
        mfaRequired: true,
        mfaEnrollmentRequired: false,
        mfaChallengeToken,
        user: { id: user.id, email: user.email }
      };
    }

    // Session expiration (7 days)
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const payload = {
      userId: user.id,
      role: user.role,
      roles: allRoles,
      email: user.email
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    // ── SINGLE ACTIVE SESSION: invalidate all previous sessions for this user
    await prisma.session.deleteMany({ where: { userId: user.id } });

    // Save new session in database for revocation tracking
    await prisma.session.create({
      data: {
        userId: user.id,
        token: accessToken,
        refreshTokenHash: crypto.createHash('sha256').update(refreshToken).digest('hex'),
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        expiresAt
      }
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        roles: allRoles,
        emailVerified: user.emailVerified,
        isSuspended: user.isSuspended,
        customerProfile: user.customerProfile,
        merchantAccount: user.merchantAccount,
        riderAccount: user.riderAccount,
        adminAccount: user.adminAccount
      }
    };
  }

  /**
   * Dedicated Administrator Login (Strictly ADMIN / SUPER_ADMIN + MFA + Audit Logged)
   * Never issues a session or token for non-admin roles or unverified MFA.
   */
  static async adminLogin(data: {
    email?: string;
    phone?: string;
    identifier?: string;
    password: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const rawIdentifier = (data.identifier || data.email || data.phone || '').trim();
    if (!rawIdentifier) {
      throw new AppError('Administrator email or phone number is required.', 400, 'MISSING_IDENTIFIER');
    }
    if (!data.password) {
      throw new AppError('Password is required.', 400, 'MISSING_PASSWORD');
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: rawIdentifier.toLowerCase() },
          { phone: rawIdentifier }
        ]
      },
      include: {
        roles: true,
        adminAccount: true
      }
    });

    if (!user || !user.isActive || user.isDeleted) {
      await recordAdminAudit({
        adminUserId: user?.id || 'ANONYMOUS',
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'SECURITY',
        targetId: user?.id || rawIdentifier.slice(0, 36),
        details: JSON.stringify({ identifier: rawIdentifier, reason: 'USER_NOT_FOUND_OR_INACTIVE' }),
        ipAddress: data.ipAddress
      }).catch(() => {});
      throw new AppError('Invalid administrator credentials.', 401, 'INVALID_CREDENTIALS');
    }

    if (user.isSuspended) {
      await recordAdminAudit({
        adminUserId: user.id,
        action: 'ADMIN_LOGIN_SUSPENDED',
        targetType: 'USER',
        targetId: user.id,
        details: JSON.stringify({ email: user.email, reason: user.suspensionReason }),
        ipAddress: data.ipAddress
      }).catch(() => {});
      throw new AppError(
        `Account has been blocked/suspended: ${user.suspensionReason || 'Contact platform administration.'}`,
        403,
        'ACCOUNT_SUSPENDED'
      );
    }

    const isMatch = await comparePassword(data.password, user.passwordHash);
    if (!isMatch) {
      await recordAdminAudit({
        adminUserId: user.id,
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'USER',
        targetId: user.id,
        details: JSON.stringify({ email: user.email, reason: 'INVALID_PASSWORD' }),
        ipAddress: data.ipAddress
      }).catch(() => {});
      throw new AppError('Invalid administrator credentials.', 401, 'INVALID_CREDENTIALS');
    }

    const allRoles = Array.from(new Set([user.role, ...user.roles.map((r) => r.role)]));
    const isAdmin = allRoles.some((role) => role === 'ADMIN' || role === 'SUPER_ADMIN');

    if (!isAdmin || !user.adminAccount) {
      await recordAdminAudit({
        adminUserId: user.id,
        action: 'ADMIN_PORTAL_UNAUTHORIZED_ROLE',
        targetType: 'SECURITY',
        targetId: user.id,
        details: JSON.stringify({
          email: user.email,
          roles: allRoles,
          hasAdminAccount: Boolean(user.adminAccount),
          userAgent: data.userAgent
        }),
        ipAddress: data.ipAddress
      }).catch(() => {});
      throw new AppError(
        'Access denied. Only explicitly authorized ADMIN and SUPER_ADMIN accounts may enter this portal.',
        403,
        'ADMIN_ACCESS_DENIED'
      );
    }

    let encryptedSecret = user.mfaSecretEnc;
    if (!encryptedSecret) {
      encryptedSecret = encryptMfaSecret(createMfaSecret());
      await prisma.user.update({
        where: { id: user.id },
        data: { mfaSecretEnc: encryptedSecret, mfaEnabled: false }
      });
    }

    const mfaChallengeToken = createMfaChallenge(user.id, encryptedSecret);
    await recordAdminAudit({
      adminUserId: user.id,
      action: 'ADMIN_MFA_CHALLENGE_ISSUED',
      targetType: 'USER',
      targetId: user.id,
      details: JSON.stringify({ enrollmentRequired: !user.mfaEnabled }),
      ipAddress: data.ipAddress
    }).catch(() => {});

    if (!user.mfaEnabled) {
      const secret = decryptMfaSecret(encryptedSecret);
      return {
        mfaRequired: true,
        mfaEnrollmentRequired: true,
        mfaChallengeToken,
        mfaSecret: secret,
        otpauthUrl: buildOtpAuthUri(user.email, secret),
        user: { id: user.id, email: user.email }
      };
    }

    return {
      mfaRequired: true,
      mfaEnrollmentRequired: false,
      mfaChallengeToken,
      user: { id: user.id, email: user.email }
    };
  }

  /**
   * Customer Self-Registration
   */
  static async registerCustomer(data: {
    email: string;
    phone?: string;
    password: string;
    fullName: string;
    defaultZone?: string;
  }) {
    const normalizedEmail = data.email.trim().toLowerCase();
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { email: normalizedEmail },
          ...(data.phone ? [{ phone: data.phone.trim() }] : [])
        ]
      }
    });

    if (existing) {
      if (existing.email === normalizedEmail) {
        throw new AppError(
          'This email is already registered. Please log in instead.',
          409,
          'USER_EXISTS'
        );
      }
      throw new AppError(
        'This phone number is already registered. Please log in instead.',
        409,
        'USER_EXISTS'
      );
    }

    const passwordHash = await hashPassword(data.password);
    const verificationToken = crypto.randomBytes(32).toString('hex');

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          phone: data.phone ? data.phone.trim() : null,
          passwordHash,
          role: 'CUSTOMER',
          verificationToken
        }
      });

      await tx.userRoleAssignment.create({
        data: {
          userId: user.id,
          role: 'CUSTOMER'
        }
      });

      const profile = await tx.customerProfile.create({
        data: {
          userId: user.id,
          fullName: data.fullName,
          defaultZone: data.defaultZone || 'Jinnah Road'
        }
      });

      return { user, profile };
    });

    const payload = {
      userId: result.user.id,
      role: 'CUSTOMER',
      roles: ['CUSTOMER'],
      email: result.user.email
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await prisma.session.create({
      data: {
        userId: result.user.id,
        token: accessToken,
        refreshTokenHash: crypto.createHash('sha256').update(refreshToken).digest('hex'),
        expiresAt
      }
    });

    return {
      accessToken,
      refreshToken,
      verificationToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        phone: result.user.phone,
        role: 'CUSTOMER',
        roles: ['CUSTOMER'],
        customerProfile: result.profile
      }
    };
  }

  /**
   * Merchant Registration Application (Status: PENDING)
   * Public endpoint - does not require existing login or bearer token
   */
  static async registerMerchant(data: {
    email: string;
    phone: string;
    password: string;
    ownerName: string;
    shopName: string;
    category: string;
    zone: string;
    address?: string;
    fatherName?: string;
    dateOfBirth?: string;
    cnicNumber?: string;
    description?: string;
  }) {
    const parsed = registerMerchantSchema.safeParse(data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.message || 'Validation failed';
      throw new AppError(issue, 400, 'VALIDATION_ERROR', parsed.error.flatten().fieldErrors);
    }

    const valid = parsed.data;
    const passwordHash = await hashPassword(valid.password);
    const result = await createPublicMerchantApplication({
      email: valid.email,
      phone: valid.phone,
      passwordHash,
      details: valid
    });

    const payload = {
      userId: result.user.id,
      role: 'MERCHANT',
      roles: ['MERCHANT'],
      email: result.user.email
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await prisma.session.create({
      data: {
        userId: result.user.id,
        token: accessToken,
        refreshTokenHash: crypto.createHash('sha256').update(refreshToken).digest('hex'),
        expiresAt
      }
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        phone: result.user.phone,
        role: 'MERCHANT',
        roles: ['MERCHANT'],
        merchantAccount: {
          ...result.merchant,
          shop: result.shop
        }
      }
    };
  }

  /**
   * Rider Registration Application (Status: PENDING)
   * Public endpoint - does not require existing login or bearer token
   */
  static async registerRider(data: {
    email: string;
    phone: string;
    password: string;
    fullName: string;
    zone: string;
    vehicleType?: string;
    plateNumber?: string;
    cnicMasked?: string;
  }) {
    const parsed = registerRiderSchema.safeParse(data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.message || 'Validation failed';
      throw new AppError(issue, 400, 'VALIDATION_ERROR', parsed.error.flatten().fieldErrors);
    }

    const valid = parsed.data;
    const normalizedEmail = valid.email.trim().toLowerCase();
    const cleanPhone = valid.phone.trim();

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { phone: cleanPhone }]
      }
    });

    if (existing) {
      if (existing.email === normalizedEmail) {
        throw new AppError(
          'This email is already registered. Please log in to your existing account instead.',
          409,
          'USER_EXISTS'
        );
      }
      throw new AppError(
        'This phone number is already registered. Please log in to your existing account instead.',
        409,
        'USER_EXISTS'
      );
    }

    const passwordHash = await hashPassword(valid.password);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          phone: cleanPhone,
          passwordHash,
          role: 'RIDER'
        }
      });

      await tx.userRoleAssignment.create({
        data: {
          userId: user.id,
          role: 'RIDER'
        }
      });

      const rider = await tx.riderAccount.create({
        data: {
          userId: user.id,
          applicationRef: generateApplicationRef(),
          fullName: valid.fullName,
          zone: valid.zone || 'Jinnah Road',
          vehicleType: valid.vehicleType || 'Motorcycle',
          plateNumber: valid.plateNumber || 'PENDING',
          cnicMasked: valid.cnicMasked || null,
          status: 'PENDING',
          verificationStatus: 'PENDING',
          submittedAt: new Date()
        }
      });

      return { user, rider };
    });

    const payload = {
      userId: result.user.id,
      role: 'RIDER',
      roles: ['RIDER'],
      email: result.user.email
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await prisma.session.create({
      data: {
        userId: result.user.id,
        token: accessToken,
        refreshTokenHash: crypto.createHash('sha256').update(refreshToken).digest('hex'),
        expiresAt
      }
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        phone: result.user.phone,
        role: 'RIDER',
        roles: ['RIDER'],
        riderAccount: result.rider
      }
    };
  }

  /**
   * Session Revocation & Logout
   */
  static async logout(token?: string, userId?: string, ipAddress?: string) {
    if (token) {
      await prisma.session.deleteMany({
        where: { token }
      });
    } else if (userId) {
      await prisma.session.deleteMany({
        where: { userId }
      });
    }
    if (userId) {
      const actor = await prisma.user.findUnique({
        where: { id: userId },
        include: { roles: true }
      });
      if (actor) {
        const roles = Array.from(new Set([actor.role, ...actor.roles.map((r) => r.role)]));
        if (roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN')) {
          await recordAdminAudit({
            adminUserId: userId,
            action: 'ADMIN_LOGOUT',
            targetType: 'USER',
            targetId: userId,
            details: 'Administrator signed out and session was revoked.',
            ipAddress
          }).catch(() => {});
        }
      }
    }
    return { success: true, message: 'Logged out successfully. Session revoked.' };
  }

  /**
   * Helper: Hash reset token with SHA-256 for secure database storage
   */
  private static hashResetToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  /**
   * Forgot Password — Generates Secure Reset Token & Stores SHA-256 Hash
   */
  static async forgotPassword(identifier: string) {
    const genericMessage = 'If an account with that email exists, password reset instructions have been sent.';

    const raw = (identifier || '').trim().toLowerCase();
    if (!raw) {
      return { success: true, message: genericMessage };
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: raw }, { phone: raw }]
      }
    });

    if (!user) {
      // Generic response: do not disclose whether user exists
      return { success: true, message: genericMessage };
    }

    // 1. Generate cryptographically secure random token (64 hex characters)
    const rawResetToken = crypto.randomBytes(32).toString('hex');

    // 2. Compute SHA-256 hash (64 hex characters) to store in database
    const tokenHash = this.hashResetToken(rawResetToken);
    const resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: tokenHash,
        resetPasswordExpires
      }
    });

    return {
      success: true,
      message: genericMessage
    };
  }

  /**
   * Reset Password — Validates Token Hash and Updates Password
   */
  static async resetPassword(token: string, newPassword: string) {
    if (!token || !newPassword) {
      throw new AppError('Reset token and new password are required.', 400, 'INVALID_INPUT');
    }

    // Hash incoming raw token with SHA-256 to compare with stored hash
    const tokenHash = this.hashResetToken(token.trim());

    const user = await prisma.user.findFirst({
      where: {
        resetPasswordToken: tokenHash,
        resetPasswordExpires: { gt: new Date() }
      }
    });

    if (!user) {
      throw new AppError('Password reset token is invalid or has expired.', 400, 'INVALID_RESET_TOKEN');
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          resetPasswordToken: null,
          resetPasswordExpires: null
        }
      }),
      // Revoke all existing sessions on password reset
      prisma.session.deleteMany({
        where: { userId: user.id }
      })
    ]);

    return { success: true, message: 'Password has been successfully reset. Please log in with your new password.' };
  }

  /**
   * Account Verification
   */
  static async verifyAccount(token: string) {
    const user = await prisma.user.findFirst({
      where: { verificationToken: token }
    });

    if (!user) {
      throw new AppError('Invalid or expired verification token.', 400, 'INVALID_VERIFICATION_TOKEN');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        verificationToken: null
      }
    });

    return { success: true, message: 'Account email has been verified successfully.' };
  }

  /**
   * Refresh Token
   */
  static async refreshToken(refreshToken: string) {
    try {
      const payload = verifyRefreshToken(refreshToken);
      const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      const session = await prisma.session.findUnique({
        where: { refreshTokenHash }
      });
      if (!session || session.userId !== payload.userId || session.expiresAt <= new Date()) {
        throw new AppError('Refresh session is invalid or expired.', 401, 'INVALID_REFRESH_TOKEN');
      }
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        include: { roles: true, adminAccount: true }
      });

      if (!user || !user.isActive || user.isDeleted || user.isSuspended) {
        throw new AppError('User session invalid or suspended.', 401, 'UNAUTHORIZED');
      }

      const allRoles = Array.from(new Set([user.role, ...user.roles.map((r) => r.role)]));
      const isAdmin = allRoles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');

      if (isAdmin && (!user.mfaEnabled || !user.adminAccount)) {
        await prisma.session.deleteMany({ where: { userId: user.id } });
        throw new AppError('Administrator MFA and provisioned profile are required.', 401, 'UNAUTHORIZED');
      }

      const newAccessToken = generateAccessToken(
        {
          userId: user.id,
          role: user.role,
          roles: allRoles,
          email: user.email
        },
        isAdmin ? '30m' : '1h'
      );
      const newRefreshToken = generateRefreshToken({
        userId: user.id,
        role: user.role,
        roles: allRoles,
        email: user.email
      });
      const sessionTtlMs = isAdmin ? 8 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
      await prisma.session.update({
        where: { id: session.id },
        data: {
          token: newAccessToken,
          refreshTokenHash: crypto.createHash('sha256').update(newRefreshToken).digest('hex'),
          expiresAt: new Date(Date.now() + sessionTtlMs)
        }
      });

      return { accessToken: newAccessToken, refreshToken: newRefreshToken };
    } catch {
      throw new AppError('Invalid refresh token.', 401, 'INVALID_REFRESH_TOKEN');
    }
  }

  static async verifyAdminMfa(data: {
    challengeToken: string;
    code: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    let challenge: { userId: string; sec: string };
    try {
      challenge = verifyMfaChallenge(data.challengeToken);
    } catch {
      await recordAdminAudit({
        adminUserId: 'ANONYMOUS',
        action: 'ADMIN_MFA_CHALLENGE_INVALID',
        targetType: 'SECURITY',
        targetId: 'MFA_CHALLENGE',
        details: 'Expired or invalid MFA challenge token presented.',
        ipAddress: data.ipAddress
      }).catch(() => {});
      throw new AppError('MFA challenge is invalid or expired.', 401, 'INVALID_MFA_CHALLENGE');
    }

    const user = await prisma.user.findUnique({
      where: { id: challenge.userId },
      include: { roles: true, adminAccount: true }
    });
    const roles = user ? Array.from(new Set([user.role, ...user.roles.map((r) => r.role)])) : [];
    if (!user || !user.isActive || user.isDeleted || user.isSuspended ||
      !roles.some((role) => role === 'ADMIN' || role === 'SUPER_ADMIN') || !user.adminAccount || !user.mfaSecretEnc) {
      await recordAdminAudit({
        adminUserId: user?.id || challenge.userId,
        action: 'ADMIN_MFA_INELIGIBLE',
        targetType: 'SECURITY',
        targetId: user?.id || challenge.userId,
        details: 'Account ineligible for admin MFA verification.',
        ipAddress: data.ipAddress
      }).catch(() => {});
      throw new AppError('Administrator account is not eligible for MFA authentication.', 401, 'INVALID_MFA_CHALLENGE');
    }

    if (challenge.sec !== secretFingerprint(user.mfaSecretEnc)) {
      await recordAdminAudit({
        adminUserId: user.id,
        action: 'ADMIN_MFA_CHALLENGE_STALE',
        targetType: 'SECURITY',
        targetId: user.id,
        details: 'Pending MFA challenge was invalidated after secret rotation.',
        ipAddress: data.ipAddress
      }).catch(() => {});
      throw new AppError('This MFA setup challenge has been invalidated. Please sign in again.', 401, 'INVALID_MFA_CHALLENGE');
    }

    const secret = decryptMfaSecret(user.mfaSecretEnc);
    if (!verifyTotp(secret, data.code)) {
      await recordAdminAudit({
        adminUserId: user.id,
        action: 'ADMIN_MFA_FAILED',
        targetType: 'USER',
        targetId: user.id,
        details: 'Invalid 6-digit MFA authenticator code entered.',
        ipAddress: data.ipAddress
      }).catch(() => {});
      throw new AppError('Invalid MFA code.', 401, 'INVALID_MFA_CODE');
    }

    const wasEnabled = user.mfaEnabled;
    const payload = { userId: user.id, role: user.role, roles, email: user.email };
    const accessToken = generateAccessToken(payload, '30m');
    const refreshToken = generateRefreshToken(payload);
    const adminSessionTtlMs = 8 * 60 * 60 * 1000; // 8-hour admin session window
    await prisma.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.session.create({
        data: {
          userId: user.id,
          token: accessToken,
          refreshTokenHash: crypto.createHash('sha256').update(refreshToken).digest('hex'),
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          expiresAt: new Date(Date.now() + adminSessionTtlMs)
        }
      });
      if (!wasEnabled) {
        await tx.user.update({ where: { id: user.id }, data: { mfaEnabled: true } });
      }
    });

    await recordAdminAudit({
      adminUserId: user.id,
      action: wasEnabled ? 'ADMIN_LOGIN_MFA' : 'ADMIN_MFA_ENABLED',
      targetType: 'USER',
      targetId: user.id,
      details: wasEnabled ? 'Administrator completed MFA login.' : 'Administrator MFA enrollment completed.',
      ipAddress: data.ipAddress
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        roles,
        adminAccount: user.adminAccount,
        mfaEnabled: true
      }
    };
  }

  /**
   * Get Current Authenticated Profile
   */
  static async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: true,
        customerProfile: { include: { addresses: true } },
        merchantAccount: { include: { shop: true } },
        riderAccount: true,
        adminAccount: true
      }
    });

    if (!user) {
      throw new AppError('User not found.', 404, 'NOT_FOUND');
    }

    const { passwordHash, resetPasswordToken, verificationToken, mfaSecretEnc, ...safeUser } = user;
    const allRoles = Array.from(new Set([user.role, ...(user.roles || []).map((r) => r.role)]));
    return {
      ...safeUser,
      roles: allRoles
    };
  }

  /**
   * Existing Authenticated User Applies for Merchant Role
   */
  static async applyMerchant(userId: string, data: {
    ownerName: string;
    shopName: string;
    category?: string;
    zone?: string;
    address?: string;
    fatherName?: string;
    dateOfBirth?: string;
    cnicNumber?: string;
    description?: string;
  }) {
    const result = await createAuthenticatedMerchantApplication(userId, data);

    return {
      success: true,
      message: 'Merchant application submitted successfully. Your store is awaiting administrative approval.',
      merchant: {
        id: result.merchant.id,
        status: result.merchant.status,
        ownerName: result.merchant.ownerName,
        applicationRef: result.merchant.applicationRef,
        shop: result.shop
      }
    };
  }

  /**
   * Existing Authenticated User Applies for Rider Role
   */
  static async applyRider(userId: string, data: {
    fullName: string;
    zone?: string;
    vehicleType?: string;
    plateNumber?: string;
    cnicMasked?: string;
  }) {
    if (!data.fullName?.trim()) {
      throw new AppError('Full name is required for rider application.', 400, 'INVALID_INPUT');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { riderAccount: true }
    });

    if (!user) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }

    if (user.riderAccount) {
      throw new AppError(
        `A rider application already exists for this account with status: ${user.riderAccount.status}.`,
        409,
        'RIDER_APPLICATION_EXISTS'
      );
    }

    const rider = await prisma.$transaction(async (tx) => {
      // 1. Assign RIDER role in user_roles
      await tx.userRoleAssignment.upsert({
        where: {
          userId_role: { userId, role: 'RIDER' }
        },
        create: { userId, role: 'RIDER' },
        update: {}
      });

      // 2. Create RiderAccount with PENDING status and PENDING verification
      return tx.riderAccount.create({
        data: {
          userId,
          applicationRef: generateApplicationRef(),
          fullName: data.fullName.trim(),
          zone: data.zone?.trim() || 'Jinnah Road',
          vehicleType: data.vehicleType?.trim() || 'Motorcycle',
          plateNumber: data.plateNumber?.trim() || 'PENDING',
          cnicMasked: data.cnicMasked ? data.cnicMasked.trim() : null,
          status: 'PENDING',
          verificationStatus: 'PENDING',
          isOnline: false,
          submittedAt: new Date()
        }
      });
    });

    return {
      success: true,
      message: 'Rider delivery application submitted successfully. Your fleet account is awaiting administrative approval.',
      rider: {
        id: rider.id,
        status: rider.status,
        verificationStatus: rider.verificationStatus,
        fullName: rider.fullName,
        zone: rider.zone
      }
    };
  }
}
