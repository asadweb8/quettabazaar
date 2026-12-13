import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ShoppingBag, Store, Bike, ShieldCheck, Zap, Users, ArrowRight, 
  MapPin, Star, Search, CheckCircle2, ChevronRight, Phone, Mail, 
  Heart, Sparkles, Truck, Award, ExternalLink, HelpCircle,
  Clock, Package, ShoppingCart, UserCheck, Flame, Tag, Check,
  BadgeCheck, ChevronDown, Compass, Shield, ArrowUpRight,
  TrendingUp, Headphones, RefreshCw, X, Menu, Share2,
  MessageCircle, Info, CheckCircle, ArrowLeft, Globe
} from 'lucide-react';
import { navigateToPortal } from './main';
import { apiClient } from './api/client';

export interface CategoryData {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder?: number;
  image?: string;
}

export interface ShopData {
  id: string;
  shopName: string;
  tagline?: string;
  description?: string;
  category: string;
  zone: string;
  address?: string;
  rating?: string | number;
  reviewCount?: number;
  prepTimeMins?: number;
  isOpen: boolean;
  featured?: boolean;
  bannerUrl?: string;
  logoUrl?: string;
  merchant?: {
    ownerName?: string;
    verified?: boolean;
  };
}

export interface ProductData {
  id: string;
  shopId: string;
  categoryId: string;
  name: string;
  description?: string;
  pricePkr: string | number;
  originalPricePkr?: string | number;
  discountPct?: number | null;
  unitLabel?: string;
  stockQty: number;
  inStock: boolean;
  isPopular?: boolean;
  isTrending?: boolean;
  isSpecialOffer?: boolean;
  isNew?: boolean;
  images?: Array<{ url: string }>;
  category?: {
    id: string;
    name: string;
    slug: string;
  };
  shop?: {
    id: string;
    shopName: string;
    zone: string;
    rating?: string | number;
  };
}

// Curated high-res imagery for verified Quetta categories matching user specifications
const CATEGORY_IMAGES: Record<string, string> = {
  'groceries': 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80',
  'food-dining': 'https://images.unsplash.com/photo-1548972175-49b2ca98ba07?auto=format&fit=crop&w=600&q=80',
  'fruits-vegetables': 'https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=600&q=80',
  'dry-fruits': 'https://images.unsplash.com/photo-1509358271058-acd22cc93898?auto=format&fit=crop&w=600&q=80',
  'electronics': 'https://images.unsplash.com/photo-1526738549149-8e07eca6c147?auto=format&fit=crop&w=600&q=80',
  'fashion': 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=600&q=80',
  'home-hardware': 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=600&q=80',
  'pharmacy-wellness': 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=600&q=80',
  'beauty-personal-care': 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=600&q=80',
  'household-products': 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?auto=format&fit=crop&w=600&q=80',
  'construction-supplies': 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80',
  'shoes': 'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=600&q=80',
  'gifts-flowers': 'https://images.unsplash.com/photo-1563241527-3004b7be0ffd?auto=format&fit=crop&w=600&q=80',
  'books-stationery': 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=600&q=80',
  'other-permitted': 'https://images.unsplash.com/photo-1511556532299-8f662fc26c06?auto=format&fit=crop&w=600&q=80'
};

const DEFAULT_CATEGORY_IMAGE = 'https://images.unsplash.com/photo-1526738549149-8e07eca6c147?auto=format&fit=crop&w=600&q=80';
const DEFAULT_SHOP_BANNER = 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80';
const DEFAULT_PRODUCT_IMAGE = 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80';

export function UnifiedHomePage() {
  const [shops, setShops] = useState<ShopData[]>([]);
  const [categories, setCategories] = useState<CategoryData[]>([]);
  const [products, setProducts] = useState<ProductData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedZone, setSelectedZone] = useState('All Quetta Zones');
  const [isLocationMenuOpen, setIsLocationMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [activeCatalogTab, setActiveCatalogTab] = useState<'TRENDING' | 'BEST_SELLING' | 'SPECIAL_OFFERS' | 'NEW_ARRIVALS'>('TRENDING');

  // Interactive Modals: Contact Us, Track Order, FAQ
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [isFaqModalOpen, setIsFaqModalOpen] = useState(false);
  const [isTrackModalOpen, setIsTrackModalOpen] = useState(false);
  const [trackingOrderNumber, setTrackingOrderNumber] = useState('');

  // Customer cart item count from localStorage
  const [cartCount, setCartCount] = useState<number>(0);

  // Current user state
  const [user, setUser] = useState<any>(() => {
    try {
      const saved = localStorage.getItem('qb_user') || localStorage.getItem('qb_customer_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Read cart count safely
  const refreshCartCount = () => {
    try {
      const raw = localStorage.getItem('quettabazaar_customer_storefront_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.cart)) {
          const total = parsed.cart.reduce((sum: number, it: any) => sum + (Number(it.quantity) || 1), 0);
          setCartCount(total);
          return;
        }
      }
    } catch {
      // ignore
    }
    setCartCount(0);
  };

  useEffect(() => {
    refreshCartCount();
    window.addEventListener('storage', refreshCartCount);
    return () => window.removeEventListener('storage', refreshCartCount);
  }, []);

  // Fetch real data from backend
  useEffect(() => {
    async function loadData() {
      try {
        const [shopsRes, catsRes, prodsRes] = await Promise.all([
          apiClient.get('/shops').catch(() => null),
          apiClient.get('/categories').catch(() => null),
          apiClient.get('/products').catch(() => null)
        ]);

        if (shopsRes?.success && Array.isArray(shopsRes.data)) {
          setShops(shopsRes.data);
        }
        if (catsRes?.success && Array.isArray(catsRes.data)) {
          setCategories(catsRes.data);
        }
        if (prodsRes?.success && Array.isArray(prodsRes.data)) {
          setProducts(prodsRes.data);
        }
      } catch (err) {
        console.error('Failed to load homepage data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Filtered lists for various enterprise sections
  const featuredShops = useMemo(() => {
    if (!shops.length) return [];
    const feat = shops.filter(s => s.featured || Number(s.rating) >= 4.5);
    return feat.length >= 3 ? feat.slice(0, 6) : shops.slice(0, 6);
  }, [shops]);

  const trendingProducts = useMemo(() => {
    if (!products.length) return [];
    const trend = products.filter(p => p.isTrending || p.isPopular);
    return trend.length >= 4 ? trend.slice(0, 8) : products.slice(0, 8);
  }, [products]);

  const bestSellingProducts = useMemo(() => {
    if (!products.length) return [];
    const best = products.filter(p => p.isPopular || Number(p.stockQty) < 30);
    return best.length >= 4 ? best.slice(0, 8) : products.slice(0, 8);
  }, [products]);

  const specialOffers = useMemo(() => {
    if (!products.length) return [];
    const offers = products.filter(p => (p.discountPct && p.discountPct > 0) || (p.originalPricePkr && Number(p.originalPricePkr) > Number(p.pricePkr)) || p.isSpecialOffer);
    return offers.length > 0 ? offers.slice(0, 8) : products.slice(0, 4);
  }, [products]);

  const newArrivals = useMemo(() => {
    if (!products.length) return [];
    return [...products].reverse().slice(0, 8);
  }, [products]);

  // Selected catalog tab items
  const activeCatalogItems = useMemo(() => {
    switch (activeCatalogTab) {
      case 'BEST_SELLING': return bestSellingProducts;
      case 'SPECIAL_OFFERS': return specialOffers;
      case 'NEW_ARRIVALS': return newArrivals;
      default: return trendingProducts;
    }
  }, [activeCatalogTab, trendingProducts, bestSellingProducts, specialOffers, newArrivals]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigateToPortal(`/store?search=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      navigateToPortal('/store');
    }
  };

  const handleCategoryClick = (slug: string) => {
    navigateToPortal(`/store?category=${encodeURIComponent(slug)}`);
  };

  const handleShopClick = (shopId: string) => {
    navigateToPortal(`/store?shop=${encodeURIComponent(shopId)}`);
  };

  const handleProductClick = (productId: string) => {
    navigateToPortal(`/store?product=${encodeURIComponent(productId)}`);
  };

  const handleTrackOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsTrackModalOpen(false);
    if (trackingOrderNumber.trim()) {
      navigateToPortal(`/store?orders=track&orderId=${encodeURIComponent(trackingOrderNumber.trim())}`);
    } else {
      navigateToPortal('/store?orders=track');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-slate-900 font-sans selection:bg-[#FF7900] selection:text-white">

      {/* ── Top Utility / Announcement Bar (Deep Navy #061A36) ────────────────────────── */}
      <div className="bg-[#061A36] text-slate-300 text-xs border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <span className="inline-flex items-center space-x-1.5 text-emerald-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>All 6 Quetta Commercial Zones Active</span>
            </span>
            <span className="hidden md:inline text-slate-500">|</span>
            <span className="hidden md:inline text-slate-400">Cash on Delivery & Instant Dispatch across Quetta</span>
          </div>

          <div className="flex items-center space-x-5 text-xs">
            <button 
              type="button"
              onClick={() => setIsTrackModalOpen(true)}
              className="hover:text-white transition-colors flex items-center space-x-1 font-medium text-slate-300"
            >
              <Truck className="w-3.5 h-3.5 text-[#FF7900]" />
              <span>Track Order</span>
            </button>
            <span className="text-slate-600">|</span>
            <button 
              type="button"
              onClick={() => setIsContactModalOpen(true)}
              className="hover:text-white transition-colors flex items-center space-x-1 font-medium text-slate-300"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-400" />
              <span>Contact Us</span>
            </button>
            <span className="text-slate-600">|</span>
            <button 
              onClick={() => navigateToPortal('/merchant')}
              className="hover:text-white transition-colors font-medium text-blue-300 hover:text-blue-200"
            >
              Sell on QuettaBazaar
            </button>
            <span className="text-slate-600">|</span>
            <button 
              onClick={() => navigateToPortal('/rider')}
              className="hover:text-white transition-colors font-medium text-orange-400 hover:text-orange-300"
            >
              Deliver With Us
            </button>
          </div>
        </div>
      </div>

      {/* ── Main Sticky Navigation Bar (Royal Navy #0B2450) ─────────────────────────── */}
      <header className="sticky top-0 z-50 bg-[#0B2450] text-white shadow-xl shadow-slate-900/15 border-b border-slate-800/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-20 flex items-center justify-between gap-4 sm:gap-6">
            
            {/* Logo & Brand */}
            <div 
              className="flex items-center space-x-3 cursor-pointer select-none flex-shrink-0" 
              onClick={() => navigateToPortal('/')}
            >
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#FF7900] to-amber-400 flex items-center justify-center shadow-lg shadow-[#FF7900]/25 transform hover:scale-105 transition-transform duration-200">
                <ShoppingBag className="w-6 h-6 text-white" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center space-x-1.5">
                  <span className="text-2xl font-black tracking-tight text-white leading-none">
                    Quetta<span className="text-[#FF7900]">Bazaar</span>
                  </span>
                  <span className="text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                    Official
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 font-medium tracking-wide mt-1 hidden sm:block">
                  Baluchistan's Premier Unified Marketplace
                </p>
              </div>
            </div>

            {/* Location Selector (Quetta, Pakistan) */}
            <div className="relative hidden lg:block flex-shrink-0">
              <button
                type="button"
                onClick={() => setIsLocationMenuOpen(!isLocationMenuOpen)}
                className="flex items-center space-x-2 bg-slate-900/60 hover:bg-slate-900 border border-slate-700/80 px-3.5 py-2 rounded-xl text-xs transition-colors text-left"
              >
                <MapPin className="w-4 h-4 text-[#FF7900] flex-shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400 font-medium">Deliver in Quetta, PK</div>
                  <div className="font-bold text-white flex items-center space-x-1">
                    <span className="truncate max-w-[120px]">{selectedZone}</span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </div>
                </div>
              </button>

              {isLocationMenuOpen && (
                <div className="absolute left-0 mt-2 w-56 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    Select Quetta Zone
                  </div>
                  {['All Quetta Zones', 'Jinnah Road', 'Quetta Cantt', 'Satellite Town', 'Brewery Road', 'Zarghoon Road', 'Liaquat Bazaar'].map((z) => (
                    <button
                      key={z}
                      onClick={() => {
                        setSelectedZone(z);
                        setIsLocationMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs rounded-xl flex items-center justify-between hover:bg-slate-100 transition-colors ${selectedZone === z ? 'font-bold text-[#FF7900] bg-orange-50' : 'text-slate-700'}`}
                    >
                      <span>{z}</span>
                      {selectedZone === z && <Check className="w-3.5 h-3.5 text-[#FF7900]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Large Modern Search Bar */}
            <form onSubmit={handleSearchSubmit} className="flex-1 max-w-2xl mx-1 sm:mx-3">
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search shops, authentic Rosh, Basmati rice, dry fruits, electronics..."
                  className="w-full bg-white text-slate-900 border-2 border-transparent focus:border-[#FF7900] rounded-xl sm:rounded-2xl py-2.5 sm:py-3 pl-11 pr-24 sm:pr-28 text-xs sm:text-sm placeholder-slate-400 shadow-inner focus:outline-none transition-all"
                />
                <Search className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 absolute left-3.5 pointer-events-none" />
                <button
                  type="submit"
                  className="absolute right-1.5 sm:right-2 bg-[#FF7900] hover:bg-[#e66c00] text-white px-3 sm:px-5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-[#FF7900]/25 transition-all flex items-center space-x-1"
                >
                  <span className="hidden sm:inline">Search</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>

            {/* Header Right Actions */}
            <div className="flex items-center space-x-2 sm:space-x-3 flex-shrink-0">
              
              {/* Customer Account Menu */}
              <div className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setIsAccountMenuOpen(!isAccountMenuOpen)}
                  className="flex items-center space-x-2 text-left px-3 py-1.5 rounded-xl hover:bg-slate-900/60 transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 font-bold text-xs">
                    {user?.fullName ? user.fullName.charAt(0).toUpperCase() : <UserCheck className="w-4 h-4 text-emerald-400" />}
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Hello, {user?.fullName?.split(' ')[0] || 'Sign in'}</div>
                    <div className="text-xs font-bold text-white flex items-center space-x-1">
                      <span>Account</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </div>
                </button>

                {isAccountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 p-3 z-50 animate-in fade-in duration-150">
                    <div className="pb-3 border-b border-slate-100">
                      <div className="text-xs font-bold text-slate-900">{user?.fullName || 'Welcome to QuettaBazaar'}</div>
                      <div className="text-[11px] text-slate-500 truncate">{user?.email || 'One account for shop, sell, deliver'}</div>
                      {!user && (
                        <button
                          type="button"
                          onClick={() => { setIsAccountMenuOpen(false); navigateToPortal('/login'); }}
                          className="mt-2.5 w-full bg-[#FF7900] hover:bg-[#e66c00] text-white font-extrabold py-2 px-3 rounded-xl text-xs transition flex items-center justify-center space-x-1"
                        >
                          <span>Sign In / Register</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="py-2 space-y-1 text-xs">
                      <button 
                        onClick={() => { setIsAccountMenuOpen(false); navigateToPortal('/store'); }} 
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 flex items-center justify-between text-slate-700 font-medium"
                      >
                        <span>Customer Storefront</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                      <button 
                        onClick={() => { setIsAccountMenuOpen(false); navigateToPortal('/merchant'); }} 
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 text-blue-700 font-semibold flex items-center justify-between"
                      >
                        <span>Merchant Portal</span>
                        <Store className="w-3.5 h-3.5 text-blue-600" />
                      </button>
                      <button 
                        onClick={() => { setIsAccountMenuOpen(false); navigateToPortal('/rider'); }} 
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-orange-50 text-orange-700 font-semibold flex items-center justify-between"
                      >
                        <span>Rider Fleet Portal</span>
                        <Bike className="w-3.5 h-3.5 text-orange-600" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Shopping Cart Button with live count */}
              <button
                onClick={() => navigateToPortal('/store?view=cart')}
                className="relative bg-slate-900/60 hover:bg-slate-900 border border-slate-700/80 hover:border-[#FF7900] px-3.5 py-2.5 rounded-xl transition-all flex items-center space-x-2 group"
                title="View Shopping Cart"
              >
                <div className="relative">
                  <ShoppingCart className="w-5 h-5 text-white group-hover:text-[#FF7900] transition-colors" />
                  {cartCount > 0 && (
                    <span className="absolute -top-2 -right-2 bg-[#FF7900] text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center ring-2 ring-[#0B2450] animate-bounce">
                      {cartCount}
                    </span>
                  )}
                </div>
                <span className="hidden sm:inline text-xs font-bold text-white group-hover:text-[#FF7900] transition-colors">
                  Cart
                </span>
              </button>

              {/* Mobile menu toggle */}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="p-2 rounded-xl bg-slate-900/60 border border-slate-700 md:hidden text-slate-200"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Sub-header Navigation Links */}
          <div className="hidden md:flex items-center justify-between py-2.5 border-t border-slate-800/60 text-xs font-medium text-slate-300">
            <div className="flex items-center space-x-6">
              <button 
                onClick={() => navigateToPortal('/store')}
                className="flex items-center space-x-1.5 text-white hover:text-[#FF7900] transition-colors font-bold"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#FF7900]" />
                <span>All Shops</span>
              </button>
              
              {categories.slice(0, 7).map((c) => (
                <button
                  key={c.id}
                  onClick={() => handleCategoryClick(c.slug)}
                  className="hover:text-white transition-colors"
                >
                  {c.name}
                </button>
              ))}

              <button 
                onClick={() => navigateToPortal('/store')}
                className="text-[#FF7900] hover:text-amber-300 font-bold flex items-center space-x-1"
              >
                <span>More Categories</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="flex items-center space-x-4">
              <button 
                onClick={() => setIsContactModalOpen(true)}
                className="hover:text-white transition-colors flex items-center space-x-1 text-slate-300"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>Contact</span>
              </button>
              <span className="text-slate-700">•</span>
              <button 
                onClick={() => navigateToPortal('/merchant')}
                className="hover:text-white transition-colors flex items-center space-x-1"
              >
                <Store className="w-3.5 h-3.5 text-blue-400" />
                <span>Merchant Portal</span>
              </button>
              <span className="text-slate-700">•</span>
              <button 
                onClick={() => navigateToPortal('/rider')}
                className="hover:text-white transition-colors flex items-center space-x-1"
              >
                <Bike className="w-3.5 h-3.5 text-orange-400" />
                <span>Rider Portal</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {isMobileMenuOpen && (
          <div className="md:hidden bg-[#061A36] border-t border-slate-800 px-4 pt-3 pb-6 space-y-3">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Quick Navigation</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button 
                onClick={() => navigateToPortal('/store')} 
                className="p-3 bg-slate-900 rounded-xl text-left font-bold text-white flex items-center space-x-2"
              >
                <ShoppingBag className="w-4 h-4 text-[#FF7900]" />
                <span>Customer Store</span>
              </button>
              <button 
                onClick={() => navigateToPortal('/merchant')} 
                className="p-3 bg-slate-900 rounded-xl text-left font-bold text-blue-400 flex items-center space-x-2"
              >
                <Store className="w-4 h-4 text-blue-400" />
                <span>Merchant Hub</span>
              </button>
              <button 
                onClick={() => navigateToPortal('/rider')} 
                className="p-3 bg-slate-900 rounded-xl text-left font-bold text-orange-400 flex items-center space-x-2"
              >
                <Bike className="w-4 h-4 text-orange-400" />
                <span>Rider Fleet</span>
              </button>
              <button 
                onClick={() => setIsTrackModalOpen(true)} 
                className="p-3 bg-slate-900 rounded-xl text-left font-bold text-emerald-400 flex items-center space-x-2"
              >
                <Truck className="w-4 h-4 text-emerald-400" />
                <span>Track Order</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ── CINEMATIC HERO SECTION: High Quality Quetta Mountain + Commercial Lighting ── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#061A36] via-[#0B2450] to-[#0A192F] text-white pt-12 pb-24 lg:pt-20 lg:pb-36">
        
        {/* Subtle Ambient Radial Lighting */}
        <div className="absolute top-0 right-0 w-[700px] h-[700px] bg-gradient-to-bl from-[#FF7900]/15 via-blue-500/10 to-transparent rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-gradient-to-tr from-emerald-500/10 to-transparent rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            {/* Left Column: Bold Commercial Copy */}
            <div className="lg:col-span-7 text-left space-y-6">
              
              <div className="inline-flex items-center space-x-2 bg-gradient-to-r from-[#FF7900]/20 to-amber-500/10 border border-[#FF7900]/40 text-[#FF7900] px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider backdrop-blur-sm shadow-sm">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Baluchistan's Premier Unified Marketplace</span>
              </div>

              <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white leading-[1.05]">
                Welcome to <br />
                <span className="bg-gradient-to-r from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">Quetta</span>
                <span className="bg-gradient-to-r from-[#FF7900] via-amber-400 to-[#FF7900] bg-clip-text text-transparent">Bazaar</span>
              </h1>

              <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-blue-200 tracking-tight flex items-center space-x-2">
                <span>One Platform.</span>
                <span className="text-[#FF7900]">Three Opportunities.</span>
              </div>

              <p className="text-base sm:text-lg text-slate-300 max-w-xl font-normal leading-relaxed">
                Shop, Sell or Deliver — Everything Starts Here. Empowering local vendors, agile delivery riders, and discerning Quetta families.
              </p>

              {/* Three Main Action CTAs */}
              <div className="pt-2 flex flex-wrap items-center gap-3.5">
                <button
                  onClick={() => navigateToPortal('/store')}
                  className="bg-[#FF7900] hover:bg-[#e66c00] text-white font-extrabold px-7 py-4 rounded-2xl shadow-xl shadow-[#FF7900]/30 hover:shadow-[#FF7900]/50 transition-all hover:-translate-y-0.5 active:translate-y-0 flex items-center space-x-2.5 text-sm sm:text-base group"
                >
                  <ShoppingBag className="w-5 h-5 text-white" />
                  <span>Start Shopping</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>

                <button
                  onClick={() => navigateToPortal('/merchant')}
                  className="bg-blue-600/90 hover:bg-blue-500 text-white font-bold px-6 py-4 rounded-2xl border border-blue-400/30 shadow-lg shadow-blue-600/20 hover:shadow-blue-600/40 transition-all hover:-translate-y-0.5 active:translate-y-0 flex items-center space-x-2 text-sm sm:text-base"
                >
                  <Store className="w-5 h-5 text-blue-200" />
                  <span>Become a Seller</span>
                </button>

                <button
                  onClick={() => navigateToPortal('/rider')}
                  className="bg-slate-800/80 hover:bg-slate-700/80 text-orange-300 font-bold px-6 py-4 rounded-2xl border border-orange-500/30 hover:border-orange-500/60 shadow-lg transition-all hover:-translate-y-0.5 active:translate-y-0 flex items-center space-x-2 text-sm sm:text-base"
                >
                  <Bike className="w-5 h-5 text-[#FF7900]" />
                  <span>Ride With Us</span>
                </button>
              </div>

              {/* Verified Trust Stats Badge */}
              <div className="pt-6 grid grid-cols-3 gap-4 border-t border-slate-800/80 max-w-lg">
                <div>
                  <div className="text-2xl font-black text-white">{shops.length > 0 ? `${shops.length}+` : '20+'}</div>
                  <div className="text-xs text-slate-400 font-medium">Verified Quetta Shops</div>
                </div>
                <div>
                  <div className="text-2xl font-black text-[#FF7900]">{products.length > 0 ? `${products.length}+` : '50+'}</div>
                  <div className="text-xs text-slate-400 font-medium">Authentic Products</div>
                </div>
                <div>
                  <div className="text-2xl font-black text-emerald-400">100%</div>
                  <div className="text-xs text-slate-400 font-medium">Cash on Delivery</div>
                </div>
              </div>

            </div>

            {/* Right Column: Hero Visual Showcase Card (Realistic Marketplace Imagery) */}
            <div className="lg:col-span-5 relative">
              <div className="relative mx-auto max-w-md lg:max-w-none">
                
                {/* Background decorative glass container */}
                <div className="relative bg-gradient-to-b from-slate-800/70 to-slate-900/90 rounded-3xl p-4 sm:p-5 border border-slate-700/60 shadow-2xl backdrop-blur-md">
                  
                  {/* Quetta Mountain City Banner Image */}
                  <div className="relative rounded-2xl overflow-hidden aspect-[4/3] shadow-lg group">
                    <img 
                      src="https://images.unsplash.com/photo-1548972175-49b2ca98ba07?auto=format&fit=crop&w=1000&q=80" 
                      alt="Quetta Traditional Cuisine & Bazaar" 
                      className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#061A36] via-transparent to-black/30"></div>
                    
                    {/* Live delivery badge overlay */}
                    <div className="absolute top-3 left-3 bg-[#0B2450]/90 backdrop-blur-md border border-slate-700 px-3 py-1.5 rounded-full flex items-center space-x-2 text-xs font-bold text-white shadow-lg">
                      <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></div>
                      <span>Express City Delivery (30-45m)</span>
                    </div>

                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <div className="text-xs font-bold text-[#FF7900] uppercase tracking-wider">Featured Quetta Flavor</div>
                      <div className="text-lg font-black leading-snug">Authentic Rosh Platters & Premium Basmati</div>
                      <div className="text-xs text-slate-300 mt-0.5">Dispatched directly from Jinnah Road & Cantt Kitchens</div>
                    </div>
                  </div>

                  {/* Floating Rider & Smartphone Showcase Badges */}
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    
                    {/* Rider Dispatch Card */}
                    <div className="bg-[#0B2450]/80 border border-slate-700/80 rounded-2xl p-3 flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-xl bg-[#FF7900]/20 text-[#FF7900] flex items-center justify-center flex-shrink-0">
                        <Bike className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400 font-medium">Fleet Network</div>
                        <div className="text-xs font-bold text-white">Zone Riders Ready</div>
                      </div>
                    </div>

                    {/* Verified Shop Card */}
                    <div className="bg-[#0B2450]/80 border border-slate-700/80 rounded-2xl p-3 flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
                        <BadgeCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400 font-medium">Admin Verified</div>
                        <div className="text-xs font-bold text-white">100% Local Shops</div>
                      </div>
                    </div>

                  </div>

                </div>

              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── THREE MAIN EXPERIENCE CARDS: Buyer / Merchant / Rider ───────────────────── */}
      <section className="relative z-20 -mt-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          
          {/* 1. BUYER (Green Accent) */}
          <div className="bg-white rounded-3xl p-7 sm:p-8 shadow-xl shadow-slate-200/80 border-t-4 border-emerald-500 flex flex-col justify-between hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 group">
            <div>
              <div className="flex items-center justify-between mb-5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
                  <ShoppingBag className="w-7 h-7" />
                </div>
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">
                  For Buyers
                </span>
              </div>

              <h3 className="text-2xl font-black text-slate-900 tracking-tight">BUYER</h3>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                Discover local shops. Browse products. Place orders. Track deliveries in real-time.
              </p>

              <div className="mt-5 space-y-2.5 text-xs text-slate-700 font-medium">
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>Discover local shops and verified merchants</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>Browse authentic products & multi-vendor cart</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>Place orders with Cash on Delivery checkout</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>Track live delivery stages from merchant to door</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => navigateToPortal('/store')}
              className="mt-7 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3.5 px-4 rounded-xl shadow-lg shadow-emerald-600/25 flex items-center justify-center space-x-2 transition-all group-hover:shadow-emerald-600/40"
            >
              <span>Shop Now</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          {/* 2. MERCHANT (Blue Accent) */}
          <div className="bg-white rounded-3xl p-7 sm:p-8 shadow-xl shadow-slate-200/80 border-t-4 border-blue-600 flex flex-col justify-between hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 group">
            <div>
              <div className="flex items-center justify-between mb-5">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
                  <Store className="w-7 h-7" />
                </div>
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full">
                  For Business
                </span>
              </div>

              <h3 className="text-2xl font-black text-slate-900 tracking-tight">MERCHANT</h3>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                Register a business. Manage products. Receive customer orders. Manage shop operations.
              </p>

              <div className="mt-5 space-y-2.5 text-xs text-slate-700 font-medium">
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span>Register a business with your central account</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span>Manage products, variations & stock inventory</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span>Receive customer orders & live status updates</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span>Manage shop operations & commission payouts</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => navigateToPortal('/merchant')}
              className="mt-7 w-full bg-blue-600 hover:bg-blue-700 text-white font-extrabold py-3.5 px-4 rounded-xl shadow-lg shadow-blue-600/25 flex items-center justify-center space-x-2 transition-all group-hover:shadow-blue-600/40"
            >
              <span>Become a Merchant</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          {/* 3. RIDER (Orange Accent) */}
          <div className="bg-white rounded-3xl p-7 sm:p-8 shadow-xl shadow-slate-200/80 border-t-4 border-[#FF7900] flex flex-col justify-between hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 group">
            <div>
              <div className="flex items-center justify-between mb-5">
                <div className="w-14 h-14 rounded-2xl bg-orange-50 text-[#FF7900] flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
                  <Bike className="w-7 h-7" />
                </div>
                <span className="text-[11px] font-black uppercase tracking-wider text-[#FF7900] bg-orange-50 px-3 py-1 rounded-full">
                  For Delivery
                </span>
              </div>

              <h3 className="text-2xl font-black text-slate-900 tracking-tight">RIDER</h3>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                Apply to join the delivery team. Receive delivery assignments after approval. Manage deliveries. Track earnings.
              </p>

              <div className="mt-5 space-y-2.5 text-xs text-slate-700 font-medium">
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#FF7900] flex-shrink-0" />
                  <span>Apply to join the delivery team effortlessly</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#FF7900] flex-shrink-0" />
                  <span>Receive delivery assignments after approval</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#FF7900] flex-shrink-0" />
                  <span>Manage package pickups and delivery handoffs</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#FF7900] flex-shrink-0" />
                  <span>Track earnings and completed runs in real-time</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => navigateToPortal('/rider')}
              className="mt-7 w-full bg-[#FF7900] hover:bg-[#e66c00] text-white font-extrabold py-3.5 px-4 rounded-xl shadow-lg shadow-[#FF7900]/25 flex items-center justify-center space-x-2 transition-all group-hover:shadow-[#FF7900]/40"
            >
              <span>Become a Rider</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

        </div>
      </section>

      {/* ── TRUST & SERVICE FEATURES BAR (Enterprise Quality) ─────────────────────── */}
      <section className="py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          
          <div className="flex items-start space-x-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0 shadow-sm">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">Secure & Trusted</h4>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Every merchant is verified and approved by Quetta Operations before listing.
              </p>
            </div>
          </div>

          <div className="flex items-start space-x-4">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#FF7900] flex items-center justify-center flex-shrink-0 shadow-sm">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">Fast Local Delivery</h4>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Dedicated zone-based fleet ensuring speedy 30–45 minute order fulfillment.
              </p>
            </div>
          </div>

          <div className="flex items-start space-x-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0 shadow-sm">
              <Headphones className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">24/7 Local Support</h4>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Dedicated local resolution center for order inquiries and payment assistance.
              </p>
            </div>
          </div>

          <div className="flex items-start space-x-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center flex-shrink-0 shadow-sm">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">Support Local Businesses</h4>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Empowering Quetta independent shops and retaining commercial wealth locally.
              </p>
            </div>
          </div>

        </div>
      </section>

      {/* ── PRODUCT CATEGORIES GRID (Exact Specified Categories) ─────────────────── */}
      <section className="py-12 bg-white border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
            <div>
              <div className="flex items-center space-x-2 text-xs font-bold text-[#FF7900] uppercase tracking-wider mb-1">
                <Compass className="w-4 h-4" />
                <span>Explore The Marketplace</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Product Categories</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">Shop authentic Baluchistan goods across our verified departments</p>
            </div>

            <button
              onClick={() => navigateToPortal('/store')}
              className="text-xs sm:text-sm font-bold text-[#FF7900] hover:text-[#e66c00] flex items-center space-x-1 group"
            >
              <span>View All Categories</span>
              <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {categories.slice(0, 12).map((c) => {
              const bgImg = CATEGORY_IMAGES[c.slug] || DEFAULT_CATEGORY_IMAGE;
              return (
                <div
                  key={c.id}
                  onClick={() => handleCategoryClick(c.slug)}
                  className="group relative bg-[#F5F7FB] hover:bg-white rounded-2xl p-4 border border-slate-200/80 hover:border-[#FF7900] shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer flex flex-col items-center text-center overflow-hidden"
                >
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden mb-3 relative shadow-inner bg-slate-200">
                    <img 
                      src={bgImg} 
                      alt={c.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-slate-900/10 group-hover:bg-transparent transition-colors"></div>
                  </div>

                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#FF7900] transition-colors line-clamp-1">
                    {c.name}
                  </h4>
                  <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                    {c.description || 'Verified products'}
                  </p>
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {/* ── FEATURED QUETTA SHOPS (Real Merchants from DB) ─────────────────────────── */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <div className="flex items-center space-x-2 text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
              <Store className="w-4 h-4" />
              <span>Verified Local Merchants</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Featured Quetta Shops</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">Authentic kitchens, grocers, and commercial suppliers across Quetta</p>
          </div>

          <button
            onClick={() => navigateToPortal('/store')}
            className="text-xs sm:text-sm font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1 group"
          >
            <span>Explore All {shops.length} Shops</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        {featuredShops.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
            <Store className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-500">Shops are loading from the database...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredShops.map((s) => (
              <div
                key={s.id}
                onClick={() => handleShopClick(s.id)}
                className="bg-white rounded-3xl border border-slate-200/80 hover:border-[#FF7900] shadow-sm hover:shadow-2xl transition-all duration-300 overflow-hidden cursor-pointer group flex flex-col justify-between"
              >
                <div>
                  {/* Shop Banner Image */}
                  <div className="relative h-44 overflow-hidden bg-slate-100">
                    <img
                      src={s.bannerUrl || DEFAULT_SHOP_BANNER}
                      alt={s.shopName}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent"></div>
                    
                    {/* Zone Badge */}
                    <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-bold text-slate-800 flex items-center space-x-1 shadow-sm">
                      <MapPin className="w-3 h-3 text-[#FF7900]" />
                      <span>{s.zone}</span>
                    </div>

                    {/* Verified Status */}
                    <div className="absolute top-3 right-3 bg-emerald-500 text-white px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center space-x-1 shadow-md">
                      <BadgeCheck className="w-3 h-3" />
                      <span>Verified</span>
                    </div>

                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <div className="text-[11px] text-orange-300 font-bold uppercase tracking-wider">{s.category}</div>
                      <h3 className="text-lg font-black truncate">{s.shopName}</h3>
                    </div>
                  </div>

                  {/* Shop Body Info */}
                  <div className="p-5 space-y-3">
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {s.tagline || s.description || `Authorized merchant serving ${s.zone} and greater Quetta.`}
                    </p>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                      <div className="flex items-center space-x-1 text-slate-800 font-bold bg-amber-50 border border-amber-200/60 px-2 py-0.5 rounded-lg">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span>{Number(s.rating || 4.8).toFixed(1)}</span>
                        {s.reviewCount ? (
                          <span className="text-[10px] text-slate-400 font-normal">({s.reviewCount})</span>
                        ) : null}
                      </div>

                      <div className="flex items-center space-x-1 text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{s.prepTimeMins || 20}m prep</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* View Shop CTA Bar */}
                <div className="px-5 pb-5">
                  <div className="w-full bg-[#F5F7FB] group-hover:bg-[#FF7900] group-hover:text-white text-slate-700 font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center space-x-1.5 transition-colors">
                    <span>View Storefront</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── ENTERPRISE PROMOTIONAL BANNER (Amazon / Daraz Grade) ───────────────────── */}
      <section className="py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#061A36] via-[#0B2450] to-[#0A192F] text-white p-8 sm:p-12 shadow-2xl border border-slate-800">
          
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-[#FF7900]/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
            <div className="lg:col-span-8 space-y-4">
              <div className="inline-flex items-center space-x-2 bg-[#FF7900]/20 border border-[#FF7900]/40 text-[#FF7900] px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                <Flame className="w-3.5 h-3.5" />
                <span>Special City Promotion</span>
              </div>

              <h3 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white leading-tight">
                Fresh Groceries & Authentic Rosh <br />
                <span className="text-[#FF7900]">Delivered Directly to Your Door</span>
              </h3>

              <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                Experience authentic Quetta shopping. Support independent merchants while enjoying fast dispatch, live SMS & rider updates, and zero risk Cash on Delivery.
              </p>

              <div className="pt-2 flex flex-wrap gap-4">
                <button
                  onClick={() => navigateToPortal('/store')}
                  className="bg-[#FF7900] hover:bg-[#e66c00] text-white font-extrabold px-7 py-3.5 rounded-xl shadow-lg shadow-[#FF7900]/30 transition-all flex items-center space-x-2 text-sm"
                >
                  <span>Shop Verified Deals</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => navigateToPortal('/merchant')}
                  className="bg-slate-800/80 hover:bg-slate-700 text-white font-bold px-6 py-3.5 rounded-xl border border-slate-700 transition-all text-sm"
                >
                  <span>Register a Shop</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-4 hidden lg:block">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl border border-slate-700/80 aspect-square">
                <img
                  src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80"
                  alt="Quetta Supermarket & Fresh Pantry"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#061A36]/80 via-transparent to-transparent"></div>
                <div className="absolute bottom-4 left-4 right-4 text-center bg-[#0B2450]/90 backdrop-blur-md p-3 rounded-xl border border-slate-700">
                  <div className="text-xs font-black text-[#FF7900]">100% Quality Guaranteed</div>
                  <div className="text-[11px] text-slate-300">Verified Quetta Merchant Network</div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* ── MULTI-TAB PRODUCT CATALOG: Trending, Best-Selling, Special Offers, New Arrivals ── */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header & Tabs */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
          <div>
            <div className="flex items-center space-x-2 text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
              <TrendingUp className="w-4 h-4" />
              <span>Real Marketplace Inventory</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Catalog Highlights</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">Live products from verified Quetta merchants with Cash on Delivery</p>
          </div>

          {/* Interactive Catalog Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white border border-slate-200/80 rounded-2xl shadow-sm text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveCatalogTab('TRENDING')}
              className={`px-3 sm:px-4 py-2 rounded-xl transition-all ${activeCatalogTab === 'TRENDING' ? 'bg-[#FF7900] text-white shadow-md shadow-[#FF7900]/25' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'}`}
            >
              Trending Products
            </button>
            <button
              type="button"
              onClick={() => setActiveCatalogTab('BEST_SELLING')}
              className={`px-3 sm:px-4 py-2 rounded-xl transition-all ${activeCatalogTab === 'BEST_SELLING' ? 'bg-[#FF7900] text-white shadow-md shadow-[#FF7900]/25' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'}`}
            >
              Best-Selling
            </button>
            <button
              type="button"
              onClick={() => setActiveCatalogTab('SPECIAL_OFFERS')}
              className={`px-3 sm:px-4 py-2 rounded-xl transition-all ${activeCatalogTab === 'SPECIAL_OFFERS' ? 'bg-[#FF7900] text-white shadow-md shadow-[#FF7900]/25' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'}`}
            >
              Special Offers
            </button>
            <button
              type="button"
              onClick={() => setActiveCatalogTab('NEW_ARRIVALS')}
              className={`px-3 sm:px-4 py-2 rounded-xl transition-all ${activeCatalogTab === 'NEW_ARRIVALS' ? 'bg-[#FF7900] text-white shadow-md shadow-[#FF7900]/25' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'}`}
            >
              New Arrivals
            </button>
          </div>
        </div>

        {activeCatalogItems.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
            <Package className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-500">Products are loading from the database catalog...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {activeCatalogItems.map((p) => {
              const imgUrl = p.images?.[0]?.url || DEFAULT_PRODUCT_IMAGE;
              const hasDiscount = p.discountPct && p.discountPct > 0;
              return (
                <div
                  key={p.id}
                  onClick={() => handleProductClick(p.id)}
                  className="bg-white rounded-3xl border border-slate-200/80 hover:border-[#FF7900] shadow-sm hover:shadow-2xl transition-all duration-300 overflow-hidden cursor-pointer group flex flex-col justify-between"
                >
                  <div>
                    {/* Product Photo */}
                    <div className="relative aspect-square overflow-hidden bg-slate-50">
                      <img
                        src={imgUrl}
                        alt={p.name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      
                      {/* Discount Tag */}
                      {hasDiscount && (
                        <div className="absolute top-3 left-3 bg-red-600 text-white text-[10px] font-black px-2 py-0.5 rounded-md shadow-md uppercase tracking-wider">
                          {p.discountPct}% OFF
                        </div>
                      )}

                      {/* Stock Status Badge */}
                      <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-md text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-md shadow-sm">
                        {p.inStock ? 'In Stock' : 'Out of Stock'}
                      </div>
                    </div>

                    {/* Product Details */}
                    <div className="p-4 sm:p-5 space-y-2">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider truncate">
                        {p.shop?.shopName || 'Quetta Merchant'}
                      </div>

                      <h4 className="text-sm font-extrabold text-slate-900 group-hover:text-[#FF7900] transition-colors line-clamp-2 leading-snug">
                        {p.name}
                      </h4>

                      <div className="flex items-baseline space-x-2 pt-1">
                        <span className="text-base sm:text-lg font-black text-slate-900">
                          PKR {Number(p.pricePkr).toLocaleString()}
                        </span>
                        {p.originalPricePkr && Number(p.originalPricePkr) > Number(p.pricePkr) && (
                          <span className="text-xs text-slate-400 line-through">
                            PKR {Number(p.originalPricePkr).toLocaleString()}
                          </span>
                        )}
                      </div>

                      {p.unitLabel && (
                        <div className="text-[11px] text-slate-500 font-medium">
                          Unit: {p.unitLabel}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Add / View CTA */}
                  <div className="p-4 sm:p-5 pt-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigateToPortal(`/store?product=${p.id}`);
                      }}
                      className="w-full bg-[#F5F7FB] group-hover:bg-[#FF7900] group-hover:text-white text-slate-800 font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center space-x-1.5 transition-colors"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>View & Add to Cart</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── HOW QUETTABAZAAR WORKS (Enterprise 3-Step Flow) ───────────────────────── */}
      <section className="py-20 bg-[#061A36] text-white border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-xs font-bold text-[#FF7900] uppercase tracking-wider">Transparent & Direct</span>
            <h2 className="text-3xl sm:text-4xl font-black text-white mt-1">How QuettaBazaar Works</h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-2">Connecting buyers, local merchants, and verified riders in one unified loop.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            
            {/* Step 1 */}
            <div className="bg-[#0B2450]/80 border border-slate-700/80 rounded-3xl p-8 text-center relative group hover:border-[#FF7900] transition-colors">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 font-black text-xl flex items-center justify-center mx-auto mb-5 border border-emerald-500/30 shadow-inner">
                1
              </div>
              <h3 className="text-xl font-black text-white">Place Your Order</h3>
              <p className="text-xs text-slate-300 mt-3 leading-relaxed">
                Browse verified Quetta shops, pick genuine products or hot platters, and check out seamlessly using Cash on Delivery.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-[#0B2450]/80 border border-slate-700/80 rounded-3xl p-8 text-center relative group hover:border-blue-500 transition-colors">
              <div className="w-14 h-14 rounded-2xl bg-blue-500/20 text-blue-400 font-black text-xl flex items-center justify-center mx-auto mb-5 border border-blue-500/30 shadow-inner">
                2
              </div>
              <h3 className="text-xl font-black text-white">Merchant Preparation</h3>
              <p className="text-xs text-slate-300 mt-3 leading-relaxed">
                The merchant confirms and freshly packs your order while the automated dispatch system notifies nearby verified fleet riders.
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-[#0B2450]/80 border border-slate-700/80 rounded-3xl p-8 text-center relative group hover:border-[#FF7900] transition-colors">
              <div className="w-14 h-14 rounded-2xl bg-[#FF7900]/20 text-[#FF7900] font-black text-xl flex items-center justify-center mx-auto mb-5 border border-[#FF7900]/30 shadow-inner">
                3
              </div>
              <h3 className="text-xl font-black text-white">Fast Local Delivery</h3>
              <p className="text-xs text-slate-300 mt-3 leading-relaxed">
                A verified rider picks up your package and delivers it swiftly. Track your order through 8 live progression stages.
              </p>
            </div>

          </div>

        </div>
      </section>

      {/* ── WHY CHOOSE QUETTABAZAAR (Enterprise Trust Cards) ──────────────────────── */}
      <section className="py-20 bg-[#F5F7FB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-xs font-bold text-[#FF7900] uppercase tracking-wider">Unmatched Reliability</span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mt-1">Why Choose QuettaBazaar</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-2">Tailored specifically for the commerce, geography, and people of Quetta.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            
            <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-shadow">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-5">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h4 className="text-base font-extrabold text-slate-900">Secure & Reliable</h4>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                All merchants undergo physical or verified administrative review before their catalog goes public.
              </p>
            </div>

            <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-shadow">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#FF7900] flex items-center justify-center mb-5">
                <Truck className="w-6 h-6" />
              </div>
              <h4 className="text-base font-extrabold text-slate-900">Fast Local Delivery</h4>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Optimized zone dispatches across Cantt, Jinnah Road, Satellite Town, and Brewery Road.
              </p>
            </div>

            <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-shadow">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-5">
                <Phone className="w-6 h-6" />
              </div>
              <h4 className="text-base font-extrabold text-slate-900">Local Support Desk</h4>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Direct phone and digital support located inside Quetta to answer queries and resolve order issues.
              </p>
            </div>

            <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-shadow">
              <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mb-5">
                <Users className="w-6 h-6" />
              </div>
              <h4 className="text-base font-extrabold text-slate-900">Community Focus</h4>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                100% of marketplace value empowers local shops, rider families, and the Baluchistan economy.
              </p>
            </div>

          </div>

        </div>
      </section>

      {/* ── ENTERPRISE FOOTER (Commercial Quality with Social Links & Verified Contacts) ── */}
      <footer className="bg-[#061A36] text-slate-400 border-t border-slate-800 pt-16 pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-slate-800">
            
            {/* Brand Column */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center space-x-3 cursor-pointer" onClick={() => navigateToPortal('/')}>
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#FF7900] to-amber-400 flex items-center justify-center shadow-lg shadow-[#FF7900]/25">
                  <ShoppingBag className="w-5 h-5 text-white" />
                </div>
                <span className="text-2xl font-black text-white">Quetta<span className="text-[#FF7900]">Bazaar</span></span>
              </div>
              
              <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                Baluchistan's Premier Unified Marketplace uniting Buyers, Merchants, and agile Delivery Fleet into one high-efficiency commercial ecosystem.
              </p>

              {/* Social Media Links */}
              <div className="pt-2 flex items-center space-x-3 text-xs">
                <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-[#FF7900] hover:text-white text-slate-300 font-bold transition-colors flex items-center space-x-1.5" title="Facebook">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Facebook</span>
                </a>
                <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-[#FF7900] hover:text-white text-slate-300 font-bold transition-colors flex items-center space-x-1.5" title="Instagram">
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Instagram</span>
                </a>
                <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-[#FF7900] hover:text-white text-slate-300 font-bold transition-colors flex items-center space-x-1.5" title="Twitter / X">
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Twitter</span>
                </a>
              </div>

              <div className="pt-2 text-xs text-slate-300 space-y-1">
                <div><span className="font-bold text-white">Headquarters:</span> Commercial District, Quetta, Balochistan, Pakistan</div>
                <div><span className="font-bold text-white">UAN Helpline:</span> (081) 282-BAZAAR / 0300-1234567</div>
                <div><span className="font-bold text-white">Official Support:</span> support@quetta-bazaar.pk</div>
              </div>
            </div>

            {/* Quick Links */}
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Quick Links</h4>
              <ul className="space-y-2.5 text-xs">
                <li><button onClick={() => navigateToPortal('/')} className="hover:text-white transition-colors">Home</button></li>
                <li><button onClick={() => navigateToPortal('/store')} className="hover:text-white transition-colors">Shops Catalog</button></li>
                <li><button onClick={() => setIsContactModalOpen(true)} className="hover:text-white transition-colors">Contact Us</button></li>
                <li><button onClick={() => setIsFaqModalOpen(true)} className="hover:text-white transition-colors">Frequently Asked Questions (FAQ)</button></li>
              </ul>
            </div>

            {/* Our Services */}
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Our Services</h4>
              <ul className="space-y-2.5 text-xs">
                <li><button onClick={() => setIsContactModalOpen(true)} className="hover:text-white transition-colors text-emerald-400">Customer Support</button></li>
                <li><button onClick={() => navigateToPortal('/merchant')} className="hover:text-white transition-colors text-blue-400">Merchant Services</button></li>
                <li><button onClick={() => navigateToPortal('/rider')} className="hover:text-white transition-colors text-[#FF7900]">Delivery Services</button></li>
                <li><button onClick={() => navigateToPortal('/rider')} className="hover:text-white transition-colors text-slate-300">Become a Rider</button></li>
              </ul>
            </div>

            {/* Covered Quetta Zones */}
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Headquarters & Zones</h4>
              <ul className="space-y-1.5 text-xs text-slate-400">
                <li>• Main Jinnah Road Commercial</li>
                <li>• Quetta Cantt Plaza</li>
                <li>• Satellite Town Market</li>
                <li>• Brewery Road Hub</li>
                <li>• Zarghoon Road Commercial</li>
                <li>• Liaquat & Suraj Ganj Bazaar</li>
              </ul>
            </div>

          </div>

          {/* Bottom Legal Copyright */}
          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
            <p>© 2026 QuettaBazaar. All rights reserved. Enterprise Multi-Vendor Platform.</p>
            <div className="flex space-x-4">
              <span onClick={() => navigateToPortal('/store')} className="hover:text-slate-400 cursor-pointer">Privacy Policy</span>
              <span>•</span>
              <span onClick={() => navigateToPortal('/store')} className="hover:text-slate-400 cursor-pointer">Terms of Service</span>
              <span>•</span>
              <span onClick={() => navigateToPortal('/store')} className="hover:text-slate-400 cursor-pointer">Security Center</span>
            </div>
          </div>

        </div>
      </footer>

      {/* ── CONTACT US MODAL ──────────────────────────────────────────────────────── */}
      {isContactModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative text-slate-900">
            <button
              onClick={() => setIsContactModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-3 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Phone className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900">Contact QuettaBazaar</h3>
                <p className="text-xs text-slate-500">Local Support Desk located in Quetta</p>
              </div>
            </div>

            <div className="space-y-4 text-xs leading-relaxed">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-2">
                <div className="flex items-start space-x-3">
                  <MapPin className="w-4 h-4 text-[#FF7900] flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900">Commercial Operations Hub:</span>
                    <p className="text-slate-600">Main Commercial Center, Jinnah Road, Quetta, Balochistan, Pakistan</p>
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  <Phone className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900">Helpline UAN:</span>
                    <p className="text-slate-600">(081) 282-BAZAAR / 0300-1234567 (Mon - Sat, 9am - 10pm)</p>
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  <Mail className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900">Email Desk:</span>
                    <p className="text-slate-600">support@quetta-bazaar.pk / operations@quetta-bazaar.pk</p>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl text-emerald-800 text-[11px] flex items-center space-x-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>Our representative will assist with customer orders, merchant onboarding, or fleet inquiries.</span>
              </div>
            </div>

            <button
              onClick={() => setIsContactModalOpen(false)}
              className="mt-6 w-full bg-[#0B2450] hover:bg-[#061A36] text-white font-bold py-3 px-4 rounded-xl text-xs transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ── TRACK ORDER MODAL ──────────────────────────────────────────────────────── */}
      {isTrackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative text-slate-900">
            <button
              onClick={() => setIsTrackModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-3 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#FF7900] flex items-center justify-center">
                <Truck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900">Track Your Order</h3>
                <p className="text-xs text-slate-500">Live 8-stage progression tracking</p>
              </div>
            </div>

            <form onSubmit={handleTrackOrderSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Order Number or Reference ID
                </label>
                <input
                  type="text"
                  value={trackingOrderNumber}
                  onChange={(e) => setTrackingOrderNumber(e.target.value)}
                  placeholder="e.g. QB-89412 or leave empty to see all orders"
                  className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl px-4 py-2.5 text-xs text-slate-900 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-[#FF7900] hover:bg-[#e66c00] text-white font-bold py-3 px-4 rounded-xl text-xs shadow-lg shadow-[#FF7900]/25 transition-all flex items-center justify-center space-x-2"
              >
                <span>Track Order Live</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── FAQ MODAL ──────────────────────────────────────────────────────────────── */}
      {isFaqModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative text-slate-900 max-h-[85vh] overflow-y-auto">
            <button
              onClick={() => setIsFaqModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <HelpCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900">Frequently Asked Questions</h3>
                <p className="text-xs text-slate-500">Everything you need to know about QuettaBazaar</p>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                <h4 className="font-bold text-slate-900">How does QuettaBazaar delivery work?</h4>
                <p className="text-slate-600 mt-1.5 leading-relaxed">
                  Orders placed on the platform are received by authorized local merchants who freshly prepare and package your items. Verified Quetta fleet riders are assigned based on zone proximity to deliver directly to your address within 30 to 45 minutes.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                <h4 className="font-bold text-slate-900">Can I pay Cash on Delivery?</h4>
                <p className="text-slate-600 mt-1.5 leading-relaxed">
                  Yes, 100% of consumer orders support Cash on Delivery (COD) across all Quetta commercial zones without requiring an advance credit card.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                <h4 className="font-bold text-slate-900">How do I become a merchant or seller?</h4>
                <p className="text-slate-600 mt-1.5 leading-relaxed">
                  Click on "Become a Merchant" in the navigation bar. You can apply using your central QuettaBazaar account. Once verified by our Quetta Operations team, you will receive full access to upload your inventory and receive orders.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                <h4 className="font-bold text-slate-900">Can I order from multiple shops in one cart?</h4>
                <p className="text-slate-600 mt-1.5 leading-relaxed">
                  Yes. QuettaBazaar features an advanced multi-vendor cart system that automatically splits your items into merchant fulfilment groups with clear individual subtotal breakdowns.
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsFaqModalOpen(false)}
              className="mt-6 w-full bg-[#0B2450] hover:bg-[#061A36] text-white font-bold py-3 px-4 rounded-xl text-xs transition-colors"
            >
              Close FAQ
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

export default UnifiedHomePage;
