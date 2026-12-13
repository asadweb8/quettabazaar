import { Router, Request, Response, NextFunction } from 'express';
import { AuthController } from './auth.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';
import { AppError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../../services/riderVerificationService.js';

const router = Router();
const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  keyGenerator: (req) => `${req.ip || 'unknown'}:${String(req.body?.identifier || req.body?.email || req.body?.phone || '').trim().toLowerCase()}`
});
const adminLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  message: 'Too many administrator login attempts. Please wait 15 minutes before retrying.',
  keyGenerator: (req) => `admin:${req.ip || 'unknown'}:${String(req.body?.identifier || req.body?.email || req.body?.phone || '').trim().toLowerCase()}`,
  onLimitReached: async (req) => {
    await recordAdminAudit({
      adminUserId: 'ANONYMOUS',
      action: 'ADMIN_LOGIN_RATE_LIMITED',
      targetType: 'SECURITY',
      targetId: String(req.body?.identifier || req.body?.email || 'UNKNOWN').slice(0, 36),
      details: JSON.stringify({ ip: req.ip, path: req.originalUrl }),
      ipAddress: req.ip
    });
  }
});
const adminIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  message: 'Too many administrator authentication requests from this IP. Please try again later.',
  keyGenerator: (req) => `admin-ip:${req.ip || 'unknown'}`,
  onLimitReached: async (req) => {
    await recordAdminAudit({
      adminUserId: 'ANONYMOUS',
      action: 'ADMIN_IP_RATE_LIMITED',
      targetType: 'SECURITY',
      targetId: String(req.ip || 'unknown').slice(0, 36),
      details: JSON.stringify({ path: req.originalUrl }),
      ipAddress: req.ip
    });
  }
});
const adminMfaLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 5,
  message: 'Too many MFA verification attempts. Please start a fresh administrator sign-in.',
  keyGenerator: (req) => `admin-mfa:${req.ip || 'unknown'}:${String(req.body?.challengeToken || '').slice(-24)}`,
  onLimitReached: async (req) => {
    await recordAdminAudit({
      adminUserId: 'ANONYMOUS',
      action: 'ADMIN_MFA_RATE_LIMITED',
      targetType: 'SECURITY',
      targetId: 'MFA_VERIFY',
      details: JSON.stringify({ ip: req.ip, path: req.originalUrl }),
      ipAddress: req.ip
    });
  }
});
const recoveryLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, maxRequests: 5 });

export function rejectAdminPrivilegeEscalation(req: Request, _res: Response, next: NextFunction) {
  const body = req.body || {};
  const requestedRole = String(body.role || '').trim().toUpperCase();
  const requestedRoles = Array.isArray(body.roles) ? body.roles.map((r: unknown) => String(r).trim().toUpperCase()) : [];
  const hasPrivilegedPayload =
    ['ADMIN', 'SUPER_ADMIN'].includes(requestedRole) ||
    requestedRoles.some((r: string) => ['ADMIN', 'SUPER_ADMIN'].includes(r)) ||
    body.isSuperAdmin !== undefined ||
    body.adminAccount !== undefined;

  if (hasPrivilegedPayload) {
    recordAdminAudit({
      adminUserId: req.user?.userId || 'ANONYMOUS',
      action: 'PRIVILEGE_ESCALATION_ATTEMPT',
      targetType: 'SECURITY',
      targetId: req.user?.userId || String(body.email || 'PUBLIC_REG').slice(0, 36),
      details: JSON.stringify({ path: req.originalUrl, requestedRole, requestedRoles }),
      ipAddress: req.ip
    }).catch(() => {});
    return next(
      new AppError(
        'Public administrator registration or role escalation is strictly prohibited.',
        403,
        'PRIVILEGE_ESCALATION_BLOCKED'
      )
    );
  }
  next();
}

// Public Authentication Endpoints
router.post('/login', loginLimiter, AuthController.login);
router.post('/admin/login', adminIpLimiter, adminLoginLimiter, AuthController.adminLogin);
router.post('/admin/mfa/verify', adminIpLimiter, adminMfaLimiter, AuthController.verifyAdminMfa);
router.post('/register', rejectAdminPrivilegeEscalation, AuthController.registerCustomer);
router.post('/register-customer', rejectAdminPrivilegeEscalation, AuthController.registerCustomer);
router.post('/register-merchant', rejectAdminPrivilegeEscalation, AuthController.registerMerchant);
router.post('/register-rider', rejectAdminPrivilegeEscalation, AuthController.registerRider);
router.post('/forgot-password', recoveryLimiter, AuthController.forgotPassword);
router.post('/reset-password', recoveryLimiter, AuthController.resetPassword);
router.get('/verify-account/:token', AuthController.verifyAccount);
router.post('/refresh', recoveryLimiter, AuthController.refresh);

// Authenticated Endpoints
router.post('/logout', authenticate, AuthController.logout);
router.get('/me', authenticate, AuthController.me);

export default router;
