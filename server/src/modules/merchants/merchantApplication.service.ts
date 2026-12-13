import { Prisma, type MerchantAccount, type MerchantShop } from '@prisma/client';
import { randomUUID } from 'crypto';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import {
  merchantApplicationDetailsSchema,
  merchantApplicationPatchSchema
} from '../auth/auth.validation.js';
import {
  encryptMerchantCnic,
  fingerprintMerchantCnic,
  maskMerchantCnic,
  normalizeMerchantCnic
} from './merchantCnicCrypto.js';

type MerchantDetails = ReturnType<typeof merchantApplicationDetailsSchema.parse>;
type MerchantApplicationResult = {
  merchant: Pick<MerchantAccount, 'id' | 'userId' | 'ownerName' | 'cnicMasked' | 'status' | 'verified' | 'applicationRef' | 'submittedAt'>;
  shop: MerchantShop;
};

function parseDetails(input: unknown): MerchantDetails {
  const parsed = merchantApplicationDetailsSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message || 'Validation failed';
    throw new AppError(issue, 400, 'VALIDATION_ERROR', parsed.error.flatten().fieldErrors);
  }
  return parsed.data;
}

function makeApplicationReference(): string {
  return `QB-M-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
}

function isUniqueViolation(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

async function createMerchantRecords(
  tx: Prisma.TransactionClient,
  userId: string,
  input: unknown
): Promise<MerchantApplicationResult> {
  const data = parseDetails(input);
  const cnicDigits = data.cnicNumber ? normalizeMerchantCnic(data.cnicNumber) : null;
  const cnicLookupHash = cnicDigits ? fingerprintMerchantCnic(cnicDigits) : null;

  if (cnicLookupHash) {
    const duplicate = await tx.merchantAccount.findUnique({ where: { cnicLookupHash } });
    if (duplicate) {
      throw new AppError('An application already exists for this CNIC.', 409, 'MERCHANT_CNIC_ALREADY_USED');
    }
  }

  const merchant = await tx.merchantAccount.create({
    data: {
      userId,
      ownerName: data.ownerName.trim(),
      fatherName: data.fatherName?.trim() || null,
      dateOfBirth: data.dateOfBirth ? new Date(`${data.dateOfBirth}T00:00:00.000Z`) : null,
      residentialAddress: data.residentialAddress.trim(),
      cnicMasked: cnicDigits ? maskMerchantCnic(cnicDigits) : null,
      cnicEncrypted: cnicDigits ? encryptMerchantCnic(cnicDigits) : null,
      cnicLookupHash,
      applicationRef: makeApplicationReference(),
      status: 'PENDING',
      verified: false,
      identityStatus: 'PENDING',
      businessStatus: 'PENDING',
      commissionRate: 12.0,
      submittedAt: new Date()
    },
    select: {
      id: true,
      userId: true,
      ownerName: true,
      cnicMasked: true,
      status: true,
      verified: true,
      applicationRef: true,
      submittedAt: true
    }
  });

  const shop = await tx.merchantShop.create({
    data: {
      merchantId: merchant.id,
      shopName: data.shopName.trim(),
      category: data.category?.trim() || '',
      zone: data.zone?.trim() || '',
      address: data.address?.trim() || '',
      description: data.description?.trim() || null,
      contactPhone: data.shopPhone.trim(),
      openingHours: data.openingHours.trim(),
      isOpen: false,
      featured: false
    }
  });

  return { merchant, shop };
}

export async function createPublicMerchantApplication(
  input: {
    email: string;
    phone: string;
    passwordHash: string;
    details: unknown;
  }
) {
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { phone }] },
    select: { email: true, phone: true }
  });

  if (existing) {
    if (existing.email === email) {
      throw new AppError(
        'This email is already registered. Please log in to your existing account instead.',
        409,
        'USER_EXISTS'
      );
    }
    throw new AppError(
      'This phone number is already registered. Please log in to your existing account instead.',
      409,
      'USER_EXISTS'
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, phone, passwordHash: input.passwordHash, role: 'MERCHANT' },
        select: { id: true, email: true, phone: true }
      });
      await tx.userRoleAssignment.create({ data: { userId: user.id, role: 'MERCHANT' } });
      const application = await createMerchantRecords(tx, user.id, input.details);
      return { user, ...application };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError('A user or merchant application with the submitted details already exists.', 409, 'MERCHANT_APPLICATION_DUPLICATE');
    }
    throw error;
  }
}

export async function createAuthenticatedMerchantApplication(userId: string, input: unknown) {
  const details = parseDetails(input);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { merchantAccount: { select: { id: true, status: true } } }
  });
  if (!user) {
    throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
  }
  if (user.merchantAccount) {
    throw new AppError(
      `A merchant application already exists for this account with status: ${user.merchantAccount.status}.`,
      409,
      'MERCHANT_APPLICATION_EXISTS'
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.userRoleAssignment.upsert({
        where: { userId_role: { userId, role: 'MERCHANT' } },
        create: { userId, role: 'MERCHANT' },
        update: {}
      });
      return createMerchantRecords(tx, userId, details);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError('A merchant application with the submitted details already exists.', 409, 'MERCHANT_APPLICATION_DUPLICATE');
    }
    throw error;
  }
}

export async function getApplicantMerchantApplication(userId: string) {
  const application = await prisma.merchantAccount.findUnique({
    where: { userId },
    include: {
      user: { select: { email: true, phone: true } },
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
          reviewedAt: true,
          createdAt: true
        }
      }
    }
  });
  if (!application) {
    throw new AppError('No merchant application exists for this account.', 404, 'MERCHANT_APPLICATION_NOT_FOUND');
  }

  const history = await prisma.adminAuditLog.findMany({
    where: {
      targetType: { in: ['MERCHANT_APPLICATION', 'MERCHANT'] },
      targetId: application.id,
      action: {
        in: [
          'MERCHANT_APPLICATION_SUBMITTED',
          'MERCHANT_APPLICATION_UNDER_REVIEW',
          'MERCHANT_APPLICATION_APPROVED',
          'MERCHANT_APPLICATION_REJECTED',
          'MERCHANT_APPLICATION_DOCUMENTS_REQUIRED',
          'MERCHANT_APPLICATION_SUSPENDED',
          'MERCHANT_DOCUMENT_REVIEWED',
          'MERCHANT_BUSINESS_VERIFICATION_UPDATED',
          'BLOCK_MERCHANT',
          'UNBLOCK_MERCHANT'
        ]
      }
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { action: true, details: true, createdAt: true }
  });

  return {
    application: {
      id: application.id,
      applicationRef: application.applicationRef,
      ownerName: application.ownerName,
      fatherName: application.fatherName,
      dateOfBirth: application.dateOfBirth,
      residentialAddress: application.residentialAddress,
      cnicMasked: application.cnicMasked,
      status: application.status,
      identityStatus: application.identityStatus,
      businessStatus: application.businessStatus,
      verified: application.verified,
      submittedAt: application.submittedAt,
      reviewedAt: application.reviewedAt,
      adminFeedback: application.adminFeedback,
      requestedDocumentsNote: application.requestedDocumentsNote,
      user: application.user,
      shop: application.shop,
      documents: application.documents,
      history
    }
  };
}

export async function updateApplicantMerchantApplication(userId: string, input: unknown) {
  const parsed = merchantApplicationPatchSchema.safeParse(input);
  if (!parsed.success || Object.keys(parsed.data || {}).length === 0) {
    const issue = parsed.success
      ? 'At least one application field must be provided.'
      : parsed.error.issues[0]?.message || 'Validation failed';
    throw new AppError(issue, 400, 'VALIDATION_ERROR', parsed.success ? undefined : parsed.error.flatten().fieldErrors);
  }

  const application = await prisma.merchantAccount.findUnique({
    where: { userId },
    include: { shop: true }
  });
  if (!application || !application.shop) {
    throw new AppError('No merchant application exists for this account.', 404, 'MERCHANT_APPLICATION_NOT_FOUND');
  }
  if (!['PENDING', 'DOCUMENTS_REQUIRED'].includes(application.status)) {
    throw new AppError('Application details can only be changed while pending or awaiting documents.', 409, 'MERCHANT_APPLICATION_NOT_EDITABLE');
  }

  const data = parsed.data;
  const updateData: Prisma.MerchantAccountUpdateInput = {};
  if (data.ownerName !== undefined) updateData.ownerName = data.ownerName.trim();
  if (data.fatherName !== undefined) updateData.fatherName = data.fatherName.trim();
  if (data.dateOfBirth !== undefined) updateData.dateOfBirth = new Date(`${data.dateOfBirth}T00:00:00.000Z`);
  if (data.residentialAddress !== undefined) updateData.residentialAddress = data.residentialAddress.trim();

  if (data.cnicNumber !== undefined) {
    const digits = normalizeMerchantCnic(data.cnicNumber);
    const cnicLookupHash = fingerprintMerchantCnic(digits);
    const duplicate = await prisma.merchantAccount.findFirst({
      where: { cnicLookupHash, id: { not: application.id } },
      select: { id: true }
    });
    if (duplicate) {
      throw new AppError('An application already exists for this CNIC.', 409, 'MERCHANT_CNIC_ALREADY_USED');
    }
    updateData.cnicMasked = maskMerchantCnic(digits);
    updateData.cnicEncrypted = encryptMerchantCnic(digits);
    updateData.cnicLookupHash = cnicLookupHash;
    updateData.identityStatus = 'PENDING';
  }

  const shopData: Prisma.MerchantShopUpdateInput = {};
  if (data.shopName !== undefined) shopData.shopName = data.shopName.trim();
  if (data.category !== undefined) shopData.category = data.category.trim();
  if (data.zone !== undefined) shopData.zone = data.zone.trim();
  if (data.address !== undefined) shopData.address = data.address.trim();
  if (data.description !== undefined) shopData.description = data.description.trim();
  if (data.shopPhone !== undefined) shopData.contactPhone = data.shopPhone.trim();
  if (data.openingHours !== undefined) shopData.openingHours = data.openingHours.trim();

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (data.cnicNumber !== undefined) {
        await tx.merchantApplicationDocument.updateMany({
          where: {
            merchantAccountId: application.id,
            documentType: { in: ['CNIC_FRONT', 'CNIC_BACK'] },
            isCurrent: true
          },
          data: { isCurrent: false }
        });
      }
      const merchant = await tx.merchantAccount.update({
        where: { id: application.id },
        data: updateData,
        select: {
          id: true,
          applicationRef: true,
          ownerName: true,
          fatherName: true,
          dateOfBirth: true,
          cnicMasked: true,
          status: true,
          submittedAt: true
        }
      });
      const shop = Object.keys(shopData).length
        ? await tx.merchantShop.update({ where: { id: application.shop!.id }, data: shopData })
        : application.shop;
      return { merchant, shop };
    });
    return updated;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError('A merchant application with the submitted details already exists.', 409, 'MERCHANT_APPLICATION_DUPLICATE');
    }
    throw error;
  }
}
