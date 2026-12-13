import { Router, type Request, type Response, type NextFunction } from 'express';
import type {
  DocumentVerificationStatus,
  MerchantApplicationDocumentType,
  MerchantStatus,
  Prisma
} from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { decryptMerchantCnic } from '../merchants/merchantCnicCrypto.js';
import {
  getMerchantDocumentExtension,
  resolveMerchantDocument
} from '../merchants/merchantDocumentStorage.js';
import { assertMerchantApplicationVerificationComplete } from '../merchants/merchantApplicationEligibility.js';
import { requireMerchantApplicationPermission } from './merchantApplicationPermission.js';

const router = Router();
const applicationStatuses: MerchantStatus[] = [
  'PENDING',
  'UNDER_REVIEW',
  'DOCUMENTS_REQUIRED',
  'APPROVED',
  'REJECTED',
  'SUSPENDED'
];
const identityDocumentTypes: MerchantApplicationDocumentType[] = ['CNIC_FRONT', 'CNIC_BACK'];
const businessDocumentTypes: MerchantApplicationDocumentType[] = [
  'BUSINESS_DOCUMENT',
  'BUSINESS_LICENSE',
  'TAX_DOCUMENT',
  'OTHER'
];

function requireReason(value: unknown, message: string): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 1000) {
    throw new AppError(message, 400, 'MERCHANT_DECISION_REASON_REQUIRED');
  }
  return value.trim();
}

function ensureNotSelfReview(applicationUserId: string, adminUserId: string) {
  if (applicationUserId === adminUserId) {
    throw new AppError('Administrators cannot review their own merchant application.', 403, 'SELF_REVIEW_FORBIDDEN');
  }
}

function deriveVerificationStatus(
  requiredTypes: MerchantApplicationDocumentType[],
  documents: Array<{ documentType: MerchantApplicationDocumentType; status: DocumentVerificationStatus }>
): DocumentVerificationStatus {
  const statuses = requiredTypes.map((type) => documents.find((document) => document.documentType === type)?.status);
  if (statuses.some((status) => status === 'REJECTED')) return 'REJECTED';
  if (statuses.some((status) => status === 'RESUBMIT_REQUIRED')) return 'RESUBMIT_REQUIRED';
  if (statuses.length > 0 && statuses.every((status) => status === 'APPROVED')) return 'APPROVED';
  return 'PENDING';
}

async function writeAudit(
  tx: Prisma.TransactionClient,
  adminUserId: string,
  action: string,
  merchantId: string,
  details: string,
  ipAddress?: string
) {
  await tx.adminAuditLog.create({
    data: {
      adminUserId,
      action,
      targetType: 'MERCHANT_APPLICATION',
      targetId: merchantId,
      details,
      ipAddress: ipAddress || null
    }
  });
}

async function changeApplicationStatus(input: {
  id: string;
  adminUserId: string;
  ipAddress?: string;
  status: MerchantStatus;
  reason?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.merchantAccount.findUnique({
      where: { id: input.id },
      include: {
        user: { select: { id: true, isActive: true, isSuspended: true, isDeleted: true, email: true, phone: true } },
        shop: true,
        documents: {
          select: { documentType: true, status: true, isCurrent: true }
        }
      }
    });
    if (!existing) throw new AppError('Merchant application not found.', 404, 'NOT_FOUND');
    ensureNotSelfReview(existing.userId, input.adminUserId);

    if (existing.status === 'REJECTED') {
      throw new AppError('Rejected applications cannot be changed through this endpoint.', 409, 'MERCHANT_APPLICATION_TERMINAL');
    }
    if (
      input.status === 'REJECTED' &&
      !['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(existing.status)
    ) {
      throw new AppError('Approved merchants must be suspended rather than rejected.', 409, 'INVALID_MERCHANT_STATUS_TRANSITION');
    }
    if (input.status === 'APPROVED') {
      if (existing.status === 'APPROVED') {
        throw new AppError('Merchant application is already approved.', 409, 'MERCHANT_APPLICATION_ALREADY_APPROVED');
      }
      if (!existing.user.isActive || existing.user.isSuspended || existing.user.isDeleted) {
        throw new AppError('The merchant account is inactive, suspended, or deleted.', 409, 'MERCHANT_ACCOUNT_NOT_ELIGIBLE');
      }
      assertMerchantApplicationVerificationComplete(existing);
    }
    if (
      input.status === 'UNDER_REVIEW' &&
      !['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(existing.status)
    ) {
      throw new AppError('Application cannot be moved to review from its current status.', 409, 'INVALID_MERCHANT_STATUS_TRANSITION');
    }
    if (
      input.status === 'DOCUMENTS_REQUIRED' &&
      !['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(existing.status)
    ) {
      throw new AppError('Additional documents can only be requested for an application under review.', 409, 'INVALID_MERCHANT_STATUS_TRANSITION');
    }
    if (input.status === 'SUSPENDED' && existing.status !== 'APPROVED') {
      throw new AppError('Only an approved merchant can be suspended.', 409, 'INVALID_MERCHANT_STATUS_TRANSITION');
    }
    if (input.status === 'PENDING') {
      throw new AppError('Administrators cannot reset an application to PENDING.', 400, 'INVALID_MERCHANT_STATUS');
    }

    const reason = input.reason;
    const now = new Date();
    const updateData = {
      status: input.status,
      verified: input.status === 'APPROVED',
      reviewedAt: now,
      reviewedByAdminId: input.adminUserId,
      ...(input.status === 'REJECTED' ? { adminFeedback: reason! } : {}),
      ...(input.status === 'DOCUMENTS_REQUIRED'
        ? { adminFeedback: reason!, requestedDocumentsNote: reason! }
        : {}),
      ...(input.status === 'SUSPENDED' ? { adminFeedback: reason! } : {}),
      ...(input.status === 'APPROVED' ? { requestedDocumentsNote: null } : {})
    };

    const updated = await tx.merchantAccount.updateMany({
      where: { id: input.id, status: existing.status },
      data: updateData
    });
    if (updated.count !== 1) {
      throw new AppError('Application changed during review. Reload and retry.', 409, 'MERCHANT_APPLICATION_CONFLICT');
    }

    if (existing.shop) {
      await tx.merchantShop.update({
        where: { id: existing.shop.id },
        data: { isOpen: input.status === 'APPROVED' }
      });
    }

    const actions: Record<MerchantStatus, string> = {
      PENDING: 'MERCHANT_APPLICATION_STATUS_UPDATED',
      UNDER_REVIEW: 'MERCHANT_APPLICATION_UNDER_REVIEW',
      DOCUMENTS_REQUIRED: 'MERCHANT_APPLICATION_DOCUMENTS_REQUIRED',
      APPROVED: 'MERCHANT_APPLICATION_APPROVED',
      REJECTED: 'MERCHANT_APPLICATION_REJECTED',
      SUSPENDED: 'MERCHANT_APPLICATION_SUSPENDED'
    };
    const details = JSON.stringify({
      from: existing.status,
      to: input.status,
      reason: reason || (input.status === 'APPROVED' ? 'Approved after required checks passed.' : undefined)
    });
    await writeAudit(tx, input.adminUserId, actions[input.status], input.id, details, input.ipAddress);

    return tx.merchantAccount.findUnique({
      where: { id: input.id },
      select: {
        id: true,
        applicationRef: true,
        ownerName: true,
        cnicMasked: true,
        status: true,
        verified: true,
        reviewedAt: true,
        reviewedByAdminId: true,
        adminFeedback: true,
        requestedDocumentsNote: true,
        shop: true
      }
    });
  });
}

router.get('/', requireMerchantApplicationPermission('READ'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { skip, take, page, limit } = parsePagination(req.query as any);
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
    if (rawStatus && rawStatus !== 'ALL' && !applicationStatuses.includes(rawStatus as MerchantStatus)) {
      throw new AppError('Invalid merchant application status filter.', 400, 'INVALID_MERCHANT_STATUS');
    }

    const includeDeleted = req.query.includeDeleted === 'true';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const zone = typeof req.query.zone === 'string' ? req.query.zone.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const submittedFrom = typeof req.query.submittedFrom === 'string' ? req.query.submittedFrom.trim() : '';
    const submittedTo = typeof req.query.submittedTo === 'string' ? req.query.submittedTo.trim() : '';
    const dateFilter: Prisma.DateTimeNullableFilter | undefined = submittedFrom || submittedTo
      ? {
          ...(submittedFrom ? { gte: new Date(`${submittedFrom}T00:00:00.000Z`) } : {}),
          ...(submittedTo ? { lte: new Date(`${submittedTo}T23:59:59.999Z`) } : {})
        }
      : undefined;
    if (submittedFrom && Number.isNaN(Date.parse(`${submittedFrom}T00:00:00.000Z`))) {
      throw new AppError('Invalid submitted-from date filter.', 400, 'INVALID_DATE_FILTER');
    }
    if (submittedTo && Number.isNaN(Date.parse(`${submittedTo}T23:59:59.999Z`))) {
      throw new AppError('Invalid submitted-to date filter.', 400, 'INVALID_DATE_FILTER');
    }
    const where: Prisma.MerchantAccountWhereInput = {
      ...(rawStatus && rawStatus !== 'ALL' ? { status: rawStatus as MerchantStatus } : {}),
      ...(includeDeleted ? {} : { user: { isDeleted: false } }),
      ...(zone ? { shop: { is: { zone: { contains: zone } } } } : {}),
      ...(category ? { shop: { is: { category: { contains: category } } } } : {}),
      ...(dateFilter ? { submittedAt: dateFilter } : {})
    };
    if (search) {
      where.OR = [
        { ownerName: { contains: search } },
        { applicationRef: { contains: search } },
        { user: { is: { email: { contains: search } } } },
        { user: { is: { phone: { contains: search } } } },
        { shop: { is: { shopName: { contains: search } } } },
        { shop: { is: { address: { contains: search } } } }
      ];
    }

    const [applications, total, statusGroups] = await Promise.all([
      prisma.merchantAccount.findMany({
        where,
        skip,
        take,
        select: {
          id: true,
          applicationRef: true,
          ownerName: true,
          cnicMasked: true,
          status: true,
          identityStatus: true,
          businessStatus: true,
          verified: true,
          submittedAt: true,
          joinedDate: true,
          user: {
            select: { id: true, email: true, phone: true, isActive: true, isSuspended: true, isDeleted: true }
          },
          shop: {
            select: { shopName: true, category: true, zone: true, address: true, isOpen: true }
          }
        },
        orderBy: [{ submittedAt: 'desc' }, { joinedDate: 'desc' }]
      }),
      prisma.merchantAccount.count({ where }),
      prisma.merchantAccount.groupBy({ by: ['status'], where: includeDeleted ? {} : { user: { isDeleted: false } }, _count: { _all: true } })
    ]);

    const counts = Object.fromEntries(applicationStatuses.map((status) => [status, 0])) as Record<MerchantStatus, number>;
    for (const group of statusGroups) counts[group.status] = group._count._all;
    res.json({
      success: true,
      data: applications,
      counts,
      meta: buildPaginationMeta(total, page, limit)
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/history', requireMerchantApplicationPermission('READ'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const exists = await prisma.merchantAccount.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new AppError('Merchant application not found.', 404, 'NOT_FOUND');
    const history = await prisma.adminAuditLog.findMany({
      where: { targetType: { in: ['MERCHANT_APPLICATION', 'MERCHANT'] }, targetId: id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, adminUserId: true, action: true, details: true, ipAddress: true, createdAt: true }
    });
    res.json({ success: true, data: history });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/documents/:documentId', requireMerchantApplicationPermission('READ'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const document = await prisma.merchantApplicationDocument.findFirst({
      where: { id: String(req.params.documentId), merchantAccountId: id },
      select: { id: true, storageKey: true, documentType: true, version: true, mimeType: true }
    });
    if (!document) throw new AppError('Requested document not found.', 404, 'DOCUMENT_NOT_FOUND');
    await prisma.adminAuditLog.create({
      data: {
        adminUserId: req.user!.userId,
        action: 'MERCHANT_APPLICATION_DOCUMENT_ACCESSED',
        targetType: 'MERCHANT_APPLICATION',
        targetId: id,
        details: JSON.stringify({ documentType: document.documentType, version: document.version }),
        ipAddress: req.ip || null
      }
    });

    const fullPath = resolveMerchantDocument(document.storageKey);
    const extension = getMerchantDocumentExtension(document.storageKey);
    res.type(document.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Disposition', `inline; filename="${document.documentType.toLowerCase()}-v${document.version}${extension}"`);
    res.sendFile(fullPath, (error) => {
      if (error) next(error);
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireMerchantApplicationPermission('READ'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const application = await prisma.merchantAccount.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, email: true, phone: true, isActive: true, isSuspended: true, isDeleted: true, createdAt: true }
        },
        shop: true,
        documents: {
          orderBy: [{ documentType: 'asc' }, { version: 'desc' }],
          select: {
            id: true,
            documentType: true,
            originalFileName: true,
            mimeType: true,
            sizeBytes: true,
            version: true,
            isCurrent: true,
            status: true,
            reviewReason: true,
            reviewedByAdminId: true,
            reviewedAt: true,
            createdAt: true
          }
        }
      }
    });
    if (!application) throw new AppError('Merchant application not found.', 404, 'NOT_FOUND');

    await prisma.adminAuditLog.create({
      data: {
        adminUserId: req.user!.userId,
        action: 'MERCHANT_CNIC_VIEWED',
        targetType: 'MERCHANT_APPLICATION',
        targetId: id,
        details: JSON.stringify({ applicationRef: application.applicationRef }),
        ipAddress: req.ip || null
      }
    });

    res.json({
      success: true,
      data: {
        id: application.id,
        applicationRef: application.applicationRef,
        ownerName: application.ownerName,
        fatherName: application.fatherName,
        dateOfBirth: application.dateOfBirth,
        cnicNumber: application.cnicEncrypted ? decryptMerchantCnic(application.cnicEncrypted) : null,
        cnicMasked: application.cnicMasked,
        status: application.status,
        verified: application.verified,
        identityStatus: application.identityStatus,
        businessStatus: application.businessStatus,
        submittedAt: application.submittedAt,
        reviewedAt: application.reviewedAt,
        reviewedByAdminId: application.reviewedByAdminId,
        adminFeedback: application.adminFeedback,
        requestedDocumentsNote: application.requestedDocumentsNote,
        user: application.user,
        shop: application.shop,
        documents: application.documents.map((document) => ({
          ...document,
          downloadUrl: `/api/v1/admin/merchants/${id}/documents/${document.id}`
        }))
      }
    });
  } catch (error) {
    next(error);
  }
});

router.put('/:id/documents/:documentId/status', requireMerchantApplicationPermission('UPDATE'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const documentId = String(req.params.documentId);
    const status = req.body?.status as DocumentVerificationStatus;
    if (!['APPROVED', 'REJECTED', 'RESUBMIT_REQUIRED'].includes(status)) {
      throw new AppError('Invalid document verification status.', 400, 'INVALID_DOCUMENT_STATUS');
    }
    const reason = status === 'APPROVED'
      ? (typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 1000) : '')
      : requireReason(req.body?.reason, 'A reason is required when rejecting or requesting document resubmission.');

    const result = await prisma.$transaction(async (tx) => {
      const document = await tx.merchantApplicationDocument.findFirst({
        where: { id: documentId, merchantAccountId: id, isCurrent: true },
        select: {
          id: true,
          documentType: true,
          version: true,
          status: true,
          merchantAccount: { select: { userId: true, status: true } }
        }
      });
      if (!document) throw new AppError('Current application document not found.', 404, 'DOCUMENT_NOT_FOUND');
      ensureNotSelfReview(document.merchantAccount.userId, req.user!.userId);
      if (!['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(document.merchantAccount.status)) {
        throw new AppError('Documents cannot be reviewed after the application is closed.', 409, 'MERCHANT_APPLICATION_NOT_REVIEWABLE');
      }

      const updatedDocument = await tx.merchantApplicationDocument.update({
        where: { id: documentId },
        data: {
          status,
          reviewReason: reason || null,
          reviewedByAdminId: req.user!.userId,
          reviewedAt: new Date()
        },
        select: { id: true, documentType: true, version: true, status: true, reviewReason: true, reviewedAt: true }
      });
      const currentDocuments = await tx.merchantApplicationDocument.findMany({
        where: { merchantAccountId: id, isCurrent: true },
        select: { documentType: true, status: true }
      });
      const identityStatus = deriveVerificationStatus(identityDocumentTypes, currentDocuments);
      const businessDocuments = currentDocuments.filter((item) => businessDocumentTypes.includes(item.documentType));
      const businessStatus = businessDocuments.length
        ? deriveVerificationStatus(businessDocuments.map((item) => item.documentType), businessDocuments)
        : undefined;
      const applicationStatusAfter = status === 'REJECTED' || status === 'RESUBMIT_REQUIRED'
        ? 'DOCUMENTS_REQUIRED'
        : document.merchantAccount.status;

      await tx.merchantAccount.update({
        where: { id },
        data: {
          identityStatus,
          ...(businessStatus ? { businessStatus } : {}),
          ...(status === 'REJECTED' || status === 'RESUBMIT_REQUIRED'
            ? {
                status: 'DOCUMENTS_REQUIRED',
                verified: false,
                adminFeedback: reason,
                requestedDocumentsNote: reason,
                reviewedAt: new Date(),
                reviewedByAdminId: req.user!.userId
              }
            : {})
        }
      });
      await writeAudit(
        tx,
        req.user!.userId,
        'MERCHANT_DOCUMENT_REVIEWED',
        id,
        JSON.stringify({
          documentType: document.documentType,
          version: document.version,
          documentStatusFrom: document.status,
          documentStatusTo: status,
          applicationStatusFrom: document.merchantAccount.status,
          applicationStatusTo: applicationStatusAfter,
          reason: reason || undefined
        }),
        req.ip
      );
      return updatedDocument;
    });

    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.put('/:id/verification', requireMerchantApplicationPermission('UPDATE'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const businessStatus = req.body?.businessStatus as DocumentVerificationStatus;
    if (!['APPROVED', 'REJECTED', 'RESUBMIT_REQUIRED'].includes(businessStatus)) {
      throw new AppError('A valid business verification status is required.', 400, 'INVALID_BUSINESS_VERIFICATION_STATUS');
    }
    const reason = requireReason(
      req.body?.reason,
      'An explanation is required for every business verification decision.'
    );

    const result = await prisma.$transaction(async (tx) => {
      const application = await tx.merchantAccount.findUnique({
        where: { id },
        include: { documents: { where: { isCurrent: true }, select: { documentType: true, status: true } } }
      });
      if (!application) throw new AppError('Merchant application not found.', 404, 'NOT_FOUND');
      ensureNotSelfReview(application.userId, req.user!.userId);
      if (!['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(application.status)) {
        throw new AppError('Business verification cannot be changed after the application is closed.', 409, 'MERCHANT_APPLICATION_NOT_REVIEWABLE');
      }

      const currentBusinessDocs = application.documents.filter((document) =>
        businessDocumentTypes.includes(document.documentType)
      );
      const ownershipDocument = currentBusinessDocs.find((document) =>
        document.documentType === 'BUSINESS_DOCUMENT'
      );
      if (businessStatus === 'APPROVED' && !ownershipDocument) {
        throw new AppError(
          'A current business ownership or authorization document is required.',
          409,
          'BUSINESS_OWNERSHIP_DOCUMENT_REQUIRED'
        );
      }
      if (businessStatus === 'APPROVED' && currentBusinessDocs.some((document) => document.status !== 'APPROVED')) {
        throw new AppError('All submitted business documents must be approved first.', 409, 'BUSINESS_DOCUMENTS_NOT_APPROVED');
      }

      const updated = await tx.merchantAccount.update({
        where: { id },
        data: {
          businessStatus,
          reviewedAt: new Date(),
          reviewedByAdminId: req.user!.userId,
          ...(businessStatus === 'REJECTED' || businessStatus === 'RESUBMIT_REQUIRED'
            ? {
                status: 'DOCUMENTS_REQUIRED',
                verified: false,
                adminFeedback: reason,
                requestedDocumentsNote: reason
              }
            : {})
        },
        select: {
          id: true,
          applicationRef: true,
          status: true,
          businessStatus: true,
          reviewedAt: true,
          reviewedByAdminId: true,
          adminFeedback: true,
          requestedDocumentsNote: true
        }
      });
      await writeAudit(
        tx,
        req.user!.userId,
        'MERCHANT_BUSINESS_VERIFICATION_UPDATED',
        id,
        JSON.stringify({
          businessStatusFrom: application.businessStatus,
          businessStatusTo: businessStatus,
          applicationStatusFrom: application.status,
          applicationStatusTo: updated.status,
          reason
        }),
        req.ip
      );
      return updated;
    });

    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/request-documents', requireMerchantApplicationPermission('UPDATE'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reason = requireReason(req.body?.explanation, 'An explanation is required when requesting additional documents.');
    const data = await changeApplicationStatus({
      id: String(req.params.id),
      adminUserId: req.user!.userId,
      ipAddress: req.ip,
      status: 'DOCUMENTS_REQUIRED',
      reason
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/approve', requireMerchantApplicationPermission('UPDATE'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await changeApplicationStatus({
      id: String(req.params.id),
      adminUserId: req.user!.userId,
      ipAddress: req.ip,
      status: 'APPROVED'
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/reject', requireMerchantApplicationPermission('UPDATE'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reason = requireReason(req.body?.reason, 'A rejection reason is required.');
    const data = await changeApplicationStatus({
      id: String(req.params.id),
      adminUserId: req.user!.userId,
      ipAddress: req.ip,
      status: 'REJECTED',
      reason
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/suspend', requireMerchantApplicationPermission('UPDATE'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reason = requireReason(req.body?.reason, 'A suspension reason is required.');
    const data = await changeApplicationStatus({
      id: String(req.params.id),
      adminUserId: req.user!.userId,
      ipAddress: req.ip,
      status: 'SUSPENDED',
      reason
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:id/status', requireMerchantApplicationPermission('UPDATE'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = req.body?.status as MerchantStatus;
    if (!applicationStatuses.includes(status) || status === 'PENDING') {
      throw new AppError('Invalid merchant application status.', 400, 'INVALID_MERCHANT_STATUS');
    }
    const expectedVerified = status === 'APPROVED';
    if (req.body?.verified !== undefined && req.body.verified !== expectedVerified) {
      throw new AppError('Verification is managed by the strict merchant review workflow.', 400, 'VERIFIED_STATUS_MANAGED');
    }
    const reason = status === 'REJECTED'
      ? requireReason(req.body?.reason, 'A rejection reason is required.')
      : status === 'DOCUMENTS_REQUIRED'
        ? requireReason(req.body?.explanation || req.body?.reason, 'An explanation is required when requesting additional documents.')
        : status === 'SUSPENDED'
          ? requireReason(req.body?.reason, 'A suspension reason is required.')
          : undefined;
    const data = await changeApplicationStatus({
      id: String(req.params.id),
      adminUserId: req.user!.userId,
      ipAddress: req.ip,
      status,
      reason
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

export default router;
