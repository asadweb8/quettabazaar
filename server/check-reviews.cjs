const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const count = await prisma.review.count();
  console.log('REVIEWS COUNT:', count);
}
main().catch(console.error).finally(() => prisma.$disconnect());
