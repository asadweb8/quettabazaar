import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorize, requireApproval } from '../../middleware/rbac.js';
import { AppError } from '../../middleware/errorHandler.js';
import { RiderAssignmentService } from '../../services/riderAssignmentService.js';
import { InventoryService, computeStockStatus } from '../inventory/inventory.service.js';

const router = Router();

// Protected by authentication, MERCHANT role, and APPROVED account status
router.use(authenticate, authorize('MERCHANT'), requireApproval('MERCHANT'));

// Helper: Get authenticated merchant's shop
async function getMerchantShop(merchantId: string) {
  const shop = await prisma.merchantShop.findFirst({
    where: { merchantId }
  });
  if (!shop) {
    throw new AppError('Shop profile not found for this merchant account.', 404, 'SHOP_NOT_FOUND');
  }
  return shop;
}

// ─────────────────────────────────────────────────────────────────────────────
// PART 1 — MERCHANT PRODUCT MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/merchant-portal/products - list merchant's own products with filters
router.get('/products', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const { search, categoryId, inStock, isActive, approvalStatus, stockFilter } = req.query;

    const where: any = { shopId: shop.id, isDeleted: false };

    if (search) {
      where.OR = [
        { name: { contains: String(search) } },
        { description: { contains: String(search) } },
        { sku: { contains: String(search) } }
      ];
    }
    if (categoryId) where.categoryId = String(categoryId);
    if (inStock !== undefined) where.inStock = inStock === 'true';
    if (isActive !== undefined) where.isActive = isActive === 'true';
    if (approvalStatus) where.approvalStatus = approvalStatus;

    const products = await prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        stockMovements: { orderBy: { createdAt: 'desc' }, take: 5 }
      },
      orderBy: { createdAt: 'desc' }
    });

    const enriched = products
      .map((p) => ({
        ...p,
        stockStatus: computeStockStatus(p.stockQty, p.lowStockThreshold)
      }))
      .filter((p) => {
        if (!stockFilter || stockFilter === 'ALL') return true;
        return p.stockStatus === String(stockFilter);
      });

    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/merchant-portal/products - create new product
router.post('/products', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const {
      name,
      categoryId,
      description,
      pricePkr,
      originalPricePkr,
      discountPct,
      unitLabel = '1 Unit',
      sku,
      stockQty = 10,
      lowStockThreshold = 5,
      inStock = true,
      isActive = true,
      prepTimeMins = 15,
      variations,
      images = []
    } = req.body;

    if (!name || !categoryId || pricePkr === undefined) {
      throw new AppError('Product name, category, and selling price are required.', 400, 'BAD_REQUEST');
    }

    const numericStock = Math.max(0, Number(stockQty));
    const numericThreshold = Math.max(0, Number(lowStockThreshold ?? 5));

    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          shopId: shop.id,
          categoryId,
          name: name.trim(),
          sku: sku ? String(sku).trim() : null,
          description: description?.trim() || null,
          pricePkr: Number(pricePkr),
          originalPricePkr: originalPricePkr ? Number(originalPricePkr) : null,
          discountPct: discountPct ? Number(discountPct) : null,
          unitLabel: unitLabel.trim(),
          stockQty: numericStock,
          lowStockThreshold: numericThreshold,
          inStock: Boolean(inStock) && numericStock > 0,
          isActive: Boolean(isActive),
          prepTimeMins: Number(prepTimeMins),
          variations: variations ? (typeof variations === 'string' ? variations : JSON.stringify(variations)) : null,
          approvalStatus: 'APPROVED' // Auto-approved for verified merchants
        }
      });

      if (numericStock > 0) {
        await InventoryService.recordMovement(tx, {
          productId: p.id,
          shopId: shop.id,
          delta: numericStock,
          previousQty: 0,
          newQty: numericStock,
          reason: 'INITIAL_STOCK',
          referenceType: 'MANUAL',
          referenceId: p.id,
          actorUserId: req.user!.userId,
          notes: 'Initial stock on product creation'
        });
      }

      // Attach multiple product images
      if (Array.isArray(images) && images.length > 0) {
        for (let i = 0; i < images.length; i++) {
          const imgUrl = typeof images[i] === 'string' ? images[i] : images[i].url;
          if (imgUrl) {
            await tx.productImage.create({
              data: {
                productId: p.id,
                url: imgUrl,
                sortOrder: i
              }
            });
          }
        }
      }

      return p;
    });

    const fullProduct = await prisma.product.findUnique({
      where: { id: product.id },
      include: { images: true, category: true }
    });

    res.status(201).json({ success: true, data: fullProduct });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/merchant-portal/products/:id - edit product
router.put('/products/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const productId = String(req.params.id);

    // Verify ownership
    const existing = await prisma.product.findUnique({
      where: { id: productId }
    });

    if (!existing || existing.isDeleted) {
      throw new AppError('Product not found.', 404, 'NOT_FOUND');
    }
    if (existing.shopId !== shop.id) {
      throw new AppError('Forbidden. You cannot modify a product that does not belong to your shop.', 403, 'FORBIDDEN');
    }

    const {
      name,
      categoryId,
      description,
      pricePkr,
      originalPricePkr,
      discountPct,
      unitLabel,
      sku,
      stockQty,
      lowStockThreshold,
      inStock,
      isActive,
      prepTimeMins,
      variations,
      images
    } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const nextStockQty = stockQty !== undefined ? Math.max(0, Number(stockQty)) : existing.stockQty;
      const p = await tx.product.update({
        where: { id: productId },
        data: {
          ...(name ? { name: name.trim() } : {}),
          ...(categoryId ? { categoryId } : {}),
          ...(sku !== undefined ? { sku: sku ? String(sku).trim() : null } : {}),
          ...(description !== undefined ? { description: description?.trim() || null } : {}),
          ...(pricePkr !== undefined ? { pricePkr: Number(pricePkr) } : {}),
          ...(originalPricePkr !== undefined ? { originalPricePkr: originalPricePkr ? Number(originalPricePkr) : null } : {}),
          ...(discountPct !== undefined ? { discountPct: discountPct ? Number(discountPct) : null } : {}),
          ...(unitLabel ? { unitLabel: unitLabel.trim() } : {}),
          ...(lowStockThreshold !== undefined ? { lowStockThreshold: Math.max(0, Number(lowStockThreshold)) } : {}),
          ...(stockQty !== undefined ? {
            stockQty: nextStockQty,
            inStock: inStock !== undefined ? (Boolean(inStock) && nextStockQty > 0) : nextStockQty > 0
          } : {}),
          ...(inStock !== undefined && stockQty === undefined ? { inStock: Boolean(inStock) && existing.stockQty > 0 } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
          ...(prepTimeMins !== undefined ? { prepTimeMins: Number(prepTimeMins) } : {}),
          ...(variations !== undefined ? { variations: typeof variations === 'string' ? variations : JSON.stringify(variations) } : {})
        }
      });

      if (stockQty !== undefined && nextStockQty !== existing.stockQty) {
        await InventoryService.recordMovement(tx, {
          productId,
          shopId: shop.id,
          delta: nextStockQty - existing.stockQty,
          previousQty: existing.stockQty,
          newQty: nextStockQty,
          reason: 'MERCHANT_SET',
          referenceType: 'MANUAL',
          referenceId: productId,
          actorUserId: req.user!.userId,
          notes: 'Updated via product edit'
        });
      }

      // Update images if provided
      if (Array.isArray(images)) {
        await tx.productImage.deleteMany({ where: { productId } });
        for (let i = 0; i < images.length; i++) {
          const imgUrl = typeof images[i] === 'string' ? images[i] : images[i].url;
          if (imgUrl) {
            await tx.productImage.create({
              data: {
                productId,
                url: imgUrl,
                sortOrder: i
              }
            });
          }
        }
      }

      return p;
    });

    const refreshed = await prisma.product.findUnique({
      where: { id: updated.id },
      include: { images: true, category: true }
    });

    res.json({ success: true, data: refreshed });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/merchant-portal/products/:id - soft delete / archive product
router.delete('/products/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const productId = String(req.params.id);

    const existing = await prisma.product.findUnique({
      where: { id: productId }
    });

    if (!existing || existing.isDeleted) {
      throw new AppError('Product not found or already deleted.', 404, 'NOT_FOUND');
    }

    if (existing.shopId !== shop.id) {
      throw new AppError('Forbidden. Cannot delete another merchant\'s product.', 403, 'FORBIDDEN');
    }

    const deletedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          isDeleted: true,
          deletedAt,
          deletedByUserId: req.user!.userId,
          isActive: false,
          inStock: false
        }
      });

      // Remove from active buyer shopping carts while preserving historical orders & reviews
      await tx.shoppingCart.deleteMany({
        where: { productId }
      });
    });

    res.json({
      success: true,
      message: 'Product deleted successfully.',
      data: { id: productId, isDeleted: true, deletedAt }
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/merchant-portal/products/:id/toggle-active - quick toggle
router.patch('/products/:id/toggle-active', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const productId = String(req.params.id);

    const existing = await prisma.product.findUnique({ where: { id: productId } });
    if (!existing || existing.isDeleted || existing.shopId !== shop.id) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }

    const updated = await prisma.product.update({
      where: { id: productId },
      data: { isActive: !existing.isActive }
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/merchant-portal/products/:id/stock - Add, Reduce, or Set stock quantity
router.post('/products/:id/stock', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const productId = String(req.params.id);
    const { action = 'SET', quantity, lowStockThreshold, notes } = req.body;
    const normalized = String(action).toUpperCase();
    if (!['ADD', 'REDUCE', 'SET'].includes(normalized)) {
      throw new AppError('Invalid stock action. Allowed: ADD, REDUCE, SET.', 400, 'INVALID_STOCK_ACTION');
    }

    const result = await InventoryService.adjustMerchantStock({
      merchantId: req.user!.merchantId!,
      actorUserId: req.user!.userId,
      productId,
      action: normalized as 'ADD' | 'REDUCE' | 'SET',
      quantity: Number(quantity),
      lowStockThreshold: lowStockThreshold !== undefined ? Number(lowStockThreshold) : undefined,
      notes: notes ? String(notes) : undefined
    });

    res.json({
      success: true,
      message: 'Product inventory updated.',
      data: result
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/merchant-portal/products/:id/stock-history - view stock movement audit trail
router.get('/products/:id/stock-history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const productId = String(req.params.id);

    const existing = await prisma.product.findUnique({ where: { id: productId } });
    if (!existing || existing.isDeleted || existing.shopId !== shop.id) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }

    const history = await prisma.stockMovement.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      take: 50
    });

    res.json({
      success: true,
      data: {
        product: {
          id: existing.id,
          name: existing.name,
          sku: existing.sku,
          stockQty: existing.stockQty,
          lowStockThreshold: existing.lowStockThreshold,
          stockStatus: computeStockStatus(existing.stockQty, existing.lowStockThreshold)
        },
        history
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/merchant-portal/products/:id/performance - sales metrics
router.get('/products/:id/performance', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const productId = String(req.params.id);

    const existing = await prisma.product.findUnique({ where: { id: productId } });
    if (!existing || existing.isDeleted || existing.shopId !== shop.id) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }

    const sales = await prisma.orderItem.findMany({
      where: { productId }
    });

    const totalSold = sales.reduce((sum, item) => sum + item.quantity, 0);
    const totalRevenue = sales.reduce((sum, item) => sum + Number(item.lineSubtotalPkr), 0);

    res.json({
      success: true,
      data: {
        productId,
        productName: existing.name,
        stockQty: existing.stockQty,
        totalSold,
        totalRevenuePkr: totalRevenue
      }
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PART 2 — MERCHANT ORDER MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/merchant-portal/my-shop - store profile and info
router.get('/my-shop', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await prisma.merchantShop.findFirst({
      where: { merchantId: req.user!.merchantId! },
      include: {
        products: { where: { isDeleted: false }, orderBy: { createdAt: 'desc' }, include: { images: true } },
        merchant: { select: { ownerName: true, status: true, verified: true, commissionRate: true } }
      }
    });

    if (!shop) throw new AppError('Shop not found.', 404, 'NOT_FOUND');
    res.json({ success: true, data: shop });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/merchant-portal/my-fulfilments - only orders for this merchant
router.get('/my-fulfilments', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);

    const fulfilments = await prisma.merchantFulfilmentOrder.findMany({
      where: { shopId: shop.id },
      include: {
        order: {
          select: {
            orderNumber: true,
            deliveryZone: true,
            deliveryAddressText: true,
            orderNotes: true,
            paymentMethod: true,
            createdAt: true,
            customer: {
              select: {
                fullName: true,
                user: { select: { phone: true, email: true } }
              }
            }
          }
        },
        orderItems: {
          include: {
            product: { select: { name: true, pricePkr: true, unitLabel: true } }
          }
        },
        riderAssignment: {
          include: {
            rider: {
              select: {
                fullName: true,
                vehicleType: true,
                plateNumber: true,
                zone: true,
                cnicMasked: true,
                profilePhotoPath: true
              }
            },
            deliveryRecord: true
          }
        },
        otpVerifications: {
          where: { stage: 'PICKUP' },
          select: {
            stage: true,
            attempts: true,
            maxAttempts: true,
            lockedUntil: true,
            expiresAt: true,
            verifiedAt: true
          }
        },
        deliveryOffers: {
          where: { status: 'PENDING' },
          include: { rider: { select: { fullName: true, zone: true } } }
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          take: 5
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, data: fulfilments });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/merchant-portal/fulfilments/:id/status - Accept, Reject, Preparing, Ready for Pickup
router.put('/fulfilments/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const fulfilmentId = String(req.params.id);
    const { status, rejectionReason } = req.body;

    const allowedStatuses = ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'CANCELLED'];
    if (!allowedStatuses.includes(status)) {
      throw new AppError(`Invalid status "${status}". Allowed: ${allowedStatuses.join(', ')}`, 400, 'INVALID_STATUS');
    }

    const fulfilment = await prisma.merchantFulfilmentOrder.findUnique({
      where: { id: fulfilmentId },
      include: {
        shop: true,
        order: { include: { customer: true } }
      }
    });

    if (!fulfilment || fulfilment.shopId !== shop.id) {
      throw new AppError('Fulfilment order does not belong to your shop.', 403, 'FORBIDDEN');
    }

    if (status === 'CANCELLED') {
      if (['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(fulfilment.status)) {
        throw new AppError(
          'Cannot cancel an order after parcel handover or delivery.',
          400,
          'CANNOT_CANCEL_AFTER_HANDOVER'
        );
      }
      if (fulfilment.status === 'CANCELLED') {
        throw new AppError('Fulfilment order is already cancelled.', 400, 'ALREADY_CANCELLED');
      }
    }

    const allowedTransitions: Record<string, string[]> = {
      PENDING: ['CONFIRMED', 'CANCELLED'],
      CONFIRMED: ['PREPARING', 'CANCELLED'],
      PREPARING: ['READY_FOR_PICKUP', 'CANCELLED'],
      READY_FOR_PICKUP: ['CANCELLED']
    };
    if (!allowedTransitions[fulfilment.status]?.includes(status)) {
      throw new AppError(
        `Cannot change fulfilment status from ${fulfilment.status} to ${status}.`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.merchantFulfilmentOrder.update({
        where: { id: fulfilmentId },
        data: {
          status,
          ...(rejectionReason ? { rejectionReason } : {})
        }
      });

      if (status === 'CANCELLED') {
        await InventoryService.restoreFulfilmentStock(
          tx,
          fulfilmentId,
          req.user!.userId,
          rejectionReason ? `Merchant cancelled: ${rejectionReason}` : 'Merchant cancelled order'
        );
      }

      // Audit history
      await tx.deliveryStatusHistory.create({
        data: {
          fulfilmentOrderId: fulfilmentId,
          status,
          actorType: 'MERCHANT',
          actorName: shop.shopName,
          notes: rejectionReason ? `Rejected by merchant: ${rejectionReason}` : `Status updated to ${status} by merchant.`
        }
      });

      // Synchronize parent CustomerOrder status across all its fulfilments
      const siblingFulfilments = await tx.merchantFulfilmentOrder.findMany({
        where: { orderId: fulfilment.orderId },
        select: { status: true }
      });

      const statuses = siblingFulfilments.map((s) => s.status);
      let nextOrderStatus: 'PENDING' | 'CONFIRMED' | 'PARTIALLY_FULFILLED' | 'FULFILLED' | 'DELIVERED' | 'CANCELLED' = 'PENDING';

      if (statuses.every((s) => s === 'DELIVERED')) {
        nextOrderStatus = 'DELIVERED';
      } else if (statuses.every((s) => s === 'CANCELLED')) {
        nextOrderStatus = 'CANCELLED';
      } else if (statuses.some((s) => s === 'DELIVERED')) {
        nextOrderStatus = 'PARTIALLY_FULFILLED';
      } else if (statuses.some((s) => ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(s))) {
        nextOrderStatus = 'CONFIRMED';
      }

      await tx.customerOrder.update({
        where: { id: fulfilment.orderId },
        data: { status: nextOrderStatus }
      });

      // Notify customer of merchant status update
      if (fulfilment.order?.customer?.userId) {
        await tx.notification.create({
          data: {
            userId: fulfilment.order.customer.userId,
            title: `Order ${fulfilment.order.orderNumber} Updated`,
            body: `${shop.shopName} updated your order status to ${status.replace(/_/g, ' ')}.`,
            type: 'ORDER_UPDATE',
            relatedEntityType: 'ORDER',
            relatedEntityId: fulfilment.orderId
          }
        });
      }

      return u;
    });

    // If marked READY_FOR_PICKUP, trigger automatic rider assignment engine
    if (status === 'READY_FOR_PICKUP') {
      await RiderAssignmentService.findAndOfferRider(fulfilmentId);
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/merchant-portal/products/:id/stock - Add, Reduce, or Set stock quantity
router.post('/products/:id/stock', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const productId = String(req.params.id);
    const { action = 'SET', quantity, lowStockThreshold, notes } = req.body;
    const normalized = String(action).toUpperCase();
    if (!['ADD', 'REDUCE', 'SET'].includes(normalized)) {
      throw new AppError('Invalid stock action. Allowed: ADD, REDUCE, SET.', 400, 'INVALID_STOCK_ACTION');
    }

    const result = await InventoryService.adjustMerchantStock({
      merchantId: req.user!.merchantId!,
      actorUserId: req.user!.userId,
      productId,
      action: normalized as 'ADD' | 'REDUCE' | 'SET',
      quantity: Number(quantity),
      lowStockThreshold: lowStockThreshold !== undefined ? Number(lowStockThreshold) : undefined,
      notes: notes ? String(notes) : undefined
    });

    res.json({
      success: true,
      message: 'Product inventory updated.',
      data: result
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/merchant-portal/products/:id/stock-history - view stock movement audit trail
router.get('/products/:id/stock-history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const productId = String(req.params.id);

    const existing = await prisma.product.findUnique({ where: { id: productId } });
    if (!existing || existing.isDeleted || existing.shopId !== shop.id) {
      throw new AppError('Forbidden.', 403, 'FORBIDDEN');
    }

    const history = await prisma.stockMovement.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      take: 50
    });

    res.json({
      success: true,
      data: {
        product: {
          id: existing.id,
          name: existing.name,
          sku: existing.sku,
          stockQty: existing.stockQty,
          lowStockThreshold: existing.lowStockThreshold,
          stockStatus: computeStockStatus(existing.stockQty, existing.lowStockThreshold)
        },
        history
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/merchant-portal/my-commissions
router.get('/my-commissions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const commissions = await prisma.merchantCommission.findMany({
      where: { merchantId: req.user!.merchantId! },
      include: {
        fulfilmentOrder: {
          select: {
            fulfilmentNumber: true,
            merchantSubtotalPkr: true,
            status: true
          }
        }
      }
    });

    res.json({ success: true, data: commissions });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/merchant-portal/my-reviews - merchant's customer reviews & store rating
router.get('/my-reviews', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await getMerchantShop(req.user!.merchantId!);
    const { ReviewService } = await import('../reviews/reviews.service.js');
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const result = await ReviewService.getShopReviews(shop.id, limit, page);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
