import React, { useState, useEffect, useMemo } from 'react';
import { apiClient } from './src/api/client';
import {
  LayoutDashboard,
  Users,
  Store,
  Bike,
  Package,
  ShoppingBag,
  Truck,
  CreditCard,
  Tag,
  BarChart3,
  MessageSquareWarning,
  Settings,
  Search,
  Bell,
  ChevronDown,
  Menu,
  X,
  MapPin,
  TrendingUp,
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  Eye,
  ShieldCheck,
  LogOut,
  RotateCcw,
  Download,
  ArrowRight,
  Star,
  Calendar,
  SlidersHorizontal,
  Navigation,
  Power,
  Check,
  Ban,
  Edit3,
  Lock,
  Mail,
  Building2,
  FileText
} from 'lucide-react';
import {
  AdminMerchantApplicationWorkspace,
  AdminRiderApplicationWorkspace
} from './src/portals/admin/AdminApplicationWorkspaces';

// ============================================================================
// 1. INLINE SVG ARTWORK & ILLUSTRATIONS (ZERO EXTERNAL IMAGE DEPENDENCIES)
// ============================================================================

function makeSvgUri(svgMarkup: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svgMarkup)}`;
}

const ADMIN_AVATAR_URI = makeSvgUri(`
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="av" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0B1530"/>
      <stop offset="100%" stop-color="#1E3A8A"/>
    </linearGradient>
  </defs>
  <rect width="96" height="96" rx="48" fill="url(#av)"/>
  <circle cx="48" cy="36" r="16" fill="#FACC15"/>
  <path d="M20 82c4-16 16-24 28-24s24 8 28 24" fill="#FACC15"/>
</svg>
`);

const QUETTA_BANNER_ILLUSTRATION_URI = makeSvgUri(`
<svg xmlns="http://www.w3.org/2000/svg" width="520" height="220" viewBox="0 0 520 220">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0B1530"/>
      <stop offset="100%" stop-color="#172A5A"/>
    </linearGradient>
  </defs>
  <rect width="520" height="220" rx="20" fill="url(#sky)"/>
  <!-- Chiltan & Koh-e-Murdar Mountain Silhouettes -->
  <polygon points="0,175 95,65 185,155 275,52 385,160 460,82 520,145 520,220 0,220" fill="#1E346D" opacity="0.75"/>
  <polygon points="40,185 155,88 260,175 355,78 495,185 520,220 0,220" fill="#13234D"/>
  <!-- Stylized Quetta Landmarks & Delivery Hub Nodes -->
  <rect x="75" y="128" width="44" height="52" rx="4" fill="#233D82"/>
  <rect x="85" y="114" width="24" height="14" rx="2" fill="#FACC15"/>
  <rect x="132" y="138" width="60" height="42" rx="4" fill="#1B316B"/>
  <rect x="310" y="132" width="54" height="48" rx="4" fill="#233D82"/>
  <circle cx="337" cy="126" r="14" fill="#FACC15" opacity="0.9"/>
  <!-- Route Path -->
  <path d="M55 188 Q 180 152, 285 178 T 470 166" stroke="#FACC15" stroke-width="3.5" stroke-dasharray="7 6" fill="none"/>
  <circle cx="96" cy="176" r="6" fill="#FACC15"/>
  <circle cx="285" cy="178" r="7" fill="#38BDF8" stroke="#0B1530" stroke-width="2"/>
  <circle cx="448" cy="168" r="6" fill="#34D399"/>
  <text x="28" y="34" fill="#FACC15" font-family="system-ui, sans-serif" font-size="11" font-weight="800" letter-spacing="1.4">QUETTA OPERATIONS HUB • BALOCHISTAN</text>
</svg>
`);

function makeProductThumb(title: string, bg: string, accent: string): string {
  const safe = title.slice(0, 14).replace(/[<>&"]/g, '');
  return makeSvgUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
      <rect width="120" height="120" rx="20" fill="${bg}"/>
      <circle cx="90" cy="30" r="24" fill="${accent}" fill-opacity="0.22"/>
      <rect x="20" y="72" width="52" height="8" rx="4" fill="${accent}"/>
      <text x="20" y="54" fill="#FFFFFF" font-family="system-ui, sans-serif" font-size="13" font-weight="700">${safe}</text>
    </svg>
  `);
}

// ============================================================================
// 2. DOMAIN TYPES & SEED DATA (QUETTA, BALOCHISTAN, PAKISTAN)
// ============================================================================

type AdminPageId =
  | 'DASHBOARD'
  | 'CUSTOMERS'
  | 'MERCHANTS'
  | 'RIDERS'
  | 'PRODUCTS'
  | 'ORDERS'
  | 'DELIVERY'
  | 'TRANSACTIONS'
  | 'COUPONS'
  | 'REPORTS'
  | 'COMPLAINTS'
  | 'SETTINGS';

type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'ASSIGNED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

interface CustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  zone: string;
  address: string;
  status: 'ACTIVE' | 'SUSPENDED';
  joinedDate: string;
  walletBalancePkr: number;
}

interface MerchantRecord {
  id: string;
  shopName: string;
  ownerName: string;
  phone: string;
  email: string;
  category: string;
  zone: string;
  address: string;
  status: 'APPROVED' | 'PENDING' | 'REJECTED';
  verified: boolean;
  rating: number;
  commissionRate: number;
  prepTimeMins: number;
  joinedDate: string;
}

interface RiderRecord {
  id: string;
  name: string;
  phone: string;
  cnicMasked: string;
  zone: string;
  vehicleType: string;
  plateNumber: string;
  verificationStatus: 'VERIFIED' | 'PENDING' | 'REJECTED';
  online: boolean;
  rating: number;
  completedTrips: number;
  earningsPkr: number;
}

interface ProductRecord {
  id: string;
  title: string;
  merchantId: string;
  merchantName: string;
  category: string;
  pricePkr: number;
  stockQty: number;
  available: boolean;
  approvalStatus: 'APPROVED' | 'PENDING' | 'REJECTED';
  thumb: string;
}

interface OrderRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  merchantId: string;
  merchantName: string;
  pickupZone: string;
  deliveryZone: string;
  deliveryAddress: string;
  itemsSummary: string;
  productSalesPkr: number;
  deliveryFeePkr: number;
  serviceFeePkr: number;
  totalAmountPkr: number;
  status: OrderStatus;
  riderId: string | null;
  riderName: string | null;
  orderTime: string;
  dateBucket: '7D' | '30D' | '12M';
  paymentMethod: string;
  paymentStatus: 'SETTLED_SIM' | 'PENDING_COD' | 'REFUNDED_SIM';
}

interface DeliveryZoneConfig {
  id: string;
  name: string;
  hubLandmark: string;
  baseFeePkr: number;
  estMinutes: number;
  active: boolean;
  sampleCoords: { x: number; y: number };
}

interface CouponRecord {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FIXED_PKR';
  discountValue: number;
  minOrderPkr: number;
  validFrom: string;
  validUntil: string;
  usageCount: number;
  active: boolean;
}

interface ComplaintRecord {
  id: string;
  sourceType: 'CUSTOMER' | 'MERCHANT' | 'RIDER';
  actorName: string;
  orderId: string;
  subject: string;
  description: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  createdAt: string;
  adminResolution?: string;
}

interface AdminNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  unread: boolean;
  targetPage: AdminPageId;
}

interface PlatformSettings {
  brandName: string;
  city: string;
  supportPhone: string;
  supportEmail: string;
  operatingHours: string;
  defaultCommissionPct: number;
  defaultServiceFeePkr: number;
  baseDeliveryFeePkr: number;
  autoAssignRiders: boolean;
}

interface AdminAppState {
  isAuthenticated: boolean;
  adminUser: {
    name: string;
    role: string;
    email: string;
  };
  customers: CustomerRecord[];
  merchants: MerchantRecord[];
  riders: RiderRecord[];
  products: ProductRecord[];
  orders: OrderRecord[];
  zones: DeliveryZoneConfig[];
  coupons: CouponRecord[];
  complaints: ComplaintRecord[];
  notifications: AdminNotification[];
  settings: PlatformSettings;
}

const STORAGE_KEY = 'bazaarquetta_admin_standalone_v1';

const INITIAL_ADMIN_STATE: AdminAppState = {
  isAuthenticated: false,
  adminUser: {
    name: 'Zarak Khan Kakar',
    role: 'Super Admin',
    email: 'admin@bazaarquetta.pk'
  },
  customers: [
    {
      id: 'CUST-101',
      name: 'Amina Tareen',
      email: 'amina.tareen@example.pk',
      phone: '+92 300 8314401',
      zone: 'Satellite Town',
      address: 'House 24, Block 4, Satellite Town, Quetta',
      status: 'ACTIVE',
      joinedDate: '2026-08-14',
      walletBalancePkr: 450
    },
    {
      id: 'CUST-102',
      name: 'Bilal Achakzai',
      email: 'bilal.qta@example.pk',
      phone: '+92 333 7802219',
      zone: 'Cantt',
      address: 'Bungalow 9, Staff College Road, Quetta Cantt',
      status: 'ACTIVE',
      joinedDate: '2026-09-02',
      walletBalancePkr: 0
    },
    {
      id: 'CUST-103',
      name: 'Sanaullah Mengal',
      email: 'sana.mengal@example.pk',
      phone: '+92 312 8409912',
      zone: 'Jinnah Road',
      address: 'Flat 3B, Regal Plaza, Main Jinnah Road, Quetta',
      status: 'ACTIVE',
      joinedDate: '2026-09-19',
      walletBalancePkr: 1200
    },
    {
      id: 'CUST-104',
      name: 'Mehwish Durrani',
      email: 'mehwish.d@example.pk',
      phone: '+92 345 8117734',
      zone: 'Brewery Road',
      address: 'Street 7, Near Sardar Bahadur Khan University, Brewery Road, Quetta',
      status: 'ACTIVE',
      joinedDate: '2026-10-05',
      walletBalancePkr: 200
    },
    {
      id: 'CUST-105',
      name: 'Farhan Jogezai',
      email: 'farhan.j@example.pk',
      phone: '+92 321 8025510',
      zone: 'Sariab Road',
      address: 'Near Custom Chowk, Sariab Road, Quetta',
      status: 'SUSPENDED',
      joinedDate: '2026-10-18',
      walletBalancePkr: 0
    },
    {
      id: 'CUST-106',
      name: 'Hina Baloch',
      email: 'hina.baloch@example.pk',
      phone: '+92 301 8759904',
      zone: 'Airport Road',
      address: 'Phase 2, Samungli / Airport Road, Quetta',
      status: 'ACTIVE',
      joinedDate: '2026-11-01',
      walletBalancePkr: 600
    }
  ],
  merchants: [
    {
      id: 'MCH-201',
      shopName: 'Bolan Grill & Sajji House',
      ownerName: 'Kamran Khan',
      phone: '+92 300 8312044',
      email: 'bolangrill@example.pk',
      category: 'Food & Restaurants',
      zone: 'Jinnah Road',
      address: 'Shop 12, Main Jinnah Road, Near Serena Chowk, Quetta',
      status: 'APPROVED',
      verified: true,
      rating: 4.9,
      commissionRate: 12,
      prepTimeMins: 25,
      joinedDate: '2026-07-10'
    },
    {
      id: 'MCH-202',
      shopName: 'Hanna Valley Supermart',
      ownerName: 'Sadia Tareen',
      phone: '+92 333 7804419',
      email: 'hannamart@example.pk',
      category: 'Groceries & Supermarkets',
      zone: 'Cantt',
      address: 'Plaza 4, Quetta Cantt Commercial Area',
      status: 'APPROVED',
      verified: true,
      rating: 4.8,
      commissionRate: 10,
      prepTimeMins: 20,
      joinedDate: '2026-07-22'
    },
    {
      id: 'MCH-203',
      shopName: 'Zarghoon Tech & Mobile Hub',
      ownerName: 'Danish Mengal',
      phone: '+92 312 8491102',
      email: 'zarghoontech@example.pk',
      category: 'Electronics & Accessories',
      zone: 'Satellite Town',
      address: 'Block 2, Commercial Market, Satellite Town, Quetta',
      status: 'APPROVED',
      verified: true,
      rating: 4.7,
      commissionRate: 8,
      prepTimeMins: 30,
      joinedDate: '2026-08-08'
    },
    {
      id: 'MCH-204',
      shopName: 'Chiltan Organics & Dry Fruits',
      ownerName: 'Nadia Baloch',
      phone: '+92 345 8119283',
      email: 'chiltandryfruit@example.pk',
      category: 'Specialty & Dry Fruits',
      zone: 'Brewery Road',
      address: 'Plot 14, Brewery Road, Quetta',
      status: 'PENDING',
      verified: false,
      rating: 4.6,
      commissionRate: 12,
      prepTimeMins: 20,
      joinedDate: '2026-11-18'
    },
    {
      id: 'MCH-205',
      shopName: 'Sariab MedCare Pharmacy',
      ownerName: 'Dr. Farooq Achakzai',
      phone: '+92 321 8029931',
      email: 'sariabmed@example.pk',
      category: 'Pharmacy & Wellness',
      zone: 'Sariab Road',
      address: 'Block B, Main Sariab Road, Quetta',
      status: 'APPROVED',
      verified: true,
      rating: 4.9,
      commissionRate: 9,
      prepTimeMins: 15,
      joinedDate: '2026-09-12'
    }
  ],
  riders: [
    {
      id: 'RDR-301',
      name: 'Tariq Mehmood',
      phone: '+92 312 8402211',
      cnicMasked: '54400-****812-1',
      zone: 'Jinnah Road',
      vehicleType: 'Honda CG 125',
      plateNumber: 'QTA-4821',
      verificationStatus: 'VERIFIED',
      online: true,
      rating: 4.9,
      completedTrips: 148,
      earningsPkr: 34200
    },
    {
      id: 'RDR-302',
      name: 'Bilal Ahmed Kakar',
      phone: '+92 345 8190034',
      cnicMasked: '54400-****339-5',
      zone: 'Satellite Town',
      vehicleType: 'Honda CD 70',
      plateNumber: 'QTB-9012',
      verificationStatus: 'VERIFIED',
      online: true,
      rating: 4.8,
      completedTrips: 112,
      earningsPkr: 26850
    },
    {
      id: 'RDR-303',
      name: 'Shoaib Bugti',
      phone: '+92 300 8391120',
      cnicMasked: '54400-****904-3',
      zone: 'Cantt',
      vehicleType: 'Suzuki GS 150',
      plateNumber: 'QTC-3109',
      verificationStatus: 'VERIFIED',
      online: true,
      rating: 4.7,
      completedTrips: 89,
      earningsPkr: 21400
    },
    {
      id: 'RDR-304',
      name: 'Waseem Rind',
      phone: '+92 333 7845501',
      cnicMasked: '54400-****617-9',
      zone: 'Airport Road',
      vehicleType: 'Honda CD 70',
      plateNumber: 'QTD-7740',
      verificationStatus: 'PENDING',
      online: false,
      rating: 4.5,
      completedTrips: 0,
      earningsPkr: 0
    }
  ],
  products: [
    {
      id: 'PRD-401',
      title: 'Special Mutton Rosh & Naan Platter',
      merchantId: 'MCH-201',
      merchantName: 'Bolan Grill & Sajji House',
      category: 'Food & Restaurants',
      pricePkr: 2450,
      stockQty: 30,
      available: true,
      approvalStatus: 'APPROVED',
      thumb: makeProductThumb('Mutton Rosh', '#0B1530', '#FACC15')
    },
    {
      id: 'PRD-402',
      title: 'Super Kernel Basmati Rice (5kg)',
      merchantId: 'MCH-202',
      merchantName: 'Hanna Valley Supermart',
      category: 'Groceries & Supermarkets',
      pricePkr: 1980,
      stockQty: 45,
      available: true,
      approvalStatus: 'APPROVED',
      thumb: makeProductThumb('Basmati 5kg', '#064E3B', '#34D399')
    },
    {
      id: 'PRD-403',
      title: 'ANC Wireless Over-Ear Headphones',
      merchantId: 'MCH-203',
      merchantName: 'Zarghoon Tech & Mobile Hub',
      category: 'Electronics & Accessories',
      pricePkr: 6450,
      stockQty: 14,
      available: true,
      approvalStatus: 'APPROVED',
      thumb: makeProductThumb('ANC Audio', '#1E3A8A', '#38BDF8')
    },
    {
      id: 'PRD-404',
      title: 'Quetta Roasted Pine Nuts & Almond Box',
      merchantId: 'MCH-204',
      merchantName: 'Chiltan Organics & Dry Fruits',
      category: 'Specialty & Dry Fruits',
      pricePkr: 3800,
      stockQty: 22,
      available: true,
      approvalStatus: 'PENDING',
      thumb: makeProductThumb('Dry Fruits', '#78350F', '#FBBF24')
    },
    {
      id: 'PRD-405',
      title: 'Family First-Aid & Wellness Kit',
      merchantId: 'MCH-205',
      merchantName: 'Sariab MedCare Pharmacy',
      category: 'Pharmacy & Wellness',
      pricePkr: 1550,
      stockQty: 19,
      available: true,
      approvalStatus: 'APPROVED',
      thumb: makeProductThumb('First Aid', '#115E59', '#2DD4BF')
    },
    {
      id: 'PRD-406',
      title: '65W GaN Fast Wall Charger',
      merchantId: 'MCH-203',
      merchantName: 'Zarghoon Tech & Mobile Hub',
      category: 'Electronics & Accessories',
      pricePkr: 3200,
      stockQty: 0,
      available: false,
      approvalStatus: 'APPROVED',
      thumb: makeProductThumb('65W GaN', '#312E81', '#A78BFA')
    }
  ],
  orders: [
    {
      id: 'BQ-8841',
      customerId: 'CUST-101',
      customerName: 'Amina Tareen',
      customerPhone: '+92 300 8314401',
      merchantId: 'MCH-201',
      merchantName: 'Bolan Grill & Sajji House',
      pickupZone: 'Jinnah Road',
      deliveryZone: 'Satellite Town',
      deliveryAddress: 'House 24, Block 4, Satellite Town, Quetta',
      itemsSummary: '2× Special Mutton Rosh & Naan Platter',
      productSalesPkr: 4900,
      deliveryFeePkr: 180,
      serviceFeePkr: 60,
      totalAmountPkr: 5140,
      status: 'OUT_FOR_DELIVERY',
      riderId: 'RDR-301',
      riderName: 'Tariq Mehmood',
      orderTime: 'Today, 05:18 PM',
      dateBucket: '7D',
      paymentMethod: 'Cash on Delivery (Simulated)',
      paymentStatus: 'PENDING_COD'
    },
    {
      id: 'BQ-8840',
      customerId: 'CUST-102',
      customerName: 'Bilal Achakzai',
      customerPhone: '+92 333 7802219',
      merchantId: 'MCH-202',
      merchantName: 'Hanna Valley Supermart',
      pickupZone: 'Cantt',
      deliveryZone: 'Cantt',
      deliveryAddress: 'Bungalow 9, Staff College Road, Quetta Cantt',
      itemsSummary: '2× Super Kernel Basmati Rice (5kg), Cooking Oil',
      productSalesPkr: 4650,
      deliveryFeePkr: 150,
      serviceFeePkr: 50,
      totalAmountPkr: 4850,
      status: 'DELIVERED',
      riderId: 'RDR-303',
      riderName: 'Shoaib Bugti',
      orderTime: 'Today, 04:42 PM',
      dateBucket: '7D',
      paymentMethod: 'Wallet / Simulated Transfer',
      paymentStatus: 'SETTLED_SIM'
    },
    {
      id: 'BQ-8839',
      customerId: 'CUST-103',
      customerName: 'Sanaullah Mengal',
      customerPhone: '+92 312 8409912',
      merchantId: 'MCH-203',
      merchantName: 'Zarghoon Tech & Mobile Hub',
      pickupZone: 'Satellite Town',
      deliveryZone: 'Jinnah Road',
      deliveryAddress: 'Flat 3B, Regal Plaza, Main Jinnah Road, Quetta',
      itemsSummary: '1× ANC Wireless Over-Ear Headphones',
      productSalesPkr: 6450,
      deliveryFeePkr: 200,
      serviceFeePkr: 80,
      totalAmountPkr: 6730,
      status: 'PREPARING',
      riderId: 'RDR-302',
      riderName: 'Bilal Ahmed Kakar',
      orderTime: 'Today, 04:15 PM',
      dateBucket: '7D',
      paymentMethod: 'Cash on Delivery (Simulated)',
      paymentStatus: 'PENDING_COD'
    },
    {
      id: 'BQ-8838',
      customerId: 'CUST-104',
      customerName: 'Mehwish Durrani',
      customerPhone: '+92 345 8117734',
      merchantId: 'MCH-205',
      merchantName: 'Sariab MedCare Pharmacy',
      pickupZone: 'Sariab Road',
      deliveryZone: 'Brewery Road',
      deliveryAddress: 'Street 7, Brewery Road, Quetta',
      itemsSummary: '1× Family First-Aid & Wellness Kit',
      productSalesPkr: 1550,
      deliveryFeePkr: 190,
      serviceFeePkr: 45,
      totalAmountPkr: 1785,
      status: 'PENDING',
      riderId: null,
      riderName: null,
      orderTime: 'Today, 03:55 PM',
      dateBucket: '7D',
      paymentMethod: 'Cash on Delivery (Simulated)',
      paymentStatus: 'PENDING_COD'
    },
    {
      id: 'BQ-8837',
      customerId: 'CUST-106',
      customerName: 'Hina Baloch',
      customerPhone: '+92 301 8759904',
      merchantId: 'MCH-201',
      merchantName: 'Bolan Grill & Sajji House',
      pickupZone: 'Jinnah Road',
      deliveryZone: 'Airport Road',
      deliveryAddress: 'Phase 2, Airport Road, Quetta',
      itemsSummary: '1× Special Mutton Rosh & Naan Platter',
      productSalesPkr: 2450,
      deliveryFeePkr: 240,
      serviceFeePkr: 50,
      totalAmountPkr: 2740,
      status: 'READY_FOR_PICKUP',
      riderId: null,
      riderName: null,
      orderTime: 'Today, 03:30 PM',
      dateBucket: '7D',
      paymentMethod: 'Cash on Delivery (Simulated)',
      paymentStatus: 'PENDING_COD'
    },
    {
      id: 'BQ-8836',
      customerId: 'CUST-101',
      customerName: 'Amina Tareen',
      customerPhone: '+92 300 8314401',
      merchantId: 'MCH-202',
      merchantName: 'Hanna Valley Supermart',
      pickupZone: 'Cantt',
      deliveryZone: 'Satellite Town',
      deliveryAddress: 'House 24, Block 4, Satellite Town, Quetta',
      itemsSummary: 'Monthly Pantry Box & Tea Leaves',
      productSalesPkr: 8200,
      deliveryFeePkr: 180,
      serviceFeePkr: 90,
      totalAmountPkr: 8470,
      status: 'DELIVERED',
      riderId: 'RDR-301',
      riderName: 'Tariq Mehmood',
      orderTime: 'Yesterday, 07:10 PM',
      dateBucket: '30D',
      paymentMethod: 'Wallet / Simulated Transfer',
      paymentStatus: 'SETTLED_SIM'
    },
    {
      id: 'BQ-8835',
      customerId: 'CUST-105',
      customerName: 'Farhan Jogezai',
      customerPhone: '+92 321 8025510',
      merchantId: 'MCH-203',
      merchantName: 'Zarghoon Tech & Mobile Hub',
      pickupZone: 'Satellite Town',
      deliveryZone: 'Sariab Road',
      deliveryAddress: 'Near Custom Chowk, Sariab Road, Quetta',
      itemsSummary: '1× 65W GaN Fast Wall Charger',
      productSalesPkr: 3200,
      deliveryFeePkr: 170,
      serviceFeePkr: 50,
      totalAmountPkr: 3420,
      status: 'CANCELLED',
      riderId: null,
      riderName: null,
      orderTime: '2 days ago',
      dateBucket: '30D',
      paymentMethod: 'Cash on Delivery (Simulated)',
      paymentStatus: 'REFUNDED_SIM'
    },
    {
      id: 'BQ-8834',
      customerId: 'CUST-102',
      customerName: 'Bilal Achakzai',
      customerPhone: '+92 333 7802219',
      merchantId: 'MCH-201',
      merchantName: 'Bolan Grill & Sajji House',
      pickupZone: 'Jinnah Road',
      deliveryZone: 'Cantt',
      deliveryAddress: 'Bungalow 9, Staff College Road, Quetta Cantt',
      itemsSummary: 'Corporate Dinner Catering Box',
      productSalesPkr: 14500,
      deliveryFeePkr: 250,
      serviceFeePkr: 150,
      totalAmountPkr: 14900,
      status: 'DELIVERED',
      riderId: 'RDR-303',
      riderName: 'Shoaib Bugti',
      orderTime: 'Last Month',
      dateBucket: '12M',
      paymentMethod: 'Wallet / Simulated Transfer',
      paymentStatus: 'SETTLED_SIM'
    }
  ],
  zones: [
    {
      id: 'ZN-1',
      name: 'Jinnah Road',
      hubLandmark: 'Serena Chowk & Liaquat Bazaar',
      baseFeePkr: 150,
      estMinutes: 22,
      active: true,
      sampleCoords: { x: 48, y: 46 }
    },
    {
      id: 'ZN-2',
      name: 'Satellite Town',
      hubLandmark: 'Block 1–5 Commercial Market',
      baseFeePkr: 180,
      estMinutes: 28,
      active: true,
      sampleCoords: { x: 74, y: 62 }
    },
    {
      id: 'ZN-3',
      name: 'Cantt',
      hubLandmark: 'Staff College & Garrison Gate',
      baseFeePkr: 160,
      estMinutes: 24,
      active: true,
      sampleCoords: { x: 66, y: 28 }
    },
    {
      id: 'ZN-4',
      name: 'Sariab Road',
      hubLandmark: 'University of Balochistan & Custom Chowk',
      baseFeePkr: 190,
      estMinutes: 32,
      active: true,
      sampleCoords: { x: 42, y: 78 }
    },
    {
      id: 'ZN-5',
      name: 'Brewery Road',
      hubLandmark: 'SBK University & Hazara Town Link',
      baseFeePkr: 190,
      estMinutes: 30,
      active: true,
      sampleCoords: { x: 24, y: 54 }
    },
    {
      id: 'ZN-6',
      name: 'Airport Road',
      hubLandmark: 'Samungli & Quetta International Airport',
      baseFeePkr: 240,
      estMinutes: 38,
      active: true,
      sampleCoords: { x: 26, y: 22 }
    }
  ],
  coupons: [
    {
      id: 'CPN-01',
      code: 'QUETTA15',
      title: 'Quetta Welcome 15% Off',
      discountType: 'PERCENT',
      discountValue: 15,
      minOrderPkr: 1500,
      validFrom: '2026-11-01',
      validUntil: '2026-12-31',
      usageCount: 142,
      active: true
    },
    {
      id: 'CPN-02',
      code: 'FREEDELQTA',
      title: 'Flat PKR 180 Delivery Discount',
      discountType: 'FIXED_PKR',
      discountValue: 180,
      minOrderPkr: 2500,
      validFrom: '2026-11-10',
      validUntil: '2026-12-15',
      usageCount: 87,
      active: true
    },
    {
      id: 'CPN-03',
      code: 'WINTERSAJJI',
      title: 'Winter Feast PKR 300 Off',
      discountType: 'FIXED_PKR',
      discountValue: 300,
      minOrderPkr: 3500,
      validFrom: '2026-10-01',
      validUntil: '2026-11-15',
      usageCount: 215,
      active: false
    }
  ],
  complaints: [
    {
      id: 'CMP-501',
      sourceType: 'CUSTOMER',
      actorName: 'Amina Tareen',
      orderId: 'BQ-8841',
      subject: 'Extra mint chutney requested',
      description: 'Customer requested confirmation that extra chutney was packed with Rosh platter.',
      status: 'OPEN',
      createdAt: 'Today, 05:22 PM'
    },
    {
      id: 'CMP-502',
      sourceType: 'MERCHANT',
      actorName: 'Bolan Grill & Sajji House',
      orderId: 'BQ-8837',
      subject: 'Ready parcel awaiting rider pickup',
      description: 'Order BQ-8837 is packed and warm at Jinnah Road counter; needs immediate rider dispatch.',
      status: 'IN_REVIEW',
      createdAt: 'Today, 03:45 PM'
    },
    {
      id: 'CMP-503',
      sourceType: 'RIDER',
      actorName: 'Tariq Mehmood',
      orderId: 'BQ-8836',
      subject: 'Gate entry delay at Satellite Town',
      description: 'Minor security check delay at Block 4 barrier; delivered safely.',
      status: 'RESOLVED',
      createdAt: 'Yesterday, 07:40 PM',
      adminResolution: 'Logged zone delay buffer; rider rating protected.'
    }
  ],
  notifications: [
    {
      id: 'NTF-1',
      title: 'New Merchant Application',
      message: 'Chiltan Organics & Dry Fruits (Brewery Road) submitted verification documents.',
      time: '12 mins ago',
      unread: true,
      targetPage: 'MERCHANTS'
    },
    {
      id: 'NTF-2',
      title: 'Unassigned Ready Order',
      message: 'Order BQ-8837 at Jinnah Road is ready for pickup to Airport Road.',
      time: '25 mins ago',
      unread: true,
      targetPage: 'DELIVERY'
    },
    {
      id: 'NTF-3',
      title: 'New Rider Onboarding',
      message: 'Waseem Rind (Airport Road) is awaiting CNIC & vehicle verification.',
      time: '1 hour ago',
      unread: true,
      targetPage: 'RIDERS'
    }
  ],
  settings: {
    brandName: 'BazaarQuetta Admin',
    city: 'Quetta, Balochistan, Pakistan',
    supportPhone: '+92 81 2824400',
    supportEmail: 'ops@bazaarquetta.pk',
    operatingHours: '08:00 AM – 12:00 AM PKT (Daily)',
    defaultCommissionPct: 12,
    defaultServiceFeePkr: 60,
    baseDeliveryFeePkr: 160,
    autoAssignRiders: false
  }
};

function loadInitialState(): AdminAppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_ADMIN_STATE;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return INITIAL_ADMIN_STATE;
    return {
      ...INITIAL_ADMIN_STATE,
      ...parsed,
      adminUser: { ...INITIAL_ADMIN_STATE.adminUser, ...(parsed.adminUser || {}) },
      settings: { ...INITIAL_ADMIN_STATE.settings, ...(parsed.settings || {}) },
      customers: Array.isArray(parsed.customers) ? parsed.customers : INITIAL_ADMIN_STATE.customers,
      merchants: Array.isArray(parsed.merchants) ? parsed.merchants : INITIAL_ADMIN_STATE.merchants,
      riders: Array.isArray(parsed.riders) ? parsed.riders : INITIAL_ADMIN_STATE.riders,
      products: Array.isArray(parsed.products) ? parsed.products : INITIAL_ADMIN_STATE.products,
      orders: Array.isArray(parsed.orders) ? parsed.orders : INITIAL_ADMIN_STATE.orders,
      zones: Array.isArray(parsed.zones) ? parsed.zones : INITIAL_ADMIN_STATE.zones,
      coupons: Array.isArray(parsed.coupons) ? parsed.coupons : INITIAL_ADMIN_STATE.coupons,
      complaints: Array.isArray(parsed.complaints) ? parsed.complaints : INITIAL_ADMIN_STATE.complaints,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : INITIAL_ADMIN_STATE.notifications
    };
  } catch {
    return INITIAL_ADMIN_STATE;
  }
}

// ============================================================================
// 3. REUSABLE UI COMPONENTS & STATUS BADGES
// ============================================================================

function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const map: Record<OrderStatus, { label: string; cls: string }> = {
    PENDING: { label: 'Pending', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
    CONFIRMED: { label: 'Confirmed', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
    PREPARING: { label: 'Preparing', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
    READY_FOR_PICKUP: {
      label: 'Ready for Pickup',
      cls: 'bg-indigo-100 text-indigo-800 border-indigo-200'
    },
    ASSIGNED: { label: 'Assigned', cls: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
    OUT_FOR_DELIVERY: {
      label: 'Out for Delivery',
      cls: 'bg-sky-100 text-sky-800 border-sky-200'
    },
    DELIVERED: { label: 'Delivered', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    CANCELLED: { label: 'Cancelled', cls: 'bg-rose-100 text-rose-800 border-rose-200' }
  };
  const item = map[status] || map.PENDING;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${item.cls}`}
    >
      {item.label}
    </span>
  );
}

function Sparkline({ points, stroke }: { points: number[]; stroke: string }) {
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const span = Math.max(max - min, 1);
  const coords = points
    .map((v, i) => {
      const x = (i / Math.max(points.length - 1, 1)) * 84 + 4;
      const y = 26 - ((v - min) / span) * 20;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width="92" height="32" viewBox="0 0 92 32" className="overflow-visible">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

// ============================================================================
// 4. ADMIN LOGIN PAGE (STANDALONE SUPER ADMIN ENTRY)
// ============================================================================

function AdminLoginScreen({
  brandName,
  onLogin
}: {
  brandName: string;
  onLogin: (email: string, user: any) => void;
}) {
  const [email, setEmail] = useState('admin@bazaarquetta.pk');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Enter your Super Admin email and password.');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const res = await apiClient.post('/auth/login', {
        email: email.trim(),
        password: password.trim()
      });

      if (res.success && res.data) {
        onLogin(email.trim(), res.data.user);
      } else {
        setError('Login failed. Please check your credentials.');
      }
    } catch (err: any) {
      setError(err.message || 'Invalid admin credentials against database.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1530] flex flex-col lg:flex-row">
      {/* Left Brand Showcase */}
      <div className="lg:w-1/2 p-8 sm:p-14 flex flex-col justify-between text-white border-b lg:border-b-0 lg:border-r border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FACC15] text-[#0B1530] font-black text-lg flex items-center justify-center shadow-lg">
            BQ
          </div>
          <div>
            <div className="font-extrabold text-xl tracking-tight">{brandName}</div>
            <div className="text-xs text-slate-300">Quetta, Balochistan, Pakistan</div>
          </div>
        </div>

        <div className="my-10 space-y-5 max-w-lg">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FACC15]/15 border border-[#FACC15]/30 text-[#FACC15] text-xs font-bold">
            <ShieldCheck className="w-4 h-4" />
            <span>Independent Marketplace & Dispatch Console</span>
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Central Operations for Quetta’s Multi-Vendor Economy.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Monitor marketplace orders, verify local merchants, dispatch riders across Quetta zones,
            audit ledger settlements, and manage customer support from one unified command center.
          </p>
          <img
            src={QUETTA_BANNER_ILLUSTRATION_URI}
            alt="Quetta Operations Hub Illustration"
            className="w-full rounded-2xl border border-white/10 shadow-2xl"
          />
        </div>

        <div className="text-xs text-slate-400">
          Frontend Interactive Sandbox • Temporary Browser State • No Live Database or Payment Gateway
        </div>
      </div>

      {/* Right Login Form */}
      <div className="lg:w-1/2 bg-[#F8FAFC] flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200/80 p-8 space-y-6">
          <div>
            <span className="px-2.5 py-1 rounded-lg bg-[#0B1530] text-[#FACC15] text-[11px] font-bold uppercase tracking-wider">
              Super Admin Access
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-3">Sign in to Dashboard</h2>
            <p className="text-xs text-slate-500 mt-1">
              Use the pre-filled demo credentials below to enter the BazaarQuetta Admin console.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Admin Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#0B1530]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#0B1530]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-slate-600 font-medium">
                <input type="checkbox" defaultChecked className="rounded border-slate-300" />
                <span>Keep sandbox session active</span>
              </label>
              <span className="text-slate-400 font-semibold">Quetta PKT</span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-sm shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <span>{loading ? 'Authenticating with Database...' : 'Sign In as Super Admin'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. MAIN DASHBOARD HOMEPAGE (MATCHING VISUAL REFERENCE)
// ============================================================================

function DashboardHomeView({
  state,
  onNavigate,
  onInspectOrder
}: {
  state: AdminAppState;
  onNavigate: (page: AdminPageId, openAddProduct?: boolean) => void;
  onInspectOrder: (order: OrderRecord) => void;
}) {
  const [salesRange, setSalesRange] = useState<'7D' | '30D' | '12M'>('7D');
  const [liveMapModalOpen, setLiveMapModalOpen] = useState(false);

  const todayStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  // Dynamic KPI metrics derived directly from temporary application state
  const activeOrders = state.orders.filter((o) => o.status !== 'CANCELLED');
  const totalOrdersCount = state.orders.length;
  const totalCustomersCount = state.customers.length;
  const totalMerchantsCount = state.merchants.length;
  const totalRidersCount = state.riders.length;

  const kpiCards = [
    {
      label: 'Total Orders',
      value: totalOrdersCount,
      change: '+14.2%',
      sub: `${activeOrders.length} active / non-cancelled`,
      icon: ShoppingBag,
      cardBg: 'bg-blue-50/90 border-blue-200/80',
      iconBg: 'bg-blue-600 text-white',
      badgeCls: 'bg-blue-100 text-blue-800',
      sparkStroke: '#2563EB',
      sparkPoints: [18, 22, 20, 27, 25, 31, totalOrdersCount * 4]
    },
    {
      label: 'Total Customers',
      value: totalCustomersCount,
      change: '+9.8%',
      sub: `${state.customers.filter((c) => c.status === 'ACTIVE').length} active accounts`,
      icon: Users,
      cardBg: 'bg-emerald-50/90 border-emerald-200/80',
      iconBg: 'bg-emerald-600 text-white',
      badgeCls: 'bg-emerald-100 text-emerald-800',
      sparkStroke: '#059669',
      sparkPoints: [12, 15, 19, 21, 24, 28, totalCustomersCount * 5]
    },
    {
      label: 'Total Merchants',
      value: totalMerchantsCount,
      change: '+6.4%',
      sub: `${state.merchants.filter((m) => m.verified).length} verified Quetta shops`,
      icon: Store,
      cardBg: 'bg-orange-50/90 border-orange-200/80',
      iconBg: 'bg-orange-500 text-white',
      badgeCls: 'bg-orange-100 text-orange-800',
      sparkStroke: '#EA580C',
      sparkPoints: [8, 10, 11, 13, 14, 16, totalMerchantsCount * 4]
    },
    {
      label: 'Total Riders',
      value: totalRidersCount,
      change: '+11.5%',
      sub: `${state.riders.filter((r) => r.online).length} online in Quetta`,
      icon: Bike,
      cardBg: 'bg-purple-50/90 border-purple-200/80',
      iconBg: 'bg-purple-600 text-white',
      badgeCls: 'bg-purple-100 text-purple-800',
      sparkStroke: '#7C3AED',
      sparkPoints: [6, 9, 10, 12, 15, 17, totalRidersCount * 5]
    }
  ];

  // Sales Overview calculations by range
  const salesByRange = useMemo(() => {
    const baseTotal = activeOrders.reduce((s, o) => s + o.totalAmountPkr, 0);
    if (salesRange === '7D') {
      return {
        amount: baseTotal,
        change: '+18.4% vs last week',
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        series: [4200, 6100, 5400, 7900, 9200, 8600, Math.max(9800, Math.round(baseTotal * 0.28))]
      };
    }
    if (salesRange === '30D') {
      const mTotal = baseTotal * 4;
      return {
        amount: mTotal,
        change: '+24.1% vs prior 30 days',
        labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'],
        series: [34500, 41200, 39800, Math.max(46000, Math.round(mTotal * 0.34))]
      };
    }
    const yTotal = baseTotal * 38;
    return {
      amount: yTotal,
      change: '+42.0% YoY expansion',
      labels: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [310000, 420000, 515000, Math.max(590000, Math.round(yTotal * 0.35))]
    };
  }, [activeOrders, salesRange]);

  // SVG Line Chart coordinates
  const lineChartCoords = useMemo(() => {
    const vals = salesByRange.series;
    const max = Math.max(...vals, 1);
    const min = Math.min(...vals, 0) * 0.85;
    const span = Math.max(max - min, 1);
    const w = 360;
    const h = 135;
    const pts = vals.map((v, idx) => {
      const x = 24 + (idx / Math.max(vals.length - 1, 1)) * (w - 48);
      const y = h - 22 - ((v - min) / span) * (h - 42);
      return { x, y, val: v, label: salesByRange.labels[idx] };
    });
    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area = `24,${h - 20} ${polyline} ${pts[pts.length - 1].x.toFixed(1)},${h - 20}`;
    return { pts, polyline, area, w, h };
  }, [salesByRange]);

  // Order Status Donut breakdown computed from state.orders
  const statusBreakdown = useMemo(() => {
    const pending = state.orders.filter((o) =>
      ['PENDING', 'CONFIRMED'].includes(o.status)
    ).length;
    const preparing = state.orders.filter((o) =>
      ['PREPARING', 'READY_FOR_PICKUP'].includes(o.status)
    ).length;
    const outForDelivery = state.orders.filter((o) =>
      ['ASSIGNED', 'OUT_FOR_DELIVERY'].includes(o.status)
    ).length;
    const delivered = state.orders.filter((o) => o.status === 'DELIVERED').length;
    const total = Math.max(pending + preparing + outForDelivery + delivered, 1);

    const items = [
      {
        label: 'Pending',
        count: pending,
        pct: Math.round((pending / total) * 100),
        color: '#F97316'
      },
      {
        label: 'Preparing',
        count: preparing,
        pct: Math.round((preparing / total) * 100),
        color: '#FACC15'
      },
      {
        label: 'Out for Delivery',
        count: outForDelivery,
        pct: Math.round((outForDelivery / total) * 100),
        color: '#2563EB'
      },
      {
        label: 'Delivered',
        count: delivered,
        pct: Math.round((delivered / total) * 100),
        color: '#10B981'
      }
    ];

    const radius = 44;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;
    const segments = items.map((item) => {
      const fraction = item.count / total;
      const dash = fraction * circumference;
      const offset = -cumulative * circumference;
      cumulative += fraction;
      return { ...item, dash, offset, circumference, radius };
    });

    return { items, segments, total };
  }, [state.orders]);

  const quickActions = [
    {
      title: 'Manage Orders',
      desc: 'Review & progress live orders',
      icon: ShoppingBag,
      color: 'bg-blue-600 text-white',
      onClick: () => onNavigate('ORDERS')
    },
    {
      title: 'Manage Merchants',
      desc: 'Verify Quetta partner shops',
      icon: Store,
      color: 'bg-orange-500 text-white',
      onClick: () => onNavigate('MERCHANTS')
    },
    {
      title: 'Manage Riders',
      desc: 'Dispatch & rider availability',
      icon: Bike,
      color: 'bg-purple-600 text-white',
      onClick: () => onNavigate('RIDERS')
    },
    {
      title: 'Add Product',
      desc: 'Create new catalog listing',
      icon: Plus,
      color: 'bg-[#0B1530] text-[#FACC15]',
      onClick: () => onNavigate('PRODUCTS', true)
    },
    {
      title: 'View Reports',
      desc: 'Sales, rider & revenue analytics',
      icon: BarChart3,
      color: 'bg-emerald-600 text-white',
      onClick: () => onNavigate('REPORTS')
    },
    {
      title: 'System Settings',
      desc: 'Fees, commissions & hours',
      icon: Settings,
      color: 'bg-slate-800 text-white',
      onClick: () => onNavigate('SETTINGS')
    }
  ];

  return (
    <div className="space-y-6">
      {/* 1. Wide Welcome Banner with Quetta City Illustration */}
      <section className="bg-gradient-to-r from-[#0B1530] via-[#102048] to-[#172C61] text-white rounded-3xl p-6 sm:p-8 shadow-md border border-slate-800/40 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FACC15] text-[#0B1530] font-extrabold">
              <MapPin className="w-3.5 h-3.5" />
              <span>Quetta, Pakistan</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-slate-200 font-medium">
              <Calendar className="w-3.5 h-3.5 text-[#FACC15]" />
              <span>{todayStr}</span>
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome back, {state.adminUser.name}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Here is your real-time operational overview across Quetta’s delivery zones—tracking
            active orders, verified shops, online riders, and simulated PKR settlements.
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('DELIVERY')}
              className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-xs transition inline-flex items-center gap-1.5"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Open Dispatch Board</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ORDERS')}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs border border-white/15 transition"
            >
              Inspect All Orders ({state.orders.length})
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <img
            src={QUETTA_BANNER_ILLUSTRATION_URI}
            alt="Quetta City Delivery Operations Illustration"
            className="w-full h-44 object-cover rounded-2xl border border-white/15 shadow-lg"
          />
        </div>
      </section>

      {/* 2. Four Dynamic KPI Statistics Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`rounded-2xl border p-5 shadow-sm transition hover:shadow-md ${kpi.cardBg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-sm ${kpi.iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${kpi.badgeCls}`}>
                  {kpi.change}
                </span>
              </div>

              <div className="mt-4 flex items-end justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-600">{kpi.label}</div>
                  <div className="text-3xl font-extrabold text-slate-900 mt-0.5">{kpi.value}</div>
                  <div className="text-[11px] text-slate-500 mt-1">{kpi.sub}</div>
                </div>
                <Sparkline points={kpi.sparkPoints} stroke={kpi.sparkStroke} />
              </div>
            </div>
          );
        })}
      </section>

      {/* 3. Three Analytics Panels: Sales Overview, Order Status Donut, Quetta Delivery Map */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* A. Sales Overview */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Sales Overview</h2>
                <p className="text-[11px] text-slate-500">Gross marketplace volume (PKR)</p>
              </div>
              <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-[11px] font-bold">
                {(
                  [
                    { id: '7D', label: 'Last 7 days' },
                    { id: '30D', label: 'Last 30 days' },
                    { id: '12M', label: 'Last 12 months' }
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSalesRange(r.id)}
                    className={`px-2 py-1 rounded-lg transition ${
                      salesRange === r.id
                        ? 'bg-[#0B1530] text-[#FACC15]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-baseline gap-2.5">
              <div className="text-2xl font-extrabold text-slate-900">
                PKR {salesByRange.amount.toLocaleString()}
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                {salesByRange.change}
              </span>
            </div>
          </div>

          <div className="mt-4">
            <svg viewBox={`0 0 ${lineChartCoords.w} ${lineChartCoords.h}`} className="w-full h-36">
              <defs>
                <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FACC15" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#FACC15" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <line x1="24" y1="30" x2="336" y2="30" stroke="#F1F5F9" strokeWidth="1" />
              <line x1="24" y1="72" x2="336" y2="72" stroke="#F1F5F9" strokeWidth="1" />
              <line x1="24" y1="115" x2="336" y2="115" stroke="#E2E8F0" strokeWidth="1" />
              <polygon points={lineChartCoords.area} fill="url(#salesAreaGrad)" />
              <polyline
                fill="none"
                stroke="#0B1530"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={lineChartCoords.polyline}
              />
              {lineChartCoords.pts.map((p, idx) => (
                <g key={idx}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="4.5"
                    fill="#FACC15"
                    stroke="#0B1530"
                    strokeWidth="2"
                  />
                  <text
                    x={p.x}
                    y={lineChartCoords.h - 4}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {p.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* B. Order Status Donut Chart */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Order Status</h2>
            <p className="text-[11px] text-slate-500">Live workflow distribution</p>
          </div>

          <div className="my-3 flex items-center justify-center relative">
            <svg width="132" height="132" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="44" fill="none" stroke="#F1F5F9" strokeWidth="14" />
              {statusBreakdown.segments.map((seg) => (
                <circle
                  key={seg.label}
                  cx="60"
                  cy="60"
                  r={seg.radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={`${seg.dash} ${seg.circumference}`}
                  strokeDashoffset={seg.offset}
                  transform="rotate(-90 60 60)"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xl font-extrabold text-slate-900">{statusBreakdown.total}</span>
              <span className="text-[10px] font-semibold text-slate-500">Tracked</span>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {statusBreakdown.items.map((item) => (
              <div key={item.label} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-slate-700 font-medium">{item.label}</span>
                </div>
                <span className="font-bold text-slate-900">
                  {item.count} <span className="text-slate-400 font-normal">({item.pct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* C. Quetta Delivery Map Panel */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Quetta Delivery Map</h2>
              <p className="text-[11px] text-slate-500">
                Sample hub zones & simulated rider activity
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLiveMapModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[#0B1530] hover:bg-slate-800 text-[#FACC15] text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <Navigation className="w-3 h-3" />
              <span>View Live</span>
            </button>
          </div>

          <div className="mt-3 relative rounded-2xl overflow-hidden border border-slate-200 bg-[#0F1D42]">
            <svg viewBox="0 0 320 175" className="w-full h-44 block">
              {/* Stylized Quetta Roads */}
              <path
                d="M 20 35 L 155 80 L 245 110 M 155 80 L 210 45 M 155 80 L 135 145 M 75 95 L 155 80"
                stroke="#334155"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 155 80 L 245 110"
                stroke="#FACC15"
                strokeWidth="2.5"
                strokeDasharray="5 4"
                fill="none"
              />
              {state.zones.map((z) => {
                const cx = (z.sampleCoords.x / 100) * 300 + 10;
                const cy = (z.sampleCoords.y / 100) * 155 + 10;
                return (
                  <g key={z.id}>
                    <circle cx={cx} cy={cy} r="5.5" fill="#FACC15" stroke="#0B1530" strokeWidth="1.5" />
                    <text
                      x={cx}
                      y={cy - 8}
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="8.5"
                      fontWeight="700"
                    >
                      {z.name}
                    </text>
                  </g>
                );
              })}
              {/* Simulated Rider Marker */}
              <circle cx="198" cy="95" r="7" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
            </svg>
            <div className="bg-slate-950/90 text-[10px] text-slate-300 px-3 py-1.5 flex items-center justify-between">
              <span>Simulated Sample Map Data (No Live GPS)</span>
              <span className="text-[#FACC15] font-bold">
                {state.riders.filter((r) => r.online).length} Riders Active
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Recent Orders Table + 5. Six Quick Action Cards */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Recent Orders Table */}
        <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Recent Orders</h2>
              <p className="text-xs text-slate-500">Latest multi-vendor customer orders in Quetta</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ORDERS')}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs inline-flex items-center gap-1.5 transition"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4 font-bold">Order ID</th>
                  <th className="py-3 px-4 font-bold">Customer</th>
                  <th className="py-3 px-4 font-bold">Amount</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">Order Time</th>
                  <th className="py-3 px-4 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.orders.slice(0, 5).map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4 font-extrabold text-[#0B1530]">{ord.id}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{ord.customerName}</div>
                      <div className="text-[11px] text-slate-500">{ord.deliveryZone}</div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      PKR {ord.totalAmountPkr.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <OrderStatusBadge status={ord.status} />
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">{ord.orderTime}</td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectOrder(ord)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1530] hover:bg-slate-800 text-[#FACC15] font-bold text-[11px] transition"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View Details</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Six Quick Action Cards */}
        <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Quick Actions</h2>
            <p className="text-xs text-slate-500">Jump directly to core admin workflows</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2.5">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.title}
                  type="button"
                  onClick={qa.onClick}
                  className="p-3 rounded-2xl border border-slate-200/90 hover:border-[#0B1530] bg-[#F8FAFC] hover:bg-white flex items-center justify-between gap-3 text-left transition group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${qa.color}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs text-slate-900 group-hover:text-[#0B1530]">
                        {qa.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{qa.desc}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B1530] shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Simulated "View Live" Delivery Map Modal */}
      {liveMapModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden border border-slate-200 shadow-2xl text-xs">
            <div className="p-5 bg-[#0B1530] text-white flex items-center justify-between">
              <div>
                <span className="px-2 py-0.5 rounded bg-[#FACC15] text-[#0B1530] font-extrabold text-[10px]">
                  SIMULATED DISPATCH MAP PREVIEW
                </span>
                <h3 className="text-lg font-extrabold mt-1">
                  Quetta Zone Hubs & Simulated Rider Telemetry
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLiveMapModalOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-semibold">
                Disclaimer: This view displays simulated Quetta zone coordinates and sample rider
                routes for frontend demonstration until a live Maps/GPS SDK is connected.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {state.zones.map((z) => (
                  <div
                    key={z.id}
                    className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-extrabold text-slate-900">{z.name}, Quetta</div>
                      <div className="text-slate-500">{z.hubLandmark}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[#0B1530]">PKR {z.baseFeePkr}</div>
                      <div className="text-[11px] text-emerald-700 font-semibold">
                        ~{z.estMinutes} mins
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. COMPLETE MANAGEMENT PAGES
// ============================================================================

function CustomersManagementPage({
  state,
  setState,
  onNotify
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);

  const filtered = state.customers.filter((c) => {
    const matchStatus = statusFilter === 'ALL' || c.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.zone.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  const toggleCustomerStatus = (cust: CustomerRecord) => {
    const next = cust.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === cust.id ? { ...c, status: next } : c))
    }));
    if (selectedCustomer?.id === cust.id) {
      setSelectedCustomer({ ...cust, status: next });
    }
    onNotify(`Customer ${cust.name} status updated to ${next}.`);
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Customers Management</h1>
          <p className="text-slate-500">
            Search Quetta buyer accounts, review order history, and manage account status
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, zone, ID..."
              className="pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'SUSPENDED')}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
              <th className="py-3 px-4 font-bold">Customer</th>
              <th className="py-3 px-4 font-bold">Contact</th>
              <th className="py-3 px-4 font-bold">Quetta Zone</th>
              <th className="py-3 px-4 font-bold">Orders</th>
              <th className="py-3 px-4 font-bold">Status</th>
              <th className="py-3 px-4 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((c) => {
              const custOrders = state.orders.filter((o) => o.customerId === c.id);
              return (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4">
                    <div className="font-extrabold text-slate-900">{c.name}</div>
                    <div className="text-[11px] text-slate-400">{c.id} • Joined {c.joinedDate}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div>{c.email}</div>
                    <div className="text-slate-500">{c.phone}</div>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-800">{c.zone}</td>
                  <td className="py-3.5 px-4 font-bold">{custOrders.length} orders</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        c.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(c)}
                      className="px-3 py-1.5 rounded-lg bg-[#0B1530] text-[#FACC15] font-bold"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCustomerStatus(c)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-800"
                    >
                      {c.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 border border-slate-200 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400">{selectedCustomer.id}</span>
                <h3 className="text-lg font-extrabold text-slate-900">{selectedCustomer.name}</h3>
                <p className="text-slate-600">{selectedCustomer.address}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-2 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Zone</div>
                <div className="font-bold text-slate-900">{selectedCustomer.zone}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Wallet (Sim)</div>
                <div className="font-bold text-slate-900">
                  PKR {selectedCustomer.walletBalancePkr.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Account Status</div>
                <div className="font-bold text-slate-900">{selectedCustomer.status}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-extrabold text-slate-900">Customer Order History</div>
              {state.orders
                .filter((o) => o.customerId === selectedCustomer.id)
                .map((o) => (
                  <div
                    key={o.id}
                    className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{o.id}</span> • {o.merchantName}
                      <div className="text-slate-500">{o.itemsSummary}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">PKR {o.totalAmountPkr.toLocaleString()}</div>
                      <OrderStatusBadge status={o.status} />
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MerchantsManagementPage({
  state,
  setState,
  onNotify
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
}) {
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'APPROVED' | 'PENDING' | 'REJECTED'>('ALL');
  const [inspectedMerchant, setInspectedMerchant] = useState<MerchantRecord | null>(null);

  const filtered = state.merchants.filter(
    (m) => filterStatus === 'ALL' || m.status === filterStatus
  );

  const updateMerchantApproval = (
    merchant: MerchantRecord,
    status: 'APPROVED' | 'REJECTED'
  ) => {
    setState((prev) => ({
      ...prev,
      merchants: prev.merchants.map((m) =>
        m.id === merchant.id
          ? { ...m, status, verified: status === 'APPROVED' }
          : m
      )
    }));
    onNotify(`Merchant "${merchant.shopName}" marked as ${status}.`);
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Merchants & Verification</h1>
          <p className="text-slate-500">
            Review applications, approve/reject Quetta shops, and inspect catalog performance
          </p>
        </div>
        <div className="flex gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg font-bold ${
                filterStatus === st
                  ? 'bg-[#0B1530] text-[#FACC15]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((m) => {
          const mOrders = state.orders.filter(
            (o) => o.merchantId === m.id && o.status !== 'CANCELLED'
          );
          const mSales = mOrders.reduce((s, o) => s + o.productSalesPkr, 0);
          const mProds = state.products.filter((p) => p.merchantId === m.id);

          return (
            <div
              key={m.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400">
                      {m.id} • {m.category}
                    </span>
                    <h3 className="text-base font-extrabold text-slate-900">{m.shopName}</h3>
                    <div className="text-slate-600">
                      Owner: <strong>{m.ownerName}</strong> ({m.phone})
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                      m.status === 'APPROVED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : m.status === 'PENDING'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {m.status}
                  </span>
                </div>

                <div className="text-slate-500">{m.address}</div>

                <div className="grid grid-cols-3 gap-2 pt-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">Product Sales</div>
                    <div className="font-extrabold text-slate-900">
                      PKR {mSales.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">Orders / Items</div>
                    <div className="font-extrabold text-slate-900">
                      {mOrders.length} / {mProds.length}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">Commission / Rating</div>
                    <div className="font-extrabold text-slate-900">
                      {m.commissionRate}% • ★ {m.rating}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setInspectedMerchant(m)}
                  className="px-3.5 py-2 rounded-xl bg-[#0B1530] text-[#FACC15] font-bold"
                >
                  Inspect Shop & Products
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => updateMerchantApproval(m, 'APPROVED')}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateMerchantApproval(m, 'REJECTED')}
                    className="px-3 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold inline-flex items-center gap-1"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {inspectedMerchant && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 border border-slate-200 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {inspectedMerchant.shopName}
                </h3>
                <p className="text-slate-500">
                  {inspectedMerchant.zone}, Quetta • Prep time ~{inspectedMerchant.prepTimeMins} mins
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedMerchant(null)}
                className="p-2 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              <div className="font-bold text-slate-900">Shop Product Listings</div>
              {state.products
                .filter((p) => p.merchantId === inspectedMerchant.id)
                .map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{p.title}</div>
                      <div className="text-slate-500">Stock: {p.stockQty}</div>
                    </div>
                    <div className="font-extrabold text-slate-900">
                      PKR {p.pricePkr.toLocaleString()}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RidersManagementPage({
  state,
  setState,
  onNotify
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
}) {
  const [selectedRider, setSelectedRider] = useState<RiderRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'VERIFIED' | 'REJECTED'>('ALL');

  const updateVerification = async (rider: RiderRecord, next: 'VERIFIED' | 'PENDING' | 'REJECTED') => {
    const adminToken =
      window.localStorage.getItem('qb_admin_token') || window.localStorage.getItem('qb_token') || undefined;

    if (adminToken) {
      try {
        if (next === 'VERIFIED') {
          onNotify(`Rider ${rider.name} approval must use the strict verification review workflow.`);
          return;
        }
        if (next === 'REJECTED') {
          const reason = window.prompt('Enter the mandatory rejection reason:');
          if (!reason || !reason.trim()) {
            onNotify('A rejection reason is required.');
            return;
          }
          await apiClient.put(`/admin/riders/${rider.id}/status`, { status: 'REJECTED', reason }, adminToken);
        } else {
          await apiClient.put(`/admin/riders/${rider.id}/status`, { status: 'PENDING' }, adminToken);
        }
      } catch (err: any) {
        onNotify(`Failed to update rider ${rider.name}: ${err?.message || 'API error'}`);
        return;
      }
    }

    setState((prev) => ({
      ...prev,
      riders: prev.riders.map((r) =>
        r.id === rider.id ? { ...r, verificationStatus: next } : r
      )
    }));
    onNotify(`Rider ${rider.name} verification status: ${next}.`);
  };

  const toggleVerification = (rider: RiderRecord) => {
    const next = rider.verificationStatus === 'VERIFIED' ? 'PENDING' : 'VERIFIED';
    updateVerification(rider, next);
  };

  const toggleOnline = (rider: RiderRecord) => {
    setState((prev) => ({
      ...prev,
      riders: prev.riders.map((r) => (r.id === rider.id ? { ...r, online: !r.online } : r))
    }));
    onNotify(`Rider ${rider.name} is now ${!rider.online ? 'ONLINE' : 'OFFLINE'}.`);
  };

  const filteredRiders = state.riders.filter(
    (r) => statusFilter === 'ALL' || r.verificationStatus === statusFilter
  );

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Riders Fleet & Verification</h1>
          <p className="text-slate-500">
            Verify rider applications, inspect vehicles, toggle online availability, and review trips
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'PENDING', 'VERIFIED', 'REJECTED'] as const).map((tab) => {
            const count =
              tab === 'ALL'
                ? state.riders.length
                : state.riders.filter((r) => r.verificationStatus === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                  statusFilter === tab
                    ? 'bg-[#0B1530] text-[#FACC15] border-[#0B1530]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                {tab === 'PENDING' ? `Pending Applications (${count})` : `${tab} (${count})`}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredRiders.map((r) => {
          const assigned = state.orders.filter(
            (o) => o.riderId === r.id && !['DELIVERED', 'CANCELLED'].includes(o.status)
          );
          return (
            <div
              key={r.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-slate-400">
                    {r.id} • CNIC: {r.cnicMasked}
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900">{r.name}</h3>
                  <div className="text-slate-600">
                    {r.vehicleType} ({r.plateNumber}) • Zone: <strong>{r.zone}</strong>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                      r.verificationStatus === 'VERIFIED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {r.verificationStatus}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleOnline(r)}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                      r.online ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    <Power className="w-2.5 h-2.5" />
                    <span>{r.online ? 'ONLINE' : 'OFFLINE'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] text-slate-500">Active Jobs</div>
                  <div className="font-extrabold text-slate-900">{assigned.length}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] text-slate-500">Completed Trips</div>
                  <div className="font-extrabold text-slate-900">{r.completedTrips}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] text-slate-500">Rider Earnings</div>
                  <div className="font-extrabold text-slate-900">
                    PKR {r.earningsPkr.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedRider(r)}
                  className="px-3.5 py-2 rounded-xl bg-[#0B1530] text-[#FACC15] font-bold"
                >
                  Deliveries & History
                </button>
                <div className="flex items-center gap-2">
                  {r.verificationStatus !== 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() => updateVerification(r, 'REJECTED')}
                      className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 font-bold text-rose-700"
                    >
                      Reject
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleVerification(r)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-900"
                  >
                    {r.verificationStatus === 'VERIFIED' ? 'Set Pending' : 'Verify Rider'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {selectedRider && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 border border-slate-200 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {selectedRider.name} — Delivery Log
                </h3>
                <p className="text-slate-500">
                  {selectedRider.vehicleType} • {selectedRider.plateNumber} • Rating ★{' '}
                  {selectedRider.rating}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRider(null)}
                className="p-2 rounded-xl bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {state.orders.filter((o) => o.riderId === selectedRider.id).length === 0 ? (
                <p className="text-slate-500">No assigned orders in current state.</p>
              ) : (
                state.orders
                  .filter((o) => o.riderId === selectedRider.id)
                  .map((o) => (
                    <div
                      key={o.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          {o.id} ({o.pickupZone} → {o.deliveryZone})
                        </div>
                        <div className="text-slate-500">{o.itemsSummary}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-emerald-700">Fee: PKR {o.deliveryFeePkr}</div>
                        <OrderStatusBadge status={o.status} />
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProductsManagementPage({
  state,
  setState,
  onNotify,
  initialAddModalOpen,
  onClearAddModalFlag
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
  initialAddModalOpen: boolean;
  onClearAddModalFlag: () => void;
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [addModalOpen, setAddModalOpen] = useState(initialAddModalOpen);

  useEffect(() => {
    if (initialAddModalOpen) {
      setAddModalOpen(true);
      onClearAddModalFlag();
    }
  }, [initialAddModalOpen, onClearAddModalFlag]);

  const [newTitle, setNewTitle] = useState('');
  const [newMerchantId, setNewMerchantId] = useState(state.merchants[0]?.id || 'MCH-201');
  const [newCategory, setNewCategory] = useState('Food & Restaurants');
  const [newPrice, setNewPrice] = useState(1250);
  const [newStock, setNewStock] = useState(15);

  const categories = ['ALL', ...Array.from(new Set(state.products.map((p) => p.category)))];

  const filtered = state.products.filter((p) => {
    const matchCat = categoryFilter === 'ALL' || p.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.merchantName.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || newPrice <= 0) {
      onNotify('Enter a valid product title and price.');
      return;
    }
    const merchant =
      state.merchants.find((m) => m.id === newMerchantId) || state.merchants[0];
    const created: ProductRecord = {
      id: `PRD-${Math.floor(500 + Math.random() * 490)}`,
      title: newTitle.trim(),
      merchantId: merchant.id,
      merchantName: merchant.shopName,
      category: newCategory,
      pricePkr: Number(newPrice),
      stockQty: Math.max(0, Number(newStock) || 0),
      available: Number(newStock) > 0,
      approvalStatus: 'APPROVED',
      thumb: makeProductThumb(newTitle.trim(), '#0B1530', '#FACC15')
    };
    setState((prev) => ({ ...prev, products: [created, ...prev.products] }));
    setNewTitle('');
    setAddModalOpen(false);
    onNotify(`Added product "${created.title}" under ${merchant.shopName}.`);
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Products Catalog & Moderation</h1>
          <p className="text-slate-500">
            Approve vendor items, toggle stock availability, or add new marketplace products
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products or shop..."
              className="pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white w-48"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
              <th className="py-3 px-4 font-bold">Product</th>
              <th className="py-3 px-4 font-bold">Merchant</th>
              <th className="py-3 px-4 font-bold">Category</th>
              <th className="py-3 px-4 font-bold">Price</th>
              <th className="py-3 px-4 font-bold">Availability</th>
              <th className="py-3 px-4 font-bold">Moderation</th>
              <th className="py-3 px-4 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="py-3.5 px-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={p.thumb}
                      alt={p.title}
                      className="w-10 h-10 rounded-xl object-cover shrink-0"
                    />
                    <div>
                      <div className="font-extrabold text-slate-900">{p.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.id} • Stock: {p.stockQty}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="py-3.5 px-4 font-semibold text-slate-800">{p.merchantName}</td>
                <td className="py-3.5 px-4 text-slate-600">{p.category}</td>
                <td className="py-3.5 px-4 font-extrabold text-slate-900">
                  PKR {p.pricePkr.toLocaleString()}
                </td>
                <td className="py-3.5 px-4">
                  <button
                    type="button"
                    onClick={() => {
                      setState((prev) => ({
                        ...prev,
                        products: prev.products.map((item) =>
                          item.id === p.id ? { ...item, available: !item.available } : item
                        )
                      }));
                      onNotify(`Toggled availability for "${p.title}".`);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                      p.available
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {p.available ? 'Available' : 'Unavailable'}
                  </button>
                </td>
                <td className="py-3.5 px-4">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                      p.approvalStatus === 'APPROVED'
                        ? 'bg-blue-100 text-blue-800'
                        : p.approvalStatus === 'PENDING'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {p.approvalStatus}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-right space-x-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setState((prev) => ({
                        ...prev,
                        products: prev.products.map((item) =>
                          item.id === p.id ? { ...item, approvalStatus: 'APPROVED' } : item
                        )
                      }));
                      onNotify(`Approved "${p.title}".`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setState((prev) => ({
                        ...prev,
                        products: prev.products.map((item) =>
                          item.id === p.id ? { ...item, approvalStatus: 'REJECTED' } : item
                        )
                      }));
                      onNotify(`Rejected "${p.title}".`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-800 font-bold"
                  >
                    Reject
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddProduct}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Add New Product Listing</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Product Title *</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Quetta Special Kabuli Pulao Family Pack"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Assign Merchant</label>
              <select
                value={newMerchantId}
                onChange={(e) => setNewMerchantId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                {state.merchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.shopName} ({m.zone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                {[
                  'Food & Restaurants',
                  'Groceries & Supermarkets',
                  'Electronics & Accessories',
                  'Pharmacy & Wellness',
                  'Specialty & Dry Fruits',
                  'Fashion & Clothing'
                ].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Price (PKR)</label>
                <input
                  type="number"
                  min={50}
                  value={newPrice}
                  onChange={(e) => setNewPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Initial Stock</label>
                <input
                  type="number"
                  min={0}
                  value={newStock}
                  onChange={(e) => setNewStock(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold"
            >
              Publish Product to State
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function OrdersManagementPage({
  state,
  setState,
  onNotify,
  onInspectOrder
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
  onInspectOrder: (order: OrderRecord) => void;
}) {
  const [statusTab, setStatusTab] = useState<'ALL' | OrderStatus>('ALL');
  const [search, setSearch] = useState('');

  const statusTabs: { id: 'ALL' | OrderStatus; label: string }[] = [
    { id: 'ALL', label: 'All Orders' },
    { id: 'PENDING', label: 'Pending' },
    { id: 'CONFIRMED', label: 'Confirmed' },
    { id: 'PREPARING', label: 'Preparing' },
    { id: 'READY_FOR_PICKUP', label: 'Ready for Pickup' },
    { id: 'ASSIGNED', label: 'Assigned' },
    { id: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
    { id: 'DELIVERED', label: 'Completed' },
    { id: 'CANCELLED', label: 'Cancelled' }
  ];

  const filtered = state.orders.filter((o) => {
    const matchTab = statusTab === 'ALL' || o.status === statusTab;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      o.id.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.merchantName.toLowerCase().includes(q) ||
      o.deliveryZone.toLowerCase().includes(q);
    return matchTab && matchQ;
  });

  const handleStatusChange = (orderId: string, nextStatus: OrderStatus) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    }));
    onNotify(`Order ${orderId} status updated to ${nextStatus.replace(/_/g, ' ')}.`);
  };

  const handleAssignRider = (orderId: string, riderId: string) => {
    const rider = state.riders.find((r) => r.id === riderId) || null;
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              riderId: rider ? rider.id : null,
              riderName: rider ? rider.name : null,
              status: rider && o.status === 'PENDING' ? 'ASSIGNED' : o.status
            }
          : o
      )
    }));
    if (rider) {
      onNotify(`Assigned rider ${rider.name} to ${orderId}.`);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Orders Management</h1>
          <p className="text-slate-500">
            Filter orders across all stages, update statuses, and assign Quetta riders
          </p>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, customer, shop..."
            className="pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white w-64"
          />
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {statusTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStatusTab(t.id)}
            className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap border transition ${
              statusTab === t.id
                ? 'bg-[#0B1530] text-[#FACC15] border-[#0B1530]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
              <th className="py-3 px-4 font-bold">Order ID</th>
              <th className="py-3 px-4 font-bold">Customer & Zone</th>
              <th className="py-3 px-4 font-bold">Merchant</th>
              <th className="py-3 px-4 font-bold">Amount</th>
              <th className="py-3 px-4 font-bold">Rider Assignment</th>
              <th className="py-3 px-4 font-bold">Status Control</th>
              <th className="py-3 px-4 font-bold text-right">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((ord) => (
              <tr key={ord.id} className="hover:bg-slate-50">
                <td className="py-3.5 px-4">
                  <div className="font-extrabold text-[#0B1530]">{ord.id}</div>
                  <div className="text-[10px] text-slate-400">{ord.orderTime}</div>
                </td>
                <td className="py-3.5 px-4">
                  <div className="font-bold text-slate-900">{ord.customerName}</div>
                  <div className="text-slate-500">
                    {ord.pickupZone} → <strong>{ord.deliveryZone}</strong>
                  </div>
                </td>
                <td className="py-3.5 px-4 font-semibold text-slate-800">{ord.merchantName}</td>
                <td className="py-3.5 px-4 font-extrabold text-slate-900">
                  PKR {ord.totalAmountPkr.toLocaleString()}
                </td>
                <td className="py-3.5 px-4">
                  <select
                    value={ord.riderId || ''}
                    onChange={(e) => handleAssignRider(ord.id, e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="">-- Unassigned --</option>
                    {state.riders.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.zone})
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-3.5 px-4">
                  <select
                    value={ord.status}
                    onChange={(e) => handleStatusChange(ord.id, e.target.value as OrderStatus)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                  >
                    {(
                      [
                        'PENDING',
                        'CONFIRMED',
                        'PREPARING',
                        'READY_FOR_PICKUP',
                        'ASSIGNED',
                        'OUT_FOR_DELIVERY',
                        'DELIVERED',
                        'CANCELLED'
                      ] as OrderStatus[]
                    ).map((st) => (
                      <option key={st} value={st}>
                        {st.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-3.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => onInspectOrder(ord)}
                    className="px-3 py-1.5 rounded-lg bg-[#0B1530] text-[#FACC15] font-bold"
                  >
                    Details
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DeliveryManagementPage({
  state,
  setState,
  onNotify
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
}) {
  const unassigned = state.orders.filter(
    (o) => !o.riderId && !['DELIVERED', 'CANCELLED'].includes(o.status)
  );
  const activeDeliveries = state.orders.filter(
    (o) => Boolean(o.riderId) && !['DELIVERED', 'CANCELLED'].includes(o.status)
  );
  const completedDeliveries = state.orders.filter((o) => o.status === 'DELIVERED');
  const availableRiders = state.riders.filter(
    (r) => r.online && r.verificationStatus === 'VERIFIED'
  );

  const assignRiderToJob = (orderId: string, riderId: string) => {
    const rider = state.riders.find((r) => r.id === riderId);
    if (!rider) return;
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? { ...o, riderId: rider.id, riderName: rider.name, status: 'ASSIGNED' }
          : o
      )
    }));
    onNotify(`Dispatched ${rider.name} to order ${orderId}.`);
  };

  const updateZoneFee = (zoneId: string, newFee: number) => {
    setState((prev) => ({
      ...prev,
      zones: prev.zones.map((z) =>
        z.id === zoneId ? { ...z, baseFeePkr: Math.max(50, newFee) } : z
      )
    }));
  };

  return (
    <div className="space-y-6 text-xs">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Delivery Management & Quetta Zones
        </h1>
        <p className="text-slate-500">
          Assign online riders to unassigned orders, monitor active trips, and configure zone fees
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Unassigned Deliveries */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">
              Unassigned Deliveries ({unassigned.length})
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-bold text-[10px]">
              Needs Rider
            </span>
          </div>
          {unassigned.length === 0 ? (
            <p className="text-slate-500 py-4">All active orders have assigned riders.</p>
          ) : (
            unassigned.map((ord) => (
              <div
                key={ord.id}
                className="p-3.5 rounded-2xl bg-orange-50/70 border border-orange-200 space-y-2"
              >
                <div className="flex justify-between font-extrabold text-slate-900">
                  <span>{ord.id}</span>
                  <span>Fee: PKR {ord.deliveryFeePkr}</span>
                </div>
                <div className="text-slate-700">
                  {ord.pickupZone} → <strong>{ord.deliveryZone}</strong>
                </div>
                <select
                  defaultValue=""
                  onChange={(e) => assignRiderToJob(ord.id, e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  <option value="" disabled>
                    Assign Available Rider...
                  </option>
                  {availableRiders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.zone} • {r.plateNumber})
                    </option>
                  ))}
                </select>
              </div>
            ))
          )}
        </div>

        {/* Active Deliveries */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">
              Active Deliveries ({activeDeliveries.length})
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px]">
              In Transit
            </span>
          </div>
          {activeDeliveries.map((ord) => (
            <div
              key={ord.id}
              className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-1.5"
            >
              <div className="flex justify-between items-center">
                <span className="font-extrabold text-slate-900">{ord.id}</span>
                <OrderStatusBadge status={ord.status} />
              </div>
              <div className="text-slate-600">
                Rider: <strong>{ord.riderName}</strong>
              </div>
              <div className="text-slate-500">
                {ord.pickupZone} → {ord.deliveryZone}
              </div>
            </div>
          ))}
        </div>

        {/* Available Riders & Completed Count */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">
              Available Riders ({availableRiders.length})
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
              {completedDeliveries.length} Completed
            </span>
          </div>
          {availableRiders.map((r) => (
            <div
              key={r.id}
              className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-slate-900">{r.name}</div>
                <div className="text-slate-500">
                  {r.zone} • {r.vehicleType}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                Online
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Quetta Delivery Zones & Fee Configuration */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            Quetta Delivery Zones & Base Fee Configuration (PKR)
          </h2>
          <p className="text-slate-500">
            Adjust zone delivery rates and active coverage across Quetta
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {state.zones.map((z) => (
            <div
              key={z.id}
              className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-slate-900">{z.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setState((prev) => ({
                      ...prev,
                      zones: prev.zones.map((zone) =>
                        zone.id === z.id ? { ...zone, active: !zone.active } : zone
                      )
                    }));
                    onNotify(`Toggled delivery coverage for ${z.name}.`);
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    z.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {z.active ? 'Active' : 'Paused'}
                </button>
              </div>
              <div className="text-slate-500">{z.hubLandmark}</div>
              <div className="flex items-center justify-between pt-1">
                <span className="font-semibold text-slate-700">Base Fee (PKR):</span>
                <input
                  type="number"
                  min={50}
                  step={10}
                  value={z.baseFeePkr}
                  onChange={(e) => updateZoneFee(z.id, Number(e.target.value))}
                  className="w-24 px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-extrabold text-right"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TransactionsLedgerPage({
  state,
  setState,
  onNotify
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
}) {
  const validOrders = state.orders.filter((o) => o.status !== 'CANCELLED');

  // Strict financial separation: Product Sales, Merchant Earnings, Rider Earnings, Platform Revenue
  const totalOrderAmounts = validOrders.reduce((s, o) => s + o.totalAmountPkr, 0);
  const totalProductSales = validOrders.reduce((s, o) => s + o.productSalesPkr, 0);
  const totalDeliveryCharges = validOrders.reduce((s, o) => s + o.deliveryFeePkr, 0);
  const totalServiceFees = validOrders.reduce((s, o) => s + o.serviceFeePkr, 0);

  const commissionBreakdown = validOrders.map((o) => {
    const merchant = state.merchants.find((m) => m.id === o.merchantId);
    const rate = merchant ? merchant.commissionRate : state.settings.defaultCommissionPct;
    const commissionPkr = Math.round((o.productSalesPkr * rate) / 100);
    const merchantNetPkr = o.productSalesPkr - commissionPkr;
    const riderPayoutPkr = o.deliveryFeePkr;
    const platformNetPkr = commissionPkr + o.serviceFeePkr;
    return {
      order: o,
      rate,
      commissionPkr,
      merchantNetPkr,
      riderPayoutPkr,
      platformNetPkr
    };
  });

  const totalMerchantCommissions = commissionBreakdown.reduce((s, r) => s + r.commissionPkr, 0);
  const totalMerchantSettlements = commissionBreakdown.reduce((s, r) => s + r.merchantNetPkr, 0);
  const totalRiderEarnings = commissionBreakdown.reduce((s, r) => s + r.riderPayoutPkr, 0);
  const totalPlatformRevenue = totalMerchantCommissions + totalServiceFees;

  const toggleSimulatedPayment = (orderId: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              paymentStatus:
                o.paymentStatus === 'SETTLED_SIM' ? 'PENDING_COD' : 'SETTLED_SIM'
            }
          : o
      )
    }));
    onNotify(`Toggled simulated payment status for ${orderId}.`);
  };

  return (
    <div className="space-y-6 text-xs">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Transactions & Financial Separation (Simulated PKR)
        </h1>
        <p className="text-slate-500">
          Separate tracking of gross order amounts, product sales, merchant payouts, rider
          earnings, and platform revenue
        </p>
      </div>

      {/* Separated Ledger Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-slate-500 font-semibold">Gross Order Volume</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">
            PKR {totalOrderAmounts.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Product Sales: PKR {totalProductSales.toLocaleString()}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm">
          <div className="text-emerald-800 font-semibold">Merchant Net Settlements</div>
          <div className="text-xl font-extrabold text-emerald-900 mt-1">
            PKR {totalMerchantSettlements.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            After PKR {totalMerchantCommissions.toLocaleString()} commission
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-purple-200 p-4 shadow-sm">
          <div className="text-purple-800 font-semibold">Rider Delivery Earnings</div>
          <div className="text-xl font-extrabold text-purple-900 mt-1">
            PKR {totalRiderEarnings.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            100% of Delivery Charges (PKR {totalDeliveryCharges.toLocaleString()})
          </div>
        </div>

        <div className="bg-[#0B1530] text-white rounded-2xl p-4 shadow-sm">
          <div className="text-[#FACC15] font-semibold">Platform Net Revenue</div>
          <div className="text-xl font-extrabold mt-1">
            PKR {totalPlatformRevenue.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-300 mt-1">
            Commissions + Service Fees (PKR {totalServiceFees.toLocaleString()})
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
              <th className="py-3 px-4 font-bold">Order ID</th>
              <th className="py-3 px-4 font-bold">Order Total</th>
              <th className="py-3 px-4 font-bold">Product Sales</th>
              <th className="py-3 px-4 font-bold">Merchant Payout</th>
              <th className="py-3 px-4 font-bold">Rider Earning</th>
              <th className="py-3 px-4 font-bold">Platform Rev.</th>
              <th className="py-3 px-4 font-bold">Simulated Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {commissionBreakdown.map((row) => (
              <tr key={row.order.id} className="hover:bg-slate-50">
                <td className="py-3.5 px-4">
                  <div className="font-extrabold text-[#0B1530]">{row.order.id}</div>
                  <div className="text-[11px] text-slate-500">{row.order.merchantName}</div>
                </td>
                <td className="py-3.5 px-4 font-bold text-slate-900">
                  PKR {row.order.totalAmountPkr.toLocaleString()}
                </td>
                <td className="py-3.5 px-4">PKR {row.order.productSalesPkr.toLocaleString()}</td>
                <td className="py-3.5 px-4 font-bold text-emerald-700">
                  PKR {row.merchantNetPkr.toLocaleString()}{' '}
                  <span className="text-[10px] text-slate-400">(-{row.rate}%)</span>
                </td>
                <td className="py-3.5 px-4 font-bold text-purple-700">
                  PKR {row.riderPayoutPkr.toLocaleString()}
                </td>
                <td className="py-3.5 px-4 font-extrabold text-[#0B1530]">
                  PKR {row.platformNetPkr.toLocaleString()}
                </td>
                <td className="py-3.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSimulatedPayment(row.order.id)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                      row.order.paymentStatus === 'SETTLED_SIM'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {row.order.paymentStatus === 'SETTLED_SIM'
                      ? 'Settled (Simulated)'
                      : 'Pending COD (Simulated)'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CouponsManagementPage({
  state,
  setState,
  onNotify
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED_PKR'>('PERCENT');
  const [discountValue, setDiscountValue] = useState(10);
  const [minOrderPkr, setMinOrderPkr] = useState(1500);
  const [validUntil, setValidUntil] = useState('2026-12-31');

  const handleSaveCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !title.trim()) {
      onNotify('Enter coupon code and title.');
      return;
    }
    if (editingId) {
      setState((prev) => ({
        ...prev,
        coupons: prev.coupons.map((c) =>
          c.id === editingId
            ? {
                ...c,
                code: code.trim().toUpperCase(),
                title: title.trim(),
                discountType,
                discountValue: Number(discountValue),
                minOrderPkr: Number(minOrderPkr),
                validUntil
              }
            : c
        )
      }));
      setEditingId(null);
      onNotify(`Updated coupon ${code.trim().toUpperCase()}.`);
    } else {
      const created: CouponRecord = {
        id: `CPN-${Math.floor(10 + Math.random() * 89)}`,
        code: code.trim().toUpperCase(),
        title: title.trim(),
        discountType,
        discountValue: Number(discountValue),
        minOrderPkr: Number(minOrderPkr),
        validFrom: '2026-11-20',
        validUntil,
        usageCount: 0,
        active: true
      };
      setState((prev) => ({ ...prev, coupons: [created, ...prev.coupons] }));
      onNotify(`Created coupon ${created.code}.`);
    }
    setCode('');
    setTitle('');
  };

  const startEditCoupon = (c: CouponRecord) => {
    setEditingId(c.id);
    setCode(c.code);
    setTitle(c.title);
    setDiscountType(c.discountType);
    setDiscountValue(c.discountValue);
    setMinOrderPkr(c.minOrderPkr);
    setValidUntil(c.validUntil);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
      <form
        onSubmit={handleSaveCoupon}
        className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 h-fit"
      >
        <h2 className="text-base font-extrabold text-slate-900">
          {editingId ? 'Edit Coupon Offer' : 'Create Coupon & Promo Offer'}
        </h2>
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Promo Code (e.g., QUETTA20) *"
          className="w-full px-3 py-2 rounded-xl border border-slate-300 uppercase font-bold"
        />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Offer Title *"
          className="w-full px-3 py-2 rounded-xl border border-slate-300"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FIXED_PKR')}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
          >
            <option value="PERCENT">Percentage (%)</option>
            <option value="FIXED_PKR">Fixed Amount (PKR)</option>
          </select>
          <input
            type="number"
            min={1}
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-slate-300 font-bold"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">
              Min Order (PKR)
            </label>
            <input
              type="number"
              min={0}
              value={minOrderPkr}
              onChange={(e) => setMinOrderPkr(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Valid Until</label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            className="flex-1 py-2.5 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold"
          >
            {editingId ? 'Update Coupon' : '+ Save Coupon'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setCode('');
                setTitle('');
              }}
              className="px-3 py-2.5 rounded-xl bg-slate-100 font-bold"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {state.coupons.map((c) => (
          <div
            key={c.id}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#0B1530] text-[#FACC15] font-extrabold">
                  {c.code}
                </span>
                <span className="font-extrabold text-sm text-slate-900">{c.title}</span>
              </div>
              <div className="text-slate-500 mt-1">
                Discount:{' '}
                <strong>
                  {c.discountType === 'PERCENT'
                    ? `${c.discountValue}%`
                    : `PKR ${c.discountValue}`}
                </strong>{' '}
                • Min Order: PKR {c.minOrderPkr.toLocaleString()} • Valid until {c.validUntil} • Used{' '}
                {c.usageCount}×
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startEditCoupon(c)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800"
                aria-label={`Edit ${c.code}`}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setState((prev) => ({
                    ...prev,
                    coupons: prev.coupons.map((cp) =>
                      cp.id === c.id ? { ...cp, active: !cp.active } : cp
                    )
                  }));
                  onNotify(`Coupon ${c.code} ${!c.active ? 'activated' : 'deactivated'}.`);
                }}
                className={`px-3 py-1.5 rounded-xl font-extrabold ${
                  c.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {c.active ? 'Active' : 'Inactive'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportsAnalyticsPage({
  state,
  onNotify
}: {
  state: AdminAppState;
  onNotify: (msg: string) => void;
}) {
  const [reportTab, setReportTab] = useState<
    'SALES' | 'ORDERS' | 'MERCHANTS' | 'RIDERS' | 'REVENUE'
  >('SALES');

  const validOrders = state.orders.filter((o) => o.status !== 'CANCELLED');

  const zoneSales = state.zones.map((z) => {
    const amount = validOrders
      .filter((o) => o.deliveryZone === z.name)
      .reduce((s, o) => s + o.totalAmountPkr, 0);
    return { label: z.name, value: amount };
  });
  const maxZoneSale = Math.max(...zoneSales.map((z) => z.value), 1);

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Marketplace Reports</h1>
          <p className="text-slate-500">
            Sales, order completion, merchant, rider, and platform revenue summaries
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNotify(`Exported ${reportTab} report summary (simulated CSV).`)}
          className="px-4 py-2 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Report</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'SALES', label: 'Sales Reports' },
            { id: 'ORDERS', label: 'Order Reports' },
            { id: 'MERCHANTS', label: 'Merchant Reports' },
            { id: 'RIDERS', label: 'Rider Reports' },
            { id: 'REVENUE', label: 'Revenue Reports' }
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setReportTab(t.id)}
            className={`px-3.5 py-2 rounded-xl font-bold border ${
              reportTab === t.id
                ? 'bg-[#0B1530] text-[#FACC15] border-[#0B1530]'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {reportTab === 'SALES' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">
            Sales Volume by Quetta Delivery Zone (PKR)
          </h2>
          <div className="space-y-3">
            {zoneSales.map((z) => (
              <div key={z.label} className="space-y-1">
                <div className="flex justify-between font-bold">
                  <span>{z.label}</span>
                  <span>PKR {z.value.toLocaleString()}</span>
                </div>
                <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0B1530]"
                    style={{ width: `${Math.max(6, Math.round((z.value / maxZoneSale) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {reportTab === 'ORDERS' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-slate-500">Total Orders</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{state.orders.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-slate-500">Delivered</div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">
              {state.orders.filter((o) => o.status === 'DELIVERED').length}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-slate-500">In Progress</div>
            <div className="text-2xl font-extrabold text-blue-700 mt-1">
              {
                state.orders.filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status))
                  .length
              }
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-slate-500">Cancelled</div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1">
              {state.orders.filter((o) => o.status === 'CANCELLED').length}
            </div>
          </div>
        </div>
      )}

      {reportTab === 'MERCHANTS' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5">
          {state.merchants.map((m) => {
            const sales = validOrders
              .filter((o) => o.merchantId === m.id)
              .reduce((s, o) => s + o.productSalesPkr, 0);
            return (
              <div
                key={m.id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
              >
                <div>
                  <div className="font-extrabold text-slate-900">{m.shopName}</div>
                  <div className="text-slate-500">
                    {m.zone} • Commission {m.commissionRate}%
                  </div>
                </div>
                <div className="font-extrabold text-slate-900">PKR {sales.toLocaleString()}</div>
              </div>
            );
          })}
        </div>
      )}

      {reportTab === 'RIDERS' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5">
          {state.riders.map((r) => (
            <div
              key={r.id}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
            >
              <div>
                <div className="font-extrabold text-slate-900">{r.name}</div>
                <div className="text-slate-500">
                  {r.vehicleType} • {r.completedTrips} trips
                </div>
              </div>
              <div className="font-extrabold text-purple-800">
                PKR {r.earningsPkr.toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {reportTab === 'REVENUE' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-2">
          <h2 className="text-base font-extrabold text-slate-900">
            Platform Revenue Composition (Simulated)
          </h2>
          <p className="text-slate-600">
            Total Service Fees Collected:{' '}
            <strong>
              PKR {validOrders.reduce((s, o) => s + o.serviceFeePkr, 0).toLocaleString()}
            </strong>
          </p>
          <p className="text-slate-600">
            Estimated Merchant Commissions:{' '}
            <strong>
              PKR{' '}
              {validOrders
                .reduce(
                  (s, o) =>
                    s + Math.round((o.productSalesPkr * state.settings.defaultCommissionPct) / 100),
                  0
                )
                .toLocaleString()}
            </strong>
          </p>
        </div>
      )}
    </div>
  );
}

function ComplaintsManagementPage({
  state,
  setState,
  onNotify
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
}) {
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'CUSTOMER' | 'MERCHANT' | 'RIDER'>('ALL');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const filtered = state.complaints.filter(
    (c) => sourceFilter === 'ALL' || c.sourceType === sourceFilter
  );

  const resolveComplaint = (id: string) => {
    const resText = notes[id]?.trim() || 'Resolved by BazaarQuetta Operations Team.';
    setState((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) =>
        c.id === id ? { ...c, status: 'RESOLVED', adminResolution: resText } : c
      )
    }));
    onNotify(`Complaint ${id} marked as RESOLVED.`);
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Complaints & Dispute Desk</h1>
          <p className="text-slate-500">
            Manage complaints submitted by customers, merchants, and riders
          </p>
        </div>
        <div className="flex gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          {(['ALL', 'CUSTOMER', 'MERCHANT', 'RIDER'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-3 py-1.5 rounded-lg font-bold ${
                sourceFilter === src
                  ? 'bg-[#0B1530] text-[#FACC15]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {src}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((c) => (
          <div
            key={c.id}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-slate-900">{c.id}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px]">
                  {c.sourceType}
                </span>
                <span className="font-bold text-slate-800">{c.actorName}</span>
                <span className="text-slate-400">• Order {c.orderId}</span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  c.status === 'RESOLVED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {c.status}
              </span>
            </div>

            <div>
              <div className="font-bold text-slate-900">{c.subject}</div>
              <p className="text-slate-600 mt-0.5">{c.description}</p>
            </div>

            {c.status !== 'RESOLVED' ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <input
                  type="text"
                  value={notes[c.id] || ''}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  placeholder="Enter admin resolution note..."
                  className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-300"
                />
                <button
                  type="button"
                  onClick={() => resolveComplaint(c.id)}
                  className="px-4 py-2 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold"
                >
                  Resolve Ticket
                </button>
              </div>
            ) : (
              <div className="text-emerald-700 font-semibold">
                Resolution: {c.adminResolution}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SystemSettingsPage({
  state,
  setState,
  onNotify,
  onResetAll
}: {
  state: AdminAppState;
  setState: React.Dispatch<React.SetStateAction<AdminAppState>>;
  onNotify: (msg: string) => void;
  onResetAll: () => void;
}) {
  const [form, setForm] = useState<PlatformSettings>(state.settings);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setState((prev) => ({ ...prev, settings: form }));
    onNotify('System settings saved to local browser state.');
  };

  return (
    <div className="max-w-3xl space-y-6 text-xs">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">System Settings</h1>
        <p className="text-slate-500">
          Configure platform identity, default Quetta commission/service rates, and sandbox controls
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Admin Brand Title</label>
            <input
              type="text"
              value={form.brandName}
              onChange={(e) => setForm({ ...form, brandName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Operating City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Support Phone</label>
            <input
              type="text"
              value={form.supportPhone}
              onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Quetta Operating Hours</label>
            <input
              type="text"
              value={form.operatingHours}
              onChange={(e) => setForm({ ...form, operatingHours: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">
              Default Merchant Commission (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={form.defaultCommissionPct}
              onChange={(e) =>
                setForm({ ...form, defaultCommissionPct: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">
              Platform Service Fee (PKR)
            </label>
            <input
              type="number"
              min={0}
              value={form.defaultServiceFeePkr}
              onChange={(e) =>
                setForm({ ...form, defaultServiceFeePkr: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 font-semibold text-slate-700 pt-1">
          <input
            type="checkbox"
            checked={form.autoAssignRiders}
            onChange={(e) => setForm({ ...form, autoAssignRiders: e.target.checked })}
          />
          <span>Enable auto-suggestion for nearest online Quetta rider</span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold"
          >
            Save Configuration
          </button>

          <button
            type="button"
            onClick={onResetAll}
            className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold inline-flex items-center gap-1.5 border border-rose-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Temporary Demo Data</span>
          </button>
        </div>
      </form>
    </div>
  );
}

// ============================================================================
// 7. MAIN ADMIN APPLICATION SHELL (SIDEBAR, TOPBAR, MODALS)
// ============================================================================

function isVerifiedAdminContext(token?: string, user?: any): boolean {
  if (!token || !user || user.isSuspended || user.isDeleted || !user.adminAccount || user.mfaEnabled !== true) {
    return false;
  }
  const roles: string[] = Array.isArray(user.roles) ? user.roles : [user.role];
  return roles.includes('ADMIN') || roles.includes('SUPER_ADMIN');
}

export function App({ token, user }: { token?: string; user?: any } = {}) {
  const verifiedAdmin = isVerifiedAdminContext(token, user);
  const [state, setState] = useState<AdminAppState>(() => ({
    ...loadInitialState(),
    isAuthenticated: verifiedAdmin,
    ...(verifiedAdmin
      ? {
          adminUser: {
            name: user?.adminAccount?.fullName || user?.email || 'Administrator',
            role: user?.role === 'SUPER_ADMIN' || user?.roles?.includes('SUPER_ADMIN') ? 'Super Admin' : 'Admin',
            email: user?.email || ''
          }
        }
      : {})
  }));
  const [activePage, setActivePage] = useState<AdminPageId>('DASHBOARD');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [inspectedOrder, setInspectedOrder] = useState<OrderRecord | null>(null);
  const [triggerAddProduct, setTriggerAddProduct] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!verifiedAdmin || !token) return;
    // Sync with Live MySQL Backend using strictly verified admin token
    async function syncWithBackend() {
      try {
        const adminToken = token;
        const [dashRes, shopsRes, prodRes, ridersRes] = await Promise.all([
          apiClient.get('/admin/dashboard', adminToken).catch(() => null),
          apiClient.get('/shops').catch(() => null),
          apiClient.get('/products').catch(() => null),
          apiClient.get('/admin/riders?limit=100', adminToken).catch(() => null)
        ]);

        if (ridersRes?.success && Array.isArray(ridersRes.data)) {
          setState((prev) => ({
            ...prev,
            riders: ridersRes.data.map((r: any) => ({
              id: r.id,
              name: r.fullName,
              phone: r.user?.phone || '+92 300 0000000',
              cnicMasked: r.cnicMasked || 'Pending CNIC',
              zone: r.zone || 'Jinnah Road',
              vehicleType: r.vehicleType || 'Motorcycle',
              plateNumber: r.plateNumber || 'PENDING',
              verificationStatus:
                r.status === 'APPROVED' && r.verificationStatus === 'VERIFIED'
                  ? 'VERIFIED'
                  : r.status === 'REJECTED'
                  ? 'REJECTED'
                  : 'PENDING',
              online: Boolean(r.isOnline),
              rating: Number(r.rating) || 0,
              completedTrips: r.completedTrips || 0,
              earningsPkr: Number(r.totalEarningsPkr) || 0
            }))
          }));
        }

        if (shopsRes?.success && Array.isArray(shopsRes.data) && shopsRes.data.length > 0) {
          setState((prev) => ({
            ...prev,
            merchants: shopsRes.data.map((s: any) => ({
              id: s.id,
              shopName: s.shopName,
              ownerName: s.merchant?.ownerName || 'Merchant Partner',
              phone: '+92 81 2824400',
              email: `${s.shopName.toLowerCase().replace(/[^a-z]/g, '')}@example.pk`,
              category: s.category,
              zone: s.zone,
              address: s.address,
              status: 'APPROVED',
              verified: s.merchant?.verified || true,
              rating: Number(s.rating) || 4.8,
              commissionRate: 12,
              prepTimeMins: s.prepTimeMins || 25,
              joinedDate: s.createdAt ? s.createdAt.substring(0, 10) : '2026-11-20'
            }))
          }));
        }

        if (prodRes?.success && Array.isArray(prodRes.data) && prodRes.data.length > 0) {
          setState((prev) => ({
            ...prev,
            products: prodRes.data.map((p: any) => ({
              id: p.id,
              title: p.name,
              merchantId: p.shopId,
              merchantName: p.shop?.shopName || 'Quetta Partner',
              category: p.category?.name || 'General',
              pricePkr: Number(p.pricePkr),
              stockQty: p.stockQty || 20,
              available: p.inStock,
              approvalStatus: p.approvalStatus || 'APPROVED',
              thumb: p.images?.[0]?.url || ''
            }))
          }));
        }
      } catch (err) {
        console.error('Failed to sync Admin data with backend:', err);
      }
    }

    syncWithBackend();
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  const navItems: { id: AdminPageId; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: 'DASHBOARD', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'CUSTOMERS', label: 'Customers', icon: Users },
    {
      id: 'MERCHANTS',
      label: 'Merchants',
      icon: Store,
      badge: state.merchants.filter((m) => m.status === 'PENDING').length || undefined
    },
    {
      id: 'RIDERS',
      label: 'Riders',
      icon: Bike,
      badge: state.riders.filter((r) => r.verificationStatus === 'PENDING').length || undefined
    },
    { id: 'PRODUCTS', label: 'Products', icon: Package },
    {
      id: 'ORDERS',
      label: 'Orders',
      icon: ShoppingBag,
      badge: state.orders.filter((o) => o.status === 'PENDING').length || undefined
    },
    { id: 'DELIVERY', label: 'Delivery Management', icon: Truck },
    { id: 'TRANSACTIONS', label: 'Transactions', icon: CreditCard },
    { id: 'COUPONS', label: 'Coupons & Offers', icon: Tag },
    { id: 'REPORTS', label: 'Reports', icon: BarChart3 },
    {
      id: 'COMPLAINTS',
      label: 'Complaints',
      icon: MessageSquareWarning,
      badge: state.complaints.filter((c) => c.status !== 'RESOLVED').length || undefined
    },
    { id: 'SETTINGS', label: 'Settings', icon: Settings }
  ];

  // Global search results across orders, customers, merchants, riders, products
  const globalSearchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: { type: string; title: string; sub: string; page: AdminPageId }[] = [];

    state.orders.forEach((o) => {
      if (o.id.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)) {
        results.push({
          type: 'Order',
          title: `${o.id} — ${o.customerName}`,
          sub: `PKR ${o.totalAmountPkr.toLocaleString()} • ${o.deliveryZone}`,
          page: 'ORDERS'
        });
      }
    });
    state.merchants.forEach((m) => {
      if (m.shopName.toLowerCase().includes(q) || m.zone.toLowerCase().includes(q)) {
        results.push({
          type: 'Merchant',
          title: m.shopName,
          sub: `${m.category} • ${m.zone}`,
          page: 'MERCHANTS'
        });
      }
    });
    state.customers.forEach((c) => {
      if (c.name.toLowerCase().includes(q) || c.zone.toLowerCase().includes(q)) {
        results.push({
          type: 'Customer',
          title: c.name,
          sub: `${c.phone} • ${c.zone}`,
          page: 'CUSTOMERS'
        });
      }
    });
    state.riders.forEach((r) => {
      if (r.name.toLowerCase().includes(q) || r.plateNumber.toLowerCase().includes(q)) {
        results.push({
          type: 'Rider',
          title: r.name,
          sub: `${r.vehicleType} (${r.plateNumber})`,
          page: 'RIDERS'
        });
      }
    });
    state.products.forEach((p) => {
      if (p.title.toLowerCase().includes(q)) {
        results.push({
          type: 'Product',
          title: p.title,
          sub: `PKR ${p.pricePkr.toLocaleString()} • ${p.merchantName}`,
          page: 'PRODUCTS'
        });
      }
    });
    return results.slice(0, 7);
  }, [globalSearch, state]);

  const unreadNotifCount = state.notifications.filter((n) => n.unread).length;

  const handleResetDemoData = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setState({ ...INITIAL_ADMIN_STATE, isAuthenticated: true });
    setActivePage('DASHBOARD');
    setProfileMenuOpen(false);
    setToast('Demo data reset to default Quetta marketplace snapshot.');
  };

  if (!verifiedAdmin || !state.isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#070D1E] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#0B1530] border border-rose-500/40 p-8 text-center space-y-3 shadow-2xl">
          <div className="text-xs font-black uppercase tracking-widest text-rose-400">Access Denied</div>
          <h2 className="text-xl font-black text-white">Authorized Administrators Only</h2>
          <p className="text-xs text-slate-300">
            This operations platform requires an explicitly authorized ADMIN or SUPER_ADMIN session with verified MFA.
          </p>
        </div>
      </div>
    );
  }

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full justify-between bg-[#0B1530] text-white select-none">
      <div>
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <button
            type="button"
            onClick={() => {
              setActivePage('DASHBOARD');
              if (isMobile) setMobileDrawerOpen(false);
            }}
            className="flex items-center gap-3 min-w-0 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-[#FACC15] text-[#0B1530] font-black text-sm flex items-center justify-center shrink-0 shadow">
              BQ
            </div>
            {(!sidebarCollapsed || isMobile) && (
              <div className="min-w-0">
                <div className="font-extrabold text-sm tracking-tight truncate">
                  {state.settings.brandName}
                </div>
                <div className="text-[10px] text-[#FACC15] font-semibold truncate">
                  Quetta • Pakistan
                </div>
              </div>
            )}
          </button>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="p-1.5 rounded-lg bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-1 overflow-y-auto max-h-[calc(100vh-14.5rem)]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActivePage(item.id);
                  if (isMobile) setMobileDrawerOpen(false);
                }}
                title={item.label}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                  active
                    ? 'bg-[#FACC15] text-[#0B1530] shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {(!sidebarCollapsed || isMobile) && (
                    <span className="truncate">{item.label}</span>
                  )}
                </div>
                {(!sidebarCollapsed || isMobile) && item.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      active ? 'bg-[#0B1530] text-[#FACC15]' : 'bg-white/15 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Quetta Location / Expansion Promo Card at Bottom */}
      {(!sidebarCollapsed || isMobile) && (
        <div className="p-3">
          <div className="rounded-2xl bg-gradient-to-br from-[#132554] to-[#0F1D42] border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-[#FACC15] text-xs font-extrabold">
              <MapPin className="w-4 h-4 shrink-0" />
              <span>Quetta Hub Active</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              6 delivery zones active across Quetta. Ready for Balochistan & nationwide rollout.
            </p>
            <button
              type="button"
              onClick={() => {
                setActivePage('DELIVERY');
                if (isMobile) setMobileDrawerOpen(false);
              }}
              className="w-full py-1.5 rounded-lg bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-[11px] transition"
            >
              Manage Quetta Zones
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Desktop Deep Navy Left Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 border-r border-slate-800 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{renderSidebarContent(true)}</div>
          <div
            className="flex-1 bg-slate-950/60"
            onClick={() => setMobileDrawerOpen(false)}
          />
        </div>
      )}

      {/* Right Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {/* Desktop Sidebar Collapse Button */}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              aria-label="Collapse sidebar"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Mobile Drawer Toggle */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Global Search Field */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search orders, customers, merchants, riders, products..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs focus:outline-none focus:bg-white focus:border-[#0B1530]"
              />

              {globalSearchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-50 space-y-1">
                  {globalSearchResults.map((res, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setActivePage(res.page);
                        setGlobalSearch('');
                      }}
                      className="w-full p-2.5 rounded-xl hover:bg-slate-50 flex items-center justify-between text-left text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{res.title}</div>
                        <div className="text-[11px] text-slate-500">{res.sub}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#0B1530] text-[#FACC15] text-[10px] font-bold">
                        {res.type}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Header Controls: Notifications & Super Admin Profile */}
          <div className="flex items-center gap-2.5">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                className="relative p-2.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-slate-700 transition"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FACC15] text-[#0B1530] font-extrabold text-[10px] flex items-center justify-center border border-white">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-50 space-y-2 text-xs">
                  <div className="flex items-center justify-between px-1">
                    <span className="font-extrabold text-slate-900">Notifications</span>
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          notifications: prev.notifications.map((n) => ({ ...n, unread: false }))
                        }))
                      }
                      className="text-[11px] font-bold text-blue-700 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  {state.notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setActivePage(n.targetPage);
                        setNotifOpen(false);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border transition ${
                        n.unread
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-slate-50 border-slate-100'
                      }`}
                    >
                      <div className="font-bold text-slate-900">{n.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{n.message}</div>
                      <div className="text-[10px] text-slate-400 mt-1">{n.time}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Admin Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((p) => !p);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-2xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 transition"
              >
                <img
                  src={ADMIN_AVATAR_URI}
                  alt={state.adminUser.name}
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                />
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-extrabold text-slate-900 leading-tight">
                    {state.adminUser.name}
                  </div>
                  <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B1530] bg-[#FACC15] px-1.5 rounded">
                    {state.adminUser.role}
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-50 text-xs space-y-1">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <div className="font-extrabold text-slate-900">{state.adminUser.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {state.adminUser.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('SETTINGS');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center gap-2 font-semibold text-slate-700"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>System Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDemoData}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center gap-2 font-semibold text-slate-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Demo Data</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setState((prev) => ({ ...prev, isAuthenticated: false }));
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-rose-50 flex items-center gap-2 font-bold text-rose-700"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
          {activePage === 'DASHBOARD' && (
            <DashboardHomeView
              state={state}
              onNavigate={(page, openAdd) => {
                if (openAdd) setTriggerAddProduct(true);
                setActivePage(page);
              }}
              onInspectOrder={(ord) => setInspectedOrder(ord)}
            />
          )}

          {activePage === 'CUSTOMERS' && (
            <CustomersManagementPage state={state} setState={setState} onNotify={setToast} />
          )}

          {activePage === 'MERCHANTS' && (
            <AdminMerchantApplicationWorkspace token={token || window.localStorage.getItem('qb_admin_token') || ''} />
          )}

          {activePage === 'RIDERS' && (
            <AdminRiderApplicationWorkspace token={token || window.localStorage.getItem('qb_admin_token') || ''} />
          )}

          {activePage === 'PRODUCTS' && (
            <ProductsManagementPage
              state={state}
              setState={setState}
              onNotify={setToast}
              initialAddModalOpen={triggerAddProduct}
              onClearAddModalFlag={() => setTriggerAddProduct(false)}
            />
          )}

          {activePage === 'ORDERS' && (
            <OrdersManagementPage
              state={state}
              setState={setState}
              onNotify={setToast}
              onInspectOrder={(ord) => setInspectedOrder(ord)}
            />
          )}

          {activePage === 'DELIVERY' && (
            <DeliveryManagementPage state={state} setState={setState} onNotify={setToast} />
          )}

          {activePage === 'TRANSACTIONS' && (
            <TransactionsLedgerPage state={state} setState={setState} onNotify={setToast} />
          )}

          {activePage === 'COUPONS' && (
            <CouponsManagementPage state={state} setState={setState} onNotify={setToast} />
          )}

          {activePage === 'REPORTS' && (
            <ReportsAnalyticsPage state={state} onNotify={setToast} />
          )}

          {activePage === 'COMPLAINTS' && (
            <ComplaintsManagementPage state={state} setState={setState} onNotify={setToast} />
          )}

          {activePage === 'SETTINGS' && (
            <SystemSettingsPage
              state={state}
              setState={setState}
              onNotify={setToast}
              onResetAll={handleResetDemoData}
            />
          )}
        </main>
      </div>

      {/* Order Details Modal */}
      {inspectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden border border-slate-200 shadow-2xl text-xs">
            <div className="p-5 bg-[#0B1530] text-white flex items-center justify-between">
              <div>
                <div className="text-[#FACC15] font-bold">{inspectedOrder.orderTime}</div>
                <h3 className="text-lg font-extrabold">Order {inspectedOrder.id}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedOrder(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <OrderStatusBadge status={inspectedOrder.status} />
                <span className="font-extrabold text-sm text-slate-900">
                  PKR {inspectedOrder.totalAmountPkr.toLocaleString()}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-1.5">
                <div>
                  <strong>Customer:</strong> {inspectedOrder.customerName} (
                  {inspectedOrder.customerPhone})
                </div>
                <div>
                  <strong>Delivery Address:</strong> {inspectedOrder.deliveryAddress}
                </div>
                <div>
                  <strong>Merchant:</strong> {inspectedOrder.merchantName} (
                  {inspectedOrder.pickupZone})
                </div>
                <div>
                  <strong>Items:</strong> {inspectedOrder.itemsSummary}
                </div>
                <div>
                  <strong>Assigned Rider:</strong>{' '}
                  {inspectedOrder.riderName || 'Unassigned'}
                </div>
                <div>
                  <strong>Payment:</strong> {inspectedOrder.paymentMethod}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setInspectedOrder(null);
                    setActivePage('ORDERS');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FACC15] text-[#0B1530] font-extrabold"
                >
                  Open in Order Manager
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback Banner */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-[#0B1530] text-white border border-[#FACC15]/70 rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2.5 shadow-xl">
          <CheckCircle2 className="w-4 h-4 text-[#FACC15] shrink-0" />
          <span className="flex-1">{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="text-slate-400">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;