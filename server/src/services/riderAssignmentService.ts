import { prisma } from '../lib/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { hasCompleteRiderVerification } from './riderEligibility.js';

const ACTIVE_ASSIGNMENT_STATUSES = [
  'ASSIGNED',
  'ACCEPTED',
  'ARRIVED_AT_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'ARRIVED_AT_BUYER'
] as const;

export class RiderAssignmentService {
  /**
   * Release timed-out pre-pickup assignments back to the available FCFS pool.
   * Never touches orders that have already been PICKED_UP or later.
   */
  static async releaseTimedOutAssignments(timeoutMinutes = 20) {
    const cutoff = new Date(Date.now() - timeoutMinutes * 60 * 1000);
    const timedOut = await prisma.riderAssignment.findMany({
      where: {
        status: { in: ['ASSIGNED', 'ACCEPTED'] },
        assignedAt: { lt: cutoff },
        fulfilmentOrder: {
          status: 'READY_FOR_PICKUP'
        }
      },
      include: {
        rider: { select: { id: true, fullName: true } },
        fulfilmentOrder: {
          include: {
            shop: { include: { merchant: { select: { userId: true } } } }
          }
        }
      }
    });

    for (const assignment of timedOut) {
      await prisma.$transaction(async (tx) => {
        // Re-verify inside tx that it hasn't progressed
        const current = await tx.riderAssignment.findUnique({ where: { id: assignment.id } });
        if (!current || !['ASSIGNED', 'ACCEPTED'].includes(current.status)) return;

        await tx.deliveryStatusHistory.create({
          data: {
            fulfilmentOrderId: assignment.fulfilmentOrderId,
            status: 'ASSIGNMENT_TIMEOUT',
            actorType: 'SYSTEM',
            actorId: assignment.riderId,
            actorName: assignment.rider.fullName,
            notes: `Rider ${assignment.rider.fullName} did not arrive/collect within ${timeoutMinutes} minutes. Order returned to available FCFS pool.`
          }
        });

        await tx.riderAssignment.delete({ where: { id: assignment.id } });

        if (assignment.fulfilmentOrder.shop?.merchant?.userId) {
          await tx.notification.create({
            data: {
              userId: assignment.fulfilmentOrder.shop.merchant.userId,
              title: `Rider Assignment Timed Out`,
              body: `Order ${assignment.fulfilmentOrder.fulfilmentNumber} was returned to the available rider pool after pickup timeout.`,
              type: 'ORDER_UPDATE',
              relatedEntityType: 'ORDER',
              relatedEntityId: assignment.fulfilmentOrder.orderId
            }
          });
        }
      });
    }
  }

  /**
   * List all unassigned READY_FOR_PICKUP delivery requests across Quetta (FCFS pool).
   * Excludes private buyer details before assignment.
   */
  static async getAvailableDeliveries(riderId: string) {
    await this.releaseTimedOutAssignments();

    const rider = await prisma.riderAccount.findUnique({
      where: { id: riderId },
      include: {
        user: { select: { isActive: true, isSuspended: true, isDeleted: true } },
        assignments: {
          where: { status: { in: [...ACTIVE_ASSIGNMENT_STATUSES] } },
          select: { id: true }
        }
      }
    });

    if (!rider) {
      throw new AppError('Rider account not found.', 404, 'NOT_FOUND');
    }

    const isEligibleAccount =
      hasCompleteRiderVerification(rider) &&
      rider.user.isActive &&
      !rider.user.isSuspended &&
      !rider.user.isDeleted;

    const hasActiveDelivery = rider.assignments.length > 0;
    const canAccept = isEligibleAccount && rider.isOnline && !hasActiveDelivery;

    if (!isEligibleAccount) {
      return {
        eligible: false,
        canAccept: false,
        reason: 'ACCOUNT_NOT_ELIGIBLE',
        isOnline: rider.isOnline,
        hasActiveDelivery,
        deliveries: []
      };
    }

    const available = await prisma.merchantFulfilmentOrder.findMany({
      where: {
        status: 'READY_FOR_PICKUP',
        riderAssignment: null,
        order: {
          status: { notIn: ['CANCELLED', 'DELIVERED'] }
        }
      },
      select: {
        id: true,
        fulfilmentNumber: true,
        deliveryFeePkr: true,
        updatedAt: true,
        shop: {
          select: {
            shopName: true,
            address: true,
            zone: true
          }
        },
        order: {
          select: {
            orderNumber: true,
            deliveryZone: true,
            orderNotes: true
          }
        },
        _count: {
          select: { orderItems: true }
        }
      },
      orderBy: { updatedAt: 'desc' }
    });

    const deliveries = available.map((f) => ({
      fulfilmentOrderId: f.id,
      orderReference: f.fulfilmentNumber,
      orderNumber: f.order.orderNumber,
      pickupShop: f.shop.shopName,
      pickupAddress: f.shop.address,
      pickupArea: f.shop.zone,
      deliveryArea: f.order.deliveryZone,
      estimatedDistanceKm: f.shop.zone === f.order.deliveryZone ? 2.5 : 5.2,
      expectedEarningPkr: Number(f.deliveryFeePkr),
      itemCount: f._count.orderItems,
      deliveryNotes: f.order.orderNotes || null,
      readyAt: f.updatedAt
    }));

    return {
      eligible: true,
      canAccept,
      reason: !rider.isOnline ? 'OFFLINE' : hasActiveDelivery ? 'ACTIVE_DELIVERY_IN_PROGRESS' : null,
      isOnline: rider.isOnline,
      hasActiveDelivery,
      deliveries
    };
  }

  /**
   * Concurrency-safe First-Come, First-Served (FCFS) delivery acceptance.
   * Uses a database transaction + unique constraint on rider_assignments.fulfilment_order_id
   * so only the first rider wins and subsequent riders receive 409 ALREADY_ASSIGNED.
   */
  static async acceptAvailableDelivery(fulfilmentOrderId: string, riderId: string) {
    try {
      return await prisma.$transaction(async (tx) => {
        const rider = await tx.riderAccount.findUnique({
          where: { id: riderId },
          include: {
            user: { select: { isActive: true, isSuspended: true, isDeleted: true } },
            assignments: {
              where: { status: { in: [...ACTIVE_ASSIGNMENT_STATUSES] } },
              select: { id: true }
            }
          }
        });

        if (!rider) {
          throw new AppError('Rider account not found.', 404, 'NOT_FOUND');
        }
        if (!rider.user.isActive || rider.user.isSuspended || rider.user.isDeleted || rider.status === 'SUSPENDED') {
          throw new AppError('Your rider account is suspended or blocked.', 403, 'ACCOUNT_BLOCKED');
        }
        if (!hasCompleteRiderVerification(rider)) {
          throw new AppError(
            'Identity, licence, and registration fee verification must all be approved before accepting deliveries.',
            403,
            'RIDER_VERIFICATION_INCOMPLETE'
          );
        }
        if (!rider.isOnline) {
          throw new AppError('You must be ONLINE to accept delivery requests.', 403, 'RIDER_OFFLINE');
        }
        if (rider.assignments.length > 0) {
          throw new AppError(
            'You already have an active delivery. Complete it before accepting another.',
            409,
            'RIDER_BUSY'
          );
        }

        const fulfilment = await tx.merchantFulfilmentOrder.findUnique({
          where: { id: fulfilmentOrderId },
          include: {
            shop: {
              include: { merchant: { select: { userId: true } } }
            },
            order: true,
            riderAssignment: true
          }
        });

        if (!fulfilment) {
          throw new AppError('Delivery request not found.', 404, 'NOT_FOUND');
        }
        if (fulfilment.status === 'CANCELLED' || fulfilment.order.status === 'CANCELLED') {
          throw new AppError('Cancelled orders cannot be accepted.', 400, 'ORDER_CANCELLED');
        }
        if (
          ['DELIVERED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(fulfilment.status) ||
          fulfilment.order.status === 'DELIVERED'
        ) {
          throw new AppError('This order has already been picked up or completed.', 400, 'ORDER_NOT_AVAILABLE');
        }
        if (fulfilment.status !== 'READY_FOR_PICKUP') {
          throw new AppError('Order is not ready for pickup yet.', 400, 'ORDER_NOT_READY');
        }
        if (fulfilment.riderAssignment) {
          throw new AppError('This delivery has already been assigned to another rider.', 409, 'ALREADY_ASSIGNED');
        }

        // Cancel any pending legacy offers for this fulfilment
        await tx.deliveryOffer.updateMany({
          where: { fulfilmentOrderId, status: 'PENDING' },
          data: { status: 'CANCELLED' }
        });

        const confirmationCode = Math.floor(1000 + Math.random() * 9000).toString();
        const feeAmount = Number(fulfilment.deliveryFeePkr);
        const distanceKm = fulfilment.shop.zone === fulfilment.order.deliveryZone ? 2.5 : 5.2;

        // Unique constraint on fulfilment_order_id guarantees at most 1 rider wins under concurrency
        const assignment = await tx.riderAssignment.create({
          data: {
            fulfilmentOrderId,
            riderId,
            status: 'ACCEPTED',
            deliveryRecord: {
              create: {
                pickupZone: fulfilment.shop.zone,
                deliveryZone: fulfilment.order.deliveryZone,
                confirmationCode,
                distanceKm
              }
            },
            deliveryFee: {
              create: {
                riderId,
                baseFeePkr: feeAmount,
                surgePkr: 0,
                totalFeePkr: feeAmount,
                riderPayoutPkr: feeAmount,
                platformCutPkr: 0,
                status: 'PENDING'
              }
            }
          },
          include: {
            deliveryRecord: true,
            deliveryFee: true,
            fulfilmentOrder: {
              include: {
                shop: true,
                order: {
                  select: {
                    orderNumber: true,
                    deliveryAddressText: true,
                    deliveryZone: true,
                    orderNotes: true,
                    customer: { select: { fullName: true, user: { select: { phone: true } } } }
                  }
                }
              }
            }
          }
        });

        await tx.deliveryStatusHistory.create({
          data: {
            fulfilmentOrderId,
            status: 'ACCEPTED',
            actorType: 'RIDER',
            actorId: rider.id,
            actorName: rider.fullName,
            notes: `Rider ${rider.fullName} (${rider.zone}) accepted FCFS delivery #${fulfilment.fulfilmentNumber}.`
          }
        });

        if (fulfilment.shop?.merchant?.userId) {
          await tx.notification.create({
            data: {
              userId: fulfilment.shop.merchant.userId,
              title: `Rider Assigned to ${fulfilment.fulfilmentNumber}`,
              body: `${rider.fullName} (${rider.plateNumber}) has accepted pickup for order ${fulfilment.order.orderNumber}.`,
              type: 'ORDER_UPDATE',
              relatedEntityType: 'ORDER',
              relatedEntityId: fulfilment.orderId
            }
          });
        }

        const customer = await tx.customerProfile.findUnique({
          where: { id: fulfilment.order.customerId },
          select: { userId: true }
        });
        if (customer?.userId) {
          await tx.notification.create({
            data: {
              userId: customer.userId,
              title: `Rider Assigned to Order ${fulfilment.order.orderNumber}`,
              body: `${rider.fullName} has accepted your delivery from ${fulfilment.shop.shopName}.`,
              type: 'ORDER_UPDATE',
              relatedEntityType: 'ORDER',
              relatedEntityId: fulfilment.orderId
            }
          });
        }

        return assignment;
      });
    } catch (err: any) {
      // Handle MySQL/Prisma unique constraint race condition (P2002 on fulfilment_order_id)
      if (err?.code === 'P2002') {
        throw new AppError('This delivery has already been assigned to another rider.', 409, 'ALREADY_ASSIGNED');
      }
      throw err;
    }
  }

  /**
   * Allow assigned rider to cancel before pickup, returning the order to the FCFS pool.
   */
  static async cancelAssignment(assignmentId: string, riderId: string, reason?: string) {
    return await prisma.$transaction(async (tx) => {
      const assignment = await tx.riderAssignment.findUnique({
        where: { id: assignmentId },
        include: {
          rider: { select: { id: true, fullName: true } },
          fulfilmentOrder: {
            include: {
              shop: { include: { merchant: { select: { userId: true } } } }
            }
          }
        }
      });

      if (!assignment || assignment.riderId !== riderId) {
        throw new AppError('Delivery assignment not found or does not belong to you.', 403, 'FORBIDDEN');
      }

      if (['PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_BUYER', 'DELIVERED'].includes(assignment.status)) {
        throw new AppError(
          'Cannot cancel an assignment after the parcel has been picked up.',
          400,
          'CANNOT_CANCEL_AFTER_PICKUP'
        );
      }

      await tx.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId: assignment.fulfilmentOrderId,
          status: 'ASSIGNMENT_CANCELLED',
          actorType: 'RIDER',
          actorId: riderId,
          actorName: assignment.rider.fullName,
          notes: `Rider ${assignment.rider.fullName} cancelled assignment before pickup (${reason?.trim() || 'Rider unavailable'}). Order returned to available FCFS pool.`
        }
      });

      // Remove assignment so fulfilment returns to READY_FOR_PICKUP unassigned pool
      await tx.riderAssignment.delete({ where: { id: assignmentId } });

      if (assignment.fulfilmentOrder.shop?.merchant?.userId) {
        await tx.notification.create({
          data: {
            userId: assignment.fulfilmentOrder.shop.merchant.userId,
            title: `Rider Cancelled Pickup`,
            body: `${assignment.rider.fullName} cancelled pickup for ${assignment.fulfilmentOrder.fulfilmentNumber}. Order is back in the available delivery pool.`,
            type: 'ORDER_UPDATE',
            relatedEntityType: 'ORDER',
            relatedEntityId: assignment.fulfilmentOrder.orderId
          }
        });
      }

      return {
        fulfilmentOrderId: assignment.fulfilmentOrderId,
        returnedToPool: true
      };
    });
  }

  /**
   * Make fulfilment ready in FCFS pool & also support legacy offer notification.
   */
  static async findAndOfferRider(fulfilmentOrderId: string) {
    const fulfilment = await prisma.merchantFulfilmentOrder.findUnique({
      where: { id: fulfilmentOrderId },
      include: {
        shop: true,
        order: { select: { orderNumber: true, deliveryZone: true, deliveryAddressText: true } },
        riderAssignment: true,
        deliveryOffers: true
      }
    });

    if (!fulfilment) return null;
    if (fulfilment.riderAssignment) return null;

    await prisma.deliveryStatusHistory.create({
      data: {
        fulfilmentOrderId,
        status: 'AVAILABLE_FOR_FCFS',
        actorType: 'SYSTEM',
        notes: `Order ${fulfilment.fulfilmentNumber} is READY_FOR_PICKUP and published to all eligible online riders (FCFS pool).`
      }
    });

    return { publishedToFcfsPool: true, fulfilmentOrderId };
  }

  /**
   * Legacy Offer Accept — delegates to concurrency-safe FCFS acceptance if offer is valid.
   */
  static async acceptOffer(offerId: string, riderId: string) {
    const offer = await prisma.deliveryOffer.findUnique({
      where: { id: offerId }
    });
    if (!offer) {
      throw new AppError('Delivery offer not found.', 404, 'NOT_FOUND');
    }
    if (offer.riderId !== riderId) {
      throw new AppError('This offer was not assigned to your account.', 403, 'FORBIDDEN');
    }
    if (offer.status !== 'PENDING' || offer.expiresAt < new Date()) {
      throw new AppError('This delivery offer has already expired or been processed.', 410, 'OFFER_EXPIRED');
    }

    const assignment = await this.acceptAvailableDelivery(offer.fulfilmentOrderId, riderId);
    await prisma.deliveryOffer.update({
      where: { id: offerId },
      data: { status: 'ACCEPTED', respondedAt: new Date() }
    });
    return assignment;
  }

  /**
   * Decline Offer
   */
  static async declineOffer(offerId: string, riderId: string, reason?: string) {
    const offer = await prisma.deliveryOffer.findUnique({
      where: { id: offerId },
      include: { rider: true }
    });

    if (!offer || offer.riderId !== riderId) {
      throw new AppError('Invalid delivery offer.', 404, 'NOT_FOUND');
    }

    await prisma.deliveryOffer.update({
      where: { id: offerId },
      data: {
        status: 'DECLINED',
        respondedAt: new Date(),
        declineReason: reason || 'Rider unavailable'
      }
    });

    await prisma.deliveryStatusHistory.create({
      data: {
        fulfilmentOrderId: offer.fulfilmentOrderId,
        status: 'DECLINED',
        actorType: 'RIDER',
        actorId: riderId,
        actorName: offer.rider.fullName,
        notes: `Rider declined offer: ${reason || 'Unavailable'}. Order remains in FCFS pool.`
      }
    });

    return { success: true };
  }

  /**
   * Expire stale pending offers across the system
   */
  static async expirePendingOffers() {
    const expiredOffers = await prisma.deliveryOffer.findMany({
      where: {
        status: 'PENDING',
        expiresAt: { lt: new Date() }
      }
    });

    for (const offer of expiredOffers) {
      await prisma.deliveryOffer.update({
        where: { id: offer.id },
        data: { status: 'EXPIRED' }
      });

      await prisma.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId: offer.fulfilmentOrderId,
          status: 'OFFER_EXPIRED',
          actorType: 'SYSTEM',
          notes: 'Legacy offer expired; order remains available in FCFS pool.'
        }
      });
    }
  }

  /**
   * Manual Admin Direct Assignment / Reassignment
   */
  static async adminManualAssign(fulfilmentOrderId: string, riderId: string, adminName: string) {
    return await prisma.$transaction(async (tx) => {
      const fulfilment = await tx.merchantFulfilmentOrder.findUnique({
        where: { id: fulfilmentOrderId },
        include: { shop: true, order: true, riderAssignment: true }
      });

      if (!fulfilment) throw new AppError('Fulfilment order not found.', 404, 'NOT_FOUND');
      if (fulfilment.status === 'CANCELLED' || fulfilment.order.status === 'CANCELLED') {
        throw new AppError('Cannot assign a cancelled order.', 400, 'ORDER_CANCELLED');
      }
      if (fulfilment.status === 'DELIVERED' || fulfilment.order.status === 'DELIVERED') {
        throw new AppError('Cannot reassign a completed order.', 400, 'ORDER_DELIVERED');
      }

      const rider = await tx.riderAccount.findUnique({
        where: { id: riderId },
        include: { user: { select: { isActive: true, isSuspended: true, isDeleted: true } } }
      });
      if (
        !rider ||
        !hasCompleteRiderVerification(rider) ||
        !rider.user.isActive ||
        rider.user.isSuspended ||
        rider.user.isDeleted
      ) {
        throw new AppError('Selected rider is not eligible for assignment.', 400, 'RIDER_NOT_ELIGIBLE');
      }

      await tx.deliveryOffer.updateMany({
        where: { fulfilmentOrderId, status: 'PENDING' },
        data: { status: 'CANCELLED' }
      });

      const confirmationCode = Math.floor(1000 + Math.random() * 9000).toString();
      const feeAmount = Number(fulfilment.deliveryFeePkr);

      const assignment = await tx.riderAssignment.upsert({
        where: { fulfilmentOrderId },
        update: {
          riderId,
          status: 'ACCEPTED',
          assignedAt: new Date()
        },
        create: {
          fulfilmentOrderId,
          riderId,
          status: 'ACCEPTED',
          deliveryRecord: {
            create: {
              pickupZone: fulfilment.shop.zone,
              deliveryZone: fulfilment.order.deliveryZone,
              confirmationCode,
              distanceKm: fulfilment.shop.zone === fulfilment.order.deliveryZone ? 2.5 : 5.2
            }
          },
          deliveryFee: {
            create: {
              riderId,
              baseFeePkr: feeAmount,
              surgePkr: 0,
              totalFeePkr: feeAmount,
              riderPayoutPkr: feeAmount,
              platformCutPkr: 0,
              status: 'PENDING'
            }
          }
        },
        include: { deliveryRecord: true, deliveryFee: true, rider: true }
      });

      await tx.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId,
          status: 'ADMIN_MANUALLY_ASSIGNED',
          actorType: 'ADMIN',
          actorName: adminName,
          notes: `Administrator ${adminName} manually assigned delivery to rider ${rider.fullName}.`
        }
      });

      return assignment;
    });
  }
}
