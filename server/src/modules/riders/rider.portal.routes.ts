import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorize, requireApproval } from '../../middleware/rbac.js';
import { AppError } from '../../middleware/errorHandler.js';
import { RiderAssignmentService } from '../../services/riderAssignmentService.js';
import { OtpService } from '../otp/otp.service.js';

const router = Router();

// Protected by authentication, RIDER role, and APPROVED account status
router.use(authenticate, authorize('RIDER'), requireApproval('RIDER'));

// Helper: Get rider account
async function getRiderAccount(riderId: string) {
  const rider = await prisma.riderAccount.findUnique({
    where: { id: riderId }
  });
  if (!rider) throw new AppError('Rider account not found.', 404, 'NOT_FOUND');
  return rider;
}

// ─────────────────────────────────────────────────────────────────────────────
// PART 3 — RIDER AVAILABILITY & PROFILE
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/rider-portal/my-profile
router.get('/my-profile', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rider = await prisma.riderAccount.findUnique({
      where: { id: req.user!.riderId! },
      include: {
        user: { select: { email: true, phone: true } },
        assignments: {
          where: { status: { in: ['ASSIGNED', 'ACCEPTED', 'ARRIVED_AT_PICKUP', 'PICKED_UP', 'IN_TRANSIT'] } }
        }
      }
    });

    if (!rider) throw new AppError('Rider profile not found.', 404, 'NOT_FOUND');

    res.json({
      success: true,
      data: {
        ...rider,
        activeAssignmentsCount: rider.assignments.length
      }
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/rider-portal/toggle-online - functional Online / Offline control
router.put('/toggle-online', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rider = await getRiderAccount(req.user!.riderId!);
    const { isOnline } = req.body;

    const newStatus = isOnline !== undefined ? Boolean(isOnline) : !rider.isOnline;

    const updated = await prisma.riderAccount.update({
      where: { id: rider.id },
      data: { isOnline: newStatus }
    });

    res.json({
      success: true,
      message: `Rider is now ${newStatus ? 'ONLINE and accepting delivery offers' : 'OFFLINE'}`,
      data: { isOnline: updated.isOnline }
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PART 4 & 5 — FCFS AVAILABLE DELIVERIES, OFFERS & ACCEPT / CANCEL
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/rider-portal/available-deliveries - FCFS pool of unassigned READY_FOR_PICKUP orders
router.get('/available-deliveries', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await RiderAssignmentService.getAvailableDeliveries(req.user!.riderId!);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/rider-portal/available-deliveries/:fulfilmentId/accept - concurrency-safe FCFS accept
router.post('/available-deliveries/:fulfilmentId/accept', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const fulfilmentId = String(req.params.fulfilmentId);
    const riderId = req.user!.riderId!;
    const assignment = await RiderAssignmentService.acceptAvailableDelivery(fulfilmentId, riderId);
    res.json({
      success: true,
      message: 'Delivery accepted! Order has been assigned to you.',
      data: assignment
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/rider-portal/offers - list active pending offers for this rider
router.get('/offers', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const riderId = req.user!.riderId!;

    // Clean up expired offers across the system first
    await RiderAssignmentService.expirePendingOffers();

    const offers = await prisma.deliveryOffer.findMany({
      where: {
        riderId,
        status: 'PENDING',
        expiresAt: { gt: new Date() }
      },
      include: {
        fulfilmentOrder: {
          select: {
            id: true,
            fulfilmentNumber: true,
            deliveryFeePkr: true,
            shop: {
              select: {
                shopName: true,
                address: true,
                zone: true
              }
            },
            order: {
              select: {
                deliveryZone: true,
                orderNotes: true
              }
            }
          }
        }
      },
      orderBy: { offeredAt: 'desc' }
    });

    // Format privacy-preserving payload for rider review prior to acceptance
    const formatted = offers.map((o) => {
      const now = Date.now();
      const expiresAt = new Date(o.expiresAt).getTime();
      const secondsRemaining = Math.max(0, Math.floor((expiresAt - now) / 1000));

      return {
        offerId: o.id,
        fulfilmentOrderId: o.fulfilmentOrderId,
        orderReference: o.fulfilmentOrder.fulfilmentNumber,
        pickupShop: o.fulfilmentOrder.shop.shopName,
        pickupAddress: o.fulfilmentOrder.shop.address,
        pickupZone: o.fulfilmentOrder.shop.zone,
        deliveryZone: o.fulfilmentOrder.order.deliveryZone,
        deliveryInstructions: o.fulfilmentOrder.order.orderNotes || 'Standard delivery',
        estimatedDistanceKm: 4.8,
        estimatedEarningPkr: Number(o.fulfilmentOrder.deliveryFeePkr) || 180,
        expiresAt: o.expiresAt,
        secondsRemaining
      };
    });

    res.json({ success: true, data: formatted });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/rider-portal/offers/:id/accept - concurrency protected accept
router.post('/offers/:id/accept', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const offerId = String(req.params.id);
    const riderId = req.user!.riderId!;

    const assignment = await RiderAssignmentService.acceptOffer(offerId, riderId);
    res.json({
      success: true,
      message: 'Delivery assignment accepted successfully.',
      data: assignment
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/rider-portal/offers/:id/decline - decline with reassignment
router.post('/offers/:id/decline', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const offerId = String(req.params.id);
    const riderId = req.user!.riderId!;
    const { reason } = req.body;

    const result = await RiderAssignmentService.declineOffer(offerId, riderId, reason);
    res.json({
      success: true,
      message: 'Offer declined. Delivery will be reallocated to next eligible rider.',
      data: result
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PART 6 — RIDER DELIVERY WORKFLOW
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/rider-portal/my-deliveries - active and completed runs
router.get('/my-deliveries', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const riderId = req.user!.riderId!;

    const assignments = await prisma.riderAssignment.findMany({
      where: { riderId },
      include: {
        deliveryRecord: true,
        deliveryFee: true,
        fulfilmentOrder: {
          include: {
            shop: { select: { shopName: true, address: true, zone: true, merchant: { select: { ownerName: true, user: { select: { phone: true } } } } } },
            order: {
              select: {
                orderNumber: true,
                deliveryAddressText: true,
                deliveryZone: true,
                orderNotes: true,
                customer: { select: { fullName: true, user: { select: { phone: true } } } }
              }
            },
            orderItems: {
              include: { product: { select: { name: true, unitLabel: true } } }
            },
            otpVerifications: {
              select: {
                stage: true,
                expiresAt: true,
                resendAvailableAt: true,
                verifiedAt: true,
                attempts: true,
                maxAttempts: true,
                lockedUntil: true
              }
            }
          }
        }
      },
      orderBy: { assignedAt: 'desc' }
    });

    res.json({ success: true, data: assignments });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/rider-portal/deliveries/:id/progress - 5-step delivery progression
router.put('/deliveries/:id/progress', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const assignmentId = String(req.params.id);
    const riderId = req.user!.riderId!;
    const { status, confirmationCode, proofPhotoUrl } = req.body;

    const assignment = await prisma.riderAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        deliveryRecord: true,
        fulfilmentOrder: { include: { order: true } },
        rider: true
      }
    });

    if (!assignment || assignment.riderId !== riderId) {
      throw new AppError('Delivery assignment not found or does not belong to you.', 403, 'FORBIDDEN');
    }

    const currentStatus = assignment.status;

    // Strict Two-Stage OTP Enforcement:
    // Rider CANNOT manually mark PICKED_UP (Merchant must verify Pickup OTP + CNIC)
    if (status === 'PICKED_UP') {
      throw new AppError(
        'Pickup must be confirmed by the Merchant entering your 6-digit Pickup OTP after checking your CNIC.',
        403,
        'PICKUP_OTP_REQUIRED'
      );
    }

    // Rider CANNOT manually mark DELIVERED (Rider must verify Buyer's 6-digit Delivery OTP)
    if (status === 'DELIVERED') {
      throw new AppError(
        'Order cannot be marked DELIVERED manually. Enter the Buyer\'s 6-digit Delivery OTP to complete delivery.',
        403,
        'DELIVERY_OTP_REQUIRED'
      );
    }

    const allowedRiderTransitions: Record<string, string[]> = {
      ASSIGNED: ['ARRIVED_AT_PICKUP'],
      ACCEPTED: ['ARRIVED_AT_PICKUP'],
      PICKED_UP: ['IN_TRANSIT', 'ARRIVED_AT_BUYER'],
      IN_TRANSIT: ['ARRIVED_AT_BUYER']
    };

    if (!allowedRiderTransitions[currentStatus]?.includes(status)) {
      throw new AppError(
        `Invalid transition from ${currentStatus} to ${status}.`,
        400,
        'INVALID_STATUS_PROGRESSION'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const uAssignment = await tx.riderAssignment.update({
        where: { id: assignmentId },
        data: { status: status as any }
      });

      if (status === 'IN_TRANSIT' || status === 'ARRIVED_AT_BUYER') {
        await tx.merchantFulfilmentOrder.update({
          where: { id: assignment.fulfilmentOrderId },
          data: { status: 'OUT_FOR_DELIVERY' }
        });
      }

      await tx.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId: assignment.fulfilmentOrderId,
          status,
          actorType: 'RIDER',
          actorId: riderId,
          actorName: assignment.rider.fullName,
          notes: `Rider updated delivery run status to ${status}.`
        }
      });

      if (status === 'IN_TRANSIT') {
        const customer = await tx.customerProfile.findUnique({
          where: { id: assignment.fulfilmentOrder.order.customerId },
          select: { userId: true }
        });
        if (customer?.userId) {
          await tx.notification.create({
            data: {
              userId: customer.userId,
              title: `Order ${assignment.fulfilmentOrder.order.orderNumber} Is Out for Delivery`,
              body: `Your rider is on the way with your order.`,
              type: 'ORDER_UPDATE',
              relatedEntityType: 'ORDER',
              relatedEntityId: assignment.fulfilmentOrder.orderId
            }
          });
        }
      }

      return uAssignment;
    });

    // Generate Stage 1 PICKUP OTP when rider arrives at merchant shop
    if (status === 'ARRIVED_AT_PICKUP') {
      await OtpService.ensurePickupOtp(assignment.fulfilmentOrderId, req.user!.userId);
    }

    // Generate Stage 2 DELIVERY OTP & notify Buyer when order goes Out for Delivery / Arrived at Buyer
    if (status === 'IN_TRANSIT' || status === 'ARRIVED_AT_BUYER') {
      await OtpService.ensureDeliveryOtp(assignment.fulfilmentOrderId);
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/rider-portal/deliveries/:id/cancel - cancel assignment before pickup and return to FCFS pool
router.post('/deliveries/:id/cancel', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const assignmentId = String(req.params.id);
    const riderId = req.user!.riderId!;
    const reason = req.body?.reason ? String(req.body.reason) : undefined;

    const result = await RiderAssignmentService.cancelAssignment(assignmentId, riderId, reason);
    res.json({
      success: true,
      message: 'Assignment cancelled. Order has been returned to the available delivery pool.',
      data: result
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/rider-portal/my-reviews - rider's reviews & rating breakdown
router.get('/my-reviews', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { ReviewService } = await import('../reviews/reviews.service.js');
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const result = await ReviewService.getRiderReviews(req.user!.riderId!, limit, page);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
