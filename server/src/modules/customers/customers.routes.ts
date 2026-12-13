import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';

const router = Router();

// GET /api/v1/customers/profile
router.get('/profile', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await prisma.customerProfile.findUnique({
      where: { userId: req.user!.userId },
      include: { addresses: true }
    });
    if (!profile) throw new AppError('Profile not found', 404, 'NOT_FOUND');
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/customers/profile
router.put('/profile', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { fullName, defaultZone } = req.body;
    const profile = await prisma.customerProfile.update({
      where: { userId: req.user!.userId },
      data: { fullName, defaultZone }
    });
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/customers/addresses
router.get('/addresses', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await prisma.customerProfile.findUnique({ where: { userId: req.user!.userId } });
    if (!profile) throw new AppError('Profile not found', 404, 'NOT_FOUND');

    const addresses = await prisma.customerAddress.findMany({
      where: { customerId: profile.id },
      orderBy: { isDefault: 'desc' }
    });
    res.json({ success: true, data: addresses });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/customers/addresses
router.post('/addresses', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await prisma.customerProfile.findUnique({ where: { userId: req.user!.userId } });
    if (!profile) throw new AppError('Profile not found', 404, 'NOT_FOUND');

    const { label, recipientName, phone, zone, streetAddress, isDefault } = req.body;

    if (isDefault) {
      await prisma.customerAddress.updateMany({
        where: { customerId: profile.id },
        data: { isDefault: false }
      });
    }

    const address = await prisma.customerAddress.create({
      data: {
        customerId: profile.id,
        label,
        recipientName,
        phone,
        zone,
        streetAddress,
        isDefault: Boolean(isDefault)
      }
    });

    res.status(201).json({ success: true, data: address });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/customers/addresses/:id
router.delete('/addresses/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await prisma.customerProfile.findUnique({ where: { userId: req.user!.userId } });
    if (!profile) throw new AppError('Profile not found', 404, 'NOT_FOUND');

    await prisma.customerAddress.deleteMany({
      where: { id: String(req.params.id), customerId: profile.id }
    });

    res.json({ success: true, message: 'Address deleted' });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/customers/notifications
router.get('/notifications', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.userId },
      orderBy: { createdAt: 'desc' },
      take: 30
    });
    res.json({ success: true, data: notifications });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/customers/notifications/:id/read
router.put('/notifications/:id/read', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.user!.userId },
      data: { isRead: true }
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
