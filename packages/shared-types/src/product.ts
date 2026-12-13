import { ProductApproval } from './enums.js';

export interface IProductCategory {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  iconKey?: string | null;
  accentBg?: string | null;
  accentFg?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface IProductImage {
  id: string;
  productId: string;
  url: string;
  sortOrder: number;
  altText?: string | null;
}

export interface IProduct {
  id: string;
  shopId: string;
  categoryId: string;
  name: string;
  description?: string | null;
  pricePkr: number;
  originalPricePkr?: number | null;
  discountPct?: number | null;
  unitLabel: string;
  stockQty: number;
  inStock: boolean;
  isPopular: boolean;
  isTrending: boolean;
  isSpecialOffer: boolean;
  isNew: boolean;
  approvalStatus: ProductApproval;
  createdAt: string | Date;
  updatedAt: string | Date;
  images?: IProductImage[];
  category?: IProductCategory;
  shop?: IMerchantShop;
}

export interface IMerchantShop {
  id: string;
  merchantId: string;
  shopName: string;
  tagline?: string | null;
  description?: string | null;
  category: string;
  zone: string;
  address: string;
  rating: number;
  reviewCount: number;
  prepTimeMins: number;
  isOpen: boolean;
  featured: boolean;
  bannerUrl?: string | null;
  logoUrl?: string | null;
  createdAt: string | Date;
}
