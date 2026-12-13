import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { parsePagination, buildPaginationMeta } from '../../utils/pagination.js';
import { AppError } from '../../middleware/errorHandler.js';

const router = Router();

// GET /api/v1/shops - list approved shops with optional filters
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { zone, category, search } = req.query;
    const { skip, take, page, limit } = parsePagination(req.query as any);

    const where: any = {
      merchant: { status: 'APPROVED' }
    };

    if (zone && zone !== 'ALL') where.zone = String(zone);
    if (category && category !== 'ALL') where.category = String(category);
    if (search) {
      where.OR = [
        { shopName: { contains: String(search) } },
        { description: { contains: String(search) } }
      ];
    }

    const [shops, total] = await Promise.all([
      prisma.merchantShop.findMany({
        where,
        skip,
        take,
        include: {
          merchant: {
            select: { ownerName: true, verified: true, joinedDate: true }
          }
        },
        orderBy: [{ featured: 'desc' }, { rating: 'desc' }]
      }),
      prisma.merchantShop.count({ where })
    ]);

    res.json({
      success: true,
      data: shops,
      meta: buildPaginationMeta(total, page, limit)
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/shops/:id - shop details
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shop = await prisma.merchantShop.findFirst({
      where: {
        id: String(req.params.id),
        merchant: { status: 'APPROVED' }
      },
      include: {
        merchant: {
          select: { ownerName: true, verified: true }
        },
        reviews: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          include: { customer: { select: { fullName: true } } }
        }
      }
    });

    if (!shop) {
      throw new AppError('Shop not found', 404, 'NOT_FOUND');
    }

    res.json({ success: true, data: shop });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/shops/:id/products - shop catalog
router.get('/:id/products', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { skip, take, page, limit } = parsePagination(req.query as any);
    const shopId = String(req.params.id);
    const where = {
      shopId,
      isDeleted: false,
      isActive: true,
      approvalStatus: 'APPROVED' as any,
      inStock: true,
      shop: { merchant: { status: 'APPROVED' as const } }
    };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take,
        include: { images: true, category: true },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.product.count({ where })
    ]);

    res.json({
      success: true,
      data: products,
      meta: buildPaginationMeta(total, page, limit)
    });
  } catch (err) {
    next(err);
  }
});

export default router;
