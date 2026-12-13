import { Router, type Request, type Response, type NextFunction } from 'express';
import type { MerchantApplicationDocumentType } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import {
  getApplicantMerchantApplication,
  updateApplicantMerchantApplication
} from './merchantApplication.service.js';
import {
  getMerchantDocumentExtension,
  mapMerchantUploadError,
  persistMerchantDocument,
  receiveMerchantDocument,
  removeIncomingMerchantDocument,
  removeStoredMerchantDocument,
  resolveMerchantDocument
} from './merchantDocumentStorage.js';

const router = Router();
const documentTypes = new Set<MerchantApplicationDocumentType>([
  'PROFILE_PHOTO',
  'CNIC_FRONT',
  'CNIC_BACK',
  'BUSINESS_DOCUMENT',
  'BUSINESS_LICENSE',
  'TAX_DOCUMENT',
  'OTHER'
]);

router.use(authenticate);

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await getApplicantMerchantApplication(_req.user!.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.patch('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await updateApplicantMerchantApplication(req.user!.userId, req.body);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

async function loadEditableApplication(req: Request, res: Response, next: NextFunction) {
  try {
    const application = await prisma.merchantAccount.findUnique({
      where: { userId: req.user!.userId },
      select: { id: true, status: true }
    });
    if (!application) {
      throw new AppError('No merchant application exists for this account.', 404, 'MERCHANT_APPLICATION_NOT_FOUND');
    }
    if (!['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(application.status)) {
      throw new AppError('Documents cannot be changed for this application status.', 409, 'MERCHANT_APPLICATION_NOT_EDITABLE');
    }
    res.locals.merchantApplication = application;
    next();
  } catch (error) {
    next(error);
  }
}

function validateDocumentType(req: Request, _res: Response, next: NextFunction) {
  if (!documentTypes.has(req.params.documentType as MerchantApplicationDocumentType)) {
    next(new AppError('Unsupported merchant application document type.', 400, 'INVALID_DOCUMENT_TYPE'));
    return;
  }
  next();
}

function uploadSingleDocument(req: Request, res: Response, next: NextFunction) {
  receiveMerchantDocument(req, res, (error) => {
    if (error) {
      next(mapMerchantUploadError(error));
      return;
    }
    next();
  });
}

router.post(
  '/documents/:documentType',
  validateDocumentType,
  loadEditableApplication,
  uploadSingleDocument,
  async (req: Request, res: Response, next: NextFunction) => {
    let storedKey: string | undefined;
    try {
      if (!req.file) {
        throw new AppError('A document file is required.', 400, 'DOCUMENT_REQUIRED');
      }
      const application = res.locals.merchantApplication as { id: string; status: string };
      const documentType = req.params.documentType as MerchantApplicationDocumentType;
      const stored = await persistMerchantDocument(req.file, documentType);
      storedKey = stored.storageKey;

      const document = await prisma.$transaction(async (tx) => {
        const latest = await tx.merchantApplicationDocument.findFirst({
          where: { merchantAccountId: application.id, documentType },
          orderBy: { version: 'desc' },
          select: { version: true }
        });
        await tx.merchantApplicationDocument.updateMany({
          where: { merchantAccountId: application.id, documentType, isCurrent: true },
          data: { isCurrent: false }
        });
        const created = await tx.merchantApplicationDocument.create({
          data: {
            merchantAccountId: application.id,
            documentType,
            storageKey: stored.storageKey,
            originalFileName: stored.originalFileName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            version: (latest?.version || 0) + 1,
            uploadedByUserId: req.user!.userId
          },
          select: {
            id: true,
            documentType: true,
            originalFileName: true,
            mimeType: true,
            sizeBytes: true,
            version: true,
            isCurrent: true,
            status: true,
            createdAt: true
          }
        });
        if (documentType === 'CNIC_FRONT' || documentType === 'CNIC_BACK') {
          await tx.merchantAccount.update({
            where: { id: application.id },
            data: { identityStatus: 'PENDING' }
          });
        }
        if (documentType.startsWith('BUSINESS_') || documentType === 'TAX_DOCUMENT') {
          await tx.merchantAccount.update({
            where: { id: application.id },
            data: {
              businessStatus: 'PENDING',
              ...(application.status === 'DOCUMENTS_REQUIRED' ? { status: 'UNDER_REVIEW' } : {})
            }
          });
        } else if (application.status === 'DOCUMENTS_REQUIRED') {
          await tx.merchantAccount.update({
            where: { id: application.id },
            data: { status: 'UNDER_REVIEW' }
          });
        }
        return created;
      });

      res.status(201).json({
        success: true,
        data: {
          ...document,
          downloadUrl: `/api/v1/merchants/application/documents/${document.id}`
        }
      });
    } catch (error) {
      if (storedKey) {
        try {
          await removeStoredMerchantDocument(storedKey);
        } catch (cleanupError) {
          console.error('Failed to clean up a stored merchant document after database failure.', cleanupError);
        }
      }
      try {
        await removeIncomingMerchantDocument(req.file);
      } catch (cleanupError) {
        console.error('Failed to clean up an incoming merchant document.', cleanupError);
        next(cleanupError);
        return;
      }
      next(error);
    }
  }
);

async function sendDocument(res: Response, next: NextFunction, storageKey: string, documentType: string, version: number) {
  try {
    const fullPath = resolveMerchantDocument(storageKey);
    const extension = getMerchantDocumentExtension(storageKey);
    const downloadName = `${documentType.toLowerCase()}-v${version}${extension}`;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
    res.sendFile(fullPath, (error) => {
      if (error) next(error);
    });
  } catch (error) {
    next(error);
  }
}

router.get('/documents/:documentId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const document = await prisma.merchantApplicationDocument.findFirst({
      where: {
        id: String(req.params.documentId),
        merchantAccount: { userId: req.user!.userId }
      },
      select: { storageKey: true, documentType: true, version: true, mimeType: true }
    });
    if (!document) {
      throw new AppError('Requested document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    res.type(document.mimeType);
    await sendDocument(res, next, document.storageKey, document.documentType, document.version);
  } catch (error) {
    next(error);
  }
});

export default router;
