const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function fix() {
  console.log('=== FINDING CATEGORIES ===');
  const foodCat = await prisma.productCategory.findUnique({
    where: { slug: 'food-dining' }
  });
  console.log('Food & Dining Category:', foodCat);

  if (!foodCat) {
    throw new Error('food-dining category not found');
  }

  // Find products belonging to food shops that were miscategorized as books-stationery
  const miscategorized = await prisma.product.findMany({
    where: {
      OR: [
        { name: 'specials food' },
        { shop: { category: 'Food & Dining' } }
      ]
    },
    include: { shop: true, category: true }
  });

  console.log(`Found ${miscategorized.length} products to check:`);
  for (const p of miscategorized) {
    console.log(`- Product "${p.name}" (ID: ${p.id}) in shop "${p.shop.shopName}" currently has category "${p.category.name}"`);
    if (p.category.slug !== 'food-dining') {
      await prisma.product.update({
        where: { id: p.id },
        data: { categoryId: foodCat.id }
      });
      console.log(`  -> Updated category to "Food & Dining" (${foodCat.id})`);
    }
  }

  console.log('\nVerification of updated products:');
  const verified = await prisma.product.findMany({
    where: {
      id: { in: miscategorized.map(p => p.id) }
    },
    include: { shop: true, category: true }
  });
  for (const p of verified) {
    console.log(`✓ Product "${p.name}": Category is now "${p.category.name}" (${p.category.slug}) in Shop "${p.shop.shopName}"`);
  }
}

fix()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
