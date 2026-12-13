const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspect() {
  console.log('=== CATEGORIES ===');
  const categories = await prisma.productCategory.findMany();
  console.log(JSON.stringify(categories, null, 2));

  console.log('=== PRODUCTS MATCHING "special" OR "food" OR ALL RECENT ===');
  const products = await prisma.product.findMany({
    take: 15,
    orderBy: { createdAt: 'desc' },
    include: {
      shop: { include: { merchant: true } },
      category: true
    }
  });
  console.log(JSON.stringify(products.map(p => ({
    id: p.id,
    name: p.name,
    pricePkr: p.pricePkr,
    stockQty: p.stockQty,
    inStock: p.inStock,
    isActive: p.isActive,
    approvalStatus: p.approvalStatus,
    categoryId: p.categoryId,
    categoryName: p.category?.name,
    shopId: p.shopId,
    shopName: p.shop?.shopName,
    merchantStatus: p.shop?.merchant?.status,
    merchantVerified: p.shop?.merchant?.verified
  })), null, 2));

  console.log('=== SHOPS ===');
  const shops = await prisma.merchantShop.findMany({
    include: { merchant: true }
  });
  console.log(JSON.stringify(shops.map(s => ({
    id: s.id,
    shopName: s.shopName,
    category: s.category,
    zone: s.zone,
    merchantId: s.merchantId,
    merchantStatus: s.merchant?.status,
    merchantVerified: s.merchant?.verified
  })), null, 2));
}

inspect()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
