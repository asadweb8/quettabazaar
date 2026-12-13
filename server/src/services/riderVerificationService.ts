import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';

/**
 * Generates a unique human-readable application reference like QBR-2026-849201
 */
export function generateApplicationRef(): string {
  const year = new Date().getFullYear();
  const rand = crypto.randomInt(100000, 999999);
  return `QBR-${year}-${rand}`;
}

/**
 * Generates an official Rider ID Code like QB-RDR-482910
 */
export function generateRiderCode(): string {
  const rand = crypto.randomInt(100000, 999999);
  return `QB-RDR-${rand}`;
}

/**
 * Records an administrative action in the immutable admin_audit_logs table.
 */
export async function recordAdminAudit(params: {
  adminUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
  ipAddress?: string;
}) {
  await prisma.adminAuditLog.create({
    data: {
      adminUserId: String(params.adminUserId || 'SYSTEM').slice(0, 36),
      action: String(params.action || 'UNKNOWN').slice(0, 80),
      targetType: String(params.targetType || 'SYSTEM').slice(0, 40),
      targetId: String(params.targetId || 'N/A').slice(0, 36),
      details: params.details || null,
      ipAddress: params.ipAddress ? String(params.ipAddress).slice(0, 64) : null
    }
  });
}

/**
 * Evaluates strict rider activation & Digital ID Card eligibility:
 * 1. Application status is APPROVED (or UNDER_REVIEW/APPROVED by admin)
 * 2. Identity verification is APPROVED
 * 3. Driving licence verification is APPROVED
 * 4. Registration fee (PKR 5,000) paymentStatus is APPROVED
 *
 * Only when all 4 conditions are met:
 * - Activates account (status = APPROVED, verificationStatus = VERIFIED)
 * - Issues unique riderCode, qrVerifyToken, and idCardIssuedAt
 */
export async function evaluateRiderActivation(riderId: string, adminUserId?: string) {
  const rider = await prisma.riderAccount.findUnique({ where: { id: riderId } });
  if (!rider) return null;

  const allFourApproved =
    rider.status === 'APPROVED' &&
    rider.identityStatus === 'APPROVED' &&
    rider.licenceStatus === 'APPROVED' &&
    rider.paymentStatus === 'APPROVED';

  if (allFourApproved) {
    const needsCardIssuance = !rider.riderCode || !rider.qrVerifyToken || !rider.idCardIssuedAt;
    const updated = await prisma.riderAccount.update({
      where: { id: riderId },
      data: {
        status: 'APPROVED',
        verificationStatus: 'VERIFIED',
        riderCode: rider.riderCode || generateRiderCode(),
        qrVerifyToken: rider.qrVerifyToken || crypto.randomBytes(24).toString('hex'),
        idCardIssuedAt: rider.idCardIssuedAt || new Date()
      }
    });

    if (needsCardIssuance && adminUserId) {
      await recordAdminAudit({
        adminUserId,
        action: 'ID_CARD_ISSUED',
        targetType: 'RIDER_APPLICATION',
        targetId: riderId,
        details: `Official Rider ID ${updated.riderCode} issued after all 4 verification checks passed.`
      });
    }
    return updated;
  }

  return rider;
}
