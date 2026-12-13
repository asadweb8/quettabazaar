import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorize } from '../../middleware/rbac.js';
import { AppError } from '../../middleware/errorHandler.js';
import {
  savePrivateDocument,
  resolvePrivateDocument,
  encryptSensitiveText,
  maskCnic
} from '../../utils/secureStorage.js';
import { generateApplicationRef } from '../../services/riderVerificationService.js';

const router = Router();

const DEFAULT_PAYMENT_METHODS = [
  { method: 'EASYPAISA', label: 'Easypaisa' },
  { method: 'JAZZCASH', label: 'JazzCash' },
  { method: 'BANK_TRANSFER', label: 'Bank Transfer' }
] as const;

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC ENDPOINTS (QR Card Verification & Payment Instructions)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/v1/rider-onboarding/verify-card/:token
 * Public QR verification page endpoint.
 * SECURITY: Never exposes CNIC, phone, email, residential address, or private documents.
 */
router.get('/verify-card/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token) {
      throw new AppError('Verification token is required.', 400, 'INVALID_TOKEN');
    }

    const rider = await prisma.riderAccount.findUnique({
      where: { qrVerifyToken: token },
      select: {
        riderCode: true,
        fullName: true,
        status: true,
        verificationStatus: true,
        idCardIssuedAt: true,
        zone: true,
        user: { select: { isSuspended: true } }
      }
    });

    if (!rider || !rider.riderCode || !rider.idCardIssuedAt) {
      throw new AppError('Official QuettaBazaar Rider ID not found or not yet issued.', 404, 'CARD_NOT_FOUND');
    }

    const isActive = rider.status === 'APPROVED' && rider.verificationStatus === 'VERIFIED' && !rider.user.isSuspended;

    res.json({
      success: true,
      data: {
        riderCode: rider.riderCode,
        fullName: rider.fullName,
        zone: rider.zone,
        accountStatus: rider.user.isSuspended || rider.status === 'SUSPENDED' ? 'SUSPENDED' : isActive ? 'ACTIVE' : rider.status,
        verificationStatus: rider.verificationStatus,
        idCardIssuedAt: rider.idCardIssuedAt
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/rider-onboarding/payment-methods
 * Returns the 3 registration fee payment methods (PKR 5,000).
 * Methods remain disabled until official accounts are configured by Admin.
 */
router.get('/payment-methods', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const configs = await prisma.paymentMethodConfig.findMany();
    const configMap = new Map(configs.map((c) => [c.method, c]));

    const methods = DEFAULT_PAYMENT_METHODS.map((item) => {
      const cfg = configMap.get(item.method);
      const isConfigured =
        Boolean(cfg?.isEnabled) &&
        Boolean(cfg?.accountTitle?.trim()) &&
        Boolean(cfg?.accountNumberOrIban?.trim());

      return {
        method: item.method,
        label: item.label,
        isEnabled: isConfigured,
        accountTitle: isConfigured ? cfg!.accountTitle : null,
        accountNumberOrIban: isConfigured ? cfg!.accountNumberOrIban : null,
        bankOrProviderName: isConfigured ? cfg!.bankOrProviderName : null,
        instructions: isConfigured
          ? cfg!.instructions
          : 'Payment instructions are currently being configured. Please check back later.',
        qrCodeData: isConfigured ? cfg!.qrCodeData : null
      };
    });

    res.json({
      success: true,
      data: {
        feeAmountPkr: 5000,
        anyEnabled: methods.some((m) => m.isEnabled),
        methods
      }
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED RIDER APPLICATION & FEE SUBMISSION ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

router.use(authenticate, authorize('RIDER'));

/**
 * GET /api/v1/rider-onboarding/my-application
 * Preserves and returns the rider's full application, documents status, fee status, and ID card eligibility.
 */
router.get('/my-application', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rider = await prisma.riderAccount.findUnique({
      where: { userId: req.user!.userId },
      include: {
        user: { select: { email: true, phone: true, isSuspended: true } },
        feePayments: { orderBy: { createdAt: 'desc' } }
      }
    });

    if (!rider) {
      throw new AppError('Rider application not found.', 404, 'NOT_FOUND');
    }

    const idCardEligible =
      rider.status === 'APPROVED' &&
      rider.verificationStatus === 'VERIFIED' &&
      rider.identityStatus === 'APPROVED' &&
      rider.licenceStatus === 'APPROVED' &&
      rider.paymentStatus === 'APPROVED' &&
      Boolean(rider.riderCode);

    res.json({
      success: true,
      data: {
        id: rider.id,
        applicationRef: rider.applicationRef,
        riderCode: rider.riderCode,
        qrVerifyToken: idCardEligible ? rider.qrVerifyToken : null,
        idCardIssuedAt: rider.idCardIssuedAt,
        idCardEligible,
        fullName: rider.fullName,
        fatherName: rider.fatherName,
        dateOfBirth: rider.dateOfBirth,
        age: rider.age,
        email: rider.user.email,
        phone: rider.user.phone,
        residentialAddress: rider.residentialAddress,
        zone: rider.zone,
        cnicMasked: rider.cnicMasked,
        identityStatus: rider.identityStatus,
        licenceNumber: rider.licenceNumber,
        licenceExpiry: rider.licenceExpiry,
        licenceStatus: rider.licenceStatus,
        vehicleType: rider.vehicleType,
        plateNumber: rider.plateNumber,
        motorcycleMake: rider.motorcycleMake,
        motorcycleModel: rider.motorcycleModel,
        motorcycleYear: rider.motorcycleYear,
        isRegistered: rider.isRegistered,
        ownershipType: rider.ownershipType,
        flaggedUnregistered: rider.flaggedUnregistered,
        status: rider.status,
        verificationStatus: rider.verificationStatus,
        registrationFeePkr: rider.registrationFeePkr,
        paymentStatus: rider.paymentStatus,
        requestedDocumentsNote: rider.requestedDocumentsNote,
        submittedAt: rider.submittedAt,
        documentsUploaded: {
          profilePhoto: Boolean(rider.profilePhotoPath),
          cnicFront: Boolean(rider.cnicFrontPath),
          cnicBack: Boolean(rider.cnicBackPath),
          licenceFront: Boolean(rider.licenceFrontPath),
          licenceBack: Boolean(rider.licenceBackPath),
          registrationDoc: Boolean(rider.registrationDocPath)
        },
        feePayments: rider.feePayments.map((p) => ({
          id: p.id,
          amountPkr: p.amountPkr,
          paymentMethod: p.paymentMethod,
          transactionId: p.transactionId,
          paymentDate: p.paymentDate,
          status: p.status,
          reviewNotes: p.reviewNotes,
          createdAt: p.createdAt
        }))
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/rider-onboarding/my-document/:docType
 * Allows the authenticated rider to view their own uploaded document securely.
 */
router.get('/my-document/:docType', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rider = await prisma.riderAccount.findUnique({ where: { userId: req.user!.userId } });
    if (!rider) throw new AppError('Rider profile not found.', 404, 'NOT_FOUND');

    const map: Record<string, string | null> = {
      profilePhoto: rider.profilePhotoPath,
      cnicFront: rider.cnicFrontPath,
      cnicBack: rider.cnicBackPath,
      licenceFront: rider.licenceFrontPath,
      licenceBack: rider.licenceBackPath,
      registrationDoc: rider.registrationDocPath
    };

    const docKey = map[String(req.params.docType)];
    if (!docKey) {
      throw new AppError('Document not uploaded yet.', 404, 'DOCUMENT_NOT_FOUND');
    }

    const { fullPath, mimeType } = resolvePrivateDocument(docKey);
    res.setHeader('Content-Type', mimeType);
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/rider-onboarding/submit-application
 * Saves DRAFT or submits full multi-step Rider Application (Steps 1, 2, 3) into MySQL + private storage.
 */
router.post('/submit-application', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.riderAccount.findUnique({
      where: { userId: req.user!.userId }
    });
    if (!existing) {
      throw new AppError('Rider account record not found.', 404, 'NOT_FOUND');
    }

    if (existing.status === 'APPROVED') {
      throw new AppError('Your rider application is already approved.', 400, 'ALREADY_APPROVED');
    }

    const {
      submitMode = 'SUBMIT',
      // Step 1
      fullName,
      fatherName,
      dateOfBirth,
      residentialAddress,
      zone,
      profilePhoto,
      // Step 2
      cnicNumber,
      cnicFront,
      cnicBack,
      licenceNumber,
      licenceExpiry,
      licenceFront,
      licenceBack,
      // Step 3
      motorcycleMake,
      motorcycleModel,
      motorcycleYear,
      isRegistered,
      plateNumber,
      ownershipType,
      registrationDoc
    } = req.body;

    const isDraft = submitMode === 'DRAFT';

    // Calculate age from DOB
    let parsedDob: Date | undefined = existing.dateOfBirth || undefined;
    let calculatedAge: number | undefined = existing.age || undefined;
    if (dateOfBirth) {
      const d = new Date(dateOfBirth);
      if (isNaN(d.getTime())) {
        throw new AppError('Invalid date of birth.', 400, 'INVALID_DOB');
      }
      const today = new Date();
      let age = today.getFullYear() - d.getFullYear();
      const m = today.getMonth() - d.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < d.getDate())) {
        age--;
      }
      if (!isDraft && age < 18) {
        throw new AppError('Rider must be at least 18 years old to apply.', 400, 'AGE_REQUIREMENT_NOT_MET');
      }
      parsedDob = d;
      calculatedAge = age;
    }

    // Validate licence expiry
    let parsedExpiry: Date | undefined = existing.licenceExpiry || undefined;
    if (licenceExpiry) {
      const exp = new Date(licenceExpiry);
      if (isNaN(exp.getTime())) {
        throw new AppError('Invalid driving licence expiry date.', 400, 'INVALID_LICENCE_EXPIRY');
      }
      if (!isDraft && exp <= new Date()) {
        throw new AppError('Driving licence has expired. A valid non-expired licence is required.', 400, 'LICENCE_EXPIRED');
      }
      parsedExpiry = exp;
    }

    // Validate CNIC if provided
    let cnicMasked = existing.cnicMasked;
    let cnicEncrypted = existing.cnicEncrypted;
    if (cnicNumber && String(cnicNumber).trim()) {
      const digits = String(cnicNumber).replace(/[^0-9]/g, '');
      if (!isDraft && digits.length !== 13) {
        throw new AppError('CNIC must be a valid 13-digit Pakistani CNIC number.', 400, 'INVALID_CNIC');
      }
      cnicMasked = maskCnic(String(cnicNumber));
      cnicEncrypted = encryptSensitiveText(digits);
    }

    // Save uploaded documents securely into private storage
    const profilePhotoPath = profilePhoto ? savePrivateDocument(profilePhoto, 'profile') : existing.profilePhotoPath;
    const cnicFrontPath = cnicFront ? savePrivateDocument(cnicFront, 'cnic-front') : existing.cnicFrontPath;
    const cnicBackPath = cnicBack ? savePrivateDocument(cnicBack, 'cnic-back') : existing.cnicBackPath;
    const licenceFrontPath = licenceFront ? savePrivateDocument(licenceFront, 'lic-front') : existing.licenceFrontPath;
    const licenceBackPath = licenceBack ? savePrivateDocument(licenceBack, 'lic-back') : existing.licenceBackPath;
    const registrationDocPath = registrationDoc ? savePrivateDocument(registrationDoc, 'moto-reg') : existing.registrationDocPath;

    const registeredBool = isRegistered !== undefined ? Boolean(isRegistered) : existing.isRegistered;

    if (!isDraft) {
      if (!fullName?.trim() && !existing.fullName) throw new AppError('Full name is required.', 400, 'VALIDATION_ERROR');
      if (!fatherName?.trim() && !existing.fatherName) throw new AppError("Father's name is required.", 400, 'VALIDATION_ERROR');
      if (!parsedDob) throw new AppError('Date of birth is required.', 400, 'VALIDATION_ERROR');
      if (!residentialAddress?.trim() && !existing.residentialAddress) throw new AppError('Residential address is required.', 400, 'VALIDATION_ERROR');
      if (!profilePhotoPath) throw new AppError('Profile photograph is required.', 400, 'VALIDATION_ERROR');
      if (!cnicMasked || !cnicFrontPath || !cnicBackPath) throw new AppError('CNIC number and front/back photographs are required.', 400, 'VALIDATION_ERROR');
      if (!licenceNumber?.trim() && !existing.licenceNumber) throw new AppError('Driving licence number is required.', 400, 'VALIDATION_ERROR');
      if (!parsedExpiry) throw new AppError('Driving licence expiry date is required.', 400, 'VALIDATION_ERROR');
      if (!licenceFrontPath || !licenceBackPath) throw new AppError('Driving licence front and back photographs are required.', 400, 'VALIDATION_ERROR');
      if (!motorcycleMake?.trim() && !existing.motorcycleMake) throw new AppError('Motorcycle manufacturer is required.', 400, 'VALIDATION_ERROR');
      if (!motorcycleModel?.trim() && !existing.motorcycleModel) throw new AppError('Motorcycle model is required.', 400, 'VALIDATION_ERROR');
      if (registeredBool && !plateNumber?.trim() && (!existing.plateNumber || existing.plateNumber === 'PENDING')) {
        throw new AppError('Registration number is required for registered motorcycles.', 400, 'VALIDATION_ERROR');
      }
    }

    const validOwnership = ['PERSONALLY_OWNED', 'FAMILY_OWNED', 'RENTED'].includes(ownershipType)
      ? ownershipType
      : existing.ownershipType || 'PERSONALLY_OWNED';

    const applicationRef = existing.applicationRef || generateApplicationRef();
    const vehicleTypeStr = motorcycleMake && motorcycleModel
      ? `${String(motorcycleMake).trim()} ${String(motorcycleModel).trim()}`.slice(0, 50)
      : existing.vehicleType;

    const updated = await prisma.riderAccount.update({
      where: { id: existing.id },
      data: {
        applicationRef,
        fullName: fullName?.trim() || existing.fullName,
        fatherName: fatherName?.trim() || existing.fatherName,
        dateOfBirth: parsedDob,
        age: calculatedAge,
        residentialAddress: residentialAddress?.trim() || existing.residentialAddress,
        zone: zone?.trim() || existing.zone,
        profilePhotoPath,
        cnicMasked,
        cnicEncrypted,
        cnicFrontPath,
        cnicBackPath,
        licenceNumber: licenceNumber?.trim() || existing.licenceNumber,
        licenceExpiry: parsedExpiry,
        licenceFrontPath,
        licenceBackPath,
        motorcycleMake: motorcycleMake?.trim() || existing.motorcycleMake,
        motorcycleModel: motorcycleModel?.trim() || existing.motorcycleModel,
        motorcycleYear: motorcycleYear ? Number(motorcycleYear) : existing.motorcycleYear,
        vehicleType: vehicleTypeStr,
        isRegistered: registeredBool,
        plateNumber: registeredBool ? (plateNumber?.trim() || existing.plateNumber) : 'UNREGISTERED',
        ownershipType: validOwnership,
        registrationDocPath,
        flaggedUnregistered: !registeredBool,
        status: isDraft ? 'DRAFT' : 'PENDING',
        verificationStatus: 'PENDING',
        // Reset resubmitted docs back to PENDING if previously asked to resubmit
        identityStatus: existing.identityStatus === 'RESUBMIT_REQUIRED' ? 'PENDING' : existing.identityStatus,
        licenceStatus: existing.licenceStatus === 'RESUBMIT_REQUIRED' ? 'PENDING' : existing.licenceStatus,
        submittedAt: isDraft ? existing.submittedAt : new Date()
      }
    });

    res.json({
      success: true,
      message: isDraft
        ? 'Rider application draft saved.'
        : 'Rider application submitted successfully and is pending administrative review.',
      data: {
        id: updated.id,
        applicationRef: updated.applicationRef,
        status: updated.status,
        age: updated.age,
        flaggedUnregistered: updated.flaggedUnregistered,
        submittedAt: updated.submittedAt
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/rider-onboarding/submit-payment
 * Submits PKR 5,000 registration fee payment proof ONLY if the chosen payment method is officially enabled.
 */
router.post('/submit-payment', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rider = await prisma.riderAccount.findUnique({ where: { userId: req.user!.userId } });
    if (!rider) throw new AppError('Rider account not found.', 404, 'NOT_FOUND');

    if (rider.paymentStatus === 'APPROVED') {
      throw new AppError('Registration fee has already been approved.', 409, 'PAYMENT_ALREADY_APPROVED');
    }

    const { paymentMethod, transactionId, paymentDate, receiptImage } = req.body;
    if (!['EASYPAISA', 'JAZZCASH', 'BANK_TRANSFER'].includes(paymentMethod)) {
      throw new AppError('Invalid payment method selected.', 400, 'INVALID_PAYMENT_METHOD');
    }

    const config = await prisma.paymentMethodConfig.findUnique({
      where: { method: paymentMethod }
    });

    if (!config || !config.isEnabled || !config.accountNumberOrIban) {
      throw new AppError(
        'Payment instructions are currently being configured. Please check back later.',
        400,
        'PAYMENT_METHOD_DISABLED'
      );
    }

    if (!transactionId?.trim()) {
      throw new AppError('Transaction ID is required.', 400, 'VALIDATION_ERROR');
    }
    if (!paymentDate) {
      throw new AppError('Payment date is required.', 400, 'VALIDATION_ERROR');
    }
    if (!receiptImage) {
      throw new AppError('Payment receipt screenshot is required.', 400, 'VALIDATION_ERROR');
    }

    const dupTx = await prisma.riderFeePayment.findUnique({
      where: { transactionId: transactionId.trim() }
    });
    if (dupTx) {
      throw new AppError('This Transaction ID has already been submitted.', 409, 'DUPLICATE_TRANSACTION');
    }

    const receiptPath = savePrivateDocument(receiptImage, 'fee-receipt');

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.riderFeePayment.create({
        data: {
          riderId: rider.id,
          amountPkr: 5000,
          paymentMethod,
          transactionId: transactionId.trim(),
          paymentDate: new Date(paymentDate),
          receiptPath,
          status: 'SUBMITTED'
        }
      });

      await tx.riderAccount.update({
        where: { id: rider.id },
        data: { paymentStatus: 'SUBMITTED' }
      });

      return created;
    });

    res.status(201).json({
      success: true,
      message: 'Payment receipt submitted for administrative verification.',
      data: {
        id: payment.id,
        amountPkr: payment.amountPkr,
        paymentMethod: payment.paymentMethod,
        transactionId: payment.transactionId,
        status: payment.status
      }
    });
  } catch (err) {
    next(err);
  }
});

export default router;
