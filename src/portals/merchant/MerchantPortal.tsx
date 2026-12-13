import React, { useState, useEffect } from 'react';
import { Store, User, Lock, Mail, Phone, MapPin, CheckCircle2, Clock, AlertTriangle, ShieldAlert, LogOut, ArrowRight, Package, DollarSign, TrendingUp, RefreshCw, Plus, Edit3, Trash2, Eye, EyeOff, BarChart2, X, Image as ImageIcon } from 'lucide-react';
import { apiClient } from '../../api/client';
import { MerchantApplicationStatusPanel, MerchantApplicationWizard } from './MerchantApplicationWorkflow';

const QUETTA_ZONES = [
  'Jinnah Road',
  'Quetta Cantt',
  'Satellite Town',
  'Brewery Road',
  'Zarghoon Road',
  'Liaquat Bazaar',
  'Alamdar Road',
  'Nawa Killi',
  'Samungli Road',
  'Airport Road',
  'Spini Road'
];

export function MerchantPortal() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('qb_merchant_token'));
  const [user, setUser] = useState<any>(() => {
    try {
      const saved = localStorage.getItem('qb_merchant_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');

  // Login Form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Operational Dashboard State
  const [applicationData, setApplicationData] = useState<any>(null);
  const [shopData, setShopData] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [fulfilments, setFulfilments] = useState<any[]>([]);
  const [commissions, setCommissions] = useState<any[]>([]);
  const [reviewData, setReviewData] = useState<any>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterStock, setFilterStock] = useState('ALL');

  // Active Sub-tab in Approved Dashboard: 'ORDERS' or 'PRODUCTS'
  const [activeTab, setActiveTab] = useState<'ORDERS' | 'PRODUCTS' | 'REVIEWS'>('ORDERS');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');

  // Product Modal State
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodPricePkr, setProdPricePkr] = useState('');
  const [prodOriginalPricePkr, setProdOriginalPricePkr] = useState('');
  const [prodStockQty, setProdStockQty] = useState('15');
  const [prodLowStockThreshold, setProdLowStockThreshold] = useState('5');
  const [prodSku, setProdSku] = useState('');
  const [prodUnitLabel, setProdUnitLabel] = useState('1 Unit');
  const [prodPrepTimeMins, setProdPrepTimeMins] = useState('20');
  const [prodVariations, setProdVariations] = useState('');
  const [prodImageUrls, setProdImageUrls] = useState<string[]>([
    'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80'
  ]);

  // Inventory Adjustment & Stock History Modal
  const [stockModalProduct, setStockModalProduct] = useState<any>(null);
  const [stockAction, setStockAction] = useState<'ADD' | 'REDUCE' | 'SET'>('ADD');
  const [stockAdjustQty, setStockAdjustQty] = useState('5');
  const [stockThresholdInput, setStockThresholdInput] = useState('5');
  const [stockAdjustNotes, setStockAdjustNotes] = useState('');
  const [stockHistory, setStockHistory] = useState<any[]>([]);
  const [stockSaving, setStockSaving] = useState(false);

  // Product Performance Modal
  const [perfData, setPerfData] = useState<any>(null);

  // Product Delete Confirmation Modal
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState<{ id: string; name: string } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Stage 1 Pickup OTP + CNIC Verification state (per fulfilmentId)
  const [pickupOtpInputs, setPickupOtpInputs] = useState<Record<string, string>>({});
  const [cnicChecks, setCnicChecks] = useState<Record<string, boolean>>({});
  const [pickupVerifyingId, setPickupVerifyingId] = useState<string | null>(null);
  const [pickupErrors, setPickupErrors] = useState<Record<string, string>>({});

  // Fetch shop data if approved
  const fetchMerchantData = async () => {
    if (!token) return;
    setDashboardLoading(true);
    try {
      const meRes = await apiClient.get('/auth/me', token);
      if (!meRes.success || !meRes.data) {
        throw new Error(meRes.message || 'Merchant account data is unavailable.');
      }

      const u = meRes.data;
      const hasMerchantRole = u.roles?.includes('MERCHANT') || u.role === 'MERCHANT';
      if (!hasMerchantRole) {
        localStorage.removeItem('qb_merchant_token');
        localStorage.removeItem('qb_merchant_user');
        setToken(null);
        setUser(null);
        setError('Access Denied: Your account does not have merchant privileges. Please log in with a registered merchant account.');
        return;
      }

      setUser(u);
      localStorage.setItem('qb_merchant_user', JSON.stringify(u));

      if (u.merchantAccount?.status === 'APPROVED' && u.merchantAccount?.verified === true) {
        setApplicationData(null);
        const results = await Promise.allSettled([
          apiClient.get('/merchant-portal/my-shop', token),
          apiClient.get('/merchant-portal/products', token),
          apiClient.get('/merchant-portal/my-fulfilments', token),
          apiClient.get('/merchant-portal/my-commissions', token),
          apiClient.get('/categories'),
          apiClient.get('/merchant-portal/my-reviews', token)
        ]);
        const endpointNames = ['shop details', 'products', 'orders', 'commissions', 'categories', 'reviews'];
        const failedEndpoints = results.flatMap((result, index) =>
          result.status === 'rejected' || !result.value.success ? [endpointNames[index]] : []
        );
        const [shopRes, prodRes, fulfilRes, commRes, catRes, reviewRes] = results.map((result) =>
          result.status === 'fulfilled' ? result.value : undefined
        );

        if (shopRes?.success) setShopData(shopRes.data);
        if (prodRes?.success) setProducts(prodRes.data);
        if (fulfilRes?.success) setFulfilments(fulfilRes.data);
        if (commRes?.success) setCommissions(commRes.data);
        if (catRes?.success) {
          setCategories(catRes.data);
          if (!prodCategoryId && catRes.data?.length > 0) {
            setProdCategoryId(catRes.data[0].id);
          }
        }
        if (reviewRes?.success) setReviewData(reviewRes.data);
        if (failedEndpoints.length > 0) {
          setError(`Unable to load merchant ${failedEndpoints.join(', ')}. Please retry.`);
        }
      } else if (u.merchantAccount) {
        const applicationRes = await apiClient.get('/merchants/application', token);
        if (!applicationRes.success) {
          throw new Error(applicationRes.message || 'Merchant application status is unavailable.');
        }
        setApplicationData(applicationRes.data?.application || null);
      }
    } catch (err: any) {
      if (err.status === 401 || err.code === 'INVALID_TOKEN' || err.code === 'SESSION_INVALIDATED' || err.code === 'UNAUTHORIZED') {
        localStorage.removeItem('qb_merchant_token');
        localStorage.removeItem('qb_merchant_user');
        setToken(null);
        setUser(null);
        setError('Your merchant session has expired. Please sign in again.');
      } else {
        setError(err.message || 'Failed to load merchant data.');
      }
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchMerchantData();
      // Reliable polling every 5 seconds for live sync
      const timer = setInterval(() => {
        fetchMerchantData();
      }, 5000);
      return () => clearInterval(timer);
    }
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await apiClient.post('/auth/login', {
        identifier: identifier.trim(),
        password: password.trim()
      });

      if (res.success && res.data) {
        const u = res.data.user;
        const t = res.data.accessToken;

        if (!u.roles?.includes('MERCHANT') && u.role !== 'MERCHANT') {
          throw new Error('This account does not have merchant privileges. Please register as a merchant.');
        }

        localStorage.setItem('qb_merchant_token', t);
        localStorage.setItem('qb_merchant_user', JSON.stringify(u));
        setToken(t);
        setUser(u);
      }
    } catch (err: any) {
      setError(err.message || 'Merchant login failed.');
    } finally {
      setLoading(false);
    }
  };

  // Status progression action
  const handleUpdateStatus = async (fulfilmentId: string, status: string) => {
    if (!token) return;
    try {
      let rejectionReason: string | undefined = undefined;
      if (status === 'CANCELLED') {
        const reason = prompt('Please enter reason for rejecting this order:', 'Out of ingredients / Kitchen at capacity');
        if (reason === null) return;
        rejectionReason = reason;
      }

      await apiClient.put(
        `/merchant-portal/fulfilments/${fulfilmentId}/status`,
        { status, rejectionReason },
        token
      );
      setActionSuccess(`Order status updated to ${status}${status === 'READY_FOR_PICKUP' ? ' • Auto-dispatched offer to nearby online riders!' : ''}`);
      fetchMerchantData();
      setTimeout(() => setActionSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to update order status.');
    }
  };

  // Stage 1: Merchant verifies Rider CNIC & 6-digit Pickup OTP
  const handleVerifyPickupOtp = async (fulfilmentId: string) => {
    if (!token) return;
    const otp = (pickupOtpInputs[fulfilmentId] || '').trim();
    const cnicChecked = Boolean(cnicChecks[fulfilmentId]);

    setPickupErrors((prev) => ({ ...prev, [fulfilmentId]: '' }));

    if (!cnicChecked) {
      setPickupErrors((prev) => ({
        ...prev,
        [fulfilmentId]: 'Please check the rider\'s CNIC and tick the confirmation checkbox first.'
      }));
      return;
    }

    if (!/^\d{6}$/.test(otp)) {
      setPickupErrors((prev) => ({
        ...prev,
        [fulfilmentId]: 'Please enter the 6-digit Pickup OTP shown by the rider.'
      }));
      return;
    }

    setPickupVerifyingId(fulfilmentId);
    try {
      const res = await apiClient.post(
        `/otp/pickup/${fulfilmentId}/verify`,
        { otp, cnicChecked: true },
        token
      );
      setActionSuccess(res.message || 'Pickup Confirmed! Parcel can now be handed to the rider.');
      setPickupOtpInputs((prev) => ({ ...prev, [fulfilmentId]: '' }));
      fetchMerchantData();
      setTimeout(() => setActionSuccess(''), 6000);
    } catch (err: any) {
      setPickupErrors((prev) => ({
        ...prev,
        [fulfilmentId]: err.message || 'Pickup OTP verification failed.'
      }));
    } finally {
      setPickupVerifyingId(null);
    }
  };

  // Product Save (Add / Edit)
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError('');

    try {
      const validImages = prodImageUrls.map((u) => u.trim()).filter(Boolean);
      const payload: any = {
        name: prodName.trim(),
        categoryId: prodCategoryId || categories[0]?.id,
        description: prodDescription.trim(),
        pricePkr: Number(prodPricePkr),
        originalPricePkr: prodOriginalPricePkr ? Number(prodOriginalPricePkr) : null,
        stockQty: Number(prodStockQty),
        lowStockThreshold: Number(prodLowStockThreshold || 5),
        sku: prodSku.trim() || null,
        unitLabel: prodUnitLabel.trim() || '1 Unit',
        prepTimeMins: Number(prodPrepTimeMins) || 15,
        variations: prodVariations.trim() || null,
        images: validImages
      };

      if (editingProductId) {
        await apiClient.put(`/merchant-portal/products/${editingProductId}`, payload, token);
        setActionSuccess(`Product "${prodName}" updated successfully!`);
      } else {
        await apiClient.post('/merchant-portal/products', payload, token);
        setActionSuccess(`Product "${prodName}" added to catalog & synchronized with Customer Storefront!`);
      }

      setShowProductModal(false);
      resetProductForm();
      fetchMerchantData();
      setTimeout(() => setActionSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to save product.');
    } finally {
      setLoading(false);
    }
  };

  const openAddProductModal = () => {
    resetProductForm();
    setShowProductModal(true);
  };

  const openEditProductModal = (p: any) => {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdCategoryId(p.categoryId);
    setProdDescription(p.description || '');
    setProdPricePkr(String(p.pricePkr));
    setProdOriginalPricePkr(p.originalPricePkr ? String(p.originalPricePkr) : '');
    setProdStockQty(String(p.stockQty));
    setProdLowStockThreshold(String(p.lowStockThreshold ?? 5));
    setProdSku(p.sku || '');
    setProdUnitLabel(p.unitLabel || '1 Unit');
    setProdPrepTimeMins(String(p.prepTimeMins || 20));
    setProdVariations(p.variations || '');
    setProdImageUrls(p.images?.length > 0 ? p.images.map((img: any) => img.url) : ['']);
    setShowProductModal(true);
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProdName('');
    // Default to the first category (now sorted: Food & Dining first, Books & Stationery last)
    // Prefer the category that matches the merchant's own shop category if available
    const shopCategorySlug = shopData?.category?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || '';
    const matchedCat = categories.find((c: any) => c.slug === shopCategorySlug) || categories[0];
    setProdCategoryId(matchedCat?.id || '');
    setProdDescription('');
    setProdPricePkr('');
    setProdOriginalPricePkr('');
    setProdStockQty('15');
    setProdLowStockThreshold('5');
    setProdSku('');
    setProdUnitLabel('1 Unit');
    setProdPrepTimeMins('20');
    setProdVariations('');
    setProdImageUrls(['https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80']);
  };

  const handleDeleteProduct = (pId: string, pName: string) => {
    if (!token) return;
    setError('');
    setDeleteConfirmProduct({ id: pId, name: pName });
  };

  const confirmDeleteProduct = async () => {
    if (!token || !deleteConfirmProduct) return;
    const { id: pId, name: pName } = deleteConfirmProduct;
    setDeleteLoading(true);
    setError('');
    try {
      await apiClient.delete(`/merchant-portal/products/${pId}`, token);
      setProducts((prev) => prev.filter((item) => item.id !== pId));
      setDeleteConfirmProduct(null);
      setActionSuccess(`Product "${pName}" has been removed from your store.`);
      fetchMerchantData();
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to delete product.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleToggleActive = async (pId: string) => {
    if (!token) return;
    try {
      await apiClient.patch(`/merchant-portal/products/${pId}/toggle-active`, {}, token);
      fetchMerchantData();
    } catch (err: any) {
      setError(err.message || 'Failed to toggle product status.');
    }
  };

  const handleViewPerformance = async (pId: string) => {
    if (!token) return;
    try {
      const res = await apiClient.get(`/merchant-portal/products/${pId}/performance`, token);
      if (res.success) setPerfData(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch performance.');
    }
  };

  const handleLogout = async () => {
    let logoutError = '';
    try {
      if (token) await apiClient.post('/auth/logout', {}, token);
    } catch (err: any) {
      logoutError = err.message || 'Server sign-out failed; the local session was cleared.';
    }
    localStorage.removeItem('qb_merchant_token');
    localStorage.removeItem('qb_merchant_user');
    setToken(null);
    setUser(null);
    setShopData(null);
    setFulfilments([]);
    setProducts([]);
    setError(logoutError);
  };

  const merchantStatus = user?.merchantAccount?.status === 'APPROVED' && user?.merchantAccount?.verified !== true
    ? 'UNVERIFIED'
    : user?.merchantAccount?.status || 'PENDING';

  const handleOpenStockModal = async (p: any) => {
    setStockModalProduct(p);
    setStockAction('ADD');
    setStockAdjustQty('5');
    setStockThresholdInput(String(p.lowStockThreshold ?? 5));
    setStockAdjustNotes('');
    setStockHistory([]);
    if (!token) return;
    try {
      const res = await apiClient.get(`/merchant-portal/products/${p.id}/stock-history`, token);
      if (res.success && res.data) {
        setStockHistory(res.data.history || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load stock history.');
    }
  };

  const handleSaveStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !stockModalProduct) return;
    setStockSaving(true);
    setError('');
    try {
      const res = await apiClient.post(
        `/merchant-portal/products/${stockModalProduct.id}/stock`,
        {
          action: stockAction,
          quantity: Number(stockAdjustQty),
          lowStockThreshold: Number(stockThresholdInput),
          notes: stockAdjustNotes.trim() || undefined
        },
        token
      );
      if (res.success) {
        setActionSuccess(`Stock updated for "${stockModalProduct.name}".`);
        setStockModalProduct(res.data.product);
        const histRes = await apiClient.get(`/merchant-portal/products/${stockModalProduct.id}/stock-history`, token);
        if (histRes.success && histRes.data) setStockHistory(histRes.data.history || []);
        fetchMerchantData();
        setTimeout(() => setActionSuccess(''), 4000);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to update stock.');
    } finally {
      setStockSaving(false);
    }
  };

  // Filter products
  const filteredProducts = products.filter((p) => {
    const matchesSearch = !searchQuery || p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = filterCategory === 'ALL' || p.categoryId === filterCategory;
    const status = p.stockStatus || (p.stockQty <= 0 ? 'OUT_OF_STOCK' : p.stockQty <= (p.lowStockThreshold ?? 5) ? 'LOW_STOCK' : 'IN_STOCK');
    const matchesStock = filterStock === 'ALL' || status === filterStock;
    return matchesSearch && matchesCategory && matchesStock;
  });

  // Logged In Experience
  if (token && user) {
    return (
      <div className="min-h-screen bg-[#0B1530] text-white selection:bg-orange-500 selection:text-slate-950 pb-20">
        {/* Top Header */}
        <header className="bg-[#101E3F] border-b border-orange-500/20 px-6 py-3.5 flex flex-wrap items-center justify-between sticky top-0 z-30 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 text-slate-950 font-black flex items-center justify-center text-lg shadow-lg shadow-orange-500/20">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-base flex items-center gap-2">
                <span>{shopData?.shopName || user.merchantAccount?.shop?.shopName || 'QuettaBazaar Merchant Hub'}</span>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                  merchantStatus === 'APPROVED' ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' :
                  merchantStatus === 'PENDING' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                  'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}>
                  {merchantStatus}
                </span>
              </div>
              <div className="text-xs text-orange-400/80">
                Owner: {user.merchantAccount?.ownerName || user.email} • {shopData?.zone || 'Quetta'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {merchantStatus === 'APPROVED' && (
              <div className="bg-[#0B1530] p-1 rounded-xl border border-orange-900/80 flex items-center text-xs mr-2">
                <button
                  onClick={() => setActiveTab('ORDERS')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
                    activeTab === 'ORDERS'
                      ? 'bg-orange-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Orders ({fulfilments.length})</span>
                </button>
                <button
                  onClick={() => setActiveTab('PRODUCTS')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
                    activeTab === 'PRODUCTS'
                      ? 'bg-orange-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Product Catalog ({products.length})</span>
                </button>
                <button
                  onClick={() => setActiveTab('REVIEWS')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
                    activeTab === 'REVIEWS'
                      ? 'bg-orange-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="text-amber-400">★</span>
                  <span>Reviews ({reviewData?.reviewCount || shopData?.reviewCount || 0})</span>
                </button>
              </div>
            )}

            <button
              onClick={fetchMerchantData}
              disabled={dashboardLoading}
              className="p-2 rounded-xl bg-orange-950/80 border border-orange-800 text-orange-300 hover:text-white transition"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${dashboardLoading ? 'animate-spin' : ''}`} />
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="px-3 py-1.5 rounded-xl bg-orange-950/80 border border-orange-800 hover:border-orange-600 text-orange-300 hover:text-white font-bold text-xs transition inline-flex items-center gap-1"
            >
              <span>Storefront</span>
            </a>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-xs transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {actionSuccess && (
          <div className="bg-orange-500/20 border-b border-orange-500/30 text-orange-300 px-6 py-2.5 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-orange-400 flex-shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {error && (
          <div className="bg-rose-500/20 border-b border-rose-500/30 text-rose-300 px-6 py-2.5 text-xs font-bold flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')} className="hover:text-white">✕</button>
          </div>
        )}

        {/* PENDING / REJECTED Screens */}
        {merchantStatus !== 'APPROVED' && (
          <MerchantApplicationStatusPanel
            token={token}
            application={applicationData}
            onUpdated={fetchMerchantData}
          />
        )}

        {/* APPROVED Experience */}
        {merchantStatus === 'APPROVED' && (
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#101E3F] border border-orange-800/60 rounded-2xl p-5 shadow-lg">
                <div className="text-xs text-slate-400 font-bold uppercase">Fulfilment Orders</div>
                <div className="text-2xl font-black text-white mt-1">{fulfilments.length}</div>
                <div className="text-[11px] text-orange-400 mt-2 font-medium">Merchant isolation active</div>
              </div>

              <div className="bg-[#101E3F] border border-orange-800/60 rounded-2xl p-5 shadow-lg">
                <div className="text-xs text-slate-400 font-bold uppercase">In Kitchen / Preparing</div>
                <div className="text-2xl font-black text-amber-400 mt-1">
                  {fulfilments.filter((f) => f.status === 'PREPARING' || f.status === 'CONFIRMED').length}
                </div>
                <div className="text-[11px] text-amber-400/80 mt-2 font-medium">Active preparation</div>
              </div>

              <div className="bg-[#101E3F] border border-orange-800/60 rounded-2xl p-5 shadow-lg">
                <div className="text-xs text-slate-400 font-bold uppercase">Ready For Pickup</div>
                <div className="text-2xl font-black text-cyan-400 mt-1">
                  {fulfilments.filter((f) => f.status === 'READY_FOR_PICKUP').length}
                </div>
                <div className="text-[11px] text-cyan-400 mt-2 font-medium">Riders offered / assigned</div>
              </div>

              <div className="bg-[#101E3F] border border-orange-800/60 rounded-2xl p-5 shadow-lg">
                <div className="text-xs text-slate-400 font-bold uppercase">Active Products</div>
                <div className="text-2xl font-black text-white mt-1">
                  {products.filter((p) => p.inStock && p.isActive).length} / {products.length}
                </div>
                <div className="text-[11px] text-slate-400 mt-2 font-medium">Synchronized with website</div>
              </div>
            </div>

            {/* TAB 1: ORDER FULFILMENT MANAGEMENT */}
            {activeTab === 'ORDERS' && (() => {
              const orderTabs = [
                { key: 'ALL', label: 'All Orders', count: fulfilments.length },
                { key: 'PENDING', label: 'New Orders', count: fulfilments.filter((f) => f.status === 'PENDING').length },
                { key: 'CONFIRMED', label: 'Accepted', count: fulfilments.filter((f) => f.status === 'CONFIRMED').length },
                { key: 'PREPARING', label: 'Preparing', count: fulfilments.filter((f) => f.status === 'PREPARING').length },
                { key: 'READY_FOR_PICKUP', label: 'Ready for Pickup', count: fulfilments.filter((f) => f.status === 'READY_FOR_PICKUP').length },
                { key: 'DELIVERED', label: 'Completed', count: fulfilments.filter((f) => f.status === 'DELIVERED').length },
                { key: 'CANCELLED', label: 'Cancelled', count: fulfilments.filter((f) => f.status === 'CANCELLED').length },
              ];
              const visibleFulfilments = orderStatusFilter === 'ALL'
                ? fulfilments
                : fulfilments.filter((f) => f.status === orderStatusFilter);

              return (
              <div className="bg-[#101E3F] border border-orange-800/60 rounded-3xl p-6 shadow-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-900/60 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-white flex items-center gap-2">
                      <span>Live Order Fulfilment Pipeline</span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300">
                        Auto-Polling Live
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400">Accept, prepare, and dispatch orders to QuettaBazaar delivery fleet</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchMerchantData()}
                    className="px-3.5 py-2 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/30 text-orange-300 font-bold text-xs flex items-center gap-1.5 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh Orders</span>
                  </button>
                </div>

                {/* Order Status Filter Tabs */}
                <div className="flex flex-wrap gap-2">
                  {orderTabs.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setOrderStatusFilter(t.key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                        orderStatusFilter === t.key
                          ? 'bg-orange-500 text-slate-950 shadow'
                          : 'bg-[#0B1530] text-slate-300 border border-orange-900/80 hover:border-orange-600'
                      }`}
                    >
                      <span>{t.label}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                        orderStatusFilter === t.key ? 'bg-slate-950/20 text-slate-950' : 'bg-orange-950 text-orange-300'
                      }`}>
                        {t.count}
                      </span>
                    </button>
                  ))}
                </div>

                {visibleFulfilments.length === 0 ? (
                  <div className="py-14 text-center text-slate-400 text-sm">
                    {fulfilments.length === 0
                      ? 'No active fulfilment orders at this moment. New orders placed by customers appear here automatically.'
                      : `No orders in "${orderTabs.find((t) => t.key === orderStatusFilter)?.label}" status.`}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {visibleFulfilments.map((f) => (
                      <div key={f.id} className="p-5 rounded-2xl bg-[#0B1530] border border-orange-900/80 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-950 pb-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-mono font-bold text-orange-300 text-sm">#{f.fulfilmentNumber}</span>
                            <span className="text-xs text-slate-400">Order Ref: {f.order?.orderNumber}</span>
                            <span className="text-xs text-slate-400">
                              • {new Date(f.order?.createdAt || f.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                            </span>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                              {f.order?.paymentMethod || 'COD'}
                            </span>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase ${
                            f.status === 'DELIVERED' ? 'bg-orange-500/20 text-orange-400' :
                            f.status === 'READY_FOR_PICKUP' ? 'bg-cyan-500/20 text-cyan-400' :
                            f.status === 'PREPARING' ? 'bg-amber-500/20 text-amber-400' :
                            f.status === 'CONFIRMED' ? 'bg-blue-500/20 text-blue-400' :
                            f.status === 'CANCELLED' ? 'bg-rose-500/20 text-rose-400' :
                            'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}>
                            {f.status === 'PENDING' ? 'NEW ORDER' : f.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                          {/* Items */}
                          <div className="p-3.5 rounded-xl bg-[#101E3F] border border-orange-900/60 space-y-1.5">
                            <div className="text-slate-400 font-bold uppercase text-[10px]">Merchant Order Items:</div>
                            {f.orderItems?.map((item: any, idx: number) => (
                              <div key={idx} className="flex justify-between font-medium">
                                <span className="text-white">{item.quantity}x {item.product?.name || item.productName}</span>
                                <span className="font-mono text-orange-400">PKR {Number(item.lineSubtotalPkr).toLocaleString()}</span>
                              </div>
                            ))}
                            <div className="border-t border-orange-900/60 pt-1.5 flex justify-between font-bold text-amber-400">
                              <span>Merchant Subtotal:</span>
                              <span>PKR {Number(f.merchantSubtotalPkr).toLocaleString()}</span>
                            </div>
                          </div>

                          {/* Customer & Area */}
                          <div className="p-3.5 rounded-xl bg-[#101E3F] border border-orange-900/60 space-y-1.5">
                            <div className="text-slate-400 font-bold uppercase text-[10px]">Customer & Delivery Area:</div>
                            <div className="font-extrabold text-white text-sm">
                              {f.order?.customer?.fullName || 'Customer'} • {f.order?.deliveryZone}
                            </div>
                            {f.order?.customer?.user?.phone && (
                              <div className="text-orange-300 font-mono text-[11px]">Phone: {f.order.customer.user.phone}</div>
                            )}
                            <div className="text-slate-400">{f.order?.deliveryAddressText}</div>
                            {f.order?.orderNotes && (
                              <div className="text-amber-300/90 italic">Instructions: "{f.order.orderNotes}"</div>
                            )}
                          </div>

                          {/* Rider Assignment Status */}
                          <div className="p-3.5 rounded-xl bg-[#101E3F] border border-orange-900/60 space-y-1.5">
                            <div className="text-slate-400 font-bold uppercase text-[10px]">Rider Fleet Dispatch:</div>
                            {f.riderAssignment ? (
                              <div className="space-y-1">
                                <div className="font-bold text-cyan-300 text-sm flex items-center gap-1.5">
                                  <span>Courier: {f.riderAssignment.rider?.fullName}</span>
                                </div>
                                <div className="text-slate-400">{f.riderAssignment.rider?.vehicleType} ({f.riderAssignment.rider?.plateNumber})</div>
                                <div className="text-orange-400 font-semibold uppercase text-[11px]">Run Status: {f.riderAssignment.status}</div>
                              </div>
                            ) : f.deliveryOffers?.length > 0 ? (
                              <div>
                                <div className="text-amber-400 font-bold flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5 animate-spin" />
                                  <span>Offered to nearby courier</span>
                                </div>
                                <div className="text-slate-400 text-[11px] mt-1">Awaiting rider confirmation in zone...</div>
                              </div>
                            ) : (
                              <div className="text-slate-500">Rider will be auto-offered once marked Ready for Pickup.</div>
                            )}
                          </div>
                        </div>

                        {/* Workflow Progression Controls */}
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-orange-950">
                          {f.status === 'PENDING' && (
                            <>
                              <button
                                onClick={() => handleUpdateStatus(f.id, 'CANCELLED')}
                                className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-xs transition"
                              >
                                Reject Order
                              </button>
                              <button
                                onClick={() => handleUpdateStatus(f.id, 'CONFIRMED')}
                                className="px-4 py-1.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-slate-950 font-black text-xs transition"
                              >
                                Accept Order
                              </button>
                            </>
                          )}

                          {f.status === 'CONFIRMED' && (
                            <button
                              onClick={() => handleUpdateStatus(f.id, 'PREPARING')}
                              className="px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition"
                            >
                              Start Preparing Order
                            </button>
                          )}

                          {f.status === 'PREPARING' && (
                            <button
                              onClick={() => handleUpdateStatus(f.id, 'READY_FOR_PICKUP')}
                              className="px-4 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs transition"
                            >
                              Mark Ready For Pickup (Auto-Offer Rider)
                            </button>
                          )}

                          {f.status === 'READY_FOR_PICKUP' && !f.riderAssignment && (
                            <span className="text-xs text-cyan-300 font-bold px-3 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
                              Order Packaged • Awaiting Courier Assignment
                            </span>
                          )}

                          {f.status === 'READY_FOR_PICKUP' && f.riderAssignment && (
                            <div className="w-full mt-2 p-4 rounded-2xl bg-[#061A36] border border-[#FF7900]/40 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/60 pb-2">
                                <div className="flex items-center gap-2">
                                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF7900] animate-pulse" />
                                  <span className="text-xs font-black tracking-wider uppercase text-[#FF7900]">
                                    PICKUP VERIFICATION
                                  </span>
                                </div>
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-900/70 text-cyan-300 border border-cyan-500/30">
                                  Rider Status: {f.riderAssignment.status === 'ARRIVED_AT_PICKUP' ? 'Arrived at Shop' : f.riderAssignment.status}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                <div className="p-3 rounded-xl bg-[#0B2450]/70 border border-blue-800/60 flex items-center gap-3">
                                  {f.riderAssignment.rider?.profilePhotoPath ? (
                                    <img
                                      src={f.riderAssignment.rider.profilePhotoPath.startsWith('http') ? f.riderAssignment.rider.profilePhotoPath : `http://localhost:4000${f.riderAssignment.rider.profilePhotoPath}`}
                                      alt={f.riderAssignment.rider.fullName}
                                      className="w-12 h-12 rounded-xl object-cover border border-[#FF7900]/50 flex-shrink-0"
                                    />
                                  ) : (
                                    <div className="w-12 h-12 rounded-xl bg-[#FF7900]/20 border border-[#FF7900]/40 flex items-center justify-center text-[#FF7900] font-black text-base flex-shrink-0">
                                      {(f.riderAssignment.rider?.fullName || 'R')[0]}
                                    </div>
                                  )}
                                  <div className="space-y-0.5">
                                    <div className="text-[10px] font-bold uppercase text-slate-400">Assigned Rider</div>
                                    <div className="font-extrabold text-white text-sm">{f.riderAssignment.rider?.fullName}</div>
                                    <div className="text-[11px] text-amber-300 font-mono font-bold">
                                      CNIC: {f.riderAssignment.rider?.cnicMasked || 'Verified Courier'}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      Order ID: <span className="text-white font-mono">{f.order?.orderNumber}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="p-3 rounded-xl bg-[#0B2450]/70 border border-blue-800/60 space-y-2.5">
                                  <label className="flex items-start gap-2 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(cnicChecks[f.id])}
                                      onChange={(e) => setCnicChecks((prev) => ({ ...prev, [f.id]: e.target.checked }))}
                                      className="mt-0.5 h-4 w-4 rounded border-slate-500 text-[#FF7900] focus:ring-[#FF7900]"
                                    />
                                    <span className="text-xs font-bold text-slate-200">
                                      I have checked the assigned rider's CNIC.
                                    </span>
                                  </label>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      maxLength={6}
                                      value={pickupOtpInputs[f.id] || ''}
                                      onChange={(e) => setPickupOtpInputs((prev) => ({ ...prev, [f.id]: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                                      placeholder="Enter 6-digit Pickup OTP"
                                      className="flex-1 min-w-[160px] bg-[#061A36] border border-orange-500/50 rounded-xl px-3 py-2 text-sm font-mono font-black tracking-[0.25em] text-[#FF7900] placeholder:tracking-normal placeholder:font-sans placeholder:text-xs focus:outline-none focus:border-[#FF7900]"
                                    />
                                    <button
                                      type="button"
                                      disabled={pickupVerifyingId === f.id}
                                      onClick={() => handleVerifyPickupOtp(f.id)}
                                      className="px-4 py-2 rounded-xl bg-[#FF7900] hover:bg-orange-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider transition"
                                    >
                                      {pickupVerifyingId === f.id ? 'Verifying...' : 'VERIFY PICKUP'}
                                    </button>
                                  </div>

                                  {pickupErrors[f.id] && (
                                    <div className="text-[11px] font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                                      {pickupErrors[f.id]}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {(f.status === 'PICKED_UP' || f.status === 'OUT_FOR_DELIVERY') && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs text-emerald-300 font-bold px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  Pickup Confirmed • Parcel handed to rider
                                  {f.riderAssignment?.pickedUpAt ? ` (${new Date(f.riderAssignment.pickedUpAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}
                                </span>
                              </span>
                            </div>
                          )}

                          {f.status === 'DELIVERED' && (
                            <span className="text-xs text-orange-300 font-bold px-3 py-1 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Delivered to Customer</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              );
            })()}

            {/* TAB 2: PRODUCT MANAGEMENT SYSTEM */}
            {activeTab === 'PRODUCTS' && (
              <div className="bg-[#101E3F] border border-orange-800/60 rounded-3xl p-6 shadow-xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-orange-900/60 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-white">Merchant Product Management</h3>
                    <p className="text-xs text-slate-400">Add products, upload multiple photographs, edit inventory, and manage prices</p>
                  </div>

                  <button
                    onClick={openAddProductModal}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-black text-xs transition shadow-lg shadow-orange-500/20"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New Product</span>
                  </button>
                </div>

                {/* Filter and Search Bar */}
                <div className="flex flex-wrap gap-3 text-xs">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by product title or description..."
                    className="flex-1 min-w-[200px] bg-[#0B1530] border border-orange-900 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-400"
                  />
                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="bg-[#0B1530] border border-orange-900 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <select
                    value={filterStock}
                    onChange={(e) => setFilterStock(e.target.value)}
                    className="bg-[#0B1530] border border-orange-900 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="ALL">All Inventory Status</option>
                    <option value="IN_STOCK">In Stock</option>
                    <option value="LOW_STOCK">Low Stock</option>
                    <option value="OUT_OF_STOCK">Out of Stock</option>
                  </select>
                </div>

                {/* Product Catalog Grid */}
                {filteredProducts.length === 0 ? (
                  <div className="py-14 text-center text-slate-400 text-sm">
                    No products matched your search or filter. Click "Add New Product" to create one.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredProducts.map((p) => {
                      const primaryImg = p.images?.[0]?.url || 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=400&q=80';
                      return (
                        <div
                          key={p.id}
                          className="rounded-2xl bg-[#0B1530] border border-orange-900/80 overflow-hidden flex flex-col justify-between hover:border-orange-700/60 transition shadow-lg"
                        >
                          <div>
                            {/* Image with multiple badge */}
                            <div className="relative h-44 w-full bg-slate-900 overflow-hidden">
                              <img src={primaryImg} alt={p.name} className="w-full h-full object-cover" />
                              <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                                {p.images?.length > 1 && (
                                  <span className="px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-[10px] font-bold text-white flex items-center gap-1">
                                    <ImageIcon className="w-3 h-3" />
                                    <span>{p.images.length} Photos</span>
                                  </span>
                                )}
                                {(() => {
                                  const threshold = p.lowStockThreshold ?? 5;
                                  const sStatus = p.stockStatus || (p.stockQty <= 0 ? 'OUT_OF_STOCK' : p.stockQty <= threshold ? 'LOW_STOCK' : 'IN_STOCK');
                                  return (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                      sStatus === 'IN_STOCK' ? 'bg-emerald-500/90 text-slate-950' :
                                      sStatus === 'LOW_STOCK' ? 'bg-amber-400 text-slate-950' :
                                      'bg-rose-500/90 text-white'
                                    }`}>
                                      {sStatus === 'OUT_OF_STOCK' ? 'OUT OF STOCK' : sStatus === 'LOW_STOCK' ? `LOW STOCK (${p.stockQty})` : `IN STOCK (${p.stockQty})`}
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>

                            <div className="p-4 space-y-2">
                              <div className="flex items-center justify-between text-[11px] text-slate-400">
                                <span>{p.category?.name || 'Category'}{p.sku ? ` • SKU: ${p.sku}` : ''}</span>
                                <span className="text-amber-400 font-semibold">Alert ≤ {p.lowStockThreshold ?? 5}</span>
                              </div>

                              <h4 className="font-extrabold text-white text-base leading-snug">{p.name}</h4>
                              <p className="text-xs text-slate-400 line-clamp-2">{p.description}</p>

                              <div className="flex items-baseline gap-2 pt-1">
                                <span className="font-mono font-black text-amber-400 text-lg">
                                  PKR {Number(p.pricePkr).toLocaleString()}
                                </span>
                                {p.originalPricePkr && (
                                  <span className="font-mono text-xs text-slate-500 line-through">
                                    PKR {Number(p.originalPricePkr).toLocaleString()}
                                  </span>
                                )}
                                <span className="text-[11px] text-slate-400">/ {p.unitLabel || 'Unit'}</span>
                              </div>
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="p-3.5 bg-[#081326] border-t border-orange-950 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleToggleActive(p.id)}
                                title={p.isActive ? 'Deactivate product' : 'Activate product'}
                                className={`p-1.5 rounded-lg border transition ${
                                  p.isActive
                                    ? 'bg-orange-500/10 text-orange-400 border-orange-500/30'
                                    : 'bg-slate-800 text-slate-500 border-slate-700'
                                }`}
                              >
                                {p.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>

                              <button
                                onClick={() => handleViewPerformance(p.id)}
                                title="View Product Performance"
                                className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500 hover:text-white transition"
                              >
                                <BarChart2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleOpenStockModal(p)}
                                className="px-2.5 py-1 rounded-lg bg-[#FF7900]/20 hover:bg-[#FF7900] text-[#FF7900] hover:text-slate-950 border border-[#FF7900]/40 font-bold text-[11px] transition"
                              >
                                Stock
                              </button>
                              <button
                                onClick={() => openEditProductModal(p)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-[11px] flex items-center gap-1 transition"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteProduct(p.id, p.name)}
                                className="p-1 rounded-lg hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 transition"
                                title="Delete Product"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'REVIEWS' && (
              <div className="bg-[#101E3F] border border-orange-800/60 rounded-3xl p-6 shadow-xl space-y-5">
                <div className="flex items-center justify-between gap-4 border-b border-orange-900/60 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-white">Store Rating & Customer Reviews</h3>
                    <p className="text-xs text-slate-400">Verified buyer feedback from delivered orders</p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black text-amber-400">{Number(reviewData?.averageRating || shopData?.rating || 0).toFixed(1)} ★</div>
                    <div className="text-xs text-slate-400">{reviewData?.reviewCount || shopData?.reviewCount || 0} reviews</div>
                  </div>
                </div>
                {reviewData?.reviews?.length ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {reviewData.reviews.map((review: any) => (
                      <div key={review.id} className="rounded-2xl border border-orange-900/50 bg-[#0B1530] p-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-black text-amber-400">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
                          <span className="text-[10px] text-slate-500">{new Date(review.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="mt-2 text-xs text-slate-200">{review.comment || 'No written comment.'}</p>
                        <div className="mt-3 text-[10px] font-bold text-slate-500">{review.customerName} • {review.orderNumber}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-10 text-center text-sm text-slate-400">No store reviews yet.</div>
                )}
              </div>
            )}
          </main>
        )}

        {/* MODAL: ADD / EDIT PRODUCT */}
        {showProductModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-[#101E3F] border border-orange-700 rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl my-8">
              <div className="flex justify-between items-center border-b border-orange-900/60 pb-3">
                <h3 className="text-lg font-black text-white">
                  {editingProductId ? 'Edit Product' : 'Add New Product to Store'}
                </h3>
                <button
                  onClick={() => setShowProductModal(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-orange-900/60"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-300 font-bold uppercase mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Special Mutton Rosh Platter"
                    className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white focus:outline-none focus:border-orange-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Category</label>
                    <select
                      value={prodCategoryId}
                      onChange={(e) => setProdCategoryId(e.target.value)}
                      className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Unit Label</label>
                    <input
                      type="text"
                      value={prodUnitLabel}
                      onChange={(e) => setProdUnitLabel(e.target.value)}
                      placeholder="e.g. 1 Platter, 1 kg, Full Rack"
                      className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Selling Price (PKR)</label>
                    <input
                      type="number"
                      required
                      value={prodPricePkr}
                      onChange={(e) => setProdPricePkr(e.target.value)}
                      placeholder="e.g. 2450"
                      className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Original Price (PKR)</label>
                    <input
                      type="number"
                      value={prodOriginalPricePkr}
                      onChange={(e) => setProdOriginalPricePkr(e.target.value)}
                      placeholder="e.g. 2800"
                      className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Stock Quantity</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={prodStockQty}
                      onChange={(e) => setProdStockQty(e.target.value)}
                      placeholder="e.g. 15"
                      className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Low-Stock Alert</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={prodLowStockThreshold}
                      onChange={(e) => setProdLowStockThreshold(e.target.value)}
                      placeholder="e.g. 5"
                      className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold uppercase mb-1">SKU / Product Code (Optional)</label>
                  <input
                    type="text"
                    value={prodSku}
                    onChange={(e) => setProdSku(e.target.value)}
                    placeholder="e.g. BEV-COKE-15L"
                    className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold uppercase mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    placeholder="Describe fresh ingredients, recipe, or quality standards..."
                    className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Preparation Time (Minutes)</label>
                    <input
                      type="number"
                      value={prodPrepTimeMins}
                      onChange={(e) => setProdPrepTimeMins(e.target.value)}
                      placeholder="20"
                      className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Variations / Options (Optional)</label>
                    <input
                      type="text"
                      value={prodVariations}
                      onChange={(e) => setProdVariations(e.target.value)}
                      placeholder="e.g. Regular, Spicy, Family Size"
                      className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                    />
                  </div>
                </div>

                {/* Multiple Image URLs */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-slate-300 font-bold uppercase">Product Photographs (Image URLs)</label>
                    <button
                      type="button"
                      onClick={() => setProdImageUrls([...prodImageUrls, ''])}
                      className="text-orange-400 hover:underline text-[11px] font-bold"
                    >
                      + Add Another Image
                    </button>
                  </div>
                  <div className="space-y-2">
                    {prodImageUrls.map((url, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          type="text"
                          value={url}
                          onChange={(e) => {
                            const copy = [...prodImageUrls];
                            copy[idx] = e.target.value;
                            setProdImageUrls(copy);
                          }}
                          placeholder="https://images.unsplash.com/..."
                          className="flex-1 bg-[#0B1530] border border-orange-900 rounded-xl py-2 px-3 text-white"
                        />
                        {prodImageUrls.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setProdImageUrls(prodImageUrls.filter((_, i) => i !== idx))}
                            className="p-2 text-slate-500 hover:text-rose-400"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-orange-900/60">
                  <button
                    type="button"
                    onClick={() => setShowProductModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-black shadow-lg shadow-orange-500/20"
                  >
                    {loading ? 'Saving...' : editingProductId ? 'Update Product' : 'Add to Catalog'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: DELETE PRODUCT CONFIRMATION */}
        {deleteConfirmProduct && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#0B2450] border border-[#FF7900]/50 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5 text-rose-400" />
                </div>
                <div className="flex-1">
                  <h3 className="text-base font-black text-white">Delete Product</h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Are you sure you want to delete <span className="font-bold text-[#FF7900]">"{deleteConfirmProduct.name}"</span>?
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deleteLoading}
                  onClick={() => setDeleteConfirmProduct(null)}
                  className="text-slate-400 hover:text-white text-sm"
                >
                  ✕
                </button>
              </div>

              <div className="p-3 rounded-xl bg-[#061A36] border border-slate-700/60 text-[11px] text-slate-300 leading-relaxed">
                This product will be removed from <strong className="text-white">My Products</strong> and hidden from the public storefront. Historical order and inventory records will be preserved.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deleteLoading}
                  onClick={() => setDeleteConfirmProduct(null)}
                  className="px-4 py-2 rounded-xl bg-[#061A36] border border-slate-700 hover:bg-slate-800 text-slate-200 font-bold text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteLoading}
                  onClick={confirmDeleteProduct}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black text-xs shadow-lg shadow-rose-900/30 transition flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleteLoading ? 'Deleting...' : 'Confirm Delete'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: PRODUCT PERFORMANCE */}
        {perfData && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#101E3F] border border-orange-700 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex justify-between items-center border-b border-orange-900/60 pb-3">
                <h3 className="text-base font-black text-white">Product Performance Insights</h3>
                <button onClick={() => setPerfData(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="font-extrabold text-white text-sm">{perfData.productName}</div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-[#0B1530] border border-orange-900">
                    <div className="text-slate-400 uppercase text-[10px]">Total Units Sold</div>
                    <div className="text-xl font-black text-orange-400 mt-1">{perfData.totalSold}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#0B1530] border border-orange-900">
                    <div className="text-slate-400 uppercase text-[10px]">Total Revenue</div>
                    <div className="text-xl font-black text-amber-400 mt-1">
                      PKR {Number(perfData.totalRevenuePkr).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="text-slate-400 text-[11px]">
                  Current In-Stock Quantity: <span className="font-bold text-white">{perfData.stockQty}</span> units
                </div>
              </div>

              <button
                onClick={() => setPerfData(null)}
                className="w-full py-2 rounded-xl bg-orange-500 text-slate-950 font-black text-xs"
              >
                Close Performance View
              </button>
            </div>
          </div>
        )}

        {/* MODAL: INVENTORY STOCK ADJUSTMENT & HISTORY */}
        {stockModalProduct && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-[#0B2450] border border-[#FF7900] rounded-3xl max-w-xl w-full p-6 space-y-5 shadow-2xl my-8">
              <div className="flex justify-between items-center border-b border-blue-900 pb-3">
                <div>
                  <h3 className="text-base font-black text-white">Inventory Control — {stockModalProduct.name}</h3>
                  <p className="text-[11px] text-slate-300">
                    Available: <span className="font-mono font-black text-[#FF7900]">{stockModalProduct.stockQty}</span> units • Low-Stock Threshold: <span className="font-mono font-bold text-white">{stockModalProduct.lowStockThreshold ?? 5}</span>
                  </p>
                </div>
                <button onClick={() => setStockModalProduct(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>

              <form onSubmit={handleSaveStockAdjustment} className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  {(['ADD', 'REDUCE', 'SET'] as const).map((act) => (
                    <button
                      key={act}
                      type="button"
                      onClick={() => setStockAction(act)}
                      className={`py-2 rounded-xl font-black uppercase tracking-wider border transition ${
                        stockAction === act
                          ? 'bg-[#FF7900] text-slate-950 border-[#FF7900]'
                          : 'bg-[#061A36] text-slate-300 border-blue-800 hover:border-orange-500/50'
                      }`}
                    >
                      {act === 'ADD' ? '+ Add Stock' : act === 'REDUCE' ? '− Reduce Stock' : 'Set Exact Qty'}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">
                      {stockAction === 'SET' ? 'New Stock Quantity' : 'Adjustment Units'}
                    </label>
                    <input
                      type="number"
                      min={stockAction === 'SET' ? 0 : 1}
                      required
                      value={stockAdjustQty}
                      onChange={(e) => setStockAdjustQty(e.target.value)}
                      className="w-full bg-[#061A36] border border-blue-800 rounded-xl py-2 px-3 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">Low-Stock Threshold</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={stockThresholdInput}
                      onChange={(e) => setStockThresholdInput(e.target.value)}
                      className="w-full bg-[#061A36] border border-blue-800 rounded-xl py-2 px-3 text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold uppercase mb-1">Notes / Reason</label>
                  <input
                    type="text"
                    value={stockAdjustNotes}
                    onChange={(e) => setStockAdjustNotes(e.target.value)}
                    placeholder="e.g. Restocked from supplier batch #4"
                    className="w-full bg-[#061A36] border border-blue-800 rounded-xl py-2 px-3 text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={stockSaving}
                  className="w-full py-2.5 rounded-xl bg-[#FF7900] hover:bg-orange-400 disabled:opacity-50 text-slate-950 font-black uppercase tracking-wider"
                >
                  {stockSaving ? 'Updating Inventory...' : 'Apply Stock Update'}
                </button>
              </form>

              <div className="space-y-2 border-t border-blue-900 pt-3">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-300">Stock Update History</div>
                {stockHistory.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3 text-center">No stock movements recorded yet.</div>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {stockHistory.map((h: any) => (
                      <div key={h.id} className="flex items-center justify-between text-[11px] bg-[#061A36] border border-blue-900/60 rounded-xl px-3 py-2">
                        <div>
                          <span className="font-bold text-white">{h.reason.replace(/_/g, ' ')}</span>
                          {h.notes && <span className="text-slate-400 ml-1.5">• {h.notes}</span>}
                          <div className="text-[10px] text-slate-500">{new Date(h.createdAt).toLocaleString()}</div>
                        </div>
                        <div className="text-right font-mono">
                          <span className={`font-black ${h.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {h.delta >= 0 ? `+${h.delta}` : h.delta}
                          </span>
                          <div className="text-[10px] text-slate-400">{h.previousQty} → {h.newQty}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Not Logged In: Merchant Login & Application Form
  return (
    <div className="min-h-screen bg-[#0B1530] flex flex-col lg:flex-row text-white selection:bg-orange-500 selection:text-slate-950">
      <div className="lg:w-1/2 p-8 sm:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-orange-900/40 relative overflow-hidden bg-gradient-to-br from-[#101E3F] via-[#081326] to-[#081326]">
        <div className="absolute top-1/4 -left-20 w-80 h-80 rounded-full bg-orange-500/10 blur-3xl pointer-events-none" />

        <div className="flex items-center gap-3 relative z-10">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 text-slate-950 font-black text-xl flex items-center justify-center shadow-lg shadow-orange-500/20">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <div className="font-extrabold text-2xl tracking-tight text-white flex items-center gap-2">
              QuettaBazaar
              <span className="text-[10px] font-bold px-2 py-0.5 bg-orange-500/20 text-orange-400 rounded-full border border-orange-500/30">
                Merchant Hub
              </span>
            </div>
            <div className="text-xs text-orange-400/90 font-medium">Balochistan Seller Center & Shop Management</div>
          </div>
        </div>

        <div className="my-10 space-y-6 max-w-lg relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-300 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4" />
            <span>Grow Your Business Across Quetta</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Manage menu, inventory & automated courier delivery.
          </h1>

          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Multi-photo catalogs, live customer order notifications, kitchen prep workflow, and auto-dispatch to nearby verified riders.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="p-3.5 rounded-xl bg-orange-950/60 border border-orange-900">
              <div className="font-black text-orange-400 text-lg">Instant Sync</div>
              <div className="text-xs text-slate-400">Inventory decrements automatically</div>
            </div>
            <div className="p-3.5 rounded-xl bg-orange-950/60 border border-orange-900">
              <div className="font-black text-amber-400 text-lg">Auto-Dispatch</div>
              <div className="text-xs text-slate-400">Riders notified when ready</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-orange-500/60 relative z-10">
          QuettaBazaar Multi-Vendor Platform • Merchant Portal v2.0
        </div>
      </div>

      <div className="lg:w-1/2 p-6 sm:p-14 flex items-center justify-center bg-[#0B1530]">
        <div className="w-full max-w-md bg-[#101E3F]/90 border border-orange-800/60 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-xl">
          <div className="flex border-b border-orange-900/60 pb-4 mb-6">
            <button
              onClick={() => { setMode('LOGIN'); setError(''); }}
              className={`flex-1 pb-2 font-black text-sm transition relative ${
                mode === 'LOGIN' ? 'text-orange-400 border-b-2 border-orange-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              Merchant Sign In
            </button>
            <button
              onClick={() => { setMode('REGISTER'); setError(''); }}
              className={`flex-1 pb-2 font-black text-sm transition relative ${
                mode === 'REGISTER' ? 'text-orange-400 border-b-2 border-orange-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              Apply as Merchant
            </button>
          </div>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400" />
              <div>{error}</div>
            </div>
          )}

          {mode === 'LOGIN' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                  Merchant Email or Phone
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-orange-500/60 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="merchant@example.com"
                    className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-orange-400 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-orange-500/60 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#0B1530] border border-orange-900 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-orange-400 transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-400 hover:to-orange-500 text-slate-950 font-black rounded-xl shadow-lg shadow-orange-500/20 transition flex items-center justify-center gap-2 text-sm disabled:opacity-50"
              >
                {loading ? 'Authenticating...' : 'Sign In to Merchant Hub'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'REGISTER' && (
          <MerchantApplicationWizard onSubmitted={(nextToken, nextUser) => {
            setToken(nextToken);
            setUser(nextUser);
            setMode('LOGIN');
            setError('');
          }} />
        )}

          <div className="pt-4 mt-4 border-t border-orange-950/80 text-center">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-xs text-orange-400 hover:text-orange-300 font-semibold transition inline-flex items-center gap-1.5"
            >
              <span>← Return to Customer Storefront</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
