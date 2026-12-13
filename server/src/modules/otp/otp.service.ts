import crypto from 'crypto';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

const OTP_SECRET = env.JWT_ACCESS_SECRET;
const AES_KEY = crypto.createHash('sha256').update(OTP_SECRET).digest();

const PICKUP_TTL_MS = 30 * 60 * 1000; // 30 minutes
const DELIVERY_TTL_MS = 60 * 60 * 1000; // 60 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

function generateSecureOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOtp(otp: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = crypto.createHmac('sha256', OTP_SECRET).update(`${salt}:${otp}`).digest('hex');
  return `${salt}:${digest}`;
}

function verifyOtpHash(otp: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const computedHex = crypto.createHmac('sha256', OTP_SECRET).update(`${salt}:${otp}`).digest('hex');
  const a = Buffer.from(computedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function encryptOtp(otp: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(otp, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptOtp(payload: string | null | undefined): string | null {
  if (!payload) return null;
  try {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', AES_KEY, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export class OtpService {
  /**
   * Generate (or retrieve active) Stage 1 PICKUP OTP for the assigned Rider.
   * Only called when rider is assigned and/or arrived at merchant pickup.
   */
  static async ensurePickupOtp(fulfilmentOrderId: string, riderUserId: string) {
    const otp = generateSecureOtp();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + PICKUP_TTL_MS);
    const resendAvailableAt = new Date(now.getTime() + RESEND_COOLDOWN_MS);

    const existing = await prisma.fulfilmentOtp.findUnique({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'PICKUP' } }
    });

    if (existing && !existing.verifiedAt && !existing.invalidatedAt && existing.expiresAt > now) {
      return existing;
    }

    if (existing?.verifiedAt) {
      return existing;
    }

    return prisma.fulfilmentOtp.upsert({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'PICKUP' } },
      update: {
        otpHash: hashOtp(otp),
        otpCipher: encryptOtp(otp),
        recipientUserId: riderUserId,
        expiresAt,
        resendAvailableAt,
        attempts: 0,
        lockedUntil: null,
        verifiedAt: null,
        verifiedByUserId: null,
        invalidatedAt: null
      },
      create: {
        fulfilmentOrderId,
        stage: 'PICKUP',
        otpHash: hashOtp(otp),
        otpCipher: encryptOtp(otp),
        recipientUserId: riderUserId,
        expiresAt,
        resendAvailableAt,
        maxAttempts: MAX_ATTEMPTS
      }
    });
  }

  /**
   * Rider fetches their Stage 1 PICKUP OTP to show/tell the Merchant.
   */
  static async getPickupOtpForRider(fulfilmentOrderId: string, riderId: string, riderUserId: string) {
    const assignment = await prisma.riderAssignment.findUnique({
      where: { fulfilmentOrderId },
      include: {
        fulfilmentOrder: {
          include: { shop: { select: { shopName: true } }, order: { select: { orderNumber: true } } }
        }
      }
    });

    if (!assignment || assignment.riderId !== riderId) {
      throw new AppError('This delivery is not assigned to your rider account.', 403, 'FORBIDDEN');
    }

    if (!['ACCEPTED', 'ARRIVED_AT_PICKUP', 'ASSIGNED'].includes(assignment.status)) {
      const existing = await prisma.fulfilmentOtp.findUnique({
        where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'PICKUP' } }
      });
      return {
        stage: 'PICKUP',
        orderNumber: assignment.fulfilmentOrder.order.orderNumber,
        fulfilmentNumber: assignment.fulfilmentOrder.fulfilmentNumber,
        shopName: assignment.fulfilmentOrder.shop.shopName,
        otp: null,
        verifiedAt: existing?.verifiedAt || null,
        alreadyPickedUp: true
      };
    }

    const record = await this.ensurePickupOtp(fulfilmentOrderId, riderUserId);
    const otp = record.verifiedAt ? null : decryptOtp(record.otpCipher);

    return {
      stage: 'PICKUP',
      orderNumber: assignment.fulfilmentOrder.order.orderNumber,
      fulfilmentNumber: assignment.fulfilmentOrder.fulfilmentNumber,
      shopName: assignment.fulfilmentOrder.shop.shopName,
      otp,
      expiresAt: record.expiresAt,
      resendAvailableAt: record.resendAvailableAt,
      attempts: record.attempts,
      maxAttempts: record.maxAttempts,
      lockedUntil: record.lockedUntil,
      verifiedAt: record.verifiedAt,
      alreadyPickedUp: Boolean(record.verifiedAt)
    };
  }

  /**
   * Resend Stage 1 PICKUP OTP (Rider only, subject to 60s cooldown).
   */
  static async resendPickupOtp(fulfilmentOrderId: string, riderId: string, riderUserId: string) {
    const assignment = await prisma.riderAssignment.findUnique({
      where: { fulfilmentOrderId }
    });

    if (!assignment || assignment.riderId !== riderId) {
      throw new AppError('This delivery is not assigned to your rider account.', 403, 'FORBIDDEN');
    }

    const existing = await prisma.fulfilmentOtp.findUnique({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'PICKUP' } }
    });

    if (existing?.verifiedAt) {
      throw new AppError('Pickup OTP has already been verified.', 409, 'OTP_ALREADY_USED');
    }

    const now = new Date();
    if (existing && existing.resendAvailableAt > now) {
      const waitSecs = Math.ceil((existing.resendAvailableAt.getTime() - now.getTime()) / 1000);
      throw new AppError(`Please wait ${waitSecs}s before requesting a new Pickup OTP.`, 429, 'RESEND_COOLDOWN');
    }

    const otp = generateSecureOtp();
    const expiresAt = new Date(now.getTime() + PICKUP_TTL_MS);
    const resendAvailableAt = new Date(now.getTime() + RESEND_COOLDOWN_MS);

    const updated = await prisma.fulfilmentOtp.upsert({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'PICKUP' } },
      update: {
        otpHash: hashOtp(otp),
        otpCipher: encryptOtp(otp),
        recipientUserId: riderUserId,
        expiresAt,
        resendAvailableAt,
        attempts: 0,
        lockedUntil: null,
        invalidatedAt: null
      },
      create: {
        fulfilmentOrderId,
        stage: 'PICKUP',
        otpHash: hashOtp(otp),
        otpCipher: encryptOtp(otp),
        recipientUserId: riderUserId,
        expiresAt,
        resendAvailableAt,
        maxAttempts: MAX_ATTEMPTS
      }
    });

    return {
      otp,
      expiresAt: updated.expiresAt,
      resendAvailableAt: updated.resendAvailableAt
    };
  }

  /**
   * Stage 1 Verification: MERCHANT enters the Pickup OTP provided by the Rider,
   * and confirms they checked the Rider's masked CNIC.
   */
  static async verifyPickupOtp(
    fulfilmentOrderId: string,
    merchantId: string,
    merchantUserId: string,
    otpInput: string,
    cnicChecked: boolean
  ) {
    if (!cnicChecked) {
      throw new AppError(
        'You must confirm that you have checked the assigned rider\'s CNIC before verifying pickup.',
        400,
        'CNIC_CHECK_REQUIRED'
      );
    }

    const cleanOtp = String(otpInput || '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      throw new AppError('Pickup OTP must be a valid 6-digit code.', 400, 'INVALID_OTP_FORMAT');
    }

    const fulfilment = await prisma.merchantFulfilmentOrder.findUnique({
      where: { id: fulfilmentOrderId },
      include: {
        shop: true,
        order: { include: { customer: true } },
        riderAssignment: { include: { rider: true } }
      }
    });

    if (!fulfilment || fulfilment.shop.merchantId !== merchantId) {
      throw new AppError('Order not found or does not belong to your merchant shop.', 403, 'FORBIDDEN');
    }

    if (!fulfilment.riderAssignment) {
      throw new AppError('No rider is currently assigned to this order.', 400, 'NO_RIDER_ASSIGNED');
    }

    const otpRecord = await prisma.fulfilmentOtp.findUnique({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'PICKUP' } }
    });

    if (!otpRecord) {
      throw new AppError('Pickup OTP has not been generated yet. Ask the rider to mark arrival at your shop.', 400, 'OTP_NOT_GENERATED');
    }

    if (otpRecord.verifiedAt || otpRecord.invalidatedAt) {
      throw new AppError('Pickup OTP has already been used.', 409, 'OTP_ALREADY_USED');
    }

    const now = new Date();
    if (otpRecord.lockedUntil && otpRecord.lockedUntil > now) {
      const minsLeft = Math.ceil((otpRecord.lockedUntil.getTime() - now.getTime()) / 60000);
      throw new AppError(
        `Too many failed OTP attempts. Locked for ${minsLeft} minute(s).`,
        429,
        'OTP_LOCKED'
      );
    }

    if (otpRecord.expiresAt <= now) {
      throw new AppError('Pickup OTP has expired. Ask the rider to resend a fresh OTP.', 400, 'OTP_EXPIRED');
    }

    const isValid = verifyOtpHash(cleanOtp, otpRecord.otpHash);
    if (!isValid) {
      const nextAttempts = otpRecord.attempts + 1;
      const shouldLock = nextAttempts >= otpRecord.maxAttempts;
      const lockedUntil = shouldLock ? new Date(now.getTime() + LOCKOUT_MS) : null;

      await prisma.fulfilmentOtp.update({
        where: { id: otpRecord.id },
        data: {
          attempts: nextAttempts,
          ...(lockedUntil ? { lockedUntil } : {})
        }
      });

      const remaining = Math.max(0, otpRecord.maxAttempts - nextAttempts);
      if (shouldLock) {
        throw new AppError(
          'Maximum incorrect Pickup OTP attempts reached. Verification locked for 15 minutes.',
          429,
          'OTP_LOCKED'
        );
      }

      throw new AppError(
        `Invalid Pickup OTP. ${remaining} attempt(s) remaining.`,
        400,
        'INVALID_OTP'
      );
    }

    // Valid OTP — atomically confirm pickup inside transaction
    const result = await prisma.$transaction(async (tx) => {
      // Conditional update prevents race conditions / double verification
      const claimed = await tx.fulfilmentOtp.updateMany({
        where: {
          id: otpRecord.id,
          verifiedAt: null,
          invalidatedAt: null
        },
        data: {
          verifiedAt: now,
          verifiedByUserId: merchantUserId,
          otpCipher: null
        }
      });

      if (claimed.count !== 1) {
        throw new AppError('Pickup OTP has already been verified.', 409, 'OTP_ALREADY_USED');
      }

      const updatedAssignment = await tx.riderAssignment.update({
        where: { id: fulfilment.riderAssignment!.id },
        data: {
          status: 'PICKED_UP',
          pickedUpAt: now,
          cnicCheckedByMerchant: true,
          cnicCheckedAt: now,
          cnicCheckedByUserId: merchantUserId
        }
      });

      await tx.merchantFulfilmentOrder.update({
        where: { id: fulfilmentOrderId },
        data: { status: 'PICKED_UP' }
      });

      await tx.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId,
          status: 'PICKUP_OTP_VERIFIED',
          actorType: 'MERCHANT',
          actorId: merchantId,
          actorName: fulfilment.shop.shopName,
          notes: `Merchant verified Rider CNIC (${fulfilment.riderAssignment!.rider.cnicMasked || 'Verified'}) and 6-digit Pickup OTP.`
        }
      });

      await tx.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId,
          status: 'PICKED_UP',
          actorType: 'MERCHANT',
          actorId: merchantId,
          actorName: fulfilment.shop.shopName,
          notes: `Parcel handed over to rider ${fulfilment.riderAssignment!.rider.fullName}.`
        }
      });

      if (fulfilment.order?.customer?.userId) {
        await tx.notification.create({
          data: {
            userId: fulfilment.order.customer.userId,
            title: `Order ${fulfilment.order.orderNumber} Picked Up`,
            body: `Rider ${fulfilment.riderAssignment!.rider.fullName} has verified pickup at ${fulfilment.shop.shopName} and collected your order.`,
            type: 'ORDER_UPDATE',
            relatedEntityType: 'ORDER',
            relatedEntityId: fulfilment.orderId
          }
        });
      }

      return {
        assignment: updatedAssignment,
        verifiedAt: now,
        cnicCheckedAt: now
      };
    });

    return result;
  }

  /**
   * Generate Stage 2 DELIVERY OTP when order goes OUT FOR DELIVERY (IN_TRANSIT / ARRIVED_AT_BUYER).
   * Sends notification with the 6-digit OTP to the Buyer ONLY.
   */
  static async ensureDeliveryOtp(fulfilmentOrderId: string) {
    const fulfilment = await prisma.merchantFulfilmentOrder.findUnique({
      where: { id: fulfilmentOrderId },
      include: {
        shop: true,
        order: { include: { customer: true } }
      }
    });

    if (!fulfilment || !fulfilment.order?.customer?.userId) {
      throw new AppError('Customer account not found for delivery OTP.', 404, 'NOT_FOUND');
    }

    if (
      fulfilment.status !== 'OUT_FOR_DELIVERY' ||
      ['CANCELLED', 'DELIVERED'].includes(fulfilment.order.status)
    ) {
      throw new AppError('Delivery OTP is only available while the order is out for delivery.', 400, 'DELIVERY_NOT_STARTED');
    }

    const buyerUserId = fulfilment.order.customer.userId;
    const now = new Date();
    const existing = await prisma.fulfilmentOtp.findUnique({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'DELIVERY' } }
    });

    if (existing && (existing.verifiedAt || (!existing.invalidatedAt && existing.expiresAt > now))) {
      return existing;
    }

    const otp = generateSecureOtp();
    const expiresAt = new Date(now.getTime() + DELIVERY_TTL_MS);
    const resendAvailableAt = new Date(now.getTime() + RESEND_COOLDOWN_MS);

    const record = await prisma.fulfilmentOtp.upsert({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'DELIVERY' } },
      update: {
        otpHash: hashOtp(otp),
        otpCipher: encryptOtp(otp),
        recipientUserId: buyerUserId,
        expiresAt,
        resendAvailableAt,
        attempts: 0,
        lockedUntil: null,
        verifiedAt: null,
        verifiedByUserId: null,
        invalidatedAt: null
      },
      create: {
        fulfilmentOrderId,
        stage: 'DELIVERY',
        otpHash: hashOtp(otp),
        otpCipher: encryptOtp(otp),
        recipientUserId: buyerUserId,
        expiresAt,
        resendAvailableAt,
        maxAttempts: MAX_ATTEMPTS
      }
    });

    // Notify Buyer using existing notification infrastructure
    await prisma.notification.create({
      data: {
        userId: buyerUserId,
        title: `Delivery OTP for Order ${fulfilment.order.orderNumber}`,
        body: `Your order from ${fulfilment.shop.shopName} is out for delivery! Share this 6-digit Delivery OTP with your rider ONLY after receiving your parcel: ${otp}`,
        type: 'DELIVERY_OTP',
        relatedEntityType: 'ORDER',
        relatedEntityId: fulfilment.orderId
      }
    });

    return record;
  }

  /**
   * Buyer fetches their Stage 2 DELIVERY OTP for an order.
   */
  static async getDeliveryOtpForBuyer(orderIdOrNumber: string, buyerUserId: string) {
    const order = await prisma.customerOrder.findFirst({
      where: {
        OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
        customer: { userId: buyerUserId }
      },
      include: {
        fulfilmentOrders: {
          include: {
            shop: { select: { shopName: true } },
            otpVerifications: { where: { stage: 'DELIVERY' } }
          }
        }
      }
    });

    if (!order) {
      throw new AppError('Order not found for your customer account.', 404, 'NOT_FOUND');
    }

    const now = new Date();
    const items = order.fulfilmentOrders.map((f) => {
      const rec = f.otpVerifications[0];
      const isEligible = order.status !== 'CANCELLED' &&
        order.status !== 'DELIVERED' &&
        f.status === 'OUT_FOR_DELIVERY' &&
        rec?.recipientUserId === buyerUserId &&
        !rec?.verifiedAt &&
        !rec?.invalidatedAt &&
        Boolean(rec && rec.expiresAt > now);
      const otp = isEligible ? decryptOtp(rec?.otpCipher) : null;
      return {
        fulfilmentOrderId: f.id,
        fulfilmentNumber: f.fulfilmentNumber,
        shopName: f.shop.shopName,
        status: f.status,
        otp,
        expiresAt: otp ? rec?.expiresAt || null : null,
        resendAvailableAt: otp ? rec?.resendAvailableAt || null : null,
        verifiedAt: rec?.verifiedAt || null
      };
    });

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      fulfilments: items
    };
  }

  /**
   * Resend Stage 2 DELIVERY OTP (Buyer only, subject to 60s cooldown).
   */
  static async resendDeliveryOtp(fulfilmentOrderId: string, buyerUserId: string) {
    const fulfilment = await prisma.merchantFulfilmentOrder.findUnique({
      where: { id: fulfilmentOrderId },
      include: {
        shop: true,
        order: { include: { customer: true } },
        riderAssignment: true
      }
    });

    if (!fulfilment || fulfilment.order?.customer?.userId !== buyerUserId) {
      throw new AppError('Order not found for your customer account.', 403, 'FORBIDDEN');
    }

    if (
      fulfilment.status !== 'OUT_FOR_DELIVERY' ||
      ['CANCELLED', 'DELIVERED'].includes(fulfilment.order.status) ||
      !fulfilment.riderAssignment ||
      !['IN_TRANSIT', 'ARRIVED_AT_BUYER'].includes(fulfilment.riderAssignment.status)
    ) {
      throw new AppError('Delivery OTP is only available once the order is picked up and out for delivery.', 400, 'DELIVERY_NOT_STARTED');
    }

    const existing = await prisma.fulfilmentOtp.findUnique({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'DELIVERY' } }
    });

    if (existing?.verifiedAt) {
      throw new AppError('Delivery OTP has already been verified.', 409, 'OTP_ALREADY_USED');
    }

    const now = new Date();
    if (existing && existing.resendAvailableAt > now) {
      const waitSecs = Math.ceil((existing.resendAvailableAt.getTime() - now.getTime()) / 1000);
      throw new AppError(`Please wait ${waitSecs}s before requesting a new Delivery OTP.`, 429, 'RESEND_COOLDOWN');
    }

    const otp = generateSecureOtp();
    const expiresAt = new Date(now.getTime() + DELIVERY_TTL_MS);
    const resendAvailableAt = new Date(now.getTime() + RESEND_COOLDOWN_MS);

    await prisma.fulfilmentOtp.upsert({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'DELIVERY' } },
      update: {
        otpHash: hashOtp(otp),
        otpCipher: encryptOtp(otp),
        recipientUserId: buyerUserId,
        expiresAt,
        resendAvailableAt,
        attempts: 0,
        lockedUntil: null,
        invalidatedAt: null
      },
      create: {
        fulfilmentOrderId,
        stage: 'DELIVERY',
        otpHash: hashOtp(otp),
        otpCipher: encryptOtp(otp),
        recipientUserId: buyerUserId,
        expiresAt,
        resendAvailableAt,
        maxAttempts: MAX_ATTEMPTS
      }
    });

    await prisma.notification.create({
      data: {
        userId: buyerUserId,
        title: `New Delivery OTP for Order ${fulfilment.order.orderNumber}`,
        body: `Your refreshed 6-digit Delivery OTP for ${fulfilment.shop.shopName} is: ${otp}`,
        type: 'DELIVERY_OTP',
        relatedEntityType: 'ORDER',
        relatedEntityId: fulfilment.orderId
      }
    });

    return { otp, expiresAt, resendAvailableAt };
  }

  /**
   * Stage 2 Verification: RIDER enters the Delivery OTP provided by the Buyer.
   */
  static async verifyDeliveryOtp(
    fulfilmentOrderId: string,
    riderId: string,
    riderUserId: string,
    otpInput: string
  ) {
    const cleanOtp = String(otpInput || '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      throw new AppError('Delivery OTP must be a valid 6-digit code.', 400, 'INVALID_OTP_FORMAT');
    }

    const assignment = await prisma.riderAssignment.findUnique({
      where: { fulfilmentOrderId },
      include: {
        rider: true,
        deliveryRecord: true,
        fulfilmentOrder: {
          include: {
            shop: true,
            order: { include: { customer: true } }
          }
        }
      }
    });

    if (!assignment || assignment.riderId !== riderId) {
      throw new AppError('Delivery assignment not found or not assigned to you.', 403, 'FORBIDDEN');
    }

    if (!['PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_BUYER'].includes(assignment.status)) {
      throw new AppError('Order must be picked up and out for delivery before verifying Delivery OTP.', 400, 'INVALID_STATUS_PROGRESSION');
    }

    if (
      assignment.fulfilmentOrder.status !== 'OUT_FOR_DELIVERY' ||
      ['CANCELLED', 'DELIVERED'].includes(assignment.fulfilmentOrder.order.status)
    ) {
      throw new AppError('Order is no longer eligible for Delivery OTP verification.', 400, 'INVALID_STATUS_PROGRESSION');
    }

    const otpRecord = await prisma.fulfilmentOtp.findUnique({
      where: { fulfilmentOrderId_stage: { fulfilmentOrderId, stage: 'DELIVERY' } }
    });

    if (!otpRecord) {
      throw new AppError('Delivery OTP has not been generated yet. Mark order as Out for Delivery first.', 400, 'OTP_NOT_GENERATED');
    }

    if (otpRecord.verifiedAt || otpRecord.invalidatedAt) {
      throw new AppError('Delivery OTP has already been used.', 409, 'OTP_ALREADY_USED');
    }

    const now = new Date();
    if (otpRecord.lockedUntil && otpRecord.lockedUntil > now) {
      const minsLeft = Math.ceil((otpRecord.lockedUntil.getTime() - now.getTime()) / 60000);
      throw new AppError(
        `Too many failed Delivery OTP attempts. Locked for ${minsLeft} minute(s).`,
        429,
        'OTP_LOCKED'
      );
    }

    if (otpRecord.expiresAt <= now) {
      throw new AppError('Delivery OTP has expired. Ask the buyer to request a new Delivery OTP.', 400, 'OTP_EXPIRED');
    }

    const isValid = verifyOtpHash(cleanOtp, otpRecord.otpHash);
    if (!isValid) {
      const nextAttempts = otpRecord.attempts + 1;
      const shouldLock = nextAttempts >= otpRecord.maxAttempts;
      const lockedUntil = shouldLock ? new Date(now.getTime() + LOCKOUT_MS) : null;

      await prisma.fulfilmentOtp.update({
        where: { id: otpRecord.id },
        data: {
          attempts: nextAttempts,
          ...(lockedUntil ? { lockedUntil } : {})
        }
      });

      const remaining = Math.max(0, otpRecord.maxAttempts - nextAttempts);
      if (shouldLock) {
        throw new AppError(
          'Maximum incorrect Delivery OTP attempts reached. Verification locked for 15 minutes.',
          429,
          'OTP_LOCKED'
        );
      }

      throw new AppError(
        `Invalid Delivery OTP. ${remaining} attempt(s) remaining.`,
        400,
        'INVALID_OTP'
      );
    }

    // Valid Delivery OTP — atomically mark DELIVERED inside transaction
    const result = await prisma.$transaction(async (tx) => {
      const claimed = await tx.fulfilmentOtp.updateMany({
        where: {
          id: otpRecord.id,
          verifiedAt: null,
          invalidatedAt: null
        },
        data: {
          verifiedAt: now,
          verifiedByUserId: riderUserId,
          otpCipher: null
        }
      });

      if (claimed.count !== 1) {
        throw new AppError('Delivery OTP has already been verified.', 409, 'OTP_ALREADY_USED');
      }

      const updatedAssignment = await tx.riderAssignment.update({
        where: { id: assignment.id },
        data: { status: 'DELIVERED' }
      });

      if (assignment.deliveryRecord) {
        await tx.deliveryRecord.update({
          where: { id: assignment.deliveryRecord.id },
          data: { deliveredAt: now }
        });
      }

      const fee = Number(assignment.fulfilmentOrder.deliveryFeePkr) || 180;
      await tx.riderAccount.update({
        where: { id: riderId },
        data: {
          completedTrips: { increment: 1 },
          totalEarningsPkr: { increment: fee }
        }
      });

      await tx.merchantFulfilmentOrder.update({
        where: { id: fulfilmentOrderId },
        data: { status: 'DELIVERED' }
      });

      const siblingFulfilments = await tx.merchantFulfilmentOrder.findMany({
        where: { orderId: assignment.fulfilmentOrder.orderId }
      });

      if (siblingFulfilments.every((f) => f.status === 'DELIVERED')) {
        await tx.customerOrder.update({
          where: { id: assignment.fulfilmentOrder.orderId },
          data: { status: 'DELIVERED' }
        });
      }

      await tx.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId,
          status: 'DELIVERY_OTP_VERIFIED',
          actorType: 'RIDER',
          actorId: riderId,
          actorName: assignment.rider.fullName,
          notes: `Rider ${assignment.rider.fullName} verified buyer's 6-digit Delivery OTP.`
        }
      });

      await tx.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId,
          status: 'DELIVERED',
          actorType: 'RIDER',
          actorId: riderId,
          actorName: assignment.rider.fullName,
          notes: `Order delivered and confirmed via Two-Stage OTP.`
        }
      });

      if (assignment.fulfilmentOrder.order?.customer?.userId) {
        await tx.notification.create({
          data: {
            userId: assignment.fulfilmentOrder.order.customer.userId,
            title: `Order ${assignment.fulfilmentOrder.order.orderNumber} Delivered!`,
            body: `Your order from ${assignment.fulfilmentOrder.shop.shopName} has been delivered. Rate your experience in Order Tracking!`,
            type: 'ORDER_DELIVERED',
            relatedEntityType: 'ORDER',
            relatedEntityId: assignment.fulfilmentOrder.orderId
          }
        });
      }

      return {
        assignment: updatedAssignment,
        deliveredAt: now
      };
    });

    return result;
  }

  /**
   * Verification & Audit History for an order fulfilment (no plaintext OTPs).
   */
  static async getVerificationHistory(fulfilmentOrderId: string) {
    const [otps, assignment, history] = await Promise.all([
      prisma.fulfilmentOtp.findMany({
        where: { fulfilmentOrderId },
        select: {
          stage: true,
          attempts: true,
          maxAttempts: true,
          lockedUntil: true,
          expiresAt: true,
          verifiedAt: true,
          verifiedByUserId: true,
          createdAt: true
        }
      }),
      prisma.riderAssignment.findUnique({
        where: { fulfilmentOrderId },
        select: {
          status: true,
          assignedAt: true,
          pickedUpAt: true,
          cnicCheckedByMerchant: true,
          cnicCheckedAt: true,
          rider: {
            select: {
              fullName: true,
              cnicMasked: true,
              profilePhotoPath: true
            }
          }
        }
      }),
      prisma.deliveryStatusHistory.findMany({
        where: { fulfilmentOrderId },
        orderBy: { createdAt: 'asc' }
      })
    ]);

    return { otps, assignment, history };
  }
}
