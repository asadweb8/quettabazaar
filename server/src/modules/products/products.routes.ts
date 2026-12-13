import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { parsePagination, buildPaginationMeta } from '../../utils/pagination.js';
import { AppError } from '../../middleware/errorHandler.js';
import { computeStockStatus } from '../inventory/inventory.service.js';

const router = Router();

// GET /api/v1/products - browse products with search, category, shop, and sorting
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { search, category, shopId, minPrice, maxPrice, popular, specialOffer, trending, includeUnavailable } = req.query;
    const { skip, take, page, limit } = parsePagination(req.query as any);

    const where: any = {
      isDeleted: false,
      approvalStatus: 'APPROVED',
      shop: {
        merchant: {
          status: 'APPROVED',
          user: { isActive: true, isSuspended: false, isDeleted: false }
        }
      }
    };

    if (includeUnavailable !== 'true') {
      where.isActive = true;
      where.inStock = true;
    }

    if (search) {
      where.OR = [
        { name: { contains: String(search) } },
        { description: { contains: String(search) } }
      ];
    }

    if (category && category !== 'ALL') {
      where.category = { slug: String(category) };
    }

    if (shopId && shopId !== 'ALL') {
      where.shopId = String(shopId);
    }

    if (popular === 'true') where.isPopular = true;
    if (specialOffer === 'true') where.isSpecialOffer = true;
    if (trending === 'true') where.isTrending = true;

    if (minPrice || maxPrice) {
      where.pricePkr = {};
      if (minPrice) where.pricePkr.gte = parseFloat(String(minPrice));
      if (maxPrice) where.pricePkr.lte = parseFloat(String(maxPrice));
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take,
        include: {
          images: { orderBy: { sortOrder: 'asc' } },
          category: true,
          shop: { select: { id: true, shopName: true, zone: true, rating: true } }
        },
        orderBy: [{ isPopular: 'desc' }, { createdAt: 'desc' }]
      }),
      prisma.product.count({ where })
    ]);

    res.json({
      success: true,
      data: products.map((p) => ({
        ...p,
        stockStatus: computeStockStatus(p.stockQty, p.lowStockThreshold)
      })),
      meta: buildPaginationMeta(total, page, limit)
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/products/:id - product details
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const product = await prisma.product.findFirst({
      where: {
        id: String(req.params.id),
        isDeleted: false,
        isActive: true,
        approvalStatus: 'APPROVED',
        shop: { merchant: { status: 'APPROVED' } }
      },
      include: {
        images: { orderBy: { sortOrder: 'asc' } },
        category: true,
        shop: {
          select: {
            id: true,
            shopName: true,
            zone: true,
            address: true,
            rating: true,
            reviewCount: true
          }
        },
        reviews: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          include: { customer: { select: { fullName: true } } }
        }
      }
    });

    if (!product) {
      throw new AppError('Product not found', 404, 'NOT_FOUND');
    }

    res.json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
});

export default router;
