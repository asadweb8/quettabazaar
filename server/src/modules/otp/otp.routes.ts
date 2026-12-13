import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorize, requireApproval } from '../../middleware/rbac.js';
import { AppError } from '../../middleware/errorHandler.js';
import { OtpService } from './otp.service.js';

const router = Router();

// ─────────────────────────────────────────────────────────────────────────────
// STAGE 1: PICKUP OTP
// Rider receives/displays Pickup OTP -> Merchant checks CNIC & enters Pickup OTP
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/otp/pickup/:fulfilmentOrderId (RIDER ONLY)
router.get(
  '/pickup/:fulfilmentOrderId',
  authenticate,
  authorize('RIDER'),
  requireApproval('RIDER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await OtpService.getPickupOtpForRider(
        String(req.params.fulfilmentOrderId),
        req.user!.riderId!,
        req.user!.userId
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/otp/pickup/:fulfilmentOrderId/resend (RIDER ONLY)
router.post(
  '/pickup/:fulfilmentOrderId/resend',
  authenticate,
  authorize('RIDER'),
  requireApproval('RIDER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await OtpService.resendPickupOtp(
        String(req.params.fulfilmentOrderId),
        req.user!.riderId!,
        req.user!.userId
      );
      res.json({ success: true, message: 'New Pickup OTP generated.', data });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/otp/pickup/:fulfilmentOrderId/verify (MERCHANT ONLY)
router.post(
  '/pickup/:fulfilmentOrderId/verify',
  authenticate,
  authorize('MERCHANT'),
  requireApproval('MERCHANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { otp, cnicChecked } = req.body;
      const data = await OtpService.verifyPickupOtp(
        String(req.params.fulfilmentOrderId),
        req.user!.merchantId!,
        req.user!.userId,
        otp,
        Boolean(cnicChecked)
      );
      res.json({
        success: true,
        message: 'Pickup Confirmed. Parcel can now be handed to the rider.',
        data
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// STAGE 2: DELIVERY OTP
// Buyer receives Delivery OTP -> Rider enters Delivery OTP
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/otp/delivery/:orderId (BUYER / CUSTOMER ONLY)
router.get(
  '/delivery/:orderId',
  authenticate,
  authorize('CUSTOMER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await OtpService.getDeliveryOtpForBuyer(
        String(req.params.orderId),
        req.user!.userId
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/otp/delivery/:fulfilmentOrderId/resend (BUYER / CUSTOMER ONLY)
router.post(
  '/delivery/:fulfilmentOrderId/resend',
  authenticate,
  authorize('CUSTOMER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await OtpService.resendDeliveryOtp(
        String(req.params.fulfilmentOrderId),
        req.user!.userId
      );
      res.json({ success: true, message: 'New Delivery OTP sent.', data });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/otp/delivery/:fulfilmentOrderId/verify (RIDER ONLY)
router.post(
  '/delivery/:fulfilmentOrderId/verify',
  authenticate,
  authorize('RIDER'),
  requireApproval('RIDER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { otp } = req.body;
      const data = await OtpService.verifyDeliveryOtp(
        String(req.params.fulfilmentOrderId),
        req.user!.riderId!,
        req.user!.userId,
        otp
      );
      res.json({
        success: true,
        message: 'Delivery Successfully Confirmed! Order Status: DELIVERED.',
        data
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// VERIFICATION HISTORY (Authorized parties only, no plaintext OTP)
// ─────────────────────────────────────────────────────────────────────────────
router.get(
  '/history/:fulfilmentOrderId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const fulfilmentOrderId = String(req.params.fulfilmentOrderId);
      const fulfilment = await prisma.merchantFulfilmentOrder.findUnique({
        where: { id: fulfilmentOrderId },
        include: {
          shop: true,
          order: { include: { customer: true } },
          riderAssignment: true
        }
      });

      if (!fulfilment) {
        throw new AppError('Fulfilment order not found.', 404, 'NOT_FOUND');
      }

      const roles = req.user!.roles || [req.user!.role];
      const isAdmin = roles.includes('ADMIN') || roles.includes('SUPER_ADMIN');
      const isOwnerCustomer = fulfilment.order.customer.userId === req.user!.userId;
      const isOwnerMerchant = req.user!.merchantId && fulfilment.shop.merchantId === req.user!.merchantId;
      const isAssignedRider = req.user!.riderId && fulfilment.riderAssignment?.riderId === req.user!.riderId;

      if (!isAdmin && !isOwnerCustomer && !isOwnerMerchant && !isAssignedRider) {
        throw new AppError('Access denied to order verification history.', 403, 'FORBIDDEN');
      }

      const data = await OtpService.getVerificationHistory(fulfilmentOrderId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
