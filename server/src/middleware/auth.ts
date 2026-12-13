import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt.js';
import { AppError } from './errorHandler.js';
import { prisma } from '../lib/prisma.js';
import { recordAdminAudit } from '../services/riderVerificationService.js';

declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        role: string;
        roles: string[];
        email: string;
        phone?: string | null;
        merchantId?: string;
        merchantStatus?: string;
        merchantVerified?: boolean;
        riderId?: string;
        riderStatus?: string;
        riderVerificationStatus?: string;
        riderIdentityStatus?: string;
        riderLicenceStatus?: string;
        riderPaymentStatus?: string;
        customerId?: string;
        adminId?: string;
        mfaEnabled?: boolean;
        sessionId?: string;
      };
      sessionToken?: string;
    }
  }
}

function logAdminAuthFailure(req: Request, reason: string, userId = 'ANONYMOUS') {
  if (req.originalUrl?.startsWith('/api/v1/admin')) {
    recordAdminAudit({
      adminUserId: userId,
      action: 'UNAUTHORIZED_ADMIN_API_TOKEN',
      targetType: 'SECURITY',
      targetId: userId,
      details: JSON.stringify({ method: req.method, path: req.originalUrl, reason }),
      ipAddress: req.ip
    }).catch(() => {});
  }
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logAdminAuthFailure(req, 'MISSING_BEARER_TOKEN');
    return next(new AppError('No authorization token provided. Please log in.', 401, 'UNAUTHORIZED'));
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = verifyAccessToken(token);

    // Verify session existence in database for revocation support
    const dbSession = await prisma.session.findUnique({
      where: { token }
    });

    if (!dbSession || new Date() > dbSession.expiresAt) {
      logAdminAuthFailure(req, 'EXPIRED_OR_REVOKED_SESSION', payload.userId);
      return next(new AppError(
        'Your previous session has expired because your account was logged in elsewhere.',
        401,
        'SESSION_INVALIDATED'
      ));
    }

    // Load full user state from database
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        roles: true,
        merchantAccount: true,
        riderAccount: true,
        customerProfile: true,
        adminAccount: true
      }
    });

    if (!user || !user.isActive || user.isDeleted) {
      logAdminAuthFailure(req, 'USER_INACTIVE_OR_DELETED', payload.userId);
      return next(new AppError('User account is deactivated, deleted, or no longer exists.', 401, 'ACCOUNT_DEACTIVATED'));
    }

    if (user.isSuspended) {
      logAdminAuthFailure(req, 'USER_SUSPENDED', user.id);
      return next(
        new AppError(
          `Account is blocked/suspended: ${user.suspensionReason || 'Contact support for details.'}`,
          403,
          'ACCOUNT_SUSPENDED'
        )
      );
    }

    // Collect all assigned roles (primary role + explicit role assignments)
    const allRoles = Array.from(new Set([user.role, ...user.roles.map((r) => r.role)]));

    req.user = {
      userId: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      roles: allRoles,
      sessionId: dbSession.id,
      merchantId: user.merchantAccount?.id,
      merchantStatus: user.merchantAccount?.status,
      merchantVerified: user.merchantAccount?.verified,
      riderId: user.riderAccount?.id,
      riderStatus: user.riderAccount?.status,
      riderVerificationStatus: user.riderAccount?.verificationStatus,
      riderIdentityStatus: user.riderAccount?.identityStatus,
      riderLicenceStatus: user.riderAccount?.licenceStatus,
      riderPaymentStatus: user.riderAccount?.paymentStatus,
      customerId: user.customerProfile?.id,
      adminId: user.adminAccount?.id,
      mfaEnabled: user.mfaEnabled
    };

    req.sessionToken = token;
    next();
  } catch (error: any) {
    if (error instanceof AppError) {
      return next(error);
    }
    logAdminAuthFailure(req, 'INVALID_OR_EXPIRED_JWT');
    return next(new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN'));
  }
}
