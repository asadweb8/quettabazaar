import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';

const router = Router();

// Helper to get customerProfileId
async function getCustomerProfileId(userId: string) {
  const profile = await prisma.customerProfile.findUnique({ where: { userId } });
  if (!profile) throw new AppError('Customer profile not found', 404, 'NOT_FOUND');
  return profile.id;
}

// GET /api/v1/cart - get customer cart grouped by merchant
router.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customerId = await getCustomerProfileId(req.user!.userId);
    const cartItems = await prisma.shoppingCart.findMany({
      where: { customerId },
      include: {
        product: {
          include: {
            images: { take: 1, orderBy: { sortOrder: 'asc' } },
            shop: { select: { id: true, shopName: true, zone: true } }
          }
        }
      },
      orderBy: { addedAt: 'desc' }
    });

    res.json({ success: true, data: cartItems });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/cart/items - add item or increase quantity
router.post('/items', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customerId = await getCustomerProfileId(req.user!.userId);
    const { productId, quantity = 1 } = req.body;

    if (!productId || quantity < 1) {
      throw new AppError('Invalid productId or quantity', 400, 'BAD_REQUEST');
    }

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product || product.isDeleted || !product.isActive || !product.inStock) {
      throw new AppError('Product is unavailable or out of stock', 400, 'PRODUCT_UNAVAILABLE');
    }

    const cartItem = await prisma.shoppingCart.upsert({
      where: {
        customerId_productId: { customerId, productId }
      },
      update: {
        quantity: { increment: quantity }
      },
      create: {
        customerId,
        productId,
        quantity
      },
      include: { product: true }
    });

    res.status(201).json({ success: true, data: cartItem });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/cart/items/:productId - update quantity directly
router.put('/items/:productId', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customerId = await getCustomerProfileId(req.user!.userId);
    const { quantity } = req.body;
    const productId = String(req.params.productId);

    if (quantity <= 0) {
      await prisma.shoppingCart.deleteMany({
        where: { customerId, productId }
      });
      return res.json({ success: true, message: 'Item removed from cart' });
    }

    const cartItem = await prisma.shoppingCart.update({
      where: {
        customerId_productId: { customerId, productId }
      },
      data: { quantity },
      include: { product: true }
    });

    res.json({ success: true, data: cartItem });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/cart/items/:productId - remove item
router.delete('/items/:productId', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customerId = await getCustomerProfileId(req.user!.userId);
    const productId = String(req.params.productId);
    await prisma.shoppingCart.deleteMany({
      where: { customerId, productId }
    });
    res.json({ success: true, message: 'Item removed' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/cart - clear cart
router.delete('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customerId = await getCustomerProfileId(req.user!.userId);
    await prisma.shoppingCart.deleteMany({ where: { customerId } });
    res.json({ success: true, message: 'Cart cleared' });
  } catch (err) {
    next(err);
  }
});

export default router;
