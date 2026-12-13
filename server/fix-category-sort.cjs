// Fix category sort order so "Food & Dining" appears first, "Books & Stationery" last
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const sortMap = {
  'food-dining': 1,
  'groceries': 2,
  'electronics': 3,
  'fashion': 4,
  'pharmacy-wellness': 5,
  'home-hardware': 6,
  'household-products': 7,
  'construction-supplies': 8,
  'shoes': 9,
  'gifts-flowers': 10,
  'other-permitted': 11,
  'books-stationery': 12
};

async function run() {
  for (const [slug, order] of Object.entries(sortMap)) {
    await prisma.productCategory.updateMany({
      where: { slug },
      data: { sortOrder: order }
    });
  }
  console.log('Sort orders updated.');

  const cats = await prisma.productCategory.findMany({ orderBy: { sortOrder: 'asc' } });
  console.log('Category order after fix:');
  cats.forEach(c => console.log(`  ${c.sortOrder}. ${c.name} (${c.slug})`));

  await prisma.$disconnect();
}

run().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
