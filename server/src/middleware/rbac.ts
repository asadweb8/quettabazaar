import { Request, Response, NextFunction } from 'express';
import { AppError } from './errorHandler.js';
import { prisma } from '../lib/prisma.js';
import { hasCompleteRiderVerification } from '../services/riderEligibility.js';
import { recordAdminAudit } from '../services/riderVerificationService.js';

/**
 * Check if the authenticated user has at least one of the allowed roles.
 * Supports multi-role users where roles are stored in user.roles.
 */
export function authorize(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Unauthorized. Login required.', 401, 'UNAUTHORIZED'));
    }

    // Check user roles array (includes primary role + assigned roles)
    const userRoles = req.user.roles || [req.user.role];
    const hasRole = allowedRoles.some((role) => userRoles.includes(role));

    if (!hasRole) {
      if (req.originalUrl?.startsWith('/api/v1/admin')) {
        recordAdminAudit({
          adminUserId: req.user.userId,
          action: 'UNAUTHORIZED_ADMIN_API_ACCESS',
          targetType: 'SECURITY',
          targetId: req.user.userId,
          details: JSON.stringify({
            method: req.method,
            path: req.originalUrl,
            requiredRoles: allowedRoles,
            callerRoles: userRoles,
            callerEmail: req.user.email
          }),
          ipAddress: req.ip
        }).catch(() => {});
      }
      return next(
        new AppError(
          `Forbidden. Access requires one of [${allowedRoles.join(', ')}]. Your roles: [${userRoles.join(', ')}].`,
          403,
          'FORBIDDEN'
        )
      );
    }

    next();
  };
}

/**
 * Enforces strict Administrator access:
 * 1. Explicit ADMIN or SUPER_ADMIN role
 * 2. Valid AdminAccount record
 * 3. Active MFA verification
 */
export function requireAdminAccess() {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Unauthorized. Administrator login required.', 401, 'UNAUTHORIZED'));
    }
    const userRoles = req.user.roles || [req.user.role];
    const hasAdminRole = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');

    if (!hasAdminRole || !req.user.adminId) {
      recordAdminAudit({
        adminUserId: req.user.userId,
        action: 'UNAUTHORIZED_ADMIN_ACCESS_DENIED',
        targetType: 'SECURITY',
        targetId: req.user.userId,
        details: JSON.stringify({
          method: req.method,
          path: req.originalUrl,
          hasAdminRole,
          hasAdminProfile: Boolean(req.user.adminId),
          callerRoles: userRoles
        }),
        ipAddress: req.ip
      }).catch(() => {});
      return next(new AppError('Forbidden. Explicitly authorized Administrator account required.', 403, 'ADMIN_ACCESS_DENIED'));
    }

    if (!req.user.mfaEnabled) {
      recordAdminAudit({
        adminUserId: req.user.userId,
        action: 'ADMIN_MFA_REQUIRED_BLOCK',
        targetType: 'SECURITY',
        targetId: req.user.userId,
        details: JSON.stringify({ method: req.method, path: req.originalUrl }),
        ipAddress: req.ip
      }).catch(() => {});
      return next(new AppError('Administrator MFA is required for this session.', 403, 'ADMIN_MFA_REQUIRED'));
    }

    next();
  };
}

/**
 * Ensures that a merchant or rider has an APPROVED account status before accessing operational features.
 * PENDING, REJECTED, and SUSPENDED accounts are strictly blocked at the API level.
 */
export function requireApproval(portal: 'MERCHANT' | 'RIDER') {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Unauthorized. Login required.', 401, 'UNAUTHORIZED'));
    }

    if (portal === 'MERCHANT') {
      const status = req.user.merchantStatus;
      if (!status) {
        return next(new AppError('No merchant profile associated with this account.', 403, 'MERCHANT_NOT_FOUND'));
      }
      if (status !== 'APPROVED') {
        const messages: Record<string, string> = {
          PENDING: 'Your merchant application is currently pending review by Balochistan Operations.',
          UNDER_REVIEW: 'Your merchant application is being reviewed. Merchant operations remain unavailable until approval.',
          DOCUMENTS_REQUIRED: 'Additional documents are required before your merchant application can be approved.',
          REJECTED: 'Your merchant registration was rejected. Please contact marketplace support.',
          SUSPENDED: 'Your merchant store has been suspended. Please contact platform administration.'
        };
        return next(
          new AppError(
            messages[status] || `Merchant account status is ${status}. Access denied.`,
            403,
            `MERCHANT_${status}`
          )
        );
      }
      if (req.user.merchantVerified !== true) {
        return next(new AppError('Your merchant account must be verified before accessing merchant operations.', 403, 'MERCHANT_UNVERIFIED'));
      }
    } else if (portal === 'RIDER') {
      const status = req.user.riderStatus;
      if (!status) {
        return next(new AppError('No rider profile associated with this account.', 403, 'RIDER_NOT_FOUND'));
      }
      if (status !== 'APPROVED') {
        const messages: Record<string, string> = {
          PENDING: 'Your delivery rider application is pending review by Quetta Fleet Management.',
          REJECTED: 'Your rider registration application was rejected.',
          SUSPENDED: 'Your delivery account is currently suspended.'
        };
        return next(
          new AppError(
            messages[status] || `Rider account status is ${status}. Access denied.`,
            403,
            `RIDER_${status}`
          )
        );
      }
      if (!hasCompleteRiderVerification({
        status: req.user.riderStatus,
        verificationStatus: req.user.riderVerificationStatus,
        identityStatus: req.user.riderIdentityStatus,
        licenceStatus: req.user.riderLicenceStatus,
        paymentStatus: req.user.riderPaymentStatus
      })) {
        return next(new AppError(
          'Identity, licence, and registration fee verification must all be approved before accessing delivery operations.',
          403,
          'RIDER_VERIFICATION_INCOMPLETE'
        ));
      }
    }

    next();
  };
}

/**
 * Enforces merchant data isolation. Ensures the authenticated merchant owns the target shop.
 */
export function requireShopOwner(paramName = 'shopId') {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Unauthorized. Login required.', 401, 'UNAUTHORIZED'));
    }

    // Admins and Super Admins bypass merchant ownership restriction
    if (req.user.roles?.includes('ADMIN') || req.user.roles?.includes('SUPER_ADMIN')) {
      return next();
    }

    const shopId = req.params[paramName] || req.body[paramName];
    if (!shopId) {
      return next(new AppError('Target shop identifier is missing.', 400, 'MISSING_SHOP_ID'));
    }

    const shop = await prisma.merchantShop.findUnique({
      where: { id: shopId }
    });

    if (!shop) {
      return next(new AppError('Shop not found.', 404, 'SHOP_NOT_FOUND'));
    }

    if (shop.merchantId !== req.user.merchantId) {
      return next(new AppError('Forbidden. You do not have permission to manage this shop.', 403, 'FORBIDDEN_SHOP_ACCESS'));
    }

    next();
  };
}
