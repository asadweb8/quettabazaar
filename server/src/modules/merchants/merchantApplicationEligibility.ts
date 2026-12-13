import { AppError } from '../../middleware/errorHandler.js';

type ApprovalRecord = {
  ownerName: string;
  fatherName: string | null;
  dateOfBirth: Date | null;
  residentialAddress: string | null;
  cnicEncrypted: string | null;
  cnicMasked: string | null;
  identityStatus: string;
  businessStatus: string;
  user: { email: string; phone: string | null };
  shop: {
    shopName: string;
    category: string;
    zone: string;
    address: string;
    description: string | null;
    contactPhone: string | null;
    openingHours: string | null;
  } | null;
  documents: Array<{
    documentType: string;
    status: string;
    isCurrent: boolean;
  }>;
};

const requiredBusinessDocumentTypes = new Set([
  'BUSINESS_DOCUMENT',
  'BUSINESS_LICENSE',
  'TAX_DOCUMENT',
  'OTHER'
]);

export function assertMerchantApplicationVerificationComplete(application: ApprovalRecord) {
  const missing: string[] = [];
  if (!application.ownerName.trim()) missing.push('owner name');
  if (!application.fatherName?.trim()) missing.push('father name');
  if (!application.dateOfBirth) missing.push('date of birth');
  if (!application.residentialAddress?.trim()) missing.push('residential address');
  if (!application.user.phone?.trim()) missing.push('mobile number');
  if (!application.user.email.trim()) missing.push('email');
  if (!application.cnicEncrypted || !application.cnicMasked) missing.push('encrypted CNIC');
  if (!application.shop?.shopName.trim()) missing.push('shop name');
  if (!application.shop?.category.trim()) missing.push('business category');
  if (!application.shop?.zone.trim()) missing.push('operating zone');
  if (!application.shop?.address.trim()) missing.push('complete shop address');
  if (!application.shop?.description?.trim()) missing.push('business description');
  if (!application.shop?.contactPhone?.trim()) missing.push('shop contact number');
  if (!application.shop?.openingHours?.trim()) missing.push('business opening hours');

  const currentDocuments = application.documents.filter((document) => document.isCurrent);
  for (const requiredType of ['PROFILE_PHOTO', 'CNIC_FRONT', 'CNIC_BACK']) {
    const document = currentDocuments.find((item) => item.documentType === requiredType);
    if (!document) {
      missing.push(requiredType.toLowerCase().replace(/_/g, ' '));
    } else if (document.status !== 'APPROVED') {
      missing.push(`${requiredType.toLowerCase().replace(/_/g, ' ')} approval`);
    }
  }

  const ownershipDocument = currentDocuments.find((document) =>
    document.documentType === 'BUSINESS_DOCUMENT'
  );
  if (!ownershipDocument) {
    missing.push('business ownership or authorization document');
  } else if (ownershipDocument.status !== 'APPROVED') {
    missing.push('business ownership or authorization document approval');
  }

  if (application.identityStatus !== 'APPROVED') missing.push('identity verification');
  if (application.businessStatus !== 'APPROVED') missing.push('business verification');
  const unapprovedBusinessDocuments = currentDocuments.filter(
    (document) => requiredBusinessDocumentTypes.has(document.documentType) && document.status !== 'APPROVED'
  );
  if (unapprovedBusinessDocuments.length) missing.push('business document approval');

  if (missing.length) {
    throw new AppError(
      `Application cannot be approved until these requirements are complete: ${missing.join(', ')}.`,
      409,
      'MERCHANT_APPLICATION_INCOMPLETE'
    );
  }
}
