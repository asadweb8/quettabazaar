import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding QuettaBazaar database with real domain data...');

  const seedPassword = process.env.QB_SEED_PASSWORD;
  if (!seedPassword) {
    throw new Error('QB_SEED_PASSWORD must be set before seeding accounts.');
  }
  const passwordHash = await bcrypt.hash(seedPassword, 10);

  // 1. Categories
  const categoriesData = [
    { slug: 'food-dining', name: 'Food & Dining', description: 'Local platters, meals & dining', iconKey: 'food' },
    { slug: 'groceries', name: 'Groceries', description: 'Pantry staples, rice & essentials', iconKey: 'groceries' },
    { slug: 'electronics', name: 'Electronics', description: 'Audio, chargers & smart gear', iconKey: 'electronics' },
    { slug: 'fashion', name: 'Fashion', description: 'Shawls, apparel & seasonal wear', iconKey: 'fashion' },
    { slug: 'shoes', name: 'Shoes', description: 'Everyday sneakers & footwear', iconKey: 'shoes' },
    { slug: 'pharmacy-wellness', name: 'Pharmacy & Wellness', description: 'First-aid, vitamins & care', iconKey: 'pharmacy' },
    { slug: 'home-hardware', name: 'Home & Hardware', description: 'Tools, fixtures & home repair', iconKey: 'hardware' },
    { slug: 'construction-supplies', name: 'Construction Supplies', description: 'Fittings, sealants & site items', iconKey: 'construction' },
    { slug: 'books-stationery', name: 'Books & Stationery', description: 'Study guides, notebooks & pens', iconKey: 'books' },
    { slug: 'gifts-flowers', name: 'Gifts & Flowers', description: 'Bouquets, gift boxes & cards', iconKey: 'gifts' },
    { slug: 'household-products', name: 'Household Products', description: 'Cleaning, kitchen & home utility', iconKey: 'household' },
    { slug: 'other-permitted', name: 'Other Permitted Products', description: 'Dry fruits, travel & local finds', iconKey: 'other' }
  ];

  const categories: Record<string, any> = {};
  for (const cat of categoriesData) {
    categories[cat.slug] = await prisma.productCategory.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat
    });
  }

  // 2. Admin User
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@bazaarquetta.pk' },
    update: {},
    create: {
      email: 'admin@bazaarquetta.pk',
      phone: '+92 81 2824400',
      passwordHash,
      role: 'SUPER_ADMIN',
      adminAccount: {
        create: {
          fullName: 'Zarak Khan Kakar',
          department: 'Executive Operations',
          isSuperAdmin: true
        }
      }
    }
  });

  // 3. Customer (Amina Tareen)
  const customerUser = await prisma.user.upsert({
    where: { email: 'amina.tareen@example.pk' },
    update: {},
    create: {
      email: 'amina.tareen@example.pk',
      phone: '+92 300 8314401',
      passwordHash,
      role: 'CUSTOMER',
      customerProfile: {
        create: {
          fullName: 'Amina Tareen',
          defaultZone: 'Satellite Town',
          walletBalancePkr: 450,
          addresses: {
            create: [
              {
                label: 'Home — Satellite Town',
                recipientName: 'Amina Tareen',
                phone: '+92 300 8314401',
                zone: 'Satellite Town',
                streetAddress: 'House 24, Block 4, Satellite Town, Quetta',
                isDefault: true
              },
              {
                label: 'Office — Zarghoon Road',
                recipientName: 'Amina Tareen',
                phone: '+92 300 8314401',
                zone: 'Zarghoon Road',
                streetAddress: 'Suite 6, Zarghoon Avenue, Quetta',
                isDefault: false
              }
            ]
          }
        }
      }
    }
  });

  // 4. Merchants & Shops
  const merchant1User = await prisma.user.upsert({
    where: { email: 'bolangrill@example.pk' },
    update: {},
    create: {
      email: 'bolangrill@example.pk',
      phone: '+92 300 8312044',
      passwordHash,
      role: 'MERCHANT',
      merchantAccount: {
        create: {
          ownerName: 'Kamran Khan',
          status: 'APPROVED',
          verified: true,
          commissionRate: 12.0,
          shop: {
            create: {
              shopName: 'Bolan Table & Kitchen',
              tagline: 'Slow-cooked Quetta platters & family meals',
              description: 'Independent Quetta kitchen serving traditional platter meals and roasted cuts.',
              category: 'Food & Dining',
              zone: 'Jinnah Road',
              address: 'Shop 12, Main Jinnah Road, Near Serena Chowk, Quetta',
              rating: 4.9,
              reviewCount: 248,
              prepTimeMins: 25,
              featured: true,
              bannerUrl: 'https://images.unsplash.com/photo-1548972175-49b2ca98ba07?auto=format&fit=crop&w=800&q=80',
              logoUrl: 'https://images.unsplash.com/photo-1548972175-49b2ca98ba07?auto=format&fit=crop&w=200&q=80'
            }
          }
        }
      }
    },
    include: { merchantAccount: { include: { shop: true } } }
  });

  const merchant2User = await prisma.user.upsert({
    where: { email: 'hannamart@example.pk' },
    update: {},
    create: {
      email: 'hannamart@example.pk',
      phone: '+92 333 7804419',
      passwordHash,
      role: 'MERCHANT',
      merchantAccount: {
        create: {
          ownerName: 'Sadia Tareen',
          status: 'APPROVED',
          verified: true,
          commissionRate: 10.0,
          shop: {
            create: {
              shopName: 'Hanna Valley Grocer',
              tagline: 'Daily pantry staples, rice, dairy & household goods',
              description: 'Neighborhood supermarket stocking bulk grains and essentials.',
              category: 'Groceries',
              zone: 'Quetta Cantt',
              address: 'Plaza 4, Quetta Cantt Commercial Area, Quetta',
              rating: 4.8,
              reviewCount: 312,
              prepTimeMins: 20,
              featured: true,
              bannerUrl: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80',
              logoUrl: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=200&q=80'
            }
          }
        }
      }
    },
    include: { merchantAccount: { include: { shop: true } } }
  });

  const shop1Id = merchant1User.merchantAccount!.shop!.id;
  const shop2Id = merchant2User.merchantAccount!.shop!.id;

  // 5. Products
  await prisma.product.create({
    data: {
      shopId: shop1Id,
      categoryId: categories['food-dining'].id,
      name: 'Special Mutton Rosh & Naan Platter',
      description: 'Slow-simmered tender mutton platter seasoned with cracked black pepper and sea salt, served with 4 warm naans.',
      pricePkr: 2450,
      originalPricePkr: 2800,
      discountPct: 13,
      unitLabel: 'Family Platter',
      stockQty: 30,
      inStock: true,
      isPopular: true,
      approvalStatus: 'APPROVED',
      images: {
        create: [
          { url: 'https://images.unsplash.com/photo-1548972175-49b2ca98ba07?auto=format&fit=crop&w=800&q=80', sortOrder: 0 }
        ]
      }
    }
  });

  await prisma.product.create({
    data: {
      shopId: shop2Id,
      categoryId: categories['groceries'].id,
      name: 'Super Kernel Basmati Rice (5kg)',
      description: 'Aged long-grain aromatic basmati rice ideal for everyday meals, pulao, and festive gatherings.',
      pricePkr: 1980,
      originalPricePkr: 2150,
      discountPct: 9,
      unitLabel: '5 kg Bag',
      stockQty: 45,
      inStock: true,
      isPopular: true,
      approvalStatus: 'APPROVED',
      images: {
        create: [
          { url: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80', sortOrder: 0 }
        ]
      }
    }
  });

  // 6. Rider
  await prisma.user.upsert({
    where: { email: 'tariq.rider@bazaarquetta.pk' },
    update: {},
    create: {
      email: 'tariq.rider@bazaarquetta.pk',
      phone: '+92 312 8402211',
      passwordHash,
      role: 'RIDER',
      riderAccount: {
        create: {
          fullName: 'Tariq Mehmood',
          cnicMasked: '54400-****812-1',
          zone: 'Jinnah Road',
          vehicleType: 'Honda CG 125',
          plateNumber: 'QTA-4821',
          verificationStatus: 'VERIFIED',
          isOnline: true,
          rating: 4.9,
          completedTrips: 148,
          totalEarningsPkr: 34200
        }
      }
    }
  });

  // 7. Coupons
  await prisma.coupon.upsert({
    where: { code: 'QUETTA15' },
    update: {},
    create: {
      code: 'QUETTA15',
      title: 'Quetta Welcome 15% Off',
      discountType: 'PERCENT',
      discountValue: 15,
      minOrderPkr: 1500,
      validFrom: new Date('2026-01-01'),
      validUntil: new Date('2026-12-31'),
      isActive: true
    }
  });

  console.log('Seeding finished successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
