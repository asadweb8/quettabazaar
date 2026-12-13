import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { parsePagination, buildPaginationMeta } from '../../utils/pagination.js';
import { resolvePrivateDocument } from '../../utils/secureStorage.js';
import { InventoryService } from '../inventory/inventory.service.js';

const router = Router();

const orderTrackingInclude = {
  fulfilmentOrders: {
    include: {
      shop: { select: { id: true, shopName: true, zone: true, address: true } },
      orderItems: {
        include: {
          product: {
            select: {
              images: {
                select: { url: true, sortOrder: true },
                orderBy: { sortOrder: 'asc' as const }
              }
            }
          }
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
              rating: true,
              reviewCount: true,
              riderCode: true,
              user: { select: { phone: true } }
            }
          }
        }
      },
      statusHistory: { orderBy: { createdAt: 'asc' as const } }
    }
  },
  deliveryAddress: true,
  payment: true
};

// Helper to get or auto-create customerProfile (supports single-account multi-role users)
async function getCustomerProfile(userId: string) {
  let profile = await prisma.customerProfile.findUnique({
    where: { userId },
    include: { addresses: true, user: true }
  });
  if (!profile) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User account not found', 404, 'NOT_FOUND');
    profile = await prisma.customerProfile.create({
      data: {
        userId: user.id,
        fullName: user.email.split('@')[0],
        defaultZone: 'Satellite Town'
      },
      include: { addresses: true, user: true }
    });
  }
  return profile;
}

// POST /api/v1/orders - Place multi-merchant order
router.post('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await getCustomerProfile(req.user!.userId);
    const {
      deliveryAddressId,
      deliveryAddress,
      deliveryZone,
      customerName,
      customerPhone,
      items,
      paymentMethod = 'COD',
      orderNotes,
      couponCode
    } = req.body;

    const allowedPaymentMethods = ['COD', 'WALLET', 'CARD', 'BANK_TRANSFER'];
    if (!allowedPaymentMethods.includes(paymentMethod)) {
      throw new AppError('Unsupported payment method.', 400, 'INVALID_PAYMENT_METHOD');
    }

    // Resolve or create delivery address
    let address = deliveryAddressId
      ? customer.addresses.find((a) => a.id === deliveryAddressId)
      : undefined;

    if (deliveryAddressId && !address) {
      throw new AppError('Delivery address was not found for this customer.', 400, 'INVALID_DELIVERY_ADDRESS');
    }

    // Checkout form values are the customer's current delivery choice. Do not silently
    // replace them with the first previously saved address.
    if (!address && deliveryAddress) {
      address = await prisma.customerAddress.create({
        data: {
          customerId: customer.id,
          label: 'Delivery Address',
          recipientName: customerName || customer.fullName,
          phone: customerPhone || customer.user?.phone || '03001234567',
          zone: deliveryZone || customer.defaultZone || 'Jinnah Road',
          streetAddress: deliveryAddress || 'Quetta, Balochistan',
          isDefault: true
        }
      });
    }

    if (!address && customer.addresses.length > 0) {
      address = customer.addresses.find((savedAddress) => savedAddress.isDefault) || customer.addresses[0];
    }

    if (!address) {
      throw new AppError('Delivery address is required', 400, 'BAD_REQUEST');
    }

    // 1. Resolve order items authoritatively from DB
    type CartLine = {
      productId: string;
      quantity: number;
      product: NonNullable<Awaited<ReturnType<typeof prisma.product.findUnique<{
        where: { id: string };
        include: { shop: { include: { merchant: true } } };
      }>>>>;
    };

    let cartItems: CartLine[] = [];

    if (items && Array.isArray(items) && items.length > 0) {
      // Aggregate quantities by productId and validate each product exists in DB
      const qtyByProduct = new Map<string, number>();
      for (const it of items) {
        if (!it.productId || !Number.isInteger(Number(it.quantity)) || Number(it.quantity) <= 0) {
          throw new AppError('Each order item must have a valid productId and positive quantity.', 400, 'INVALID_ORDER_ITEM');
        }
        qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) || 0) + Number(it.quantity));
      }

      const productIds = Array.from(qtyByProduct.keys());
      const dbProducts = await prisma.product.findMany({
        where: { id: { in: productIds } },
        include: { shop: { include: { merchant: true } } }
      });

      const dbProductMap = new Map(dbProducts.map((p) => [p.id, p]));
      for (const pid of productIds) {
        const prod = dbProductMap.get(pid);
        if (!prod) {
          throw new AppError(
            `Product (${pid}) was not found in the catalog. Please refresh your cart and try again.`,
            400,
            'PRODUCT_NOT_FOUND'
          );
        }
        cartItems.push({
          productId: pid,
          quantity: qtyByProduct.get(pid)!,
          product: prod
        });
      }
    } else {
      const savedCart = await prisma.shoppingCart.findMany({
        where: { customerId: customer.id },
        include: {
          product: {
            include: {
              shop: { include: { merchant: true } }
            }
          }
        }
      });
      cartItems = savedCart.map((c) => ({
        productId: c.productId,
        quantity: c.quantity,
        product: c.product
      }));
    }

    if (cartItems.length === 0) {
      throw new AppError('Your cart is empty', 400, 'EMPTY_CART');
    }

    // Validate stock and product availability
    for (const item of cartItems) {
      if (item.quantity > item.product.stockQty) {
        throw new AppError(
          `Sorry! Only ${item.product.stockQty} units are currently available.`,
          400,
          'INSUFFICIENT_STOCK'
        );
      }
      if (item.product.isDeleted || !item.product.inStock || !item.product.isActive || item.product.approvalStatus !== 'APPROVED') {
        throw new AppError(
          `Product "${item.product.name}" is currently not available for purchase.`,
          400,
          'PRODUCT_UNAVAILABLE'
        );
      }
    }

    // 2. Group items by Merchant Shop
    const shopGroups = new Map<string, typeof cartItems>();
    for (const item of cartItems) {
      const shopId = item.product.shopId;
      if (!shopGroups.has(shopId)) {
        shopGroups.set(shopId, []);
      }
      shopGroups.get(shopId)!.push(item);
    }

    // 3. Calculate financials
    let productSubtotal = 0;
    const baseDeliveryFeePerShop = 180; // PKR per merchant pickup
    const serviceFee = 50; // QuettaBazaar platform service fee
    let totalDeliveryFee = shopGroups.size * baseDeliveryFeePerShop;

    for (const item of cartItems) {
      productSubtotal += Number(item.product.pricePkr) * item.quantity;
    }

    let discountPkr = 0;
    let validCoupon: any = null;

    if (couponCode) {
      validCoupon = await prisma.coupon.findUnique({
        where: { code: couponCode, isActive: true }
      });
      if (validCoupon && productSubtotal >= Number(validCoupon.minOrderPkr)) {
        if (validCoupon.discountType === 'PERCENT') {
          discountPkr = (productSubtotal * Number(validCoupon.discountValue)) / 100;
          if (validCoupon.maxDiscountPkr) {
            discountPkr = Math.min(discountPkr, Number(validCoupon.maxDiscountPkr));
          }
        } else {
          discountPkr = Number(validCoupon.discountValue);
        }
      }
    }

    const grandTotal = Math.max(0, productSubtotal + totalDeliveryFee + serviceFee - discountPkr);
    const orderNumber = `QB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    // 4. Run Transaction: Master Order -> Fulfilments -> Items -> Commissions -> Ledger
    const order = await prisma.$transaction(async (tx) => {
      // Create master customer order
      const newOrder = await tx.customerOrder.create({
        data: {
          orderNumber,
          customerId: customer.id,
          deliveryAddressId: address.id,
          deliveryZone: address.zone,
          deliveryAddressText: `${address.label}: ${address.streetAddress}, ${address.zone} (Recipient: ${address.recipientName}, ${address.phone})`,
          orderNotes,
          paymentMethod: paymentMethod as any,
          productSubtotalPkr: productSubtotal,
          totalDeliveryFeePkr: totalDeliveryFee,
          serviceFeePkr: serviceFee,
          discountPkr: discountPkr,
          grandTotalPkr: grandTotal,
          couponId: validCoupon?.id,
          status: 'PENDING'
        }
      });

      let totalCommissionsPkr = 0;
      let shopIdx = 0;

      // Create per-merchant fulfilment orders
      for (const [shopId, items] of shopGroups.entries()) {
        shopIdx += 1;
        const merchantSubtotal = items.reduce(
          (sum, i) => sum + Number(i.product.pricePkr) * i.quantity,
          0
        );

        const shop = items[0].product.shop;
        const commissionRate = Number(shop.merchant.commissionRate || 12);
        const commissionAmount = (merchantSubtotal * commissionRate) / 100;
        const merchantPayout = merchantSubtotal - commissionAmount;
        totalCommissionsPkr += commissionAmount;

        const cleanPrefix = shop.shopName.replace(/[^A-Za-z0-9]/g, '').substring(0, 3).toUpperCase() || 'SHP';
        const fulfilmentNumber = `${orderNumber}-${shopIdx}-${cleanPrefix}`.substring(0, 25);

        const fulfilmentOrder = await tx.merchantFulfilmentOrder.create({
          data: {
            fulfilmentNumber,
            orderId: newOrder.id,
            shopId: shop.id,
            merchantSubtotalPkr: merchantSubtotal,
            deliveryFeePkr: baseDeliveryFeePerShop,
            status: 'PENDING'
          }
        });

        // Create line items and decrement product inventory atomically
        for (const item of items) {
          await tx.orderItem.create({
            data: {
              orderId: newOrder.id,
              fulfilmentOrderId: fulfilmentOrder.id,
              productId: item.productId,
              productName: item.product.name,
              unitPricePkr: item.product.pricePkr,
              quantity: item.quantity,
              lineSubtotalPkr: Number(item.product.pricePkr) * item.quantity
            }
          });

          // Atomic conditional stock decrement to prevent concurrent overselling
          const stockUpdate = await tx.product.updateMany({
            where: {
              id: item.productId,
              stockQty: { gte: item.quantity },
              inStock: true,
              isActive: true,
              approvalStatus: 'APPROVED'
            },
            data: { stockQty: { decrement: item.quantity } }
          });
          if (stockUpdate.count !== 1) {
            const latest = await tx.product.findUnique({
              where: { id: item.productId },
              select: { stockQty: true }
            });
            throw new AppError(
              `Sorry! Only ${latest?.stockQty ?? 0} units are currently available.`,
              409,
              'INSUFFICIENT_STOCK'
            );
          }

          const updatedProduct = await tx.product.findUnique({
            where: { id: item.productId },
            select: { stockQty: true, shopId: true }
          });
          const remainingStock = updatedProduct?.stockQty ?? 0;
          if (remainingStock <= 0) {
            await tx.product.update({ where: { id: item.productId }, data: { inStock: false } });
          }

          await InventoryService.recordMovement(tx, {
            productId: item.productId,
            shopId: updatedProduct?.shopId || shop.id,
            delta: -item.quantity,
            previousQty: remainingStock + item.quantity,
            newQty: remainingStock,
            reason: 'ORDER_DEDUCTION',
            referenceType: 'ORDER',
            referenceId: newOrder.id,
            actorUserId: req.user!.userId,
            notes: `Order ${orderNumber} (${item.quantity} unit(s))`
          });
        }

        // Create initial fulfilment audit history entry
        await tx.deliveryStatusHistory.create({
          data: {
            fulfilmentOrderId: fulfilmentOrder.id,
            status: 'PENDING',
            actorType: 'CUSTOMER',
            actorName: customer.fullName,
            notes: 'Order placed by customer via Customer Storefront.'
          }
        });

        // Create merchant commission ledger entry
        await tx.merchantCommission.create({
          data: {
            fulfilmentOrderId: fulfilmentOrder.id,
            merchantId: shop.merchantId,
            orderSubtotalPkr: merchantSubtotal,
            commissionRate: commissionRate,
            commissionAmountPkr: commissionAmount,
            merchantPayoutPkr: merchantPayout,
            status: 'PENDING'
          }
        });

        // Notify merchant of new incoming order
        if (shop.merchant?.userId) {
          await tx.notification.create({
            data: {
              userId: shop.merchant.userId,
              title: `New Order ${fulfilmentNumber}`,
              body: `You received a new order (${items.length} item(s), PKR ${merchantSubtotal.toLocaleString()}) for ${shop.shopName}.`,
              type: 'ORDER_UPDATE',
              relatedEntityType: 'FULFILMENT',
              relatedEntityId: fulfilmentOrder.id
            }
          });
        }
      }

      // Create payment record
      await tx.payment.create({
        data: {
          orderId: newOrder.id,
          method: paymentMethod as any,
          amountPkr: grandTotal,
          status: paymentMethod === 'COD' ? 'PENDING' : 'COLLECTED'
        }
      });

      // Record Platform Revenue
      await tx.platformRevenue.create({
        data: {
          orderId: newOrder.id,
          serviceFeePkr: serviceFee,
          totalCommissionPkr: totalCommissionsPkr,
          deliveryPlatformCutPkr: 0,
          totalRevenuePkr: serviceFee + totalCommissionsPkr
        }
      });

      // Clear Shopping Cart
      await tx.shoppingCart.deleteMany({
        where: { customerId: customer.id }
      });

      // Log notification for Admin / System
      await tx.notification.create({
        data: {
          userId: customer.userId,
          title: `Order ${orderNumber} Placed`,
          body: `Your order for PKR ${grandTotal.toLocaleString()} has been placed and sent to merchants.`,
          type: 'ORDER_UPDATE',
          relatedEntityType: 'ORDER',
          relatedEntityId: newOrder.id
        }
      });

      const fullOrder = await tx.customerOrder.findUnique({
        where: { id: newOrder.id },
        include: {
          ...orderTrackingInclude,
          customer: {
            select: {
              fullName: true,
              user: { select: { phone: true } }
            }
          },
        }
      });

      return fullOrder || newOrder;
    });

    res.status(201).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders - list current user's orders
router.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await getCustomerProfile(req.user!.userId);
    const { skip, take, page, limit } = parsePagination(req.query as any);

    const [orders, total] = await Promise.all([
      prisma.customerOrder.findMany({
        where: { customerId: customer.id },
        skip,
        take,
        include: {
          ...orderTrackingInclude,
          customer: {
            select: {
              fullName: true,
              user: { select: { phone: true } }
            }
          },
          payment: true
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.customerOrder.count({ where: { customerId: customer.id } })
    ]);

    res.json({
      success: true,
      data: orders,
      meta: buildPaginationMeta(total, page, limit)
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders/reference/:reference - customer-owned order lookup by ID or public reference
router.get('/reference/:reference', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await getCustomerProfile(req.user!.userId);
    const reference = String(req.params.reference).trim();
    const order = await prisma.customerOrder.findFirst({
      where: {
        customerId: customer.id,
        OR: [{ id: reference }, { orderNumber: reference }]
      },
      include: {
        ...orderTrackingInclude,
        customer: {
          select: {
            fullName: true,
            user: { select: { phone: true } }
          }
        }
      }
    });

    if (!order) {
      throw new AppError('Order not found for your customer account.', 404, 'NOT_FOUND');
    }

    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders/:id/rider-photo/:fulfilmentOrderId - stream assigned rider photo to order owner
router.get('/:id/rider-photo/:fulfilmentOrderId', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await getCustomerProfile(req.user!.userId);
    const order = await prisma.customerOrder.findFirst({
      where: {
        id: String(req.params.id),
        customerId: customer.id,
        fulfilmentOrders: { some: { id: String(req.params.fulfilmentOrderId) } }
      },
      select: {
        fulfilmentOrders: {
          where: { id: String(req.params.fulfilmentOrderId) },
          select: {
            riderAssignment: {
              select: {
                rider: { select: { profilePhotoPath: true } }
              }
            }
          }
        }
      }
    });
    const photoPath = order?.fulfilmentOrders[0]?.riderAssignment?.rider.profilePhotoPath;
    if (!photoPath) {
      throw new AppError('Assigned rider photograph is not available.', 404, 'PHOTO_NOT_FOUND');
    }

    const { fullPath, mimeType } = resolvePrivateDocument(photoPath);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders/:id - single order details & tracking
router.get('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await getCustomerProfile(req.user!.userId);
    const order = await prisma.customerOrder.findFirst({
      where: {
        id: String(req.params.id),
        customerId: customer.id
      },
      include: orderTrackingInclude
    });

    if (!order) {
      throw new AppError('Order not found', 404, 'NOT_FOUND');
    }

    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/orders/:id/cancel - customer cancels an eligible pre-handover order & restores stock
router.post('/:id/cancel', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await getCustomerProfile(req.user!.userId);
    const orderId = String(req.params.id);
    const reason = req.body?.reason ? String(req.body.reason).trim() : 'Cancelled by customer';

    const order = await prisma.customerOrder.findFirst({
      where: { id: orderId, customerId: customer.id },
      include: { fulfilmentOrders: true }
    });

    if (!order) {
      throw new AppError('Order not found.', 404, 'NOT_FOUND');
    }

    if (order.status === 'CANCELLED') {
      throw new AppError('Order is already cancelled.', 400, 'ALREADY_CANCELLED');
    }

    const nonCancellable = order.fulfilmentOrders.some((f) =>
      ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(f.status)
    );
    if (nonCancellable) {
      throw new AppError(
        'Order cannot be cancelled after it has been handed over to the rider or delivered.',
        400,
        'CANNOT_CANCEL_AFTER_HANDOVER'
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      let restoredUnits = 0;

      for (const f of order.fulfilmentOrders) {
        if (f.status === 'CANCELLED') continue;

        await tx.merchantFulfilmentOrder.update({
          where: { id: f.id },
          data: { status: 'CANCELLED', rejectionReason: reason }
        });

        await tx.deliveryStatusHistory.create({
          data: {
            fulfilmentOrderId: f.id,
            status: 'CANCELLED',
            actorType: 'CUSTOMER',
            actorName: customer.fullName,
            notes: reason
          }
        });

        const restoreRes = await InventoryService.restoreFulfilmentStock(
          tx,
          f.id,
          req.user!.userId,
          `Customer cancelled order ${order.orderNumber}: ${reason}`
        );
        if (restoreRes.restored) restoredUnits += restoreRes.items;
      }

      const updatedOrder = await tx.customerOrder.update({
        where: { id: order.id },
        data: { status: 'CANCELLED' }
      });

      return { order: updatedOrder, restoredFulfilments: restoredUnits };
    });

    res.json({
      success: true,
      message: 'Order cancelled and eligible inventory restored.',
      data: result
    });
  } catch (err) {
    next(err);
  }
});

export default router;
