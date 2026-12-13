import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function sync() {
  await prisma.merchantAccount.updateMany({
    data: { status: 'APPROVED', verified: true }
  });
  await prisma.riderAccount.updateMany({
    data: { status: 'APPROVED', verificationStatus: 'VERIFIED' }
  });
  console.log('Seed accounts updated to APPROVED');
}

sync()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
