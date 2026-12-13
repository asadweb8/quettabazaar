const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspect() {
  const [orders, fulfilments, items, shops, customers] = await Promise.all([
    prisma.customerOrder.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        fulfilmentOrders: { include: { shop: true, orderItems: true } },
        customer: { include: { user: true } }
      }
    }),
    prisma.merchantFulfilmentOrder.count(),
    prisma.orderItem.count(),
    prisma.merchantShop.findMany({ select: { id: true, shopName: true, merchantId: true } }),
    prisma.customerProfile.count()
  ]);

  console.log('Total CustomerOrders:', orders.length, 'Total Fulfilments:', fulfilments, 'Total OrderItems:', items, 'Total CustomerProfiles:', customers);
  console.log('Recent orders:', JSON.stringify(orders.map(o => ({
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    customerEmail: o.customer?.user?.email,
    createdAt: o.createdAt,
    fulfilments: o.fulfilmentOrders.map(f => ({
      id: f.id,
      fulfilmentNumber: f.fulfilmentNumber,
      shopId: f.shopId,
      shopName: f.shop?.shopName,
      status: f.status,
      items: f.orderItems.map(i => ({ name: i.productName, qty: i.quantity, total: i.lineSubtotalPkr }))
    }))
  })), null, 2));

  await prisma.$disconnect();
}

inspect().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
