import React, { useState, useEffect, useMemo, useRef } from 'react';
import { API_BASE, apiClient } from './src/api/client';
import { navigateToPortal } from './src/main';
import {
  ShoppingBag,
  Heart,
  Search,
  MapPin,
  User,
  Menu,
  X,
  Star,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Store,
  Package,
  ShieldCheck,
  HelpCircle,
  MessageSquare,
  Bell,
  Home,
  Utensils,
  ShoppingCart as GroceryIcon,
  Smartphone,
  Shirt,
  Footprints,
  Pill,
  Wrench,
  HardHat,
  BookOpen,
  Gift,
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
  LogOut,
  Edit3,
  ExternalLink,
  AlertCircle,
  Sparkles as OfferIcon,
  TrendingUp,
  Truck,
  FileText,
  Phone,
  Mail,
  RotateCcw,
  Check,
  Copy
} from 'lucide-react';

// ============================================================================
// 1. TYPES & DOMAIN CONTRACTS (src/types/marketplace.ts boundary)
// ============================================================================

export type CustomerPageId =
  | 'HOME'
  | 'CATEGORIES'
  | 'SHOPS'
  | 'SHOP_DETAIL'
  | 'PRODUCTS'
  | 'PRODUCT_DETAIL'
  | 'CART'
  | 'CHECKOUT'
  | 'ORDER_CONFIRMATION'
  | 'TRACK_ORDER'
  | 'ACCOUNT'
  | 'SUPPORT';

export type CategorySlug =
  | 'food-dining'
  | 'groceries'
  | 'electronics'
  | 'fashion'
  | 'shoes'
  | 'pharmacy-wellness'
  | 'home-hardware'
  | 'construction-supplies'
  | 'books-stationery'
  | 'gifts-flowers'
  | 'household-products'
  | 'other-permitted';

export type OrderStageIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface QuettaZone {
  id: string;
  name: string;
  landmark: string;
  sampleFeePkr: number;
  sampleEtaMins: string;
}

export interface CategoryItem {
  slug: CategorySlug;
  name: string;
  shortDesc: string;
  accentBg: string;
  accentFg: string;
  iconKey:
  | 'food'
  | 'groceries'
  | 'electronics'
  | 'fashion'
  | 'shoes'
  | 'pharmacy'
  | 'hardware'
  | 'construction'
  | 'books'
  | 'gifts'
  | 'household'
  | 'other';
}

export interface SampleReview {
  id: string;
  author: string;
  rating: number;
  comment: string;
  dateLabel: string;
}

export interface MerchantShop {
  id: string;
  name: string;
  tagline: string;
  description: string;
  categorySlug: CategorySlug;
  categoryLabel: string;
  zone: string;
  address: string;
  rating: number;
  reviewCount: number;
  sampleEta: string;
  sampleDeliveryFeePkr: number;
  isOpen: boolean;
  featured: boolean;
  bannerUrl: string;
  logoUrl: string;
  reviews: SampleReview[];
}

export interface MarketplaceProduct {
  id: string;
  name: string;
  description: string;
  merchantId: string;
  merchantName: string;
  merchantZone: string;
  categorySlug: CategorySlug;
  categoryLabel: string;
  pricePkr: number;
  originalPricePkr?: number;
  discountPct?: number;
  unitLabel: string;
  inStock: boolean;
  stockCount: number;
  lowStockThreshold?: number;
  popular: boolean;
  trending: boolean;
  specialOffer: boolean;
  isNew: boolean;
  images: string[];
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  zone: string;
  streetAddress: string;
  isDefault: boolean;
}

export interface CustomerUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  defaultZone: string;
}

export interface MerchantFulfilmentGroup {
  fulfilmentOrderId?: string;
  merchantId: string;
  merchantName: string;
  merchantZone: string;
  backendStatus?: string;
  items: {
    productId: string;
    name: string;
    unitPricePkr: number;
    quantity: number;
    lineSubtotalPkr: number;
    imageUrl?: string;
  }[];
  merchantSubtotalPkr: number;
  sampleDeliveryFeePkr: number;
  rider?: {
    fullName: string;
    phone?: string;
    photoUrl?: string;
    rating: number;
    reviewCount: number;
    riderCode?: string;
  } | null;
}

export interface CustomerOrder {
  id: string;
  orderNumber?: string;
  backendStatus?: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  deliveryZone: string;
  deliveryAddress: string;
  orderNotes: string;
  paymentMethod: string;
  paymentLabel: string;
  merchantGroups: MerchantFulfilmentGroup[];
  productSubtotalPkr: number;
  totalDeliveryFeePkr: number;
  serviceFeePkr: number;
  grandTotalPkr: number;
  stage: OrderStageIndex;
  stageHistory: {
    stage: OrderStageIndex;
    label: string;
    timestamp: string;
    note: string;
  }[];
  /** First assigned rider, retained for review compatibility. */
  rider: {
    fullName: string;
    vehicleType: string;
    plateNumber: string;
    zone: string;
    rating: number;
    reviewCount: number;
    riderCode?: string;
    phone?: string;
    photoUrl?: string;
  } | null;
}

interface BuyerDeliveryOtpFulfilment {
  fulfilmentOrderId: string;
  fulfilmentNumber: string;
  shopName: string;
  status: string;
  otp: string | null;
  expiresAt: string | null;
  resendAvailableAt: string | null;
  verifiedAt: string | null;
}

interface BuyerDeliveryOtpData {
  orderId: string;
  orderNumber: string;
  fulfilments: BuyerDeliveryOtpFulfilment[];
}

export interface CustomerNotification {
  id: string;
  title: string;
  body: string;
  timeLabel: string;
  read: boolean;
  relatedOrderId?: string;
  type?: string;
}

export interface SupportTicket {
  id: string;
  type: 'GENERAL_CONTACT' | 'ORDER_COMPLAINT';
  subject: string;
  orderId?: string;
  message: string;
  status: 'Open (Simulated)' | 'Under Review (Simulated)';
  createdAt: string;
}

export interface StorefrontState {
  brandName: string;
  city: string;
  region: string;
  selectedZone: string;
  searchQuery: string;
  selectedCategory: 'ALL' | CategorySlug;
  selectedMerchantId: string;
  cart: CartItem[];
  wishlist: string[];
  orders: CustomerOrder[];
  activeOrderId: string | null;
  auth: {
    loggedIn: boolean;
    user: CustomerUser;
  };
  savedAddresses: SavedAddress[];
  notifications: CustomerNotification[];
  supportTickets: SupportTicket[];
}

// ============================================================================
// 2. SAFE INLINE SVG PHOTOGRAPHY & FALLBACKS (src/components/SafeImage.tsx)
// ============================================================================

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

type VisualSubjectKey =
  | 'hero-quetta-shopping'
  | 'banner-special-offers'
  | 'banner-electronics-fashion'
  | 'banner-groceries-bags'
  | 'cat-food'
  | 'cat-groceries'
  | 'cat-electronics'
  | 'cat-fashion'
  | 'cat-shoes'
  | 'cat-pharmacy'
  | 'cat-hardware'
  | 'cat-construction'
  | 'cat-books'
  | 'cat-gifts'
  | 'cat-household'
  | 'cat-other'
  | 'prod-rosh-platter'
  | 'prod-basmati-rice'
  | 'prod-headphones'
  | 'prod-wool-shawl'
  | 'prod-walking-shoes'
  | 'prod-first-aid-kit'
  | 'prod-hardware-set'
  | 'prod-sealant-pack'
  | 'prod-notebooks'
  | 'prod-gift-box'
  | 'prod-household-duo'
  | 'prod-gan-charger'
  | 'prod-fresh-produce'
  | 'prod-dairy-milk'
  | 'prod-smartphone'
  | 'prod-laptop'
  | 'prod-leather-bag'
  | 'prod-wooden-table';

const PHOTO_BANK: Record<VisualSubjectKey, string> = {
  'hero-quetta-shopping':
    'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1200&q=80',
  'banner-special-offers':
    'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1200&q=80',
  'banner-electronics-fashion':
    'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=80',
  'banner-groceries-bags':
    'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80',
  'cat-food':
    'https://images.unsplash.com/photo-1548972175-49b2ca98ba07?auto=format&fit=crop&w=800&q=80',
  'cat-groceries':
    'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80',
  'cat-electronics':
    'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
  'cat-fashion':
    'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=800&q=80',
  'cat-shoes':
    'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
  'cat-pharmacy':
    'https://images.unsplash.com/photo-1607619056574-7b8d3ee536b2?auto=format&fit=crop&w=800&q=80',
  'cat-hardware':
    'https://images.unsplash.com/photo-1610052891816-6d5823f9ec32?auto=format&fit=crop&w=800&q=80',
  'cat-construction':
    'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
  'cat-books':
    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80',
  'cat-gifts':
    'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
  'cat-household':
    'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=800&q=80',
  'cat-other':
    'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80',
  'prod-rosh-platter':
    'https://images.unsplash.com/photo-1548972175-49b2ca98ba07?auto=format&fit=crop&w=800&q=80',
  'prod-basmati-rice':
    'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
  'prod-headphones':
    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
  'prod-wool-shawl':
    'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=800&q=80',
  'prod-walking-shoes':
    'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
  'prod-first-aid-kit':
    'https://images.unsplash.com/photo-1607619056574-7b8d3ee536b2?auto=format&fit=crop&w=800&q=80',
  'prod-hardware-set':
    'https://images.unsplash.com/photo-1610052891816-6d5823f9ec32?auto=format&fit=crop&w=800&q=80',
  'prod-sealant-pack':
    'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
  'prod-notebooks':
    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80',
  'prod-gift-box':
    'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
  'prod-household-duo':
    'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=800&q=80',
  'prod-gan-charger':
    'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
  'prod-fresh-produce':
    'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80',
  'prod-dairy-milk':
    'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=80',
  'prod-smartphone':
    'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
  'prod-laptop':
    'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=800&q=80',
  'prod-leather-bag':
    'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=800&q=80',
  'prod-wooden-table':
    'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=800&q=80'
};

function getVisualAsset(
  subject: VisualSubjectKey,
  options?: { width?: number; height?: number; badge?: string }
): string {
  const directPhoto = PHOTO_BANK[subject];
  if (directPhoto) return directPhoto;

  const width = options?.width ?? 600;
  const height = options?.height ?? 600;
  const badge = (options?.badge ?? 'QUETTA STOREFRONT').replace(/[<>&"]/g, '');

  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="${width}" height="${height}" fill="#0B1530"/>
      <circle cx="${Math.round(width * 0.75)}" cy="${Math.round(height * 0.45)}" r="${Math.min(width, height) * 0.25}" fill="#FACC15" fill-opacity="0.18"/>
      <text x="28" y="${Math.max(54, height - 32)}" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="20" font-weight="800">${badge}</text>
    </svg>
  `);
}

const ARTWORK = {
  heroShopping: getVisualAsset('hero-quetta-shopping', {
    width: 720,
    height: 460,
    badge: 'QUETTA SHOPPING & DELIVERY'
  }),
  bannerQuetta: getVisualAsset('banner-special-offers', {
    width: 960,
    height: 280,
    badge: 'SPECIAL OFFERS & DISCOUNTS'
  }),
  bannerTechFashion: getVisualAsset('banner-electronics-fashion', {
    width: 720,
    height: 260,
    badge: 'ELECTRONICS & FASHION'
  }),
  bannerGroceriesBags: getVisualAsset('banner-groceries-bags', {
    width: 720,
    height: 260,
    badge: 'GROCERIES & BAGS'
  })
};

function makeItemArtwork(label: string, sub: string, bgHex: string, fgHex: string): string {
  const w = 520;
  const h = 520;
  const cleanLabel = label.slice(0, 22).replace(/[<>&"]/g, '');
  const cleanSub = sub.slice(0, 26).replace(/[<>&"]/g, '');
  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bgHex}"/>
          <stop offset="100%" stop-color="#091126"/>
        </linearGradient>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#g)"/>
      <circle cx="410" cy="115" r="96" fill="${fgHex}" fill-opacity="0.16"/>
      <rect x="40" y="340" width="92" height="7" rx="3.5" fill="${fgHex}"/>
      <text x="40" y="286" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="28" font-weight="800">${cleanLabel}</text>
      <text x="40" y="320" fill="#E2E8F0" font-family="system-ui,-apple-system,sans-serif" font-size="16" font-weight="600">${cleanSub}</text>
      <text x="40" y="468" fill="${fgHex}" font-family="system-ui,-apple-system,sans-serif" font-size="12" font-weight="800" letter-spacing="1.2">QUETTA SAMPLE CATALOG</text>
    </svg>
  `);
}

function SafeImage({
  src,
  fallbackSrc,
  alt,
  className = ''
}: {
  src: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}) {
  const [currentSrc, setCurrentSrc] = useState(src);

  useEffect(() => {
    setCurrentSrc(src);
  }, [src]);

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (fallbackSrc && currentSrc !== fallbackSrc) {
          setCurrentSrc(fallbackSrc);
        } else {
          setCurrentSrc(
            'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=800&q=80'
          );
        }
      }}
      className={className}
    />
  );
}

// ============================================================================
// 3. SAMPLE DATA (src/data/sampleStorefrontData.ts boundary)
// ============================================================================

const QUETTA_ZONES: QuettaZone[] = [
  {
    id: 'qz-jinnah',
    name: 'Jinnah Road',
    landmark: 'Serena Chowk & Liaquat Bazaar',
    sampleFeePkr: 150,
    sampleEtaMins: '20–30 min'
  },
  {
    id: 'qz-sat-town',
    name: 'Satellite Town',
    landmark: 'Block 1–5 Commercial Market',
    sampleFeePkr: 180,
    sampleEtaMins: '25–35 min'
  },
  {
    id: 'qz-cantt',
    name: 'Quetta Cantt',
    landmark: 'Staff College & Garrison Area',
    sampleFeePkr: 160,
    sampleEtaMins: '20–30 min'
  },
  {
    id: 'qz-sariab',
    name: 'Sariab Road',
    landmark: 'University of Balochistan & Custom Chowk',
    sampleFeePkr: 190,
    sampleEtaMins: '30–40 min'
  },
  {
    id: 'qz-zarghoon',
    name: 'Zarghoon Road',
    landmark: 'Zarghoon Avenue & GPO Chowk',
    sampleFeePkr: 160,
    sampleEtaMins: '20–30 min'
  },
  {
    id: 'qz-alamdar',
    name: 'Alamdar Road',
    landmark: 'Alamdar Chowk & Eastern Bypass Link',
    sampleFeePkr: 200,
    sampleEtaMins: '30–45 min'
  },
  {
    id: 'qz-brewery',
    name: 'Brewery Road',
    landmark: 'SBK University & Hazara Town Link',
    sampleFeePkr: 190,
    sampleEtaMins: '30–40 min'
  },
  {
    id: 'qz-hanna',
    name: 'Hanna Valley',
    landmark: 'Hanna Urak Road & Valley Enclave',
    sampleFeePkr: 240,
    sampleEtaMins: '35–50 min'
  }
];

const CATEGORIES: CategoryItem[] = [
  {
    slug: 'food-dining',
    name: 'Food & Dining',
    shortDesc: 'Local platters, meals & dining',
    accentBg: 'bg-amber-50 border-amber-200',
    accentFg: 'text-amber-900',
    iconKey: 'food'
  },
  {
    slug: 'groceries',
    name: 'Groceries',
    shortDesc: 'Pantry staples, rice & essentials',
    accentBg: 'bg-emerald-50 border-emerald-200',
    accentFg: 'text-emerald-900',
    iconKey: 'groceries'
  },
  {
    slug: 'electronics',
    name: 'Electronics',
    shortDesc: 'Audio, chargers & smart gear',
    accentBg: 'bg-blue-50 border-blue-200',
    accentFg: 'text-blue-900',
    iconKey: 'electronics'
  },
  {
    slug: 'fashion',
    name: 'Fashion',
    shortDesc: 'Shawls, apparel & seasonal wear',
    accentBg: 'bg-indigo-50 border-indigo-200',
    accentFg: 'text-indigo-900',
    iconKey: 'fashion'
  },
  {
    slug: 'shoes',
    name: 'Shoes',
    shortDesc: 'Everyday sneakers & footwear',
    accentBg: 'bg-orange-50 border-orange-200',
    accentFg: 'text-orange-900',
    iconKey: 'shoes'
  },
  {
    slug: 'pharmacy-wellness',
    name: 'Pharmacy & Wellness',
    shortDesc: 'First-aid, vitamins & care',
    accentBg: 'bg-teal-50 border-teal-200',
    accentFg: 'text-teal-900',
    iconKey: 'pharmacy'
  },
  {
    slug: 'home-hardware',
    name: 'Home & Hardware',
    shortDesc: 'Tools, fixtures & home repair',
    accentBg: 'bg-slate-100 border-slate-300',
    accentFg: 'text-slate-900',
    iconKey: 'hardware'
  },
  {
    slug: 'construction-supplies',
    name: 'Construction Supplies',
    shortDesc: 'Fittings, sealants & site items',
    accentBg: 'bg-yellow-50 border-yellow-300',
    accentFg: 'text-yellow-950',
    iconKey: 'construction'
  },
  {
    slug: 'books-stationery',
    name: 'Books & Stationery',
    shortDesc: 'Study guides, notebooks & pens',
    accentBg: 'bg-sky-50 border-sky-200',
    accentFg: 'text-sky-900',
    iconKey: 'books'
  },
  {
    slug: 'gifts-flowers',
    name: 'Gifts & Flowers',
    shortDesc: 'Bouquets, gift boxes & cards',
    accentBg: 'bg-rose-50 border-rose-200',
    accentFg: 'text-rose-900',
    iconKey: 'gifts'
  },
  {
    slug: 'household-products',
    name: 'Household Products',
    shortDesc: 'Cleaning, kitchen & home utility',
    accentBg: 'bg-cyan-50 border-cyan-200',
    accentFg: 'text-cyan-900',
    iconKey: 'household'
  },
  {
    slug: 'other-permitted',
    name: 'Other Permitted Products',
    shortDesc: 'Dry fruits, travel & local finds',
    accentBg: 'bg-purple-50 border-purple-200',
    accentFg: 'text-purple-900',
    iconKey: 'other'
  }
];

const CATEGORY_VISUALS: Record<CategorySlug, string> = {
  'food-dining': getVisualAsset('cat-food', { width: 360, height: 220, badge: 'FOOD' }),
  groceries: getVisualAsset('cat-groceries', { width: 360, height: 220, badge: 'GROCERIES' }),
  electronics: getVisualAsset('cat-electronics', { width: 360, height: 220, badge: 'TECH' }),
  fashion: getVisualAsset('cat-fashion', { width: 360, height: 220, badge: 'FASHION' }),
  shoes: getVisualAsset('cat-shoes', { width: 360, height: 220, badge: 'SHOES' }),
  'pharmacy-wellness': getVisualAsset('cat-pharmacy', { width: 360, height: 220, badge: 'WELLNESS' }),
  'home-hardware': getVisualAsset('cat-hardware', { width: 360, height: 220, badge: 'HARDWARE' }),
  'construction-supplies': getVisualAsset('cat-construction', {
    width: 360,
    height: 220,
    badge: 'BUILD'
  }),
  'books-stationery': getVisualAsset('cat-books', { width: 360, height: 220, badge: 'BOOKS' }),
  'gifts-flowers': getVisualAsset('cat-gifts', { width: 360, height: 220, badge: 'GIFTS' }),
  'household-products': getVisualAsset('cat-household', { width: 360, height: 220, badge: 'HOME' }),
  'other-permitted': getVisualAsset('cat-other', { width: 360, height: 220, badge: 'MORE' })
};

const SAMPLE_SHOPS: MerchantShop[] = [
  {
    id: 'shop-1',
    name: 'Bolan Table & Kitchen',
    tagline: 'Slow-cooked Quetta platters & family meals',
    description:
      'Independent Quetta kitchen serving traditional platter meals, roasted cuts, and fresh breads prepared to order.',
    categorySlug: 'food-dining',
    categoryLabel: 'Food & Dining',
    zone: 'Jinnah Road',
    address: 'Suite 4, Main Jinnah Road, Near Serena Chowk, Quetta',
    rating: 4.9,
    reviewCount: 248,
    sampleEta: '25–35 min',
    sampleDeliveryFeePkr: 150,
    isOpen: true,
    featured: true,
    bannerUrl: getVisualAsset('cat-food', {
      width: 720,
      height: 300,
      badge: 'JINNAH ROAD • KITCHEN'
    }),
    logoUrl: getVisualAsset('prod-rosh-platter', {
      width: 180,
      height: 180,
      badge: 'BOLAN'
    }),
    reviews: [
      {
        id: 'rev-1',
        author: 'Amina T.',
        rating: 5,
        comment: 'Generous portions and packed neatly for Satellite Town delivery.',
        dateLabel: '2 days ago'
      },
      {
        id: 'rev-2',
        author: 'Bilal A.',
        rating: 5,
        comment: 'Consistent flavors and clear order updates.',
        dateLabel: '1 week ago'
      }
    ]
  },
  {
    id: 'shop-2',
    name: 'Hanna Valley Grocer',
    tagline: 'Daily pantry staples, rice, dairy & household goods',
    description:
      'Neighborhood supermarket stocking bulk grains, cooking essentials, beverages, and everyday household supplies.',
    categorySlug: 'groceries',
    categoryLabel: 'Groceries',
    zone: 'Quetta Cantt',
    address: 'Plaza 7, Quetta Cantt Commercial Area, Quetta',
    rating: 4.8,
    reviewCount: 312,
    sampleEta: '20–30 min',
    sampleDeliveryFeePkr: 160,
    isOpen: true,
    featured: true,
    bannerUrl: getVisualAsset('banner-groceries-bags', {
      width: 720,
      height: 300,
      badge: 'QUETTA CANTT • PANTRY'
    }),
    logoUrl: getVisualAsset('prod-basmati-rice', {
      width: 180,
      height: 180,
      badge: 'HANNA'
    }),
    reviews: [
      {
        id: 'rev-3',
        author: 'Sana M.',
        rating: 5,
        comment: 'Easy to bundle groceries with other items in one checkout.',
        dateLabel: '4 days ago'
      }
    ]
  },
  {
    id: 'shop-3',
    name: 'Zarghoon Tech & Gear',
    tagline: 'Chargers, headphones, cables & desk accessories',
    description:
      'Electronics and accessory store in Quetta offering fast chargers, wireless audio, power banks, and workstation gear.',
    categorySlug: 'electronics',
    categoryLabel: 'Electronics',
    zone: 'Satellite Town',
    address: 'Block 2 Market, Satellite Town, Quetta',
    rating: 4.7,
    reviewCount: 164,
    sampleEta: '25–40 min',
    sampleDeliveryFeePkr: 180,
    isOpen: true,
    featured: true,
    bannerUrl: getVisualAsset('banner-electronics-fashion', {
      width: 720,
      height: 300,
      badge: 'SATELLITE TOWN • TECH'
    }),
    logoUrl: getVisualAsset('prod-headphones', {
      width: 180,
      height: 180,
      badge: 'ZARGHOON'
    }),
    reviews: [
      {
        id: 'rev-4',
        author: 'Danish K.',
        rating: 5,
        comment: 'Well-packaged USB-C accessories with transparent pricing.',
        dateLabel: '5 days ago'
      }
    ]
  },
  {
    id: 'shop-4',
    name: 'Chiltan Looms & Footwear',
    tagline: 'Winter shawls, casual wear & comfortable shoes',
    description:
      'Local fashion and footwear storefront featuring embroidered shawls, everyday shirts, and cushioned walking shoes.',
    categorySlug: 'fashion',
    categoryLabel: 'Fashion',
    zone: 'Zarghoon Road',
    address: 'Zarghoon Avenue, Quetta',
    rating: 4.8,
    reviewCount: 129,
    sampleEta: '30–40 min',
    sampleDeliveryFeePkr: 160,
    isOpen: true,
    featured: true,
    bannerUrl: getVisualAsset('cat-fashion', {
      width: 720,
      height: 300,
      badge: 'ZARGHOON RD • LOOMS'
    }),
    logoUrl: getVisualAsset('prod-wool-shawl', {
      width: 180,
      height: 180,
      badge: 'CHILTAN'
    }),
    reviews: [
      {
        id: 'rev-5',
        author: 'Mehwish D.',
        rating: 5,
        comment: 'Warm wool shawl and soft everyday sneakers.',
        dateLabel: '6 days ago'
      }
    ]
  },
  {
    id: 'shop-5',
    name: 'Sariab Wellness & Care',
    tagline: 'Wellness kits, personal care & home hardware',
    description:
      'Community wellness and home utility shop carrying first-aid kits, daily care essentials, and practical hardware tools.',
    categorySlug: 'pharmacy-wellness',
    categoryLabel: 'Pharmacy & Wellness',
    zone: 'Sariab Road',
    address: 'Main Sariab Road, Quetta',
    rating: 4.6,
    reviewCount: 95,
    sampleEta: '25–35 min',
    sampleDeliveryFeePkr: 190,
    isOpen: true,
    featured: false,
    bannerUrl: getVisualAsset('cat-pharmacy', {
      width: 720,
      height: 300,
      badge: 'SARIAB RD • WELLNESS'
    }),
    logoUrl: getVisualAsset('prod-first-aid-kit', {
      width: 180,
      height: 180,
      badge: 'SARIAB'
    }),
    reviews: []
  },
  {
    id: 'shop-6',
    name: 'Koh-e-Murdar Gifts & Study',
    tagline: 'Books, stationery, gift hampers & dry fruits',
    description:
      'Curated local shop for notebooks, study books, celebration gift boxes, and roasted Quetta dry fruits.',
    categorySlug: 'books-stationery',
    categoryLabel: 'Books & Stationery',
    zone: 'Brewery Road',
    address: 'Brewery Road Commercial Strip, Quetta',
    rating: 4.7,
    reviewCount: 88,
    sampleEta: '30–45 min',
    sampleDeliveryFeePkr: 190,
    isOpen: false,
    featured: false,
    bannerUrl: getVisualAsset('cat-gifts', {
      width: 720,
      height: 300,
      badge: 'BREWERY RD • GIFTS'
    }),
    logoUrl: getVisualAsset('prod-gift-box', {
      width: 180,
      height: 180,
      badge: 'KOH-E-MURDAR'
    }),
    reviews: []
  }
];

const SAMPLE_PRODUCTS: MarketplaceProduct[] = [
  {
    id: 'prod-101',
    name: 'Special Mutton Rosh & Naan Platter',
    description:
      'Slow-simmered tender mutton platter seasoned with cracked black pepper and sea salt, served with 4 warm tandoori naans.',
    merchantId: 'shop-1',
    merchantName: 'Bolan Table & Kitchen',
    merchantZone: 'Jinnah Road',
    categorySlug: 'food-dining',
    categoryLabel: 'Food & Dining',
    pricePkr: 2450,
    originalPricePkr: 2800,
    discountPct: 13,
    unitLabel: 'Family Platter',
    inStock: true,
    stockCount: 24,
    popular: true,
    trending: true,
    specialOffer: true,
    isNew: false,
    images: [
      'https://images.unsplash.com/photo-1548972175-49b2ca98ba07?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1657225953401-5f95007fc8e0?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-102',
    name: 'Super Kernel Basmati Rice (5kg)',
    description:
      'Aged long-grain aromatic basmati rice ideal for everyday meals, pulao, and festive gatherings.',
    merchantId: 'shop-2',
    merchantName: 'Hanna Valley Grocer',
    merchantZone: 'Quetta Cantt',
    categorySlug: 'groceries',
    categoryLabel: 'Groceries',
    pricePkr: 1950,
    originalPricePkr: 2150,
    discountPct: 9,
    unitLabel: '5 kg Bag',
    inStock: true,
    stockCount: 40,
    popular: true,
    trending: false,
    specialOffer: true,
    isNew: false,
    images: [
      'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-103',
    name: 'ANC Wireless Over-Ear Headphones',
    description:
      'Comfortable over-ear wireless headphones with active noise cancellation, 30-hour battery life, and soft ear cushions.',
    merchantId: 'shop-3',
    merchantName: 'Zarghoon Tech & Gear',
    merchantZone: 'Satellite Town',
    categorySlug: 'electronics',
    categoryLabel: 'Electronics',
    pricePkr: 6200,
    originalPricePkr: 7200,
    discountPct: 14,
    unitLabel: '1 Unit',
    inStock: true,
    stockCount: 12,
    popular: true,
    trending: true,
    specialOffer: true,
    isNew: true,
    images: [
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1635310478752-cad8a1f77d9c?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-104',
    name: 'Handwoven Wool Shawl (Quetta Style)',
    description:
      'Warm woven winter shawl crafted for crisp Quetta evenings with subtle border detailing.',
    merchantId: 'shop-4',
    merchantName: 'Chiltan Looms & Footwear',
    merchantZone: 'Zarghoon Road',
    categorySlug: 'fashion',
    categoryLabel: 'Fashion',
    pricePkr: 3400,
    unitLabel: '1 Shawl',
    inStock: true,
    stockCount: 16,
    popular: true,
    trending: true,
    specialOffer: false,
    isNew: true,
    images: [
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1489710437720-ebb67ec84dd2?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-105',
    name: 'Everyday Cushioned Walking Shoes',
    description:
      'Lightweight breathable walking sneakers with shock-absorbing soles for daily errands and commutes.',
    merchantId: 'shop-4',
    merchantName: 'Chiltan Looms & Footwear',
    merchantZone: 'Zarghoon Road',
    categorySlug: 'shoes',
    categoryLabel: 'Shoes',
    pricePkr: 4150,
    originalPricePkr: 4600,
    discountPct: 10,
    unitLabel: '1 Pair',
    inStock: true,
    stockCount: 10,
    popular: false,
    trending: true,
    specialOffer: true,
    isNew: false,
    images: [
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-106',
    name: 'Complete Family First-Aid & Care Kit',
    description:
      'Compact home care box containing antiseptic wipes, bandages, digital thermometer, and daily wellness items.',
    merchantId: 'shop-5',
    merchantName: 'Sariab Wellness & Care',
    merchantZone: 'Sariab Road',
    categorySlug: 'pharmacy-wellness',
    categoryLabel: 'Pharmacy & Wellness',
    pricePkr: 1650,
    unitLabel: '1 Kit',
    inStock: true,
    stockCount: 20,
    popular: true,
    trending: false,
    specialOffer: false,
    isNew: false,
    images: [
      'https://images.unsplash.com/photo-1607619056574-7b8d3ee536b2?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-107',
    name: '18-Piece Precision Tool & Hardware Set',
    description:
      'Durable screwdrivers, pliers, hex keys, and measuring tape in a zippered case for quick home fixes.',
    merchantId: 'shop-5',
    merchantName: 'Sariab Wellness & Care',
    merchantZone: 'Sariab Road',
    categorySlug: 'home-hardware',
    categoryLabel: 'Home & Hardware',
    pricePkr: 2890,
    unitLabel: '18-Pc Set',
    inStock: true,
    stockCount: 14,
    popular: false,
    trending: false,
    specialOffer: false,
    isNew: true,
    images: [
      'https://images.unsplash.com/photo-1610052891816-6d5823f9ec32?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-108',
    name: 'Heavy-Duty Waterproof Sealant & Tape Pack',
    description:
      'Weather-resistant repair sealant and butyl sealing tape suitable for roof edges, pipes, and fixtures.',
    merchantId: 'shop-5',
    merchantName: 'Sariab Wellness & Care',
    merchantZone: 'Sariab Road',
    categorySlug: 'construction-supplies',
    categoryLabel: 'Construction Supplies',
    pricePkr: 1490,
    unitLabel: 'Combo Pack',
    inStock: true,
    stockCount: 25,
    popular: false,
    trending: false,
    specialOffer: false,
    isNew: false,
    images: [
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-109',
    name: 'Hardcover Study Notebooks & Gel Pen Bundle',
    description:
      'Set of 4 ruled A4 hardcover notebooks paired with smooth-writing gel pens for students and professionals.',
    merchantId: 'shop-6',
    merchantName: 'Koh-e-Murdar Gifts & Study',
    merchantZone: 'Brewery Road',
    categorySlug: 'books-stationery',
    categoryLabel: 'Books & Stationery',
    pricePkr: 1180,
    unitLabel: '4-Book Bundle',
    inStock: true,
    stockCount: 30,
    popular: false,
    trending: true,
    specialOffer: false,
    isNew: true,
    images: [
      'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-110',
    name: 'Celebration Gift Box & Floral Arrangement',
    description:
      'Thoughtfully wrapped gift hamper with seasonal blooms and greeting card for birthdays and family visits.',
    merchantId: 'shop-6',
    merchantName: 'Koh-e-Murdar Gifts & Study',
    merchantZone: 'Brewery Road',
    categorySlug: 'gifts-flowers',
    categoryLabel: 'Gifts & Flowers',
    pricePkr: 3250,
    originalPricePkr: 3650,
    discountPct: 11,
    unitLabel: 'Gift Box',
    inStock: true,
    stockCount: 8,
    popular: true,
    trending: false,
    specialOffer: true,
    isNew: false,
    images: [
      'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-111',
    name: 'Stainless Steel Cookware & Dish Care Duo',
    description:
      'Everyday kitchen dish soap concentrate with dual microfibre scrubbing pads for spotless cookware.',
    merchantId: 'shop-2',
    merchantName: 'Hanna Valley Grocer',
    merchantZone: 'Quetta Cantt',
    categorySlug: 'household-products',
    categoryLabel: 'Household Products',
    pricePkr: 920,
    unitLabel: 'Household Duo',
    inStock: true,
    stockCount: 35,
    popular: false,
    trending: false,
    specialOffer: false,
    isNew: false,
    images: [
      'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1563453392212-326f5e854473?auto=format&fit=crop&w=800&q=80'
    ]
  },
  {
    id: 'prod-112',
    name: '65W GaN Fast Wall Charger (USB-C)',
    description:
      'Compact high-efficiency wall charger for laptops, tablets, and phones—currently temporarily out of stock.',
    merchantId: 'shop-3',
    merchantName: 'Zarghoon Tech & Gear',
    merchantZone: 'Satellite Town',
    categorySlug: 'other-permitted',
    categoryLabel: 'Other Permitted Products',
    pricePkr: 3600,
    unitLabel: '1 Adapter',
    inStock: false,
    stockCount: 0,
    popular: false,
    trending: false,
    specialOffer: false,
    isNew: false,
    images: [
      'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=800&q=80'
    ]
  }
];

const ORDER_STAGES: { stage: OrderStageIndex; label: string; desc: string }[] = [
  { stage: 1, label: 'Order Placed', desc: 'Your order has been received and is awaiting merchant confirmation.' },
  { stage: 2, label: 'Merchant Confirmed', desc: 'The merchant has reviewed and accepted your order.' },
  { stage: 3, label: 'Preparing', desc: 'Your order is being packed and prepared for delivery.' },
  { stage: 4, label: 'Ready for Pickup', desc: 'Your parcel is ready at the shop for rider collection.' },
  { stage: 5, label: 'Rider Assigned', desc: 'A verified QuettaBazaar rider has accepted your delivery.' },
  { stage: 6, label: 'Picked Up', desc: 'Your parcel has been collected from the merchant by the rider.' },
  { stage: 7, label: 'Out for Delivery', desc: 'Your rider is on the way to your delivery address.' },
  { stage: 8, label: 'Delivered', desc: 'Your order has been successfully delivered.' }
];

function mapBackendOrder(order: any): CustomerOrder {
  const fulfilments = Array.isArray(order.fulfilmentOrders) ? order.fulfilmentOrders : [];
  const eventFor = (fulfilment: any, statuses: string[]) =>
    fulfilment.statusHistory?.find((event: any) => statuses.includes(event.status));
  const milestoneDate = (fulfilment: any, stage: OrderStageIndex): Date | null => {
    if (stage === 1) return new Date(order.createdAt);
    if (stage === 5 && fulfilment.riderAssignment?.assignedAt) {
      return new Date(fulfilment.riderAssignment.assignedAt);
    }

    const statuses: Record<number, string[]> = {
      2: ['CONFIRMED'],
      3: ['PREPARING'],
      4: ['READY_FOR_PICKUP'],
      5: ['ASSIGNED', 'ACCEPTED'],
      6: ['PICKED_UP'],
      7: ['OUT_FOR_DELIVERY', 'IN_TRANSIT', 'ARRIVED_AT_BUYER'],
      8: ['DELIVERED']
    };
    const event = eventFor(fulfilment, statuses[stage] || []);
    return event?.createdAt ? new Date(event.createdAt) : null;
  };
  const groupFor = (fulfilment: any): MerchantFulfilmentGroup => {
    const assignment = fulfilment.riderAssignment;
    const rider = assignment?.rider;
    const riderPhoto = rider
      ? `${API_BASE}/orders/${encodeURIComponent(order.id)}/rider-photo/${encodeURIComponent(fulfilment.id)}`
      : undefined;

    return {
      fulfilmentOrderId: fulfilment.id,
      merchantId: fulfilment.shopId,
      merchantName: fulfilment.shop?.shopName || 'Merchant',
      merchantZone: fulfilment.shop?.zone || order.deliveryZone || '',
      backendStatus: fulfilment.status,
      merchantSubtotalPkr: Number(fulfilment.merchantSubtotalPkr || 0),
      sampleDeliveryFeePkr: Number(fulfilment.deliveryFeePkr || 0),
      rider: rider ? {
        fullName: rider.fullName,
        phone: rider.user?.phone || undefined,
        photoUrl: riderPhoto,
        rating: Number(rider.rating || 0),
        reviewCount: Number(rider.reviewCount || 0),
        riderCode: rider.riderCode || undefined
      } : null,
      items: (fulfilment.orderItems || []).map((item: any) => ({
        productId: item.productId,
        name: item.productName || 'Product',
        unitPricePkr: Number(item.unitPricePkr || 0),
        quantity: item.quantity,
        lineSubtotalPkr: Number(item.lineSubtotalPkr || 0),
        imageUrl: item.product?.images?.[0]?.url || undefined
      }))
    };
  };

  const merchantGroups = fulfilments.map(groupFor);
  const activeFulfilments = fulfilments.filter((fulfilment: any) => fulfilment.status !== 'CANCELLED');
  const completedStages: { stage: OrderStageIndex; label: string; timestamp: string; note: string }[] = [];
  for (const stage of ORDER_STAGES) {
    if (stage.stage === 1) {
      completedStages.push({
        stage: stage.stage,
        label: stage.label,
        timestamp: new Date(order.createdAt).toISOString(),
        note: 'Order received by QuettaBazaar.'
      });
      continue;
    }
    const milestoneFulfilments = stage.stage === 8 || !activeFulfilments.length
      ? fulfilments
      : activeFulfilments;
    if (!milestoneFulfilments.length) continue;
    const dates: (Date | null)[] = milestoneFulfilments.map((fulfilment: any) => milestoneDate(fulfilment, stage.stage));
    const validDates = dates.filter((date): date is Date => date !== null);
    if (validDates.length !== dates.length) continue;
    const latestDate = new Date(Math.max(...validDates.map((date) => date.getTime())));
    const stageEvents = milestoneFulfilments
      .map((fulfilment: any) =>
        eventFor(fulfilment, stage.stage === 5 ? ['ASSIGNED', 'ACCEPTED'] : ({
          2: ['CONFIRMED'],
          3: ['PREPARING'],
          4: ['READY_FOR_PICKUP'],
          6: ['PICKED_UP'],
          7: ['OUT_FOR_DELIVERY', 'IN_TRANSIT', 'ARRIVED_AT_BUYER'],
          8: ['DELIVERED']
        } as Record<number, string[]>)[stage.stage] || []))
      .filter(Boolean);

    completedStages.push({
      stage: stage.stage,
      label: stage.label,
      timestamp: latestDate.toISOString(),
      note: stageEvents.map((event: any) => event.notes).filter(Boolean).join(' ')
    });
  }
  const progressFulfilments = activeFulfilments.length ? activeFulfilments : fulfilments;
  const currentStage = progressFulfilments.length
    ? Math.min(...progressFulfilments.map((fulfilment: any) => {
      for (let stage = 8; stage >= 2; stage -= 1) {
        if (milestoneDate(fulfilment, stage as OrderStageIndex)) return stage;
      }
      return 1;
    })) as OrderStageIndex
    : 1;
  const firstAssignment = fulfilments.find((fulfilment: any) => fulfilment.riderAssignment)?.riderAssignment;
  const rider = firstAssignment?.rider;

  return {
    id: order.id,
    orderNumber: order.orderNumber || order.id,
    backendStatus: order.status,
    createdAt: new Date(order.createdAt).toISOString(),
    customerName: order.customer?.fullName || order.deliveryAddress?.recipientName || '',
    customerPhone: order.customer?.user?.phone || order.deliveryAddress?.phone || '',
    deliveryZone: order.deliveryZone || order.deliveryAddress?.zone || '',
    deliveryAddress: order.deliveryAddress?.streetAddress || order.deliveryAddressText || '',
    orderNotes: order.orderNotes || '',
    paymentMethod: order.paymentMethod || 'COD',
    paymentLabel: order.paymentMethod === 'COD' ? 'Cash on Delivery' : String(order.paymentMethod || ''),
    merchantGroups,
    productSubtotalPkr: Number(order.productSubtotalPkr || 0),
    totalDeliveryFeePkr: Number(order.totalDeliveryFeePkr || 0),
    serviceFeePkr: Number(order.serviceFeePkr || 0),
    grandTotalPkr: Number(order.grandTotalPkr || 0),
    stage: currentStage,
    stageHistory: completedStages,
    rider: rider ? {
      fullName: rider.fullName,
      vehicleType: rider.vehicleType,
      plateNumber: rider.plateNumber,
      zone: rider.zone,
      rating: Number(rider.rating || 0),
      reviewCount: Number(rider.reviewCount || 0),
      riderCode: rider.riderCode || undefined,
      phone: rider.user?.phone || undefined,
      photoUrl: `${API_BASE}/orders/${encodeURIComponent(order.id)}/rider-photo/${encodeURIComponent(firstAssignment.fulfilmentOrderId)}`
    } : null
  };
}

const FAQS = [
  {
    q: 'Can I buy items from multiple Quetta shops in a single checkout?',
    a: 'Yes. You can add items from different shops into one cart; at checkout, items are organized into merchant fulfilment groups under one customer order ID.'
  },
  {
    q: 'How do I follow an order?',
    a: 'Sign in and open Order Tracking to see status updates recorded by the merchant, rider, and delivery workflow.'
  },
  {
    q: 'Which areas in Quetta are included as sample delivery zones?',
    a: 'Sample zones include Jinnah Road, Satellite Town, Quetta Cantt, Sariab Road, Zarghoon Road, Alamdar Road, Brewery Road, and Hanna Valley.'
  },
  {
    q: 'How do merchants, riders, and admins access their portals?',
    a: 'Merchant Portal, Rider Portal, and Admin Dashboard are separate web applications. Use the portal handoff links in the footer to view their separate-portal status.'
  }
];

const STORAGE_KEY = 'quettabazaar_customer_storefront_v1';

const INITIAL_STATE: StorefrontState = {
  brandName: 'QuettaBazaar',
  city: 'Quetta',
  region: 'Balochistan, Pakistan',
  selectedZone: 'Satellite Town',
  searchQuery: '',
  selectedCategory: 'ALL',
  selectedMerchantId: 'ALL',
  cart: [],
  wishlist: ['prod-103', 'prod-104'],
  orders: [],
  activeOrderId: '',
  auth: {
    loggedIn: false,
    user: {
      id: '',
      name: '',
      email: '',
      phone: '',
      defaultZone: 'Satellite Town'
    }
  },
  savedAddresses: [
    {
      id: 'addr-1',
      label: 'Home — Satellite Town',
      recipientName: 'Amina Tareen',
      phone: '+92 300 8314401',
      zone: 'Satellite Town',
      streetAddress: 'House 24, Block 4, Satellite Town, Quetta',
      isDefault: true
    },
    {
      id: 'addr-2',
      label: 'Office — Zarghoon Road',
      recipientName: 'Amina Tareen',
      phone: '+92 300 8314401',
      zone: 'Zarghoon Road',
      streetAddress: 'Suite 6, Zarghoon Avenue, Quetta',
      isDefault: false
    }
  ],
  notifications: [],
  supportTickets: [
    {
      id: 'TKT-901',
      type: 'ORDER_COMPLAINT',
      subject: 'Delivery timing inquiry for Satellite Town',
      orderId: 'QB-50412',
      message: 'Asked for sample delivery timeline estimate to Block 4, Satellite Town.',
      status: 'Open (Simulated)',
      createdAt: 'Today, 04:25 PM'
    }
  ]
};

function loadStorefrontState(): StorefrontState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const savedToken = window.localStorage.getItem('qb_customer_token');
    const savedUserRaw = window.localStorage.getItem('qb_customer_user');
    let qbUser: any = null;
    if (savedToken && savedUserRaw) {
      try { qbUser = JSON.parse(savedUserRaw); } catch { }
    }

    if (!raw) {
      return {
        ...INITIAL_STATE,
        auth: qbUser ? {
          loggedIn: true,
          user: {
            id: qbUser.id,
            name: qbUser.customerProfile?.fullName || qbUser.fullName || qbUser.email.split('@')[0],
            email: qbUser.email,
            phone: qbUser.phone || '',
            defaultZone: qbUser.customerProfile?.defaultZone || 'Satellite Town'
          }
        } : {
          loggedIn: false,
          user: { id: '', name: '', email: '', phone: '', defaultZone: 'Satellite Town' }
        }
      };
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return INITIAL_STATE;
    return {
      ...INITIAL_STATE,
      ...parsed,
      auth: qbUser ? {
        loggedIn: true,
        user: {
          id: qbUser.id,
          name: qbUser.customerProfile?.fullName || qbUser.fullName || qbUser.email.split('@')[0],
          email: qbUser.email,
          phone: qbUser.phone || '',
          defaultZone: qbUser.customerProfile?.defaultZone || 'Satellite Town'
        }
      } : {
        loggedIn: false,
        user: { id: '', name: '', email: '', phone: '', defaultZone: 'Satellite Town' }
      },
      cart: Array.isArray(parsed.cart) ? parsed.cart : INITIAL_STATE.cart,
      wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : INITIAL_STATE.wishlist,
      // Order history is sourced from the authenticated orders API, never browser-only state.
      orders: [],
      activeOrderId: '',
      savedAddresses: Array.isArray(parsed.savedAddresses)
        ? parsed.savedAddresses
        : INITIAL_STATE.savedAddresses,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : INITIAL_STATE.notifications,
      supportTickets: Array.isArray(parsed.supportTickets)
        ? parsed.supportTickets
        : INITIAL_STATE.supportTickets
    };
  } catch {
    return INITIAL_STATE;
  }
}

// ============================================================================
// 4. SHARED UI HELPERS (CategoryIcon, ProductCard, ShopCard)
// ============================================================================

function CategoryIcon({
  iconKey,
  className = 'w-5 h-5'
}: {
  iconKey: CategoryItem['iconKey'];
  className?: string;
}) {
  switch (iconKey) {
    case 'food':
      return <Utensils className={className} />;
    case 'groceries':
      return <GroceryIcon className={className} />;
    case 'electronics':
      return <Smartphone className={className} />;
    case 'fashion':
      return <Shirt className={className} />;
    case 'shoes':
      return <Footprints className={className} />;
    case 'pharmacy':
      return <Pill className={className} />;
    case 'hardware':
      return <Wrench className={className} />;
    case 'construction':
      return <HardHat className={className} />;
    case 'books':
      return <BookOpen className={className} />;
    case 'gifts':
      return <Gift className={className} />;
    case 'household':
      return <Sparkles className={className} />;
    default:
      return <Layers className={className} />;
  }
}

function ProductCard({
  product,
  wishlisted,
  onToggleWishlist,
  onAddToCart,
  onOpenProduct
}: {
  product: MarketplaceProduct;
  wishlisted: boolean;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (product: MarketplaceProduct) => void;
  onOpenProduct: (id: string) => void;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col justify-between group">
      <div>
        <div className="relative aspect-square bg-[#0B1530] overflow-hidden">
          <button
            type="button"
            onClick={() => onOpenProduct(product.id)}
            className="w-full h-full block text-left"
          >
            <SafeImage
              src={product.images[0]}
              fallbackSrc={product.images[1]}
              alt={product.name}
              className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
            />
          </button>

          {product.discountPct ? (
            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#FACC15] text-[#0B1530] text-[11px] font-extrabold shadow">
              {product.discountPct}% OFF
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => onToggleWishlist(product.id)}
            aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            className={`absolute top-3 right-3 p-2 rounded-full border transition shadow-sm ${wishlisted
              ? 'bg-[#0B1530] text-[#FACC15] border-[#0B1530]'
              : 'bg-white/95 text-slate-700 border-slate-200 hover:text-[#0B1530]'
              }`}
          >
            <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-slate-500 truncate">{product.merchantName}</span>
            {(() => {
              const outOfStock = !product.inStock || product.stockCount <= 0;
              const lowStock = !outOfStock && product.stockCount <= (product.lowStockThreshold ?? 5);
              return (
                <span
                  className={`px-2 py-0.5 rounded-full font-bold shrink-0 ${
                    outOfStock
                      ? 'bg-rose-100 text-rose-700 border border-rose-200'
                      : lowStock
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  {outOfStock ? 'OUT OF STOCK' : lowStock ? `LOW STOCK (${product.stockCount})` : 'IN STOCK'}
                </span>
              );
            })()}
          </div>

          <button
            type="button"
            onClick={() => onOpenProduct(product.id)}
            className="text-left font-extrabold text-sm text-slate-900 hover:text-[#0B1530] line-clamp-1 block"
          >
            {product.name}
          </button>

          <p className="text-xs text-slate-500 line-clamp-2">{product.description}</p>
        </div>
      </div>

      <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-extrabold text-slate-900">
            PKR {product.pricePkr.toLocaleString()}
          </div>
          {product.originalPricePkr ? (
            <div className="text-[11px] text-slate-400 line-through">
              PKR {product.originalPricePkr.toLocaleString()}
            </div>
          ) : (
            <div className="text-[11px] text-slate-400">{product.unitLabel}</div>
          )}
        </div>

        <button
          type="button"
          disabled={!product.inStock || product.stockCount <= 0}
          onClick={() => onAddToCart(product)}
          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${product.inStock && product.stockCount > 0
            ? 'bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] shadow-xs'
            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{!product.inStock || product.stockCount <= 0 ? 'OUT OF STOCK' : 'Add to Cart'}</span>
        </button>
      </div>
    </div>
  );
}

function ShopCard({
  shop,
  onOpenShop
}: {
  shop: MerchantShop;
  onOpenShop: (shopId: string) => void;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col justify-between">
      <div>
        <div className="relative aspect-[16/9] bg-[#0B1530]">
          <SafeImage
            src={shop.bannerUrl}
            alt={shop.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-3 right-3">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shadow ${shop.isOpen
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-800 text-slate-200'
                }`}
            >
              {shop.isOpen ? 'Open' : 'Closed'}
            </span>
          </div>
          <div className="absolute -bottom-6 left-4 w-14 h-14 rounded-2xl border-2 border-white bg-[#0B1530] overflow-hidden shadow-md">
            <SafeImage src={shop.logoUrl} alt={`${shop.name} logo`} className="w-full h-full object-cover" />
          </div>
        </div>

        <div className="pt-8 px-4 pb-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500">
              {shop.categoryLabel} • {shop.zone}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900">
              <Star className="w-3.5 h-3.5 text-[#FACC15] fill-current" />
              <span>{shop.rating.toFixed(1)}</span>
              <span className="text-slate-400 font-medium">({shop.reviewCount})</span>
            </span>
          </div>

          <h3 className="font-extrabold text-base text-slate-900">{shop.name}</h3>
          <p className="text-xs text-slate-500 line-clamp-2">{shop.description}</p>
        </div>
      </div>

      <div className="px-4 py-3 bg-[#F8FAFC] border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
        <div className="text-slate-600">
          <span className="font-bold text-slate-900">PKR {shop.sampleDeliveryFeePkr}</span>{' '}
          <span className="text-[11px]">• {shop.sampleEta} (sample)</span>
        </div>

        <button
          type="button"
          onClick={() => onOpenShop(shop.id)}
          className="px-3.5 py-2 rounded-xl bg-[#0B1530] hover:bg-slate-800 text-[#FACC15] font-extrabold transition inline-flex items-center gap-1"
        >
          <span>View Shop</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 5. HOMEPAGE VIEW (src/pages/HomePage.tsx)
// ============================================================================

function HomePage({
  state,
  onShopNow,
  onSelectCategory,
  onOpenShop,
  onOpenProduct,
  onToggleWishlist,
  onAddToCart,
  onNavigate
}: {
  state: StorefrontState;
  onShopNow: () => void;
  onSelectCategory: (slug: CategorySlug) => void;
  onOpenShop: (shopId: string) => void;
  onOpenProduct: (productId: string) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: MarketplaceProduct) => void;
  onNavigate: (page: CustomerPageId) => void;
}) {
  const featuredShops = SAMPLE_SHOPS.filter((s) => s.featured);
  const popularProducts = SAMPLE_PRODUCTS.filter((p) => p.popular);
  const specialOfferProducts = SAMPLE_PRODUCTS.filter((p) => p.specialOffer);
  const trendingProducts = SAMPLE_PRODUCTS.filter((p) => p.trending || p.isNew);

  const journeySteps = [
    {
      step: 1,
      title: 'Discover shops and products',
      desc: 'Browse Quetta merchants and categories in one place.'
    },
    {
      step: 2,
      title: 'Add products to cart',
      desc: 'Combine items from multiple shops into a single cart.'
    },
    {
      step: 3,
      title: 'Place your order',
      desc: 'Enter your Quetta address and choose an available payment method.'
    },
    {
      step: 4,
      title: 'Merchant prepares your order',
      desc: 'Shops confirm and pack items for fulfilment.'
    },
    {
      step: 5,
      title: 'Platform assigns a delivery rider',
      desc: 'Available rider is assigned to pick up parcels.'
    },
    {
      step: 6,
      title: 'Rider delivers your order',
      desc: 'Follow the recorded status of your order to your doorstep.'
    }
  ];

  return (
    <div className="space-y-12">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-[#0B1530] via-[#0F1D42] to-[#172C61] text-white rounded-3xl p-6 sm:p-10 shadow-md border border-slate-800/40 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-[#FACC15] text-[#0B1530] font-extrabold">
              Multi-Vendor Marketplace • {state.city}, Pakistan
            </span>
            <span className="px-3 py-1 rounded-full bg-white/10 text-slate-200 font-medium">
              Current Zone: <strong className="text-[#FACC15]">{state.selectedZone}</strong>
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
            Shop Multiple Quetta Merchants Through One Platform.
          </h1>

          <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
            Discover local food kitchens, groceries, electronics, fashion, footwear, wellness, and
            home essentials across Quetta—with merchant-wise order clarity and sample delivery
            estimates.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onShopNow}
              className="px-6 py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-sm shadow transition inline-flex items-center gap-2"
            >
              <span>Shop Now</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('SHOPS')}
              className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-sm border border-white/15 transition"
            >
              Browse All Shops
            </button>
          </div>

          {/* Promotional Offer Badges */}
          <div className="pt-3 flex flex-wrap gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/10 text-amber-200 font-semibold">
              Up to 14% Off Featured Bundles (Sample)
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/10 text-emerald-200 font-semibold">
              Multi-Shop Single Checkout
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/10 text-sky-200 font-semibold">
              Cash on Delivery
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="relative rounded-2xl overflow-hidden shadow-xl border border-white/15 aspect-[16/10] bg-[#091126]">
            <SafeImage
              src={ARTWORK.heroShopping}
              alt="Shopping bags and multi-store delivery in Quetta"
              className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1530]/80 via-transparent to-transparent flex items-end p-4">
              <span className="px-3 py-1 rounded-full bg-[#FACC15] text-[#0B1530] text-[11px] font-extrabold shadow">
                Quetta Citywide Delivery • Multi-Merchant Cart
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSelectCategory('fashion')}
              className="relative rounded-xl overflow-hidden border border-white/15 text-left group bg-[#091126] aspect-[16/10]"
            >
              <SafeImage
                src={ARTWORK.bannerTechFashion}
                alt="Fashion and apparel collection"
                className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1530]/85 via-transparent to-transparent flex items-end p-2.5">
                <span className="text-[11px] font-extrabold text-white">Fashion & Style</span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onSelectCategory('groceries')}
              className="relative rounded-xl overflow-hidden border border-white/15 text-left group bg-[#091126] aspect-[16/10]"
            >
              <SafeImage
                src={ARTWORK.bannerGroceriesBags}
                alt="Fresh groceries and pantry bags"
                className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1530]/85 via-transparent to-transparent flex items-end p-2.5">
                <span className="text-[11px] font-extrabold text-[#FACC15]">Fresh Groceries</span>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* 12 Categories Grid */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Shop by Category
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Select any category to filter products across Quetta merchants
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('CATEGORIES')}
            className="text-xs font-extrabold text-[#0B1530] hover:underline inline-flex items-center gap-1"
          >
            <span>All 12 Categories</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => onSelectCategory(cat.slug)}
              className={`rounded-2xl border text-left transition hover:shadow-md flex flex-col justify-between overflow-hidden ${cat.accentBg}`}
            >
              <div className="relative aspect-[16/10] w-full bg-[#0B1530] overflow-hidden">
                <SafeImage
                  src={CATEGORY_VISUALS[cat.slug]}
                  alt={`${cat.name} category`}
                  className="w-full h-full object-cover"
                />
                <span
                  className={`absolute bottom-2 left-2 w-8 h-8 rounded-lg bg-white/95 flex items-center justify-center shadow-xs ${cat.accentFg}`}
                >
                  <CategoryIcon iconKey={cat.iconKey} className="w-4 h-4" />
                </span>
              </div>
              <div className="p-3.5">
                <div className="font-extrabold text-xs sm:text-sm text-slate-900 leading-snug">
                  {cat.name}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">
                  {cat.shortDesc}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Shops */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">Featured Shops</h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Sample local storefronts in {state.city} with indicative delivery times and fees
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('SHOPS')}
            className="text-xs font-extrabold text-[#0B1530] hover:underline inline-flex items-center gap-1"
          >
            <span>View All Shops</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {featuredShops.map((shop) => (
            <ShopCard key={shop.id} shop={shop} onOpenShop={onOpenShop} />
          ))}
        </div>
      </section>

      {/* Popular Products */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">Popular Products</h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Frequently browsed items priced in PKR across participating shops
            </p>
          </div>
          <button
            type="button"
            onClick={onShopNow}
            className="text-xs font-extrabold text-[#0B1530] hover:underline inline-flex items-center gap-1"
          >
            <span>Explore Full Catalog</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {popularProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              wishlisted={state.wishlist.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onAddToCart={onAddToCart}
              onOpenProduct={onOpenProduct}
            />
          ))}
        </div>
      </section>

      {/* Special Offers Banner & Deal Items */}
      <section className="space-y-4">
        <div className="relative rounded-3xl overflow-hidden bg-[#0B1530] text-white p-6 sm:p-8 shadow-md">
          <SafeImage
            src={ARTWORK.bannerQuetta}
            alt="Special Offers and Discounts Banner"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FACC15] text-[#0B1530] text-xs font-extrabold">
                <OfferIcon className="w-3.5 h-3.5" />
                <span>Special Offers (Sample Promotions)</span>
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold">
                Bundle Deals Across Food, Groceries, Tech & Gifts
              </h2>
              <p className="text-xs sm:text-sm text-slate-200">
                Sample discounted items shown for storefront catalog testing in Quetta.
              </p>
            </div>
            <button
              type="button"
              onClick={onShopNow}
              className="px-5 py-2.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-xs shrink-0 self-start md:self-auto shadow"
            >
              See Discounted Items
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {specialOfferProducts.slice(0, 4).map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              wishlisted={state.wishlist.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onAddToCart={onAddToCart}
              onOpenProduct={onOpenProduct}
            />
          ))}
        </div>
      </section>

      {/* Trending Products */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-[#0B1530]" />
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Trending & Recently Added
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              High-interest items and recent sample additions
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {trendingProducts.slice(0, 4).map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              wishlisted={state.wishlist.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onAddToCart={onAddToCart}
              onOpenProduct={onOpenProduct}
            />
          ))}
        </div>
      </section>

      {/* How It Works (6 Steps) */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="max-w-2xl">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            How {state.brandName} Works
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            A clear six-step customer order and delivery journey connecting buyers, merchants, and
            riders.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {journeySteps.map((s) => (
            <div
              key={s.step}
              className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 space-y-2"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#0B1530] text-[#FACC15] font-extrabold text-xs flex items-center justify-center shrink-0">
                  {s.step}
                </span>
                <h3 className="font-extrabold text-sm text-slate-900">{s.title}</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed pl-9">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 6. CATEGORIES, SHOPS, SHOP DETAIL, PRODUCTS & PRODUCT DETAIL PAGES
// ============================================================================

function CategoriesPage({
  onSelectCategory
}: {
  onSelectCategory: (slug: CategorySlug) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">All Marketplace Categories</h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Choose a category to view matching products across Quetta shops
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {CATEGORIES.map((cat) => {
          const count = SAMPLE_PRODUCTS.filter((p) => p.categorySlug === cat.slug).length;
          return (
            <button
              key={cat.slug}
              type="button"
              onClick={() => onSelectCategory(cat.slug)}
              className={`rounded-2xl border text-left transition hover:shadow-md flex flex-col justify-between overflow-hidden ${cat.accentBg}`}
            >
              <div className="relative aspect-[16/10] w-full bg-[#0B1530] overflow-hidden">
                <SafeImage
                  src={CATEGORY_VISUALS[cat.slug]}
                  alt={`${cat.name} category`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-white/95 text-slate-800 text-[11px] font-bold shadow-xs">
                  {count} {count === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="font-extrabold text-base text-slate-900">{cat.name}</div>
                  <div className="text-xs text-slate-600 mt-1">{cat.shortDesc}</div>
                </div>
                <div
                  className={`w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-xs shrink-0 ${cat.accentFg}`}
                >
                  <CategoryIcon iconKey={cat.iconKey} className="w-5 h-5" />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ShopsDirectoryPage({
  onOpenShop
}: {
  onOpenShop: (shopId: string) => void;
}) {
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [onlyOpen, setOnlyOpen] = useState(false);

  const filteredShops = SAMPLE_SHOPS.filter((s) => {
    const matchZone = zoneFilter === 'ALL' || s.zone === zoneFilter;
    const matchOpen = !onlyOpen || s.isOpen;
    return matchZone && matchOpen;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Quetta Merchant Shops</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Explore individual storefronts and browse their products independently
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
          >
            <option value="ALL">All Quetta Areas</option>
            {QUETTA_ZONES.map((z) => (
              <option key={z.id} value={z.name}>
                {z.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyOpen}
              onChange={(e) => setOnlyOpen(e.target.checked)}
            />
            <span>Open Shops Only</span>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredShops.map((shop) => (
          <ShopCard key={shop.id} shop={shop} onOpenShop={onOpenShop} />
        ))}
      </div>
    </div>
  );
}

function ShopDetailPage({
  shopId,
  wishlist,
  onBack,
  onToggleWishlist,
  onAddToCart,
  onOpenProduct
}: {
  shopId: string;
  wishlist: string[];
  onBack: () => void;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (p: MarketplaceProduct) => void;
  onOpenProduct: (id: string) => void;
}) {
  const shop = SAMPLE_SHOPS.find((s) => s.id === shopId) || SAMPLE_SHOPS[0];
  const shopProducts = SAMPLE_PRODUCTS.filter((p) => p.merchantId === shop.id);

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700 hover:text-[#0B1530]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Shops</span>
      </button>

      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="h-44 sm:h-52 bg-[#0B1530] relative">
          <SafeImage src={shop.bannerUrl} alt={shop.name} className="w-full h-full object-cover" />
        </div>
        <div className="px-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10">
            <div className="flex items-end gap-4">
              <div className="w-20 h-20 rounded-2xl border-4 border-white bg-[#0B1530] overflow-hidden shadow-md shrink-0">
                <SafeImage src={shop.logoUrl} alt={shop.name} className="w-full h-full object-cover" />
              </div>
              <div className="pt-10 sm:pt-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold">
                    {shop.categoryLabel}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-extrabold ${shop.isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                      }`}
                  >
                    {shop.isOpen ? 'Open' : 'Closed'}
                  </span>
                </div>
                <h1 className="text-2xl font-extrabold text-slate-900 mt-1">{shop.name}</h1>
                <p className="text-xs text-slate-500">
                  {shop.address} • Sample delivery fee: <strong>PKR {shop.sampleDeliveryFeePkr}</strong>{' '}
                  ({shop.sampleEta})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-extrabold bg-[#F8FAFC] px-4 py-2.5 rounded-2xl border border-slate-200 self-start sm:self-auto">
              <Star className="w-4 h-4 text-[#FACC15] fill-current" />
              <span>{shop.rating.toFixed(1)}</span>
              <span className="text-slate-400 font-medium">({shop.reviewCount} sample reviews)</span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 mt-4 leading-relaxed max-w-3xl">
            {shop.description}
          </p>
        </div>
      </div>

      {/* Shop Products */}
      <div className="space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">
          Products from {shop.name} ({shopProducts.length})
        </h2>
        {shopProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            No sample products currently listed for this shop.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {shopProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                wishlisted={wishlist.includes(p.id)}
                onToggleWishlist={onToggleWishlist}
                onAddToCart={onAddToCart}
                onOpenProduct={onOpenProduct}
              />
            ))}
          </div>
        )}
      </div>

      {/* Sample Reviews */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 text-xs">
        <h2 className="text-base font-extrabold text-slate-900">Sample Customer Reviews</h2>
        {shop.reviews.length === 0 ? (
          <p className="text-slate-500">No sample reviews recorded yet for this storefront.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {shop.reviews.map((rev) => (
              <div key={rev.id} className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200">
                <div className="flex items-center justify-between font-bold text-slate-900">
                  <span>{rev.author}</span>
                  <span>★ {rev.rating}.0 • {rev.dateLabel}</span>
                </div>
                <p className="text-slate-600 mt-1">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ProductsListingPage({
  state,
  onUpdateFilters,
  onToggleWishlist,
  onAddToCart,
  onOpenProduct,
  liveProductsVersion
}: {
  state: StorefrontState;
  onUpdateFilters: (patch: {
    searchQuery?: string;
    selectedCategory?: 'ALL' | CategorySlug;
    selectedMerchantId?: string;
  }) => void;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (p: MarketplaceProduct) => void;
  onOpenProduct: (id: string) => void;
  liveProductsVersion: number;
}) {
  const [maxPricePkr, setMaxPricePkr] = useState<number>(8000);
  const [onlyInStock, setOnlyInStock] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<
    'FEATURED' | 'POPULARITY' | 'PRICE_ASC' | 'PRICE_DESC' | 'NEWEST'
  >('FEATURED');
  const [visibleLimit, setVisibleLimit] = useState<number>(8);

  const filteredProducts = useMemo(() => {
    const q = state.searchQuery.trim().toLowerCase();
    const list = SAMPLE_PRODUCTS.filter((p) => {
      const matchCat =
        state.selectedCategory === 'ALL' || p.categorySlug === state.selectedCategory;
      const matchMerchant =
        state.selectedMerchantId === 'ALL' || p.merchantId === state.selectedMerchantId;
      const matchPrice = p.pricePkr <= maxPricePkr;
      const matchStock = !onlyInStock || p.inStock;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.merchantName.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q);
      return matchCat && matchMerchant && matchPrice && matchStock && matchQuery;
    });

    const sorted = [...list];
    if (sortBy === 'PRICE_ASC') sorted.sort((a, b) => a.pricePkr - b.pricePkr);
    if (sortBy === 'PRICE_DESC') sorted.sort((a, b) => b.pricePkr - a.pricePkr);
    if (sortBy === 'POPULARITY')
      sorted.sort((a, b) => Number(b.popular) - Number(a.popular));
    if (sortBy === 'NEWEST') sorted.sort((a, b) => Number(b.isNew) - Number(a.isNew));
    return sorted;
  }, [
    state.searchQuery,
    state.selectedCategory,
    state.selectedMerchantId,
    maxPricePkr,
    onlyInStock,
    sortBy,
    liveProductsVersion
  ]);

  const shownProducts = filteredProducts.slice(0, visibleLimit);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Marketplace Products</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Showing {shownProducts.length} of {filteredProducts.length} matching sample items
          </p>
        </div>

        {(state.searchQuery ||
          state.selectedCategory !== 'ALL' ||
          state.selectedMerchantId !== 'ALL' ||
          onlyInStock ||
          maxPricePkr < 8000) && (
            <button
              type="button"
              onClick={() => {
                onUpdateFilters({
                  searchQuery: '',
                  selectedCategory: 'ALL',
                  selectedMerchantId: 'ALL'
                });
                setMaxPricePkr(8000);
                setOnlyInStock(false);
                setSortBy('FEATURED');
              }}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-extrabold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
      </div>

      {/* Filter & Sort Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={state.searchQuery}
            onChange={(e) => onUpdateFilters({ searchQuery: e.target.value })}
            placeholder="Filter by product or shop..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-[#F8FAFC]"
          />
        </div>

        <select
          value={state.selectedCategory}
          onChange={(e) =>
            onUpdateFilters({ selectedCategory: e.target.value as 'ALL' | CategorySlug })
          }
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
        >
          <option value="ALL">All Categories (12)</option>
          {CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={state.selectedMerchantId}
          onChange={(e) => onUpdateFilters({ selectedMerchantId: e.target.value })}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
        >
          <option value="ALL">All Quetta Shops</option>
          {SAMPLE_SHOPS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) =>
            setSortBy(
              e.target.value as 'FEATURED' | 'POPULARITY' | 'PRICE_ASC' | 'PRICE_DESC' | 'NEWEST'
            )
          }
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
        >
          <option value="FEATURED">Sort: Featured</option>
          <option value="POPULARITY">Sort: Popularity</option>
          <option value="PRICE_ASC">Price: Low to High</option>
          <option value="PRICE_DESC">Price: High to Low</option>
          <option value="NEWEST">Sort: Newest</option>
        </select>

        <div className="flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
            <span>Max: PKR {maxPricePkr.toLocaleString()}</span>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
              />
              <span>In Stock</span>
            </label>
          </div>
          <input
            type="range"
            min={900}
            max={8000}
            step={100}
            value={maxPricePkr}
            onChange={(e) => setMaxPricePkr(Number(e.target.value))}
            className="w-full accent-[#0B1530]"
          />
        </div>
      </div>

      {/* Product Grid or Empty State */}
      {shownProducts.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <Search className="w-6 h-6" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900">No Matching Products Found</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Try clearing your search term or widening the category, shop, or price filter.
          </p>
          <button
            type="button"
            onClick={() => {
              onUpdateFilters({
                searchQuery: '',
                selectedCategory: 'ALL',
                selectedMerchantId: 'ALL'
              });
              setMaxPricePkr(8000);
              setOnlyInStock(false);
            }}
            className="px-4 py-2.5 rounded-xl bg-[#FACC15] text-[#0B1530] font-extrabold text-xs"
          >
            Clear Search & Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {shownProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                wishlisted={state.wishlist.includes(p.id)}
                onToggleWishlist={onToggleWishlist}
                onAddToCart={onAddToCart}
                onOpenProduct={onOpenProduct}
              />
            ))}
          </div>

          {visibleLimit < filteredProducts.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 4)}
                className="px-6 py-2.5 rounded-xl bg-[#0B1530] hover:bg-slate-800 text-[#FACC15] font-extrabold text-xs shadow transition"
              >
                Load More Products ({filteredProducts.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ProductDetailsPage({
  productId,
  wishlisted,
  onBack,
  onToggleWishlist,
  onAddQtyToCart,
  onBuyNow,
  onOpenShop,
  onOpenProduct
}: {
  productId: string;
  wishlisted: boolean;
  onBack: () => void;
  onToggleWishlist: (id: string) => void;
  onAddQtyToCart: (product: MarketplaceProduct, qty: number) => void;
  onBuyNow: (product: MarketplaceProduct, qty: number) => void;
  onOpenShop: (shopId: string) => void;
  onOpenProduct: (id: string) => void;
}) {
  const product = SAMPLE_PRODUCTS.find((p) => p.id === productId) || SAMPLE_PRODUCTS[0];
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setActiveImgIdx(0);
    setQty(1);
  }, [product.id]);

  const related = SAMPLE_PRODUCTS.filter(
    (p) => p.id !== product.id && (p.categorySlug === product.categorySlug || p.merchantId === product.merchantId)
  ).slice(0, 4);

  return (
    <div className="space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700 hover:text-[#0B1530]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Products</span>
      </button>

      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Image Gallery */}
        <div className="lg:col-span-6 space-y-3">
          <div className="h-72 sm:h-80 rounded-2xl bg-[#0B1530] overflow-hidden relative">
            <SafeImage
              src={product.images[activeImgIdx] || product.images[0]}
              alt={product.name}
              className="w-full h-full object-cover"
            />
            {product.discountPct ? (
              <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-[#FACC15] text-[#0B1530] text-xs font-extrabold">
                {product.discountPct}% OFF
              </span>
            ) : null}
          </div>

          {product.images.length > 1 && (
            <div className="flex gap-2.5">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImgIdx(idx)}
                  className={`w-20 h-16 rounded-xl overflow-hidden border-2 ${activeImgIdx === idx ? 'border-[#0B1530]' : 'border-transparent opacity-70'
                    }`}
                >
                  <SafeImage src={img} alt={`${product.name} view ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info & Actions */}
        <div className="lg:col-span-6 flex flex-col justify-between space-y-6 text-xs">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-bold">
                {product.categoryLabel}
              </span>
              {(() => {
                const outOfStock = !product.inStock || product.stockCount <= 0;
                const lowStock = !outOfStock && product.stockCount <= (product.lowStockThreshold ?? 5);
                return (
                  <span
                    className={`px-2.5 py-1 rounded-full font-extrabold ${
                      outOfStock
                        ? 'bg-rose-100 text-rose-700'
                        : lowStock
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {outOfStock
                      ? 'OUT OF STOCK'
                      : lowStock
                        ? `LOW STOCK (${product.stockCount} available)`
                        : `IN STOCK (${product.stockCount} available)`}
                  </span>
                );
              })()}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{product.name}</h1>

            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-extrabold text-[#0B1530]">
                PKR {product.pricePkr.toLocaleString()}
              </span>
              {product.originalPricePkr ? (
                <span className="text-sm text-slate-400 line-through">
                  PKR {product.originalPricePkr.toLocaleString()}
                </span>
              ) : null}
              <span className="text-slate-500">• {product.unitLabel}</span>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>

            {/* Merchant Info Box */}
            <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-slate-400 uppercase">Sold By</div>
                <div className="font-extrabold text-sm text-slate-900">{product.merchantName}</div>
                <div className="text-slate-500">Quetta Zone: {product.merchantZone}</div>
              </div>
              <button
                type="button"
                onClick={() => onOpenShop(product.merchantId)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:border-[#0B1530] font-extrabold text-slate-900"
              >
                Visit Shop
              </button>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-center gap-3">
              <span className="font-bold text-slate-700">Quantity:</span>
              <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-slate-700 hover:bg-slate-50 rounded-l-xl"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-4 font-extrabold text-slate-900">{qty}</span>
                <button
                  type="button"
                  disabled={!product.inStock || product.stockCount <= 0 || qty >= product.stockCount}
                  onClick={() => setQty((q) => Math.min(product.stockCount || 1, q + 1))}
                  className="p-2.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40 rounded-r-xl"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                className={`p-2.5 rounded-xl border transition ${wishlisted
                  ? 'bg-[#0B1530] text-[#FACC15] border-[#0B1530]'
                  : 'bg-white text-slate-700 border-slate-300'
                  }`}
                aria-label="Toggle wishlist"
              >
                <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
              </button>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!product.inStock || product.stockCount <= 0}
                onClick={() => onAddQtyToCart(product, qty)}
                className="flex-1 min-w-[160px] py-3 px-5 rounded-xl bg-[#0B1530] hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-[#FACC15] font-extrabold text-sm transition"
              >
                {!product.inStock || product.stockCount <= 0 ? 'OUT OF STOCK' : 'Add to Cart'}
              </button>
              <button
                type="button"
                disabled={!product.inStock || product.stockCount <= 0}
                onClick={() => onBuyNow(product, qty)}
                className="flex-1 min-w-[160px] py-3 px-5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-[#0B1530] font-extrabold text-sm transition"
              >
                {!product.inStock || product.stockCount <= 0 ? 'Unavailable' : 'Buy Now'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900">Related Products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {related.map((rel) => (
              <ProductCard
                key={rel.id}
                product={rel}
                wishlisted={false}
                onToggleWishlist={onToggleWishlist}
                onAddToCart={(p) => onAddQtyToCart(p, 1)}
                onOpenProduct={onOpenProduct}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 7. MULTI-MERCHANT CART, CHECKOUT & ORDER CONFIRMATION / TRACKING
// ============================================================================

function computeMerchantBreakdown(cart: CartItem[], selectedZoneName: string) {
  const zoneObj =
    QUETTA_ZONES.find((z) => z.name === selectedZoneName) || QUETTA_ZONES[0];

  const groupedMap = new Map<string, MerchantFulfilmentGroup>();

  for (const item of cart) {
    const prod = SAMPLE_PRODUCTS.find((p) => p.id === item.productId);
    if (!prod || item.quantity <= 0) continue;

    const shop = SAMPLE_SHOPS.find((s) => s.id === prod.merchantId);
    const existing = groupedMap.get(prod.merchantId);
    const lineSubtotalPkr = prod.pricePkr * item.quantity;

    if (!existing) {
      const sampleFee = shop
        ? Math.round((shop.sampleDeliveryFeePkr + zoneObj.sampleFeePkr) / 2)
        : zoneObj.sampleFeePkr;
      groupedMap.set(prod.merchantId, {
        merchantId: prod.merchantId,
        merchantName: prod.merchantName,
        merchantZone: prod.merchantZone,
        items: [
          {
            productId: prod.id,
            name: prod.name,
            unitPricePkr: prod.pricePkr,
            quantity: item.quantity,
            lineSubtotalPkr
          }
        ],
        merchantSubtotalPkr: lineSubtotalPkr,
        sampleDeliveryFeePkr: sampleFee
      });
    } else {
      existing.items.push({
        productId: prod.id,
        name: prod.name,
        unitPricePkr: prod.pricePkr,
        quantity: item.quantity,
        lineSubtotalPkr
      });
      existing.merchantSubtotalPkr += lineSubtotalPkr;
    }
  }

  const groups = Array.from(groupedMap.values());
  const productSubtotalPkr = groups.reduce((s, g) => s + g.merchantSubtotalPkr, 0);
  const totalDeliveryFeePkr = groups.reduce((s, g) => s + g.sampleDeliveryFeePkr, 0);
  const serviceFeePkr = groups.length > 0 ? groups.length * 40 : 0;
  const grandTotalPkr = productSubtotalPkr + totalDeliveryFeePkr + serviceFeePkr;

  return {
    groups,
    productSubtotalPkr,
    totalDeliveryFeePkr,
    serviceFeePkr,
    grandTotalPkr
  };
}

function CartPage({
  state,
  onUpdateQty,
  onRemoveItem,
  onContinueShopping,
  onProceedToCheckout
}: {
  state: StorefrontState;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onContinueShopping: () => void;
  onProceedToCheckout: () => void;
}) {
  const breakdown = useMemo(
    () => computeMerchantBreakdown(state.cart, state.selectedZone),
    [state.cart, state.selectedZone]
  );

  if (state.cart.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
          <ShoppingBag className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">Your Cart Is Empty</h1>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
          Add items from one or multiple Quetta shops to see merchant-wise subtotals and sample
          delivery charges.
        </p>
        <button
          type="button"
          onClick={onContinueShopping}
          className="px-6 py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-xs"
        >
          Browse Products
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
      {/* Left Cart Items Grouped by Merchant */}
      <div className="lg:col-span-8 space-y-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Multi-Merchant Shopping Cart</h1>
          <p className="text-slate-500">
            Items from different merchants stay in one cart and separate into merchant fulfilment
            groups at checkout.
          </p>
        </div>

        {breakdown.groups.map((grp) => (
          <div
            key={grp.merchantId}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-extrabold uppercase text-slate-400">
                  Merchant Group • {grp.merchantZone}
                </span>
                <h2 className="text-sm font-extrabold text-slate-900">{grp.merchantName}</h2>
              </div>
              <div className="text-right">
                <div className="font-bold text-slate-900">
                  Merchant Subtotal: PKR {grp.merchantSubtotalPkr.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500">
                  Sample delivery: PKR {grp.sampleDeliveryFeePkr.toLocaleString()}
                </div>
              </div>
            </div>

            {grp.items.map((line) => {
              const prod = SAMPLE_PRODUCTS.find((p) => p.id === line.productId);
              return (
                <div
                  key={line.productId}
                  className="flex flex-wrap items-center justify-between gap-3 py-1.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {prod && (
                      <SafeImage
                        src={prod.images[0]}
                        alt={line.name}
                        className="w-14 h-14 rounded-xl object-cover shrink-0 bg-[#0B1530]"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 truncate">{line.name}</div>
                      <div className="text-slate-500">
                        Unit: PKR {line.unitPricePkr.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="inline-flex items-center rounded-xl border border-slate-300 bg-[#F8FAFC]">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(line.productId, -1)}
                        className="p-2 text-slate-700 hover:bg-slate-100 rounded-l-xl"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-3 font-extrabold">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(line.productId, 1)}
                        className="p-2 text-slate-700 hover:bg-slate-100 rounded-r-xl"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="w-24 text-right font-extrabold text-slate-900">
                      PKR {line.lineSubtotalPkr.toLocaleString()}
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(line.productId)}
                      aria-label={`Remove ${line.name}`}
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Right Summary */}
      <div className="lg:col-span-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 sticky top-24">
          <h2 className="text-base font-extrabold text-slate-900">Order Summary (Sample Rates)</h2>

          <div className="space-y-2 text-slate-700 border-b border-slate-100 pb-3">
            <div className="flex justify-between">
              <span>Products Subtotal</span>
              <span className="font-bold">PKR {breakdown.productSubtotalPkr.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Sample Delivery Charges ({breakdown.groups.length} shop group(s))</span>
              <span className="font-bold">
                PKR {breakdown.totalDeliveryFeePkr.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Sample Service Fee</span>
              <span className="font-bold">PKR {breakdown.serviceFeePkr.toLocaleString()}</span>
            </div>
          </div>

          <div className="flex justify-between items-baseline text-sm font-extrabold text-slate-900">
            <span>Estimated Total</span>
            <span>PKR {breakdown.grandTotalPkr.toLocaleString()}</span>
          </div>

          <p className="text-[11px] text-slate-500">
            Delivery fees and service fees are sample configurable values for demonstration.
          </p>

          <button
            type="button"
            onClick={onProceedToCheckout}
            className="w-full py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-sm transition"
          >
            Proceed to Checkout
          </button>
          <button
            type="button"
            onClick={onContinueShopping}
            className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    </div>
  );
}

function CheckoutPage({
  state,
  onBackToCart,
  onPlaceOrder
}: {
  state: StorefrontState;
  onBackToCart: () => void;
  onPlaceOrder: (payload: {
    customerName: string;
    customerPhone: string;
    deliveryZone: string;
    deliveryAddress: string;
    orderNotes: string;
    paymentMethod: 'Cash on Delivery';
  }) => void;
}) {
  const defaultAddr =
    state.savedAddresses.find((a) => a.isDefault) || state.savedAddresses[0];

  const [customerName, setCustomerName] = useState(
    defaultAddr?.recipientName || state.auth.user.name
  );
  const [customerPhone, setCustomerPhone] = useState(
    defaultAddr?.phone || state.auth.user.phone
  );
  const [deliveryZone, setDeliveryZone] = useState(
    defaultAddr?.zone || state.selectedZone
  );
  const [deliveryAddress, setDeliveryAddress] = useState(
    defaultAddr?.streetAddress || ''
  );
  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod] = useState<'Cash on Delivery'>('Cash on Delivery');
  const [formError, setFormError] = useState('');

  const breakdown = useMemo(
    () => computeMerchantBreakdown(state.cart, deliveryZone),
    [state.cart, deliveryZone]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (state.cart.length === 0) {
      setFormError('Your cart is empty. Add items before placing an order.');
      return;
    }
    if (!customerName.trim() || !customerPhone.trim() || !deliveryAddress.trim()) {
      setFormError('Please enter your full name, phone number, and Quetta delivery address.');
      return;
    }
    setFormError('');
    onPlaceOrder({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deliveryZone,
      deliveryAddress: deliveryAddress.trim(),
      orderNotes: orderNotes.trim(),
      paymentMethod
    });
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Checkout</h1>
            <p className="text-slate-500">
              Orders are created by the QuettaBazaar API and saved to your account. Cash on Delivery is available at checkout.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToCart}
            className="text-xs font-extrabold text-slate-600 hover:text-slate-900"
          >
            ← Back to Cart
          </button>
        </div>

        {state.savedAddresses.length > 0 && (
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 block">Quick-Fill Saved Address</label>
            <div className="flex flex-wrap gap-2">
              {state.savedAddresses.map((addr) => (
                <button
                  key={addr.id}
                  type="button"
                  onClick={() => {
                    setCustomerName(addr.recipientName);
                    setCustomerPhone(addr.phone);
                    setDeliveryZone(addr.zone);
                    setDeliveryAddress(addr.streetAddress);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 font-bold text-slate-800"
                >
                  {addr.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Customer Name *</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Phone Number *</label>
            <input
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="+92 300 0000000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Quetta Delivery Zone *</label>
            <select
              value={deliveryZone}
              onChange={(e) => setDeliveryZone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-bold"
            >
              {QUETTA_ZONES.map((z) => (
                <option key={z.id} value={z.name}>
                  {z.name} (Sample Fee PKR {z.sampleFeePkr})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">
              Payment Option
            </label>
            <select
              value={paymentMethod}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-bold"
            >
              <option value="Cash on Delivery">Cash on Delivery</option>
            </select>
          </div>
        </div>

        <div>
          <label className="font-bold text-slate-700 block mb-1">Delivery Address *</label>
          <input
            type="text"
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="Street, house/apartment number, landmark in Quetta"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
          />
        </div>

        <div>
          <label className="font-bold text-slate-700 block mb-1">Order Notes (Optional)</label>
          <textarea
            rows={2}
            value={orderNotes}
            onChange={(e) => setOrderNotes(e.target.value)}
            placeholder="Delivery instructions or packaging notes..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
          />
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-sm shadow transition"
        >
          Place Order • PKR {breakdown.grandTotalPkr.toLocaleString()}
        </button>
      </div>

      {/* Merchant-Wise Fulfilment Preview */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900">
            Merchant-Wise Fulfilment Breakdown
          </h2>

          {breakdown.groups.map((g) => (
            <div
              key={g.merchantId}
              className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-1.5"
            >
              <div className="flex justify-between font-extrabold text-slate-900">
                <span>{g.merchantName}</span>
                <span>PKR {g.merchantSubtotalPkr.toLocaleString()}</span>
              </div>
              {g.items.map((it) => (
                <div key={it.productId} className="flex justify-between text-slate-600">
                  <span>
                    {it.quantity}× {it.name}
                  </span>
                  <span>PKR {it.lineSubtotalPkr.toLocaleString()}</span>
                </div>
              ))}
              <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                <span>Sample delivery charge</span>
                <span>PKR {g.sampleDeliveryFeePkr.toLocaleString()}</span>
              </div>
            </div>
          ))}

          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="flex justify-between">
              <span>Products Subtotal</span>
              <span className="font-bold">PKR {breakdown.productSubtotalPkr.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Total Sample Delivery Fees</span>
              <span className="font-bold">PKR {breakdown.totalDeliveryFeePkr.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Sample Service Fee</span>
              <span className="font-bold">PKR {breakdown.serviceFeePkr.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-sm font-extrabold text-[#0B1530] pt-1">
              <span>Total Payable</span>
              <span>PKR {breakdown.grandTotalPkr.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}

function OrderConfirmationPage({
  order,
  onTrackOrder,
  onBackHome
}: {
  order: CustomerOrder | null;
  onTrackOrder: (orderId: string) => void;
  onBackHome: () => void;
}) {
  if (!order) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3 text-xs">
        <h1 className="text-lg font-extrabold text-slate-900">No Recent Order Confirmation</h1>
        <button
          type="button"
          onClick={onBackHome}
          className="px-4 py-2.5 rounded-xl bg-[#FACC15] text-[#0B1530] font-extrabold"
        >
          Go to Homepage
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5 text-xs">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px]">
            ORDER PLACED SUCCESSFULLY
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Order Placed — {order.orderNumber || order.id}
          </h1>
          <p className="text-slate-500">
            Placed for <strong>{order.customerName}</strong> ({order.deliveryZone}, Quetta) •{' '}
            {order.paymentLabel}
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {order.merchantGroups.map((grp) => (
          <div
            key={grp.merchantId}
            className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-1"
          >
            <div className="flex justify-between font-extrabold text-slate-900">
              <span>{grp.merchantName}</span>
              <span>PKR {grp.merchantSubtotalPkr.toLocaleString()}</span>
            </div>
            {grp.items.map((i) => (
              <div key={i.productId} className="text-slate-600">
                {i.quantity}× {i.name} — PKR {i.lineSubtotalPkr.toLocaleString()}
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="p-4 rounded-2xl bg-[#0B1530] text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-slate-300">Order Total (Incl. Sample Delivery & Service Fees)</div>
          <div className="text-xl font-extrabold text-[#FACC15]">
            PKR {order.grandTotalPkr.toLocaleString()}
          </div>
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => onTrackOrder(order.id)}
            className="px-4 py-2.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold"
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold"
          >
            Back Home
          </button>
        </div>
      </div>
    </div>
  );
}

function ReviewOrderModal({
  order,
  onClose,
  onSubmitted
}: {
  order: CustomerOrder;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [status, setStatus] = useState<any>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [riderRating, setRiderRating] = useState<number>(0);
  const [merchantRating, setMerchantRating] = useState<number>(0);
  const [riderComment, setRiderComment] = useState('');
  const [merchantComment, setMerchantComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    const token = window.localStorage.getItem('qb_customer_token');
    if (!token) {
      setLoadingStatus(false);
      setError('Please sign in to your customer account to submit a review.');
      return;
    }
    setLoadingStatus(true);
    setError('');
    apiClient.get(`/reviews/order/${encodeURIComponent(order.id)}`, token)
      .then((res) => setStatus(res.data))
      .catch((err: any) => setError(err.message || 'Unable to load review status.'))
      .finally(() => setLoadingStatus(false));
  }, [order.id]);

  const submitReview = async () => {
    const token = window.localStorage.getItem('qb_customer_token');
    if (!token) return;
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiClient.post('/reviews', {
        orderId: order.id,
        riderRating: status?.riderReview ? undefined : (riderRating || undefined),
        riderComment: riderRating ? riderComment : undefined,
        merchantRating: status?.merchantReview ? undefined : (merchantRating || undefined),
        merchantComment: merchantRating ? merchantComment : undefined
      }, token);
      if (!res?.success) {
        throw new Error(res?.error?.message || res?.message || 'Could not submit your review.');
      }
      setSuccessMsg(res.message || 'Review submitted successfully. Thank you for your feedback!');
      const refreshed = await apiClient.get(`/reviews/order/${encodeURIComponent(order.id)}`, token).catch(() => null);
      if (refreshed?.data) setStatus(refreshed.data);
      onSubmitted();
    } catch (err: any) {
      setError(err.message || 'Could not submit your review.');
    } finally {
      setSubmitting(false);
    }
  };

  const Stars = ({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) => {
    const ratingLabels = ['', '1 star — Poor', '2 stars — Fair', '3 stars — Good', '4 stars — Very Good', '5 stars — Excellent'];
    return (
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-extrabold text-slate-700">{label}</div>
          {value > 0 && <span className="text-[11px] font-bold text-amber-600">{ratingLabels[value]}</span>}
        </div>
        <div className="flex items-center gap-1" aria-label={`${label} rating`}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              type="button"
              key={star}
              onClick={() => onChange(star)}
              className={`p-0.5 transition ${star <= value ? 'text-amber-400' : 'text-slate-300'} hover:text-amber-400`}
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
            >
              <Star className="w-7 h-7" fill={star <= value ? 'currentColor' : 'none'} />
            </button>
          ))}
        </div>
      </div>
    );
  };

  const canSubmitForm = !loadingStatus && Boolean(status?.isDelivered) && (!status?.riderReview || !status?.merchantReview);

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">Rate your delivered order</h2>
            <p className="text-xs text-slate-500 mt-1">Order {status?.orderNumber || order.orderNumber || order.id}</p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loadingStatus && (
          <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-bold text-slate-600 flex items-center gap-2">
            <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#FF7900] border-t-transparent animate-spin" />
            Loading order review details...
          </div>
        )}

        {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</div>}
        {successMsg && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">{successMsg}</div>}

        {!loadingStatus && status && !status.isDelivered && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
            This order has not reached DELIVERED status in the backend yet. Reviews are enabled after delivery is completed.
          </div>
        )}

        {canSubmitForm && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {!status?.riderReview && (
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <Stars value={riderRating} onChange={setRiderRating} label={status?.rider?.fullName ? `Rider (${status.rider.fullName})` : 'Delivery rider'} />
                {riderRating > 0 && (
                  <textarea
                    value={riderComment}
                    onChange={(e) => setRiderComment(e.target.value.slice(0, 1000))}
                    placeholder="Optional comment about the rider..."
                    className="w-full h-24 resize-none rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-amber-400"
                  />
                )}
              </div>
            )}

            {!status?.merchantReview && (
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <Stars value={merchantRating} onChange={setMerchantRating} label={status?.shop?.shopName ? `Store (${status.shop.shopName})` : 'Merchant / store'} />
                {merchantRating > 0 && (
                  <textarea
                    value={merchantComment}
                    onChange={(e) => setMerchantComment(e.target.value.slice(0, 1000))}
                    placeholder="Optional comment about the store..."
                    className="w-full h-24 resize-none rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-amber-400"
                  />
                )}
              </div>
            )}
          </div>
        )}

        {(status?.riderReview || status?.merchantReview) && (
          <div className="mt-4 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            {status.riderReview ? `Rider review submitted (${status.riderReview.rating}★). ` : ''}
            {status.merchantReview ? `Merchant review submitted (${status.merchantReview.rating}★).` : ''}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-extrabold text-xs">
            {successMsg || (status?.riderReview && status?.merchantReview) ? 'Close' : 'Cancel'}
          </button>
          {canSubmitForm && !successMsg && (
            <button
              type="button"
              onClick={submitReview}
              disabled={submitting || loadingStatus || (!riderRating && !merchantRating)}
              className="px-4 py-2.5 rounded-xl bg-[#FF7900] hover:bg-orange-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-extrabold text-xs transition"
            >
              {submitting ? 'Submitting...' : 'Submit Review'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function RiderAvatar({ photoUrl, fullName }: { photoUrl?: string; fullName: string }) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  useEffect(() => {
    const token = window.localStorage.getItem('qb_customer_token');
    let objectUrl: string | null = null;
    let cancelled = false;
    setImageUrl(null);
    if (!token || !photoUrl) return;

    fetch(photoUrl, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Unable to load the assigned rider photo.');
        return response.blob();
      })
      .then((blob) => {
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setImageUrl(objectUrl);
      })
      .catch((err) => {
        if (!cancelled) console.error('Unable to load rider photo:', err);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoUrl]);

  return imageUrl ? (
    <img src={imageUrl} alt={`${fullName} profile`} className="w-12 h-12 rounded-full object-cover bg-slate-100" />
  ) : (
    <div className="w-12 h-12 rounded-full bg-[#0B2450] text-white flex items-center justify-center font-bold" aria-label={`${fullName} profile photo unavailable`}>
      {fullName.slice(0, 1)}
    </div>
  );
}

function TrackOrderPage({
  orders,
  selectedOrderId,
  onSelectOrder,
  loading,
  error,
  refreshKey,
  onRefresh,
  onReviewSubmitted
}: {
  orders: CustomerOrder[];
  selectedOrderId: string | null;
  onSelectOrder: (id: string) => void;
  loading: boolean;
  error: string;
  refreshKey: number;
  onRefresh: () => void;
  onReviewSubmitted?: () => void;
}) {
  const order = orders.find((o) => o.id === selectedOrderId || o.orderNumber === selectedOrderId) || (selectedOrderId ? undefined : orders[0]);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [deliveryOtpData, setDeliveryOtpData] = useState<BuyerDeliveryOtpData | null>(null);
  const [deliveryOtpLoading, setDeliveryOtpLoading] = useState(false);
  const [deliveryOtpError, setDeliveryOtpError] = useState('');
  const [otpResendMsg, setOtpResendMsg] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [notificationPermission, setNotificationPermission] = useState<'default' | 'granted' | 'denied' | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const shouldLoadDeliveryOtp = Boolean(
    order &&
    order.backendStatus !== 'CANCELLED' &&
    order.backendStatus !== 'DELIVERED' &&
    order.merchantGroups.some((group) => group.backendStatus === 'OUT_FOR_DELIVERY')
  );
  const fulfilmentStatusKey = order?.merchantGroups
    .map((group) => `${group.fulfilmentOrderId || group.merchantId}:${group.backendStatus || ''}`)
    .join('|') || '';

  useEffect(() => {
    let cancelled = false;
    const token = window.localStorage.getItem('qb_customer_token');
    setDeliveryOtpData(null);
    setDeliveryOtpError('');
    setOtpResendMsg('');

    if (!token || !order?.id || !shouldLoadDeliveryOtp) {
      setDeliveryOtpLoading(false);
      return () => {
      cancelled = true;
      };
    }

    setDeliveryOtpLoading(true);
    apiClient.get(`/otp/delivery/${order.id}`, token)
      .then((res) => {
      if (!res?.success || !res.data || !Array.isArray(res.data.fulfilments)) {
        throw new Error('Delivery verification details are temporarily unavailable.');
      }
      if (!cancelled) setDeliveryOtpData(res.data as BuyerDeliveryOtpData);
      })
      .catch((err: any) => {
      if (cancelled) return;
      setDeliveryOtpData(null);
      setDeliveryOtpError(err.message || 'Delivery verification details are temporarily unavailable.');
      })
      .finally(() => {
      if (!cancelled) setDeliveryOtpLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [order?.id, order?.backendStatus, shouldLoadDeliveryOtp, fulfilmentStatusKey, refreshKey]);

  const handleResendDeliveryOtp = async (fulfilmentOrderId: string) => {
    const token = window.localStorage.getItem('qb_customer_token');
    const trackedOrderId = order?.id;
    if (!token || !trackedOrderId) return;
    setOtpResendMsg('');
    try {
      const res = await apiClient.post(`/otp/delivery/${fulfilmentOrderId}/resend`, {}, token);
      if (!res?.success) {
      throw new Error('Could not refresh the Delivery OTP.');
      }
      setOtpResendMsg('A fresh Delivery OTP is ready below.');
      const refreshed = await apiClient.get(`/otp/delivery/${trackedOrderId}`, token);
      if (refreshed?.success && refreshed.data?.orderId === trackedOrderId) {
      setDeliveryOtpData(refreshed.data as BuyerDeliveryOtpData);
      }
    } catch (err: any) {
      setOtpResendMsg(err.message || 'Please wait before requesting another OTP.');
    }
  };

  if (!order) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-12 text-center shadow-sm">
        {loading ? (
          <div className="text-sm font-semibold text-slate-600">Loading your order details…</div>
        ) : (
          <>
            <Package className="w-10 h-10 mx-auto text-slate-300 mb-3" />
            <h2 className="text-lg font-extrabold text-[#061A36]">
              {error ? 'We could not load this order' : 'No orders to track yet'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {error || 'Orders placed with your customer account will appear here.'}
            </p>
            <button type="button" onClick={onRefresh} className="mt-4 px-4 py-2 rounded-xl bg-[#061A36] text-white font-bold">
              Try again
            </button>
          </>
        )}
      </div>
    );
  }

  const currentStageMeta =
    ORDER_STAGES.find((s) => s.stage === order.stage) || ORDER_STAGES[0];
  const visibleDeliveryOtps = deliveryOtpData?.orderId === order.id
    ? deliveryOtpData.fulfilments.filter((fulfilment) =>
      fulfilment.status === 'OUT_FOR_DELIVERY' && Boolean(fulfilment.otp)
    )
    : [];
  const hasCancelledFulfilment = order.merchantGroups.some((group) => group.backendStatus === 'CANCELLED');
  const isCancelled = order.backendStatus === 'CANCELLED' ||
    (order.merchantGroups.length > 0 && order.merchantGroups.every((group) => group.backendStatus === 'CANCELLED'));
  const isPartiallyCancelled = hasCancelledFulfilment && !isCancelled;
  const isDelivered = order.backendStatus === 'DELIVERED';
  const currentStageEvent = order.stageHistory.find((history) => history.stage === order.stage);
  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      setNotificationPermission(await Notification.requestPermission());
    } catch (err) {
      console.error('Unable to request browser notification permission:', err);
      setCopyMessage('Browser notifications could not be enabled.');
    }
  };
  const copyOrderReference = async () => {
    try {
      await navigator.clipboard.writeText(order.orderNumber || order.id);
      setCopyMessage('Order reference copied.');
      window.setTimeout(() => setCopyMessage(''), 2500);
    } catch (err) {
      console.error('Unable to copy order reference:', err);
      setCopyMessage('Unable to copy the order reference.');
    }
  };

  return (
    <div className="space-y-6 text-sm">
      <div className="rounded-3xl bg-gradient-to-br from-[#061A36] to-[#0B2450] p-5 sm:p-7 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-orange-300">QuettaBazaar Delivery</span>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Order Tracking</h1>
            <p className="text-sm text-blue-100 mt-1">Track your order in real time and stay updated on every step.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {notificationPermission !== 'unsupported' && notificationPermission !== 'granted' && (
              <button
                type="button"
                onClick={requestNotificationPermission}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/25 text-white hover:bg-white/10 font-bold text-xs"
              >
                <Bell className="w-4 h-4" />
                {notificationPermission === 'denied' ? 'Notifications blocked' : 'Enable notifications'}
              </button>
            )}
            {notificationPermission === 'granted' && (
              <span className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/15 text-emerald-100 font-bold text-xs">
                <Bell className="w-4 h-4" /> Notifications enabled
              </span>
            )}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
          <div>
            <span className="text-xs text-blue-200">Order reference</span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="font-mono font-extrabold tracking-wide">{order.orderNumber || order.id}</span>
              <button type="button" onClick={copyOrderReference} aria-label="Copy order reference" className="p-1.5 rounded-lg hover:bg-white/10">
                <Copy className="w-4 h-4" />
              </button>
              {copyMessage && <span className="text-xs text-orange-200">{copyMessage}</span>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={order.id}
              onChange={(e) => onSelectOrder(e.target.value)}
              className="max-w-[260px] px-3 py-2 rounded-xl border border-white/20 bg-[#0B2450] text-white text-xs font-bold"
              aria-label="Choose an order to track"
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderNumber || o.id} — {o.deliveryZone}
                </option>
              ))}
            </select>
            <button type="button" onClick={onRefresh} className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold">
              Refresh
            </button>
          </div>
        </div>
      </div>
      {error && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {error}
        </div>
      )}
      {isCancelled && (
        <div role="status" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800">
          This order has been cancelled. Its timeline shows only milestones recorded before cancellation.
        </div>
      )}
      {isPartiallyCancelled && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
          One or more merchant fulfilments were cancelled. Progress shown applies to the remaining fulfilments.
        </div>
      )}
      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">Refreshing order status…</div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs text-slate-500">ORDER PLACED</span>
          <p className="font-bold text-slate-800">{new Date(order.createdAt).toLocaleString()}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-3 py-1.5 rounded-full text-xs font-extrabold ${isCancelled ? 'bg-rose-100 text-rose-700' : isDelivered ? 'bg-emerald-100 text-emerald-700' : isPartiallyCancelled ? 'bg-amber-100 text-amber-800' : 'bg-orange-100 text-orange-800'}`}>
            {isCancelled ? 'Cancelled' : isPartiallyCancelled ? 'Partially cancelled' : isDelivered ? 'Delivered' : currentStageMeta.label}
          </span>
          {isDelivered && (
            <button
              type="button"
              onClick={() => setShowReviewModal(true)}
              className="px-4 py-2 rounded-xl bg-[#FF7900] hover:bg-orange-600 text-white font-extrabold"
            >
              <Star className="w-4 h-4 inline mr-1" fill="currentColor" />
              Rate & Review
            </button>
          )}
        </div>
      </div>

      {showReviewModal && (
        <ReviewOrderModal
          order={order}
          onClose={() => setShowReviewModal(false)}
          onSubmitted={() => {
            onReviewSubmitted?.();
          }}
        />
      )}

      {shouldLoadDeliveryOtp && (
        <section
          aria-labelledby="delivery-verification-heading"
          className="bg-[#061A36] text-white rounded-3xl border border-[#FF7900]/40 p-5 shadow-lg space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-[#FF7900]">
                Delivery Verification
              </div>
              <h3 id="delivery-verification-heading" className="text-base font-extrabold text-white mt-0.5">
                Your Delivery Verification Code
              </h3>
            </div>
            <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-[#0B2450] text-orange-300 border border-[#FF7900]/30">
              Order status: Out for delivery
            </span>
          </div>

          <p className="text-sm text-blue-100">
            Share this code with your rider only when your order arrives.
          </p>

          {deliveryOtpLoading && (
            <p role="status" className="text-sm text-blue-100">Loading your delivery verification code…</p>
          )}

          {deliveryOtpError && (
            <p role="alert" className="rounded-xl border border-rose-300/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
              {deliveryOtpError}
            </p>
          )}

          {!deliveryOtpLoading && !deliveryOtpError && visibleDeliveryOtps.length === 0 && (
            <p role="status" className="text-sm text-blue-100">
              Your delivery verification code is not available yet. Refresh this page to check again.
            </p>
          )}

          {visibleDeliveryOtps.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleDeliveryOtps.map((fulfilment) => (
                <div key={fulfilment.fulfilmentOrderId} className="p-4 rounded-2xl bg-[#0B2450] border border-blue-800/70 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-slate-300 font-bold">{fulfilment.shopName}</div>
                    <div className="font-mono text-2xl font-black tracking-[0.35em] text-[#FF7900] mt-1">
                      {fulfilment.otp}
                    </div>
                    {fulfilment.expiresAt && (
                      <div className="text-[10px] text-slate-400 mt-1">
                        Expires {new Date(fulfilment.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleResendDeliveryOtp(fulfilment.fulfilmentOrderId)}
                    className="px-3 py-1.5 rounded-xl bg-[#061A36] hover:bg-slate-900 border border-[#FF7900]/40 text-orange-300 font-bold text-[11px] transition"
                  >
                    Resend OTP
                  </button>
                </div>
              ))}
            </div>
          )}

          {otpResendMsg && (
            <div role="status" className="text-[11px] font-bold text-amber-300">{otpResendMsg}</div>
          )}
        </section>
      )}

      {/* 8 Stages Stepper */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold text-slate-400">{isCancelled ? 'ORDER CANCELLED' : 'CURRENT RECORDED STAGE'}</span>
            <h2 className="text-lg font-extrabold text-slate-900">{isCancelled ? 'Cancelled' : currentStageMeta.label}</h2>
            <p className="text-slate-500">{isCancelled ? 'Only milestones recorded before cancellation are shown.' : currentStageMeta.desc}</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#061A36] text-white font-extrabold">
            PKR {order.grandTotalPkr.toLocaleString()}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-2">
          {ORDER_STAGES.map((st) => {
            const event = order.stageHistory.find((history) => history.stage === st.stage);
            const done = Boolean(event) && (
              st.stage < order.stage ||
              (isDelivered && st.stage === 8) ||
              (isCancelled && st.stage <= order.stage)
            );
            const active = !isCancelled && !isDelivered && order.stage === st.stage;
            return (
              <div
                key={st.stage}
                className={`min-h-[112px] p-3 rounded-2xl border flex flex-col justify-between gap-2 ${active
                  ? 'bg-[#061A36] text-white border-[#061A36]'
                  : done
                    ? 'bg-orange-50 text-[#061A36] border-orange-200'
                    : 'bg-slate-50 text-slate-400 border-slate-200'
                  }`}
              >
                <span
                  className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center ${active
                    ? 'bg-[#FF7900] text-white'
                    : done
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                    }`}
                >
                  {done ? <Check className="w-4 h-4" /> : st.stage}
                </span>
                <div className="font-bold text-xs leading-tight">{st.label}</div>
                {event && <time className={`text-[10px] leading-tight ${active ? 'text-blue-100' : 'text-slate-500'}`}>{new Date(event.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</time>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Order Details + Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">Order & Delivery Details</h3>
          <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-1.5 text-sm">
            <div>
              <strong>Order date:</strong> {new Date(order.createdAt).toLocaleString()}
            </div>
            <div>
              <strong>Delivery Address:</strong> {order.deliveryAddress} ({order.deliveryZone})
            </div>
          </div>

          {order.merchantGroups.map((group) => (
            <section key={group.merchantId} className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-3">
                <div>
                  <h4 className="font-extrabold text-[#061A36]">{group.merchantName}</h4>
                  <p className="text-xs text-slate-500">{group.merchantZone}</p>
                </div>
                <span className="text-xs font-bold text-slate-700">Merchant subtotal · PKR {group.merchantSubtotalPkr.toLocaleString()}</span>
              </div>
              <div className="divide-y divide-slate-100">
                {group.items.map((item, idx) => (
                  <div key={`${item.productId}-${idx}`} className="flex items-center gap-3 px-4 py-3">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.name} className="w-14 h-14 rounded-xl object-cover bg-slate-100" />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400"><Package className="w-5 h-5" /></div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-800">{item.name}</p>
                      <p className="text-xs text-slate-500">{item.quantity} × PKR {item.unitPricePkr.toLocaleString()}</p>
                    </div>
                    <span className="font-extrabold text-slate-800">PKR {item.lineSubtotalPkr.toLocaleString()}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-100 px-4 py-3">
                {group.rider ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <RiderAvatar photoUrl={group.rider.photoUrl} fullName={group.rider.fullName} />
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#061A36]">{group.rider.fullName}</p>
                      <p className="text-xs text-slate-500">Rider ID: {group.rider.riderCode || '—'}</p>
                    </div>
                    {group.rider.phone && <a href={`tel:${group.rider.phone}`} className="text-xs font-bold text-[#0B2450]">{group.rider.phone}</a>}
                    <span className="text-xs text-amber-700">
                      ★ {group.rider.reviewCount > 0 ? `${group.rider.rating.toFixed(1)} (${group.rider.reviewCount} ratings)` : 'No ratings yet'}
                    </span>
                  </div>
                ) : (
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                    Finding an available rider
                  </p>
                )}
              </div>
            </section>
          ))}
          <div className="flex justify-between border-t border-slate-200 pt-3 font-extrabold text-base">
            <span>Total order amount</span><span>PKR {order.grandTotalPkr.toLocaleString()}</span>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">Order Activity</h3>
          <div className="space-y-2.5">
            {order.stageHistory.map((h, i) => (
              <div key={i} className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>
                    {h.stage}. {h.label}
                  </span>
                  <time className="text-[11px] text-slate-400">{new Date(h.timestamp).toLocaleString()}</time>
                </div>
                {h.note && <div className="text-slate-600 mt-0.5">{h.note}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 8. CUSTOMER ACCOUNT & CUSTOMER SUPPORT PAGES
// ============================================================================

function AccountPage({
  state,
  setState,
  onOpenProduct,
  onAddToCart,
  onTrackOrder,
  onNotify
}: {
  state: StorefrontState;
  setState: React.Dispatch<React.SetStateAction<StorefrontState>>;
  onOpenProduct: (id: string) => void;
  onAddToCart: (p: MarketplaceProduct) => void;
  onTrackOrder: (orderId: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [authTab, setAuthTab] = useState<'LOGIN' | 'SIGNUP' | 'FORGOT'>('LOGIN');
  const [accountTab, setAccountTab] = useState<
    'PROFILE' | 'ADDRESSES' | 'WISHLIST' | 'ORDERS' | 'NOTIFICATIONS'
  >('PROFILE');

  const [authEmail, setAuthEmail] = useState(state.auth.user.email);
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');

  const [editName, setEditName] = useState(state.auth.user.name);
  const [editEmail, setEditEmail] = useState(state.auth.user.email);
  const [editPhone, setEditPhone] = useState(state.auth.user.phone);

  const [addrLabel, setAddrLabel] = useState('');
  const [addrZone, setAddrZone] = useState(state.selectedZone);
  const [addrStreet, setAddrStreet] = useState('');

  if (!state.auth.loggedIn) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5 text-xs">
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-semibold">
          Simulated frontend authentication only. Real user accounts and password security require a
          backend authentication service.
        </div>

        <div className="flex gap-1.5 bg-[#F8FAFC] p-1 rounded-xl border border-slate-200">
          {(
            [
              { id: 'LOGIN', label: 'Login' },
              { id: 'SIGNUP', label: 'Sign Up' },
              { id: 'FORGOT', label: 'Forgot Password' }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAuthTab(t.id)}
              className={`flex-1 py-2 rounded-lg font-extrabold ${authTab === t.id ? 'bg-[#0B1530] text-[#FACC15]' : 'text-slate-600'
                }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {authTab === 'SIGNUP' && (
          <div>
            <label className="font-bold text-slate-700 block mb-1">Full Name</label>
            <input
              type="text"
              value={authName}
              onChange={(e) => setAuthName(e.target.value)}
              placeholder="Your name"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
            />
          </div>
        )}

        <div>
          <label className="font-bold text-slate-700 block mb-1">Email Address</label>
          <input
            type="email"
            value={authEmail}
            onChange={(e) => setAuthEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
          />
        </div>

        {authTab === 'SIGNUP' && (
          <div>
            <label className="font-bold text-slate-700 block mb-1">Phone Number</label>
            <input
              type="text"
              value={authPhone}
              onChange={(e) => setAuthPhone(e.target.value)}
              placeholder="+92 300 0000000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
            />
          </div>
        )}

        {authTab !== 'FORGOT' ? (
          <div>
            <label className="font-bold text-slate-700 block mb-1">Password (Simulated)</label>
            <input
              type="password"
              defaultValue="demo1234"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
            />
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => {
            if (authTab === 'FORGOT') {
              onNotify(`Simulated password reset instructions prepared for ${authEmail}.`);
              return;
            }
            const nextName =
              authTab === 'SIGNUP' && authName.trim()
                ? authName.trim()
                : state.auth.user.name;
            setState((prev) => ({
              ...prev,
              auth: {
                loggedIn: true,
                user: {
                  ...prev.auth.user,
                  name: nextName,
                  email: authEmail.trim() || prev.auth.user.email,
                  phone: authPhone.trim() || prev.auth.user.phone
                }
              }
            }));
            onNotify(`Signed in to simulated customer session (${nextName}).`);
          }}
          className="w-full py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold text-sm"
        >
          {authTab === 'LOGIN'
            ? 'Sign In (Simulated)'
            : authTab === 'SIGNUP'
              ? 'Create Account (Simulated)'
              : 'Send Reset Note (Simulated)'}
        </button>
      </div>
    );
  }

  const wishlistProducts = SAMPLE_PRODUCTS.filter((p) => state.wishlist.includes(p.id));

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Customer Account</h1>
          <p className="text-slate-500">
            Simulated session for <strong>{state.auth.user.name}</strong> • Real authentication
            requires a secure backend.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setState((prev) => ({ ...prev, auth: { ...prev.auth, loggedIn: false } }));
            onNotify('Logged out of simulated customer session.');
          }}
          className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-700 font-extrabold text-slate-800 inline-flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Logout</span>
        </button>
      </div>

      {/* Account Sub-Nav */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'PROFILE', label: 'Profile & Edit' },
            { id: 'ADDRESSES', label: `Saved Addresses (${state.savedAddresses.length})` },
            { id: 'WISHLIST', label: `Wishlist (${wishlistProducts.length})` },
            { id: 'ORDERS', label: `Order History (${state.orders.length})` },
            {
              id: 'NOTIFICATIONS',
              label: `Notifications (${state.notifications.filter((n) => !n.read).length} unread)`
            }
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setAccountTab(t.id)}
            className={`px-3.5 py-2 rounded-xl font-bold border ${accountTab === t.id
              ? 'bg-[#0B1530] text-[#FACC15] border-[#0B1530]'
              : 'bg-white text-slate-700 border-slate-200'
              }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {accountTab === 'PROFILE' && (
        <div className="max-w-xl bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">Profile Details</h2>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Full Name</label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Email Address</label>
            <input
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Phone Number</label>
            <input
              type="text"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              if (!editName.trim() || !editPhone.trim()) {
                onNotify('Name and phone number are required.');
                return;
              }
              setState((prev) => ({
                ...prev,
                auth: {
                  ...prev.auth,
                  user: {
                    ...prev.auth.user,
                    name: editName.trim(),
                    email: editEmail.trim(),
                    phone: editPhone.trim()
                  }
                }
              }));
              onNotify('Customer profile updated in browser state.');
            }}
            className="px-5 py-2.5 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold"
          >
            Save Profile Changes
          </button>
        </div>
      )}

      {accountTab === 'ADDRESSES' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 h-fit">
            <h2 className="text-sm font-extrabold text-slate-900">Add Quetta Address</h2>
            <input
              type="text"
              value={addrLabel}
              onChange={(e) => setAddrLabel(e.target.value)}
              placeholder="Address Label (e.g., Home, Clinic)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
            />
            <select
              value={addrZone}
              onChange={(e) => setAddrZone(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-bold"
            >
              {QUETTA_ZONES.map((z) => (
                <option key={z.id} value={z.name}>
                  {z.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={addrStreet}
              onChange={(e) => setAddrStreet(e.target.value)}
              placeholder="Street, house/block, landmark in Quetta"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
            />
            <button
              type="button"
              onClick={() => {
                if (!addrStreet.trim()) {
                  onNotify('Enter a street address before saving.');
                  return;
                }
                const created: SavedAddress = {
                  id: `addr-${Date.now()}`,
                  label: addrLabel.trim() || `${addrZone} Address`,
                  recipientName: state.auth.user.name,
                  phone: state.auth.user.phone,
                  zone: addrZone,
                  streetAddress: addrStreet.trim(),
                  isDefault: state.savedAddresses.length === 0
                };
                setState((prev) => ({
                  ...prev,
                  savedAddresses: [...prev.savedAddresses, created]
                }));
                setAddrLabel('');
                setAddrStreet('');
                onNotify('Saved new Quetta address.');
              }}
              className="w-full py-2.5 rounded-xl bg-[#FACC15] text-[#0B1530] font-extrabold"
            >
              Save Address
            </button>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {state.savedAddresses.map((addr) => (
              <div
                key={addr.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-start justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-slate-900">{addr.label}</span>
                    {addr.isDefault && (
                      <span className="px-2 py-0.5 rounded-full bg-[#0B1530] text-[#FACC15] text-[10px] font-extrabold">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {addr.streetAddress} • <strong>{addr.zone}</strong>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {addr.recipientName} ({addr.phone})
                  </div>
                </div>

                <div className="flex gap-2">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          savedAddresses: prev.savedAddresses.map((a) => ({
                            ...a,
                            isDefault: a.id === addr.id
                          }))
                        }))
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold"
                    >
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        savedAddresses: prev.savedAddresses.filter((a) => a.id !== addr.id)
                      }))
                    }
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {accountTab === 'WISHLIST' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {wishlistProducts.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
              Your wishlist is empty. Tap the heart icon on any product card to save it.
            </div>
          ) : (
            wishlistProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                wishlisted={true}
                onToggleWishlist={(id) =>
                  setState((prev) => ({
                    ...prev,
                    wishlist: prev.wishlist.filter((w) => w !== id)
                  }))
                }
                onAddToCart={onAddToCart}
                onOpenProduct={onOpenProduct}
              />
            ))
          )}
        </div>
      )}

      {accountTab === 'ORDERS' && (
        <div className="space-y-3">
          {state.orders.map((o) => (
            <div
              key={o.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="font-extrabold text-sm text-slate-900">
                  {o.orderNumber || o.id} • PKR {o.grandTotalPkr.toLocaleString()}
                </div>
                <div className="text-slate-500">
                  {o.createdAt} • {o.deliveryZone} • Stage {o.stage}/8
                </div>
              </div>
              <button
                type="button"
                onClick={() => onTrackOrder(o.id)}
                className="px-4 py-2 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold"
              >
                Track Order
              </button>
            </div>
          ))}
        </div>
      )}

      {accountTab === 'NOTIFICATIONS' && (
        <div className="space-y-2.5">
          {state.notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${n.read ? 'bg-white border-slate-200' : 'bg-amber-50/70 border-amber-200'
                }`}
            >
              <div>
                <div className="font-extrabold text-slate-900">{n.title}</div>
                <div className="text-slate-600 mt-0.5">{n.body}</div>
                <div className="text-[11px] text-slate-400 mt-1">{n.timeLabel}</div>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      notifications: prev.notifications.map((item) =>
                        item.id === n.id ? { ...item, read: true } : item
                      )
                    }))
                  }
                  className="px-3 py-1 rounded-lg bg-slate-100 font-bold text-slate-800 shrink-0"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CustomerSupportPage({
  state,
  setState,
  onNotify
}: {
  state: StorefrontState;
  setState: React.Dispatch<React.SetStateAction<StorefrontState>>;
  onNotify: (msg: string) => void;
}) {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [ticketType, setTicketType] = useState<'GENERAL_CONTACT' | 'ORDER_COMPLAINT'>(
    'GENERAL_CONTACT'
  );
  const [subject, setSubject] = useState('');
  const [orderId, setOrderId] = useState(state.orders[0]?.id || '');
  const [message, setMessage] = useState('');

  const handleTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      onNotify('Enter a subject and message before submitting.');
      return;
    }
    const created: SupportTicket = {
      id: `TKT-${Math.floor(100 + Math.random() * 899)}`,
      type: ticketType,
      subject: subject.trim(),
      orderId: ticketType === 'ORDER_COMPLAINT' ? orderId : undefined,
      message: message.trim(),
      status: 'Open (Simulated)',
      createdAt: 'Just now (Simulated)'
    };
    setState((prev) => ({
      ...prev,
      supportTickets: [created, ...prev.supportTickets]
    }));
    setSubject('');
    setMessage('');
    onNotify(`Submitted simulated support ticket ${created.id}.`);
  };

  return (
    <div className="space-y-8 text-xs">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Help Center, FAQs & Customer Support
        </h1>
        <p className="text-slate-500">
          Simulated support desk for {state.brandName} in {state.city}, {state.region}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* FAQs & Help Cards */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="text-base font-extrabold text-slate-900">Frequently Asked Questions</h2>
            {FAQS.map((item, idx) => {
              const open = openFaqIdx === idx;
              return (
                <div key={idx} className="border border-slate-200/80 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(open ? null : idx)}
                    className="w-full p-3.5 text-left font-bold text-slate-900 bg-[#F8FAFC] flex items-center justify-between gap-2"
                  >
                    <span>{item.q}</span>
                    {open ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                  {open && (
                    <div className="p-3.5 text-slate-600 leading-relaxed bg-white">{item.a}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Contact / Order Complaint Form + Ticket History */}
        <div className="lg:col-span-6 space-y-5">
          <form
            onSubmit={handleTicketSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <h2 className="text-base font-extrabold text-slate-900">
              Submit Contact or Order Complaint (Simulated)
            </h2>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTicketType('GENERAL_CONTACT')}
                className={`px-3.5 py-2 rounded-xl font-bold border ${ticketType === 'GENERAL_CONTACT'
                  ? 'bg-[#0B1530] text-[#FACC15] border-[#0B1530]'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
              >
                General Contact
              </button>
              <button
                type="button"
                onClick={() => setTicketType('ORDER_COMPLAINT')}
                className={`px-3.5 py-2 rounded-xl font-bold border ${ticketType === 'ORDER_COMPLAINT'
                  ? 'bg-[#0B1530] text-[#FACC15] border-[#0B1530]'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
              >
                Order Complaint
              </button>
            </div>

            {ticketType === 'ORDER_COMPLAINT' && (
              <div>
                <label className="font-bold text-slate-700 block mb-1">Select Order ID</label>
                <select
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  {state.orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber || o.id} ({o.deliveryZone})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="font-bold text-slate-700 block mb-1">Subject *</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your inquiry or issue"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Message *</label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe what happened..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-extrabold"
            >
              Submit Support Request (Simulated)
            </button>
          </form>

          {/* Support Ticket History */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">
              Support Ticket History ({state.supportTickets.length})
            </h3>
            {state.supportTickets.map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-1"
              >
                <div className="flex items-center justify-between font-bold text-slate-900">
                  <span>
                    {t.id} • {t.subject}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px]">
                    {t.status}
                  </span>
                </div>
                <p className="text-slate-600">{t.message}</p>
                <div className="text-[11px] text-slate-400">
                  {t.createdAt}
                  {t.orderId ? ` • Order: ${t.orderId}` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 9. HEADER, FOOTER & SEPARATE-PORTAL HANDOFF MODAL
// ============================================================================

function PortalHandoffModal({
  target,
  brandName,
  onClose
}: {
  target: 'MERCHANT' | 'RIDER' | null;
  brandName: string;
  onClose: () => void;
}) {
  if (!target) return null;

  const isMerchant = target === 'MERCHANT';
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#0B1530] text-[#FACC15] font-extrabold text-[10px]">
              SEPARATE WEB APPLICATION SCOPE
            </span>
            <h2 className="text-lg font-extrabold text-slate-900 mt-1">
              {isMerchant ? 'Merchant Web Portal Entry' : 'Rider Web Portal Entry'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-slate-600 leading-relaxed">
          {isMerchant
            ? `Merchant shop registration, catalog uploads, and shop order preparation belong to the separate Merchant Web Portal for ${brandName}—not embedded inside the Customer Website.`
            : `Delivery rider registration, availability toggles, and parcel pickup/delivery tasks belong to the separate Rider Web Portal for ${brandName}—not embedded inside the Customer Website.`}
        </p>

        <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 text-slate-700">
          This Customer Website frontend remains cleanly isolated from Merchant, Rider, and Admin
          management consoles.
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              const dest = isMerchant ? '/merchant' : '/rider';
              window.history.pushState(null, '', dest);
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className="px-4 py-2 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold hover:bg-slate-900 transition flex items-center gap-1.5"
          >
            <span>Proceed to {isMerchant ? 'Merchant Hub' : 'Rider Fleet'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function InfoModal({
  title,
  body,
  onClose
}: {
  title: string | null;
  body: string | null;
  onClose: () => void;
}) {
  if (!title || !body) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 text-xs">
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-slate-600 leading-relaxed">{body}</p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#0B1530] text-[#FACC15] font-extrabold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 10. ROOT APPLICATION COMPONENT
// ============================================================================

export function App() {
  const [state, setState] = useState<StorefrontState>(loadStorefrontState);
  const [activePage, setActivePage] = useState<CustomerPageId>('HOME');
  const [selectedShopId, setSelectedShopId] = useState<string>(SAMPLE_SHOPS[0].id);
  const [selectedProductId, setSelectedProductId] = useState<string>(SAMPLE_PRODUCTS[0].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [portalHandoff, setPortalHandoff] = useState<'MERCHANT' | 'RIDER' | null>(null);
  const [infoModal, setInfoModal] = useState<{ title: string; body: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authFullName, setAuthFullName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  // Version counter — incremented after every live sync to force useMemo re-evaluation
  const [liveProductsVersion, setLiveProductsVersion] = useState(0);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    try {
      if (authMode === 'LOGIN') {
        const res = await apiClient.post('/auth/login', {
          identifier: authEmail.trim(),
          password: authPassword.trim()
        });

        if (res.success && res.data) {
          const user = res.data.user;
          const token = res.data.accessToken;
          window.localStorage.setItem('qb_customer_token', token);
          window.localStorage.setItem('qb_customer_user', JSON.stringify(user));

          setState((prev) => ({
            ...prev,
            auth: {
              loggedIn: true,
              user: {
                id: user.id,
                name: user.customerProfile?.fullName || user.email.split('@')[0],
                email: user.email,
                phone: user.phone || '',
                defaultZone: user.customerProfile?.defaultZone || 'Satellite Town'
              }
            }
          }));
          setAuthModalOpen(false);
          setRefreshTick((tick) => tick + 1);
          setToast(`Welcome back, ${user.customerProfile?.fullName || user.email}!`);
        }
      } else {
        const res = await apiClient.post('/auth/register-customer', {
          email: authEmail.trim().toLowerCase(),
          password: authPassword.trim(),
          fullName: authFullName.trim() || 'Customer User',
          phone: authPhone.trim() || undefined,
          defaultZone: state.selectedZone
        });

        if (res.success && res.data) {
          const user = res.data.user;
          const token = res.data.accessToken;
          window.localStorage.setItem('qb_customer_token', token);
          window.localStorage.setItem('qb_customer_user', JSON.stringify(user));

          setState((prev) => ({
            ...prev,
            auth: {
              loggedIn: true,
              user: {
                id: user.id,
                name: authFullName || user.email.split('@')[0],
                email: user.email,
                phone: user.phone || authPhone || '',
                defaultZone: state.selectedZone
              }
            }
          }));
          setAuthModalOpen(false);
          setRefreshTick((tick) => tick + 1);
          setToast(`Account created successfully! Welcome to QuettaBazaar.`);
        }
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    const token = window.localStorage.getItem('qb_customer_token');
    try {
      if (token) await apiClient.post('/auth/logout', {}, token);
    } catch { }
    window.localStorage.removeItem('qb_customer_token');
    window.localStorage.removeItem('qb_customer_user');
    setState((prev) => ({
      ...prev,
      orders: [],
      activeOrderId: '',
      notifications: [],
      auth: {
        loggedIn: false,
        user: { id: '', name: '', email: '', phone: '', defaultZone: 'Satellite Town' }
      }
    }));
    setTrackingError('Sign in to your customer account to view your orders.');
    setToast('Signed out successfully.');
  };

  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const knownNotificationIds = useRef<Set<string> | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('orders') !== 'track') return;
    const orderReference = params.get('orderId');
    setActivePage('TRACK_ORDER');
    if (orderReference) {
      setState((prev) => ({ ...prev, activeOrderId: orderReference }));
    }
  }, []);

  useEffect(() => {
    if (activePage === 'TRACK_ORDER' && window.localStorage.getItem('qb_customer_token')) {
      setTrackingLoading(true);
    }
    // Fetch live categories, shops, and products from database API
    async function syncMarketplace() {
      try {
        const [catsRes, shopsRes, prodsRes] = await Promise.all([
          apiClient.get('/categories').catch(() => null),
          apiClient.get('/shops').catch(() => null),
          apiClient.get('/products').catch(() => null)
        ]);

        if (shopsRes?.success && Array.isArray(shopsRes.data) && shopsRes.data.length > 0) {
          // Overwrite local sample shops with real MySQL records
          shopsRes.data.forEach((dbShop: any) => {
            const foundIdx = SAMPLE_SHOPS.findIndex((s) => s.name === dbShop.shopName || s.id === dbShop.id);
            if (foundIdx >= 0) {
              SAMPLE_SHOPS[foundIdx] = {
                ...SAMPLE_SHOPS[foundIdx],
                id: dbShop.id,
                name: dbShop.shopName,
                tagline: dbShop.tagline || SAMPLE_SHOPS[foundIdx].tagline,
                zone: dbShop.zone,
                address: dbShop.address,
                rating: Number(dbShop.rating) || 4.9,
                reviewCount: Number(dbShop.reviewCount ?? SAMPLE_SHOPS[foundIdx].reviewCount ?? 0),
                bannerUrl: dbShop.bannerUrl || SAMPLE_SHOPS[foundIdx].bannerUrl,
                logoUrl: dbShop.logoUrl || SAMPLE_SHOPS[foundIdx].logoUrl
              };
            } else {
              // New real DB shop — not in sample set, push it in
              SAMPLE_SHOPS.push({
                id: dbShop.id,
                name: dbShop.shopName,
                tagline: dbShop.tagline || `${dbShop.shopName} — Verified Quetta Merchant`,
                description: dbShop.description || `Authorized merchant on QuettaBazaar.`,
                categorySlug: 'other-permitted' as CategorySlug,
                categoryLabel: dbShop.category || 'Other Permitted Products',
                zone: dbShop.zone || 'Quetta',
                address: dbShop.address || `${dbShop.zone || 'Quetta'}, Balochistan`,
                rating: Number(dbShop.rating) || 4.5,
                reviewCount: Number(dbShop.reviewCount ?? 0),
                sampleEta: '30–45 min',
                sampleDeliveryFeePkr: 150,
                isOpen: true,
                featured: false,
                bannerUrl: dbShop.bannerUrl || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=720&h=300&q=80',
                logoUrl: dbShop.logoUrl || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=180&h=180&q=80',
                reviews: []
              });
            }
          });
        }

        if (prodsRes?.success && Array.isArray(prodsRes.data) && prodsRes.data.length > 0) {
          // Overwrite local sample products with real database records
          prodsRes.data.forEach((dbProd: any) => {
            const foundIdx = SAMPLE_PRODUCTS.findIndex((p) => p.name === dbProd.name || p.id === dbProd.id);
            if (foundIdx >= 0) {
              SAMPLE_PRODUCTS[foundIdx] = {
                ...SAMPLE_PRODUCTS[foundIdx],
                id: dbProd.id,
                merchantId: dbProd.shopId,
                name: dbProd.name,
                pricePkr: Number(dbProd.pricePkr),
                originalPricePkr: dbProd.originalPricePkr ? Number(dbProd.originalPricePkr) : undefined,
                stockCount: dbProd.stockQty,
                lowStockThreshold: dbProd.lowStockThreshold ?? 5,
                inStock: dbProd.inStock,
                images: dbProd.images?.length > 0 ? dbProd.images.map((im: any) => im.url) : SAMPLE_PRODUCTS[foundIdx].images
              };
            } else {
              // New real DB product — not in sample set, push it in so it appears on the storefront
              SAMPLE_PRODUCTS.push({
                id: dbProd.id,
                name: dbProd.name,
                description: dbProd.description || `${dbProd.name} from ${dbProd.shop?.shopName || 'Quetta Merchant'}`,
                merchantId: dbProd.shopId,
                merchantName: dbProd.shop?.shopName || 'Quetta Merchant',
                merchantZone: dbProd.shop?.zone || 'Quetta',
                categorySlug: (dbProd.category?.slug || 'other-permitted') as CategorySlug,
                categoryLabel: dbProd.category?.name || 'Other Permitted Products',
                pricePkr: Number(dbProd.pricePkr),
                originalPricePkr: dbProd.originalPricePkr ? Number(dbProd.originalPricePkr) : undefined,
                discountPct: dbProd.discountPct || undefined,
                unitLabel: dbProd.unitLabel || '1 Unit',
                inStock: dbProd.inStock,
                stockCount: dbProd.stockQty,
                lowStockThreshold: dbProd.lowStockThreshold ?? 5,
                popular: dbProd.isPopular || false,
                trending: dbProd.isTrending || false,
                specialOffer: dbProd.isSpecialOffer || false,
                isNew: dbProd.isNew || false,
                images: dbProd.images?.length > 0
                  ? dbProd.images.map((im: any) => im.url)
                  : ['https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80']
              });
            }
          });
          // Bump version so filteredProducts useMemo re-runs and displays the newly pushed products
          setLiveProductsVersion((v) => v + 1);
        }

        const custToken = window.localStorage.getItem('qb_customer_token');
        if (custToken) {
          if (activePage === 'TRACK_ORDER') setTrackingLoading(true);
          try {
            const ordersRes = await apiClient.get('/orders?limit=100', custToken);
            if (!ordersRes?.success || !Array.isArray(ordersRes.data)) {
              throw new Error('The order service returned an invalid response.');
            }
            const mappedOrders: CustomerOrder[] = ordersRes.data.map(mapBackendOrder);
            let trackedOrderMissing = false;

            if (activePage === 'TRACK_ORDER' && state.activeOrderId &&
              !mappedOrders.some((order) => order.id === state.activeOrderId || order.orderNumber === state.activeOrderId)) {
              try {
                const referencedOrder = await apiClient.get(`/orders/reference/${encodeURIComponent(state.activeOrderId)}`, custToken);
                if (referencedOrder?.success && referencedOrder.data) {
                  mappedOrders.unshift(mapBackendOrder(referencedOrder.data));
                } else {
                  trackedOrderMissing = true;
                }
              } catch (err: any) {
                if (err.status === 404) trackedOrderMissing = true;
                else throw err;
              }
            }

            const notifRes = await apiClient.get('/customers/notifications', custToken);
            const serverNotifications: CustomerNotification[] = Array.isArray(notifRes?.data)
              ? notifRes.data.map((notification: any) => ({
                id: notification.id,
                title: notification.title,
                body: notification.body,
                timeLabel: new Date(notification.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                read: Boolean(notification.isRead),
                relatedOrderId: notification.relatedEntityId || undefined,
                type: notification.type
              }))
              : [];
            const knownIds = knownNotificationIds.current;
            if (knownIds && 'Notification' in window && Notification.permission === 'granted') {
              serverNotifications
                .filter((notification) =>
                  !knownIds.has(notification.id) &&
                  notification.relatedOrderId &&
                  ['ORDER_UPDATE', 'ORDER_DELIVERED'].includes(notification.type || '')
                )
                .forEach((notification) => new Notification(notification.title, { body: notification.body }));
            }
            knownNotificationIds.current = new Set(serverNotifications.map((notification) => notification.id));

            setState((prev) => ({
              ...prev,
              orders: mappedOrders,
              activeOrderId: mappedOrders.find((order) =>
                order.id === prev.activeOrderId || order.orderNumber === prev.activeOrderId
              )?.id || prev.activeOrderId || mappedOrders[0]?.id || '',
              notifications: serverNotifications
            }));
            setTrackingError(trackedOrderMissing ? 'Order not found for your customer account. Check the reference and try again.' : '');
          } catch (err: any) {
            console.error('Unable to refresh customer order tracking:', err);
            setTrackingError(err.message || 'Unable to load your orders. Check your connection and try again.');
          } finally {
            setTrackingLoading(false);
          }
        } else {
          knownNotificationIds.current = null;
          if (activePage === 'TRACK_ORDER') {
            setTrackingLoading(false);
            setTrackingError('Sign in to your customer account to view your orders.');
          }
        }
      } catch (e) {
        console.error('Error fetching live data:', e);
      }
    }

    syncMarketplace();

    const interval = setInterval(() => {
      syncMarketplace();
    }, 10000);
    return () => clearInterval(interval);
  }, [refreshTick, activePage, state.activeOrderId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const navigateTo = (page: CustomerPageId) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleWishlist = (productId: string) => {
    setState((prev) => {
      const exists = prev.wishlist.includes(productId);
      const nextWishlist = exists
        ? prev.wishlist.filter((id) => id !== productId)
        : [...prev.wishlist, productId];
      setToast(exists ? 'Removed item from wishlist.' : 'Saved item to wishlist.');
      return { ...prev, wishlist: nextWishlist };
    });
  };

  const handleAddQtyToCart = (product: MarketplaceProduct, qty = 1) => {
    if (!product.inStock) {
      setToast('This sample item is currently out of stock.');
      return;
    }
    setState((prev) => {
      const idx = prev.cart.findIndex((c) => c.productId === product.id);
      const nextCart =
        idx >= 0
          ? prev.cart.map((c, i) =>
            i === idx ? { ...c, quantity: c.quantity + qty } : c
          )
          : [...prev.cart, { productId: product.id, quantity: qty }];
      return { ...prev, cart: nextCart };
    });
    setToast(`Added ${qty}× ${product.name} to cart.`);
  };

  const handleBuyNow = (product: MarketplaceProduct, qty: number) => {
    if (!product.inStock) {
      setToast('This sample item is currently out of stock.');
      return;
    }
    setState((prev) => {
      const idx = prev.cart.findIndex((c) => c.productId === product.id);
      const nextCart =
        idx >= 0
          ? prev.cart.map((c, i) =>
            i === idx ? { ...c, quantity: c.quantity + qty } : c
          )
          : [...prev.cart, { productId: product.id, quantity: qty }];
      return { ...prev, cart: nextCart };
    });
    navigateTo('CHECKOUT');
  };

  const handlePlaceOrder = async (payload: {
    customerName: string;
    customerPhone: string;
    deliveryZone: string;
    deliveryAddress: string;
    orderNotes: string;
    paymentMethod: 'Cash on Delivery';
  }) => {
    const custToken = window.localStorage.getItem('qb_customer_token');
    if (!custToken) {
      setToast('Please sign in to your customer account before placing an order.');
      navigateToPortal('/login?role=BUYER');
      return;
    }

    try {
      const orderPayload = {
        deliveryAddress: payload.deliveryAddress,
        deliveryZone: payload.deliveryZone,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        orderNotes: payload.orderNotes,
        paymentMethod: 'COD',
        items: state.cart.map((c) => ({
          productId: c.productId,
          quantity: c.quantity
        }))
      };

      const res = await apiClient.post('/orders', orderPayload, custToken);
      if (!res?.success || !res?.data) {
        throw new Error(res?.error?.message || 'Failed to create order on server.');
      }

      const dbOrder = res.data;
      const orderId = dbOrder.id;
      const orderNumber = dbOrder.orderNumber || dbOrder.id;

      const newOrder = mapBackendOrder({
        ...dbOrder,
        customer: {
          fullName: payload.customerName,
          user: { phone: payload.customerPhone }
        }
      });

      setState((prev) => ({
        ...prev,
        cart: [],
        orders: [newOrder, ...prev.orders.filter((o) => o.id !== orderId)],
        activeOrderId: orderId
      }));

      setRefreshTick((tick) => tick + 1);
      setToast(`Order ${orderNumber} placed successfully.`);
      navigateTo('ORDER_CONFIRMATION');
    } catch (err: any) {
      if (err.status === 401 || err.code === 'UNAUTHORIZED' || err.code === 'INVALID_TOKEN') {
        window.localStorage.removeItem('qb_customer_token');
        window.localStorage.removeItem('qb_customer_user');
        setToast('Your session expired. Please sign in again to place your order.');
        setAuthMode('LOGIN');
        setAuthModalOpen(true);
        return;
      }
      setToast(err.message || 'Unable to place order. Please check your cart and try again.');
    }
  };

  // Search suggestions across products, shops, and categories
  const searchSuggestions = useMemo(() => {
    const q = state.searchQuery.trim().toLowerCase();
    if (!q) return { products: [], shops: [], categories: [] };
    return {
      products: SAMPLE_PRODUCTS.filter(
        (p) => p.name.toLowerCase().includes(q) || p.categoryLabel.toLowerCase().includes(q)
      ).slice(0, 4),
      shops: SAMPLE_SHOPS.filter(
        (s) => s.name.toLowerCase().includes(q) || s.zone.toLowerCase().includes(q)
      ).slice(0, 3),
      categories: CATEGORIES.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 3)
    };
  }, [state.searchQuery]);

  const hasSuggestions =
    searchSuggestions.products.length > 0 ||
    searchSuggestions.shops.length > 0 ||
    searchSuggestions.categories.length > 0;

  const cartCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  const confirmedOrder =
    state.orders.find((o) => o.id === state.activeOrderId) || state.orders[0] || null;

  const primaryNav: { id: CustomerPageId; label: string }[] = [
    { id: 'HOME', label: 'Home' },
    { id: 'CATEGORIES', label: 'Categories' },
    { id: 'SHOPS', label: 'Shops' },
    { id: 'PRODUCTS', label: 'Products' },
    { id: 'TRACK_ORDER', label: 'Track Order' },
    { id: 'SUPPORT', label: 'Support' }
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Storefront status */}
      <div className="bg-[#091126] text-slate-300 text-[11px] px-4 py-1.5 border-b border-white/10">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-[#FACC15]">{state.brandName}</strong> • Customer Marketplace
          </span>
          <span className="text-slate-400">
            Serving {state.city}, {state.region}
          </span>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 bg-[#0B1530] text-white shadow-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            {/* Brand Logo + Quetta Zone Selector */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => navigateTo('HOME')}
                className="flex items-center gap-2.5 text-left shrink-0"
              >
                <div className="w-10 h-10 rounded-xl bg-[#FACC15] text-[#0B1530] font-black text-base flex items-center justify-center shadow">
                  QB
                </div>
                <div>
                  <div className="font-extrabold text-base sm:text-lg tracking-tight leading-none">
                    {state.brandName}
                  </div>
                  <div className="text-[10px] text-[#FACC15] font-semibold mt-0.5">
                    Quetta Marketplace
                  </div>
                </div>
              </button>

              {/* Delivery Zone Selector */}
              <div className="hidden md:flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs">
                <MapPin className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                <select
                  aria-label="Select Quetta Delivery Zone"
                  value={state.selectedZone}
                  onChange={(e) => {
                    const nextZone = e.target.value;
                    setState((prev) => ({ ...prev, selectedZone: nextZone }));
                    setToast(`Selected Quetta zone: ${nextZone} (sample fees apply).`);
                  }}
                  className="bg-transparent text-white font-bold focus:outline-none cursor-pointer"
                >
                  {QUETTA_ZONES.map((z) => (
                    <option key={z.id} value={z.name} className="bg-[#0B1530] text-white">
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Desktop Search Bar */}
            <div ref={searchBoxRef} className="hidden lg:block relative flex-1 max-w-md">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={state.searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setState((prev) => ({ ...prev, searchQuery: e.target.value }));
                    setSearchFocused(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setSearchFocused(false);
                      navigateTo('PRODUCTS');
                    }
                  }}
                  placeholder="Search products, Quetta shops, or categories..."
                  className="w-full pl-10 pr-16 py-2 rounded-xl bg-white text-slate-900 text-xs font-medium focus:outline-none"
                />
                {state.searchQuery && (
                  <button
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, searchQuery: '' }))}
                    aria-label="Clear search"
                    className="absolute right-2.5 text-[11px] font-bold text-slate-500 hover:text-slate-900 px-1.5 py-0.5"
                  >
                    Clear
                  </button>
                )}
              </div>

              {searchFocused && state.searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl p-3 z-50 text-xs space-y-2.5">
                  {!hasSuggestions ? (
                    <div className="p-2 text-slate-500 flex items-center justify-between">
                      <span>No matches for &ldquo;{state.searchQuery}&rdquo;.</span>
                      <button
                        type="button"
                        onClick={() => setState((prev) => ({ ...prev, searchQuery: '' }))}
                        className="font-bold text-[#0B1530] underline"
                      >
                        Clear Search
                      </button>
                    </div>
                  ) : (
                    <>
                      {searchSuggestions.products.length > 0 && (
                        <div>
                          <div className="text-[10px] font-extrabold uppercase text-slate-400 px-2">
                            Products
                          </div>
                          {searchSuggestions.products.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSearchFocused(false);
                                setSelectedProductId(p.id);
                                navigateTo('PRODUCT_DETAIL');
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between text-left"
                            >
                              <span className="font-bold text-slate-900">{p.name}</span>
                              <span className="font-extrabold text-[#0B1530]">
                                PKR {p.pricePkr.toLocaleString()}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchSuggestions.shops.length > 0 && (
                        <div>
                          <div className="text-[10px] font-extrabold uppercase text-slate-400 px-2">
                            Shops
                          </div>
                          {searchSuggestions.shops.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSearchFocused(false);
                                setSelectedShopId(s.id);
                                navigateTo('SHOP_DETAIL');
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between text-left"
                            >
                              <span className="font-bold text-slate-900">{s.name}</span>
                              <span className="text-[11px] text-slate-500">{s.zone}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchSuggestions.categories.length > 0 && (
                        <div>
                          <div className="text-[10px] font-extrabold uppercase text-slate-400 px-2">
                            Categories
                          </div>
                          {searchSuggestions.categories.map((c) => (
                            <button
                              key={c.slug}
                              type="button"
                              onClick={() => {
                                setSearchFocused(false);
                                setState((prev) => ({
                                  ...prev,
                                  selectedCategory: c.slug,
                                  selectedMerchantId: 'ALL'
                                }));
                                navigateTo('PRODUCTS');
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between text-left"
                            >
                              <span className="font-bold text-slate-900">{c.name}</span>
                              <span className="text-[11px] text-slate-500">Category</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right Action Buttons: Account, Wishlist, Cart, Mobile Menu */}
            <div className="flex items-center gap-2 shrink-0">
              {state.auth.loggedIn ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigateTo('ACCOUNT')}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5 transition text-white"
                  >
                    <User className="w-4 h-4 text-[#FACC15]" />
                    <span className="hidden sm:inline">
                      {state.auth.user.name.split(' ')[0]}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Sign Out"
                    className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 text-xs transition"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      navigateToPortal('/login?role=BUYER');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] text-xs font-extrabold inline-flex items-center gap-1.5 transition shadow"
                  >
                    <User className="w-4 h-4" />
                    <span>Sign In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigateToPortal('/login?role=BUYER&mode=REGISTER');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <span>Register</span>
                  </button>
                </>
              )}

            <button
              type="button"
              onClick={() => navigateTo('ACCOUNT')}
              aria-label="Wishlist"
              className="relative p-2 rounded-xl bg-white/10 hover:bg-white/15 transition"
            >
              <Heart className="w-4 h-4 text-white" />
              {state.wishlist.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FACC15] text-[#0B1530] text-[10px] font-extrabold flex items-center justify-center">
                  {state.wishlist.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigateTo('CART')}
              aria-label="Shopping Cart"
              className="relative px-3 py-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Cart</span>
              <span className="px-1.5 py-0.2 rounded-full bg-[#0B1530] text-[#FACC15] text-[10px] font-black">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-white/15"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Customer Navigation Row */}
        <nav className="hidden lg:flex items-center justify-between border-t border-white/10 pt-2 text-xs">
          <div className="flex items-center gap-1">
            {primaryNav.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition ${activePage === item.id
                  ? 'bg-[#FACC15] text-[#0B1530]'
                  : 'text-slate-200 hover:bg-white/10'
                  }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-300">
            Sample Zone: <strong className="text-[#FACC15]">{state.selectedZone}</strong> • Multi-Shop Cart Enabled
          </div>
        </nav>

        {/* Mobile Search & Zone Controls */}
        <div className="lg:hidden flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={state.searchQuery}
              onChange={(e) => setState((prev) => ({ ...prev, searchQuery: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') navigateTo('PRODUCTS');
              }}
              placeholder="Search products or shops..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white text-slate-900 text-xs"
            />
          </div>
          <select
            aria-label="Mobile Quetta Zone"
            value={state.selectedZone}
            onChange={(e) => setState((prev) => ({ ...prev, selectedZone: e.target.value }))}
            className="px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-bold"
          >
            {QUETTA_ZONES.map((z) => (
              <option key={z.id} value={z.name} className="bg-[#0B1530]">
                {z.name}
              </option>
            ))}
          </select>
        </div>
    </div>

        {/* Mobile Nav Drawer */ }
  {
    mobileMenuOpen && (
      <div className="lg:hidden bg-[#091126] border-t border-white/10 px-4 py-3 space-y-1 text-xs">
        {primaryNav.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => navigateTo(item.id)}
            className={`w-full text-left px-3.5 py-2.5 rounded-xl font-bold block ${activePage === item.id
              ? 'bg-[#FACC15] text-[#0B1530]'
              : 'text-slate-200 hover:bg-white/10'
              }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    )
  }
      </header >

    {/* Main Page Content */ }
    < main className = "flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7" >
      { activePage === 'HOME' && (
        <HomePage
          state={state}
          onShopNow={() => {
            setState((prev) => ({
              ...prev,
              selectedCategory: 'ALL',
              selectedMerchantId: 'ALL'
            }));
            navigateTo('PRODUCTS');
          }}
          onSelectCategory={(slug) => {
            setState((prev) => ({
              ...prev,
              selectedCategory: slug,
              selectedMerchantId: 'ALL'
            }));
            navigateTo('PRODUCTS');
          }}
          onOpenShop={(shopId) => {
            setSelectedShopId(shopId);
            navigateTo('SHOP_DETAIL');
          }}
          onOpenProduct={(productId) => {
            setSelectedProductId(productId);
            navigateTo('PRODUCT_DETAIL');
          }}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={(p) => handleAddQtyToCart(p, 1)}
          onNavigate={navigateTo}
        />
      )
}

{
  activePage === 'CATEGORIES' && (
    <CategoriesPage
      onSelectCategory={(slug) => {
        setState((prev) => ({
          ...prev,
          selectedCategory: slug,
          selectedMerchantId: 'ALL'
        }));
        navigateTo('PRODUCTS');
      }}
    />
  )
}

{
  activePage === 'SHOPS' && (
    <ShopsDirectoryPage
      onOpenShop={(shopId) => {
        setSelectedShopId(shopId);
        navigateTo('SHOP_DETAIL');
      }}
    />
  )
}

{
  activePage === 'SHOP_DETAIL' && (
    <ShopDetailPage
      shopId={selectedShopId}
      wishlist={state.wishlist}
      onBack={() => navigateTo('SHOPS')}
      onToggleWishlist={handleToggleWishlist}
      onAddToCart={(p) => handleAddQtyToCart(p, 1)}
      onOpenProduct={(productId) => {
        setSelectedProductId(productId);
        navigateTo('PRODUCT_DETAIL');
      }}
    />
  )
}

{
  activePage === 'PRODUCTS' && (
    <ProductsListingPage
      state={state}
      onUpdateFilters={(patch) => setState((prev) => ({ ...prev, ...patch }))}
      onToggleWishlist={handleToggleWishlist}
      onAddToCart={(p) => handleAddQtyToCart(p, 1)}
      liveProductsVersion={liveProductsVersion}
      onOpenProduct={(productId) => {
        setSelectedProductId(productId);
        navigateTo('PRODUCT_DETAIL');
      }}
    />
  )
}

{
  activePage === 'PRODUCT_DETAIL' && (
    <ProductDetailsPage
      productId={selectedProductId}
      wishlisted={state.wishlist.includes(selectedProductId)}
      onBack={() => navigateTo('PRODUCTS')}
      onToggleWishlist={handleToggleWishlist}
      onAddQtyToCart={handleAddQtyToCart}
      onBuyNow={handleBuyNow}
      onOpenShop={(shopId) => {
        setSelectedShopId(shopId);
        navigateTo('SHOP_DETAIL');
      }}
      onOpenProduct={(productId) => setSelectedProductId(productId)}
    />
  )
}

{
  activePage === 'CART' && (
    <CartPage
      state={state}
      onUpdateQty={(productId, delta) =>
        setState((prev) => ({
          ...prev,
          cart: prev.cart
            .map((c) =>
              c.productId === productId ? { ...c, quantity: c.quantity + delta } : c
            )
            .filter((c) => c.quantity > 0)
        }))
      }
      onRemoveItem={(productId) =>
        setState((prev) => ({
          ...prev,
          cart: prev.cart.filter((c) => c.productId !== productId)
        }))
      }
      onContinueShopping={() => navigateTo('PRODUCTS')}
      onProceedToCheckout={() => navigateTo('CHECKOUT')}
    />
  )
}

{
  activePage === 'CHECKOUT' && (
    <CheckoutPage
      state={state}
      onBackToCart={() => navigateTo('CART')}
      onPlaceOrder={handlePlaceOrder}
    />
  )
}

{
  activePage === 'ORDER_CONFIRMATION' && (
    <OrderConfirmationPage
      order={confirmedOrder}
      onTrackOrder={(id) => {
        setState((prev) => ({ ...prev, activeOrderId: id }));
        navigateTo('TRACK_ORDER');
      }}
      onBackHome={() => navigateTo('HOME')}
    />
  )
}

{
  activePage === 'TRACK_ORDER' && (
    <TrackOrderPage
      orders={state.orders}
      selectedOrderId={state.activeOrderId}
      onSelectOrder={(id) => setState((prev) => ({ ...prev, activeOrderId: id }))}
      loading={trackingLoading}
      error={trackingError}
      refreshKey={refreshTick}
      onRefresh={() => setRefreshTick((tick) => tick + 1)}
      onReviewSubmitted={() => {
        setRefreshTick((t) => t + 1);
        setToast('Thank you! Your rating and review have been saved.');
      }}
    />
  )
}

{
  activePage === 'ACCOUNT' && (
    <AccountPage
      state={state}
      setState={setState}
      onOpenProduct={(productId) => {
        setSelectedProductId(productId);
        navigateTo('PRODUCT_DETAIL');
      }}
      onAddToCart={(p) => handleAddQtyToCart(p, 1)}
      onTrackOrder={(id) => {
        setState((prev) => ({ ...prev, activeOrderId: id }));
        navigateTo('TRACK_ORDER');
      }}
      onNotify={setToast}
    />
  )
}

{
  activePage === 'SUPPORT' && (
    <CustomerSupportPage state={state} setState={setState} onNotify={setToast} />
  )
}
      </main >

  {/* Footer */ }
  < footer className = "bg-[#0B1530] text-slate-300 border-t border-white/10 text-xs mt-12" >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-white font-extrabold text-base">
              <span className="w-8 h-8 rounded-lg bg-[#FACC15] text-[#0B1530] flex items-center justify-center font-black text-xs">
                QB
              </span>
              <span>{state.brandName}</span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Multi-vendor shopping and delivery storefront launching in {state.city},{' '}
              {state.region}, with future expansion planned across Pakistan.
            </p>
            <div className="flex items-center gap-2 pt-1">
              {['Facebook', 'Instagram', 'X'].map((social) => (
                <button
                  key={social}
                  type="button"
                  onClick={() =>
                    setInfoModal({
                      title: `${social} — ${state.brandName}`,
                      body: `Official ${social} channel placeholder for ${state.brandName} (${state.city}, Pakistan).`
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-white"
                >
                  {social}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-extrabold text-white uppercase text-[11px] tracking-wider">
              Customer & Info
            </div>
            <button
              type="button"
              onClick={() =>
                setInfoModal({
                  title: `About ${state.brandName}`,
                  body: `${state.brandName} is an independent multi-vendor marketplace storefront starting in Quetta, Pakistan, connecting shoppers with local merchants and delivery riders.`
                })
              }
              className="block hover:text-[#FACC15]"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => navigateTo('SUPPORT')}
              className="block hover:text-[#FACC15]"
            >
              Contact & Help Center
            </button>
            <button
              type="button"
              onClick={() => navigateTo('SUPPORT')}
              className="block hover:text-[#FACC15]"
            >
              FAQs
            </button>
          </div>

          <div className="space-y-2">
            <div className="font-extrabold text-white uppercase text-[11px] tracking-wider">
              Policies
            </div>
            <button
              type="button"
              onClick={() =>
                setInfoModal({
                  title: 'Terms and Conditions (Sample Notice)',
                  body: 'Sample storefront terms for demonstration purposes. Sample fees, ETAs, and simulated orders do not represent binding commercial transactions.'
                })
              }
              className="block hover:text-[#FACC15]"
            >
              Terms and Conditions
            </button>
            <button
              type="button"
              onClick={() =>
                setInfoModal({
                  title: 'Privacy Policy (Sample Notice)',
                  body: 'During this frontend-only phase, sample customer profile details, saved addresses, cart items, and orders are stored locally in your browser.'
                })
              }
              className="block hover:text-[#FACC15]"
            >
              Privacy Policy
            </button>
          </div>

          <div className="space-y-2">
            <div className="font-extrabold text-white uppercase text-[11px] tracking-wider">
              Independent Portals
            </div>
            <a
              href="/merchant"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/merchant');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="flex items-center gap-1 hover:text-[#FACC15]"
            >
              <span>Merchant Login</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/rider"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/rider');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="flex items-center gap-1 hover:text-[#FACC15]"
            >
              <span>Rider Login</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="border-t border-white/10 py-4 px-4 text-center text-[11px] text-slate-400">
          {state.brandName} • Quetta customer marketplace
        </div>
      </footer >

  {/* Customer Login / Register Modal */ }
{
  authModalOpen && (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden border border-slate-200 shadow-2xl">
        <div className="p-6 bg-[#0B1530] text-white flex items-center justify-between">
          <div>
            <span className="text-[#FACC15] text-[11px] font-black uppercase tracking-wider">
              QuettaBazaar Customer
            </span>
            <h3 className="text-xl font-black mt-0.5">
              {authMode === 'LOGIN' ? 'Welcome Back' : 'Create Account'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {authMode === 'REGISTER' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    placeholder="e.g. Amina Tareen"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0B1530]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0B1530]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="name@example.pk"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0B1530]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Min 8 characters (letters + numbers)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0B1530]"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-black text-xs shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {authLoading ? 'Verifying...' : authMode === 'LOGIN' ? 'Sign In to Account' : 'Register Account'}
            </button>
          </form>

          <div className="pt-2 text-center border-t border-slate-100">
            {authMode === 'LOGIN' ? (
              <p className="text-slate-500">
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('REGISTER');
                    setAuthError('');
                  }}
                  className="font-bold text-[#0B1530] hover:underline"
                >
                  Register Now
                </button>
              </p>
            ) : (
              <p className="text-slate-500">
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('LOGIN');
                    setAuthError('');
                  }}
                  className="font-bold text-[#0B1530] hover:underline"
                >
                  Sign In
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

{/* Separate Portal Handoff Modal */ }
<PortalHandoffModal
  target={portalHandoff}
  brandName={state.brandName}
  onClose={() => setPortalHandoff(null)}
/>

{/* Info Modal */ }
<InfoModal
  title={infoModal?.title || null}
  body={infoModal?.body || null}
  onClose={() => setInfoModal(null)}
/>

{/* Toast Notification */ }
{
  toast && (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-[#0B1530] text-white border border-[#FACC15] rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2.5 shadow-xl">
      <CheckCircle2 className="w-4 h-4 text-[#FACC15] shrink-0" />
      <span className="flex-1">{toast}</span>
      <button type="button" onClick={() => setToast(null)} className="text-slate-400">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}
    </div >
  );
}

export default App;
