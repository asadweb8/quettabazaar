import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../../services/riderVerificationService.js';

function hasDeliveredOrder(order: { status: string; fulfilmentOrders: { status: string }[] }) {
  return order.fulfilmentOrders.length > 0
    ? order.fulfilmentOrders.every((fulfilment) => fulfilment.status === 'DELIVERED')
    : order.status === 'DELIVERED';
}

export class ReviewService {
  /**
   * Submit independent or joint reviews for rider and merchant on a DELIVERED order
   */
  static async submitOrderReview(
    userId: string,
    customerId: string,
    data: {
      orderId: string;
      riderRating?: number;
      riderComment?: string;
      merchantRating?: number;
      merchantComment?: string;
    }
  ) {
    const { orderId, riderRating, riderComment, merchantRating, merchantComment } = data;

    if (!orderId) {
      throw new AppError('Order ID is required.', 400, 'INVALID_ORDER_ID');
    }

    if (riderRating === undefined && merchantRating === undefined) {
      throw new AppError('Please provide a rating (1-5 stars) for the rider, merchant, or both.', 400, 'NO_RATING_PROVIDED');
    }

    // Validate rating values
    if (riderRating !== undefined) {
      if (!Number.isInteger(riderRating) || riderRating < 1 || riderRating > 5) {
        throw new AppError('Rider rating must be an integer between 1 and 5.', 400, 'INVALID_RIDER_RATING');
      }
    }

    if (merchantRating !== undefined) {
      if (!Number.isInteger(merchantRating) || merchantRating < 1 || merchantRating > 5) {
        throw new AppError('Merchant rating must be an integer between 1 and 5.', 400, 'INVALID_MERCHANT_RATING');
      }
    }

    if (riderComment !== undefined && String(riderComment).length > 1000) {
      throw new AppError('Rider comments must not exceed 1000 characters.', 400, 'INVALID_RIDER_COMMENT');
    }
    if (merchantComment !== undefined && String(merchantComment).length > 1000) {
      throw new AppError('Merchant comments must not exceed 1000 characters.', 400, 'INVALID_MERCHANT_COMMENT');
    }

    // Fetch order with fulfilment, rider, shop, and merchant info (accept DB UUID or orderNumber)
    const order = await prisma.customerOrder.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }]
      },
      include: {
        customer: true,
        fulfilmentOrders: {
          include: {
            shop: {
              include: { merchant: true }
            },
            riderAssignment: {
              include: {
                rider: {
                  include: { user: true }
                }
              }
            }
          }
        }
      }
    });

    if (!order) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }

    // Security: Must be order owner
    if (order.customerId !== customerId) {
      throw new AppError('You can only review your own orders.', 403, 'UNAUTHORIZED_ORDER_REVIEW');
    }

    // Security: Order must be successfully DELIVERED
    if (!hasDeliveredOrder(order)) {
      throw new AppError('Only orders that have reached DELIVERED status can be reviewed.', 400, 'ORDER_NOT_DELIVERED');
    }

    const firstFulfilment = order.fulfilmentOrders[0];
    const shop = firstFulfilment?.shop;
    const rider = firstFulfilment?.riderAssignment?.rider;

    // Security: Do not allow riders or merchants to review themselves
    if (rider?.userId === userId) {
      throw new AppError('Riders are not permitted to review their own delivery runs.', 403, 'SELF_REVIEW_PROHIBITED');
    }
    if (shop?.merchant?.userId === userId) {
      throw new AppError('Merchants are not permitted to review their own store.', 403, 'SELF_REVIEW_PROHIBITED');
    }

    // Execute review creation and rating recalculation in a transaction
    return await prisma.$transaction(async (tx) => {
      const createdReviews: any[] = [];

      // 1. Rider Review
      if (riderRating !== undefined) {
        if (!rider) {
          throw new AppError('No courier or delivery rider was assigned to this order.', 400, 'NO_RIDER_ASSIGNED');
        }

        const existingRiderReview = await tx.review.findUnique({
          where: {
            orderId_targetType: {
              orderId: order.id,
              targetType: 'RIDER'
            }
          }
        });

        if (existingRiderReview) {
          throw new AppError('You have already submitted a review for the delivery rider of this order.', 409, 'DUPLICATE_RIDER_REVIEW');
        }

        const newRiderReview = await tx.review.create({
          data: {
            orderId: order.id,
            customerId: order.customerId,
            targetType: 'RIDER',
            riderId: rider.id,
            rating: riderRating,
            comment: riderComment?.trim() || null
          }
        });
        createdReviews.push(newRiderReview);

        // Recalculate rider average rating and review count
        const allRiderReviews = await tx.review.findMany({
          where: { riderId: rider.id, targetType: 'RIDER', isModerated: false },
          select: { rating: true }
        });
        const totalRiderReviews = allRiderReviews.length;
        const avgRiderRating = totalRiderReviews > 0
          ? Number((allRiderReviews.reduce((sum, r) => sum + r.rating, 0) / totalRiderReviews).toFixed(2))
          : 0;

        await tx.riderAccount.update({
          where: { id: rider.id },
          data: {
            rating: avgRiderRating,
            reviewCount: totalRiderReviews
          }
        });
      }

      // 2. Merchant Review
      if (merchantRating !== undefined) {
        if (!shop) {
          throw new AppError('No merchant shop was found for this order.', 400, 'NO_MERCHANT_FOUND');
        }

        const existingShopReview = await tx.review.findUnique({
          where: {
            orderId_targetType: {
              orderId: order.id,
              targetType: 'MERCHANT'
            }
          }
        });

        if (existingShopReview) {
          throw new AppError('You have already submitted a review for the merchant of this order.', 409, 'DUPLICATE_MERCHANT_REVIEW');
        }

        const newShopReview = await tx.review.create({
          data: {
            orderId: order.id,
            customerId: order.customerId,
            targetType: 'MERCHANT',
            shopId: shop.id,
            rating: merchantRating,
            comment: merchantComment?.trim() || null
          }
        });
        createdReviews.push(newShopReview);

        // Recalculate merchant shop average rating and review count
        const allShopReviews = await tx.review.findMany({
          where: { shopId: shop.id, targetType: 'MERCHANT', isModerated: false },
          select: { rating: true }
        });
        const totalShopReviews = allShopReviews.length;
        const avgShopRating = totalShopReviews > 0
          ? Number((allShopReviews.reduce((sum, r) => sum + r.rating, 0) / totalShopReviews).toFixed(2))
          : 0;

        await tx.merchantShop.update({
          where: { id: shop.id },
          data: {
            rating: avgShopRating,
            reviewCount: totalShopReviews
          }
        });
      }

      return {
        success: true,
        message: 'Review submitted successfully. Thank you for your feedback!',
        reviews: createdReviews
      };
    });
  }

  /**
   * Get review status for a specific order (to show review buttons or existing review)
   */
  static async getOrderReviewStatus(orderId: string, customerId: string) {
    const order = await prisma.customerOrder.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }]
      },
      include: {
        reviews: true,
        fulfilmentOrders: {
          include: {
            shop: { select: { id: true, shopName: true } },
            riderAssignment: {
              include: {
                rider: { select: { id: true, fullName: true, riderCode: true } }
              }
            }
          }
        }
      }
    });

    if (!order) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }

    if (order.customerId !== customerId) {
      throw new AppError('You can only view review status for your own orders.', 403, 'UNAUTHORIZED_ORDER_REVIEW');
    }

    const isDelivered = hasDeliveredOrder(order);

    const firstFulfilment = order.fulfilmentOrders[0];
    const shop = firstFulfilment?.shop || null;
    const rider = firstFulfilment?.riderAssignment?.rider || null;

    const riderReview = order.reviews.find((r) => r.targetType === 'RIDER') || null;
    const merchantReview = order.reviews.find((r) => r.targetType === 'MERCHANT') || null;

    const isOwner = order.customerId === customerId;

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      isDelivered,
      canReview: isDelivered && isOwner && (!riderReview || !merchantReview),
      riderReview,
      merchantReview,
      rider: rider ? { id: rider.id, fullName: rider.fullName, riderCode: rider.riderCode } : null,
      shop: shop ? { id: shop.id, shopName: shop.shopName } : null
    };
  }

  /**
   * Get reviews for a Merchant Shop
   */
  static async getShopReviews(shopId: string, limit = 20, page = 1) {
    const skip = (Math.max(1, page) - 1) * limit;

    const [reviews, total, shop] = await Promise.all([
      prisma.review.findMany({
        where: { shopId, targetType: 'MERCHANT', isModerated: false },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          customer: {
            select: {
              fullName: true,
              user: { select: { phone: true } }
            }
          },
          order: {
            select: { orderNumber: true }
          }
        }
      }),
      prisma.review.count({
        where: { shopId, targetType: 'MERCHANT', isModerated: false }
      }),
      prisma.merchantShop.findUnique({
        where: { id: shopId },
        select: { rating: true, reviewCount: true, shopName: true }
      })
    ]);

    return {
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        orderNumber: r.order.orderNumber,
        customerName: r.customer?.fullName || 'Verified Buyer'
      })),
      total,
      averageRating: shop ? Number(shop.rating) : 0,
      reviewCount: shop?.reviewCount || total
    };
  }

  /**
   * Get reviews for a Delivery Rider
   */
  static async getRiderReviews(riderId: string, limit = 20, page = 1) {
    const skip = (Math.max(1, page) - 1) * limit;

    const [reviews, total, rider] = await Promise.all([
      prisma.review.findMany({
        where: { riderId, targetType: 'RIDER', isModerated: false },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          customer: {
            select: {
              fullName: true,
              user: { select: { phone: true } }
            }
          },
          order: {
            select: { orderNumber: true }
          }
        }
      }),
      prisma.review.count({
        where: { riderId, targetType: 'RIDER', isModerated: false }
      }),
      prisma.riderAccount.findUnique({
        where: { id: riderId },
        select: { rating: true, reviewCount: true, fullName: true, riderCode: true }
      })
    ]);

    return {
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        orderNumber: r.order.orderNumber,
        customerName: r.customer?.fullName || 'Verified Buyer'
      })),
      total,
      averageRating: rider ? Number(rider.rating) : 0,
      reviewCount: rider?.reviewCount || total
    };
  }

  /**
   * Admin review list with filters, search, and moderation status
   */
  static async getAdminReviews(filters: {
    rating?: number;
    targetType?: 'MERCHANT' | 'RIDER';
    shopId?: string;
    riderId?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    isModerated?: boolean;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
    const skip = (page - 1) * limit;

    const where: any = {};

    if (filters.rating) {
      where.rating = Number(filters.rating);
    }

    if (filters.targetType) {
      where.targetType = filters.targetType;
    }

    if (filters.shopId) {
      where.shopId = filters.shopId;
    }

    if (filters.riderId) {
      where.riderId = filters.riderId;
    }

    if (filters.dateFrom || filters.dateTo) {
      where.createdAt = {};
      if (filters.dateFrom) {
        const from = new Date(filters.dateFrom);
        if (!isNaN(from.getTime())) where.createdAt.gte = from;
      }
      if (filters.dateTo) {
        const to = new Date(filters.dateTo);
        if (!isNaN(to.getTime())) {
          to.setUTCHours(23, 59, 59, 999);
          where.createdAt.lte = to;
        }
      }
    }

    if (filters.isModerated !== undefined) {
      where.isModerated = Boolean(filters.isModerated);
    }

    if (filters.search) {
      const q = String(filters.search).trim();
      where.OR = [
        { comment: { contains: q } },
        { order: { orderNumber: { contains: q } } },
        { shop: { shopName: { contains: q } } },
        { rider: { fullName: { contains: q } } },
        { rider: { riderCode: { contains: q } } },
        { customer: { fullName: { contains: q } } }
      ];
    }

    const [reviews, total, totalMerchantReviews, totalRiderReviews] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          customer: { select: { id: true, fullName: true, user: { select: { phone: true, email: true } } } },
          order: { select: { id: true, orderNumber: true, status: true, grandTotalPkr: true } },
          shop: { select: { id: true, shopName: true, rating: true, reviewCount: true } },
          rider: { select: { id: true, fullName: true, riderCode: true, rating: true, reviewCount: true } }
        }
      }),
      prisma.review.count({ where }),
      prisma.review.count({ where: { targetType: 'MERCHANT' } }),
      prisma.review.count({ where: { targetType: 'RIDER' } })
    ]);

    return {
      reviews,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      summary: {
        totalMerchantReviews,
        totalRiderReviews
      }
    };
  }

  /**
   * Admin moderate (hide/restore) an inappropriate review
   */
  static async moderateReview(
    adminUserId: string,
    reviewId: string,
    isModerated: boolean,
    reason?: string
  ) {
    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      include: { shop: true, rider: true }
    });

    if (!review) {
      throw new AppError('Review not found.', 404, 'REVIEW_NOT_FOUND');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.review.update({
        where: { id: reviewId },
        data: {
          isModerated,
          moderationReason: reason?.trim() || (isModerated ? 'Flagged as inappropriate by Administration' : null)
        }
      });

      // Recalculate average after moderation toggle
      if (review.targetType === 'RIDER' && review.riderId) {
        const activeReviews = await tx.review.findMany({
          where: { riderId: review.riderId, targetType: 'RIDER', isModerated: false },
          select: { rating: true }
        });
        const count = activeReviews.length;
        const avg = count > 0
          ? Number((activeReviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(2))
          : 0;
        await tx.riderAccount.update({
          where: { id: review.riderId },
          data: { rating: avg, reviewCount: count }
        });
      } else if (review.targetType === 'MERCHANT' && review.shopId) {
        const activeReviews = await tx.review.findMany({
          where: { shopId: review.shopId, targetType: 'MERCHANT', isModerated: false },
          select: { rating: true }
        });
        const count = activeReviews.length;
        const avg = count > 0
          ? Number((activeReviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(2))
          : 0;
        await tx.merchantShop.update({
          where: { id: review.shopId },
          data: { rating: avg, reviewCount: count }
        });
      }

      return u;
    });

    await recordAdminAudit({
      adminUserId,
      action: isModerated ? 'REVIEW_MODERATED_HIDDEN' : 'REVIEW_MODERATION_RESTORED',
      targetType: 'REVIEW',
      targetId: reviewId,
      details: `Rating=${review.rating}, Target=${review.targetType}, Reason=${reason || 'None'}`
    });

    return updated;
  }
}
