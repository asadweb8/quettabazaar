import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';

const router = Router();

// GET /api/v1/categories - list active categories
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const categories = await prisma.productCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' }
    });
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

export default router;
