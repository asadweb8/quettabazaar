import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export function computeStockStatus(stockQty: number, lowStockThreshold: number): StockStatus {
  if (stockQty <= 0) return 'OUT_OF_STOCK';
  if (stockQty <= lowStockThreshold) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export class InventoryService {
  /**
   * Record an immutable stock movement ledger entry inside an active transaction.
   */
  static async recordMovement(
    tx: Prisma.TransactionClient,
    params: {
      productId: string;
      shopId: string;
      delta: number;
      previousQty: number;
      newQty: number;
      reason: string;
      referenceType?: string;
      referenceId?: string;
      actorUserId?: string;
      notes?: string;
    }
  ) {
    return tx.stockMovement.create({
      data: {
        productId: params.productId,
        shopId: params.shopId,
        delta: params.delta,
        previousQty: params.previousQty,
        newQty: params.newQty,
        reason: params.reason,
        referenceType: params.referenceType || null,
        referenceId: params.referenceId || null,
        actorUserId: params.actorUserId || null,
        notes: params.notes || null,
      },
    });
  }

  /**
   * Merchant stock adjustment (ADD, REDUCE, or SET) with atomic validation and movement logging.
   */
  static async adjustMerchantStock(params: {
    merchantId: string;
    actorUserId: string;
    productId: string;
    action: 'ADD' | 'REDUCE' | 'SET';
    quantity: number;
    lowStockThreshold?: number;
    notes?: string;
  }) {
    const qty = Number(params.quantity);
    if (!Number.isInteger(qty) || qty < 0 || (params.action !== 'SET' && qty <= 0)) {
      throw new AppError(
        params.action === 'SET'
          ? 'Stock quantity must be a non-negative integer.'
          : 'Adjustment quantity must be a positive integer.',
        400,
        'INVALID_STOCK_QUANTITY'
      );
    }

    if (params.lowStockThreshold !== undefined) {
      const threshold = Number(params.lowStockThreshold);
      if (!Number.isInteger(threshold) || threshold < 0) {
        throw new AppError('Low-stock threshold must be a non-negative integer.', 400, 'INVALID_THRESHOLD');
      }
    }

    return prisma.$transaction(async (tx) => {
      const shop = await tx.merchantShop.findUnique({
        where: { merchantId: params.merchantId },
        include: { merchant: { include: { user: true } } },
      });
      if (!shop) {
        throw new AppError('Merchant shop not found.', 404, 'SHOP_NOT_FOUND');
      }
      if (shop.merchant.status === 'SUSPENDED' || shop.merchant.user.isSuspended || shop.merchant.user.isDeleted) {
        throw new AppError('Your merchant account is blocked or deleted.', 403, 'ACCOUNT_BLOCKED');
      }

      const product = await tx.product.findUnique({ where: { id: params.productId } });
      if (!product || product.isDeleted || product.shopId !== shop.id) {
        throw new AppError('Product not found or does not belong to your shop.', 404, 'PRODUCT_NOT_FOUND');
      }

      const previousQty = product.stockQty;
      let newQty = previousQty;
      let reason = 'MERCHANT_SET';

      if (params.action === 'ADD') {
        newQty = previousQty + qty;
        reason = 'MERCHANT_ADD';
      } else if (params.action === 'REDUCE') {
        if (qty > previousQty) {
          throw new AppError(
            `Cannot reduce stock by ${qty}. Only ${previousQty} units currently in stock.`,
            400,
            'INSUFFICIENT_STOCK'
          );
        }
        newQty = previousQty - qty;
        reason = 'MERCHANT_REDUCE';
      } else {
        newQty = qty;
        reason = 'MERCHANT_SET';
      }

      const nextThreshold =
        params.lowStockThreshold !== undefined ? Number(params.lowStockThreshold) : product.lowStockThreshold;

      const updated = await tx.product.update({
        where: { id: product.id },
        data: {
          stockQty: newQty,
          inStock: newQty > 0,
          lowStockThreshold: nextThreshold,
        },
      });

      const movement = await InventoryService.recordMovement(tx, {
        productId: product.id,
        shopId: shop.id,
        delta: newQty - previousQty,
        previousQty,
        newQty,
        reason,
        referenceType: 'MANUAL',
        referenceId: product.id,
        actorUserId: params.actorUserId,
        notes: params.notes || `Merchant ${params.action.toLowerCase()} stock`,
      });

      return {
        product: {
          ...updated,
          stockStatus: computeStockStatus(updated.stockQty, updated.lowStockThreshold),
        },
        movement,
      };
    });
  }

  /**
   * Atomically restore stock for an eligible cancelled fulfilment order.
   * Uses conditional update on stockRestoredAt = null to guarantee idempotency.
   * Never restores stock if order was already PICKED_UP, OUT_FOR_DELIVERY, or DELIVERED.
   */
  static async restoreFulfilmentStock(
    tx: Prisma.TransactionClient,
    fulfilmentOrderId: string,
    actorUserId: string,
    notes = 'Order cancelled — stock restored'
  ) {
    // Only restore if not already restored and status was pre-handover
    const claim = await tx.merchantFulfilmentOrder.updateMany({
      where: {
        id: fulfilmentOrderId,
        stockRestoredAt: null,
        status: { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'CANCELLED'] },
      },
      data: { stockRestoredAt: new Date() },
    });

    if (claim.count === 0) {
      return { restored: false, items: 0 };
    }

    const items = await tx.orderItem.findMany({
      where: { fulfilmentOrderId },
      include: { product: { select: { id: true, shopId: true, stockQty: true } } },
    });

    for (const item of items) {
      const currentProduct = await tx.product.findUnique({
        where: { id: item.productId },
        select: { id: true, shopId: true, stockQty: true },
      });
      if (!currentProduct) continue;

      const previousQty = currentProduct.stockQty;
      const newQty = previousQty + item.quantity;

      await tx.product.update({
        where: { id: item.productId },
        data: {
          stockQty: { increment: item.quantity },
          inStock: true,
        },
      });

      await InventoryService.recordMovement(tx, {
        productId: item.productId,
        shopId: currentProduct.shopId,
        delta: item.quantity,
        previousQty,
        newQty,
        reason: 'ORDER_CANCELLED_RESTORE',
        referenceType: 'FULFILMENT',
        referenceId: fulfilmentOrderId,
        actorUserId,
        notes,
      });
    }

    return { restored: true, items: items.length };
  }
}
