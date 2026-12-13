import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorize } from '../../middleware/rbac.js';
import { AppError } from '../../middleware/errorHandler.js';
import { ReviewService } from './reviews.service.js';

const router = Router();

async function getCustomerProfile(userId: string) {
  let profile = await prisma.customerProfile.findUnique({
    where: { userId }
  });
  if (!profile) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    profile = await prisma.customerProfile.create({
      data: {
        userId,
        fullName: user?.email ? user.email.split('@')[0] : 'Customer'
      }
    });
  }
  return profile;
}

/**
 * POST /api/v1/reviews
 * Buyer submits independent or joint reviews for rider and merchant on a delivered order.
 * Protected: Customer role only.
 */
router.post('/', authenticate, authorize('CUSTOMER'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await getCustomerProfile(req.user!.userId);

    const result = await ReviewService.submitOrderReview(
      req.user!.userId,
      customer.id,
      req.body
    );

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/reviews/order/:orderId
 * Check review eligibility and status for an order.
 */
router.get('/order/:orderId', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orderId = String(req.params.orderId);
    const customer = await getCustomerProfile(req.user!.userId);
    const status = await ReviewService.getOrderReviewStatus(orderId, customer.id);
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/reviews/shop/:shopId
 * Public reviews list for a merchant shop.
 */
router.get('/shop/:shopId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shopId = String(req.params.shopId);
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const result = await ReviewService.getShopReviews(shopId, limit, page);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/reviews/rider/:riderId
 * Public reviews list for a delivery rider.
 */
router.get('/rider/:riderId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const riderId = String(req.params.riderId);
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const result = await ReviewService.getRiderReviews(riderId, limit, page);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
