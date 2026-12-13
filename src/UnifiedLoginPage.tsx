import React, { useState, useEffect } from 'react';
import { 
  ShoppingBag, Store, Bike, Shield, ArrowRight, Lock, Mail, 
  User, Phone, CheckCircle2, AlertCircle, ArrowLeft, Eye, EyeOff,
  Sparkles, Check, KeyRound, Building2, MapPin
} from 'lucide-react';
import { apiClient } from './api/client';
import { navigateToPortal } from './main';

export type UserRoleType = 'BUYER' | 'MERCHANT' | 'RIDER';

interface RoleOption {
  id: UserRoleType;
  title: string;
  badge: string;
  badgeColor: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  accentBg: string;
  targetPortal: string;
  tokenKey: string;
  userKey: string;
}

const ROLES: RoleOption[] = [
  {
    id: 'BUYER',
    title: 'Buyer Portal',
    badge: 'Customer Storefront',
    badgeColor: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
    description: 'Shop authentic Quetta cuisine, fresh groceries, dry fruits, and track deliveries in real time.',
    icon: ShoppingBag,
    accentColor: 'border-emerald-500 text-emerald-600 bg-emerald-600 hover:bg-emerald-700',
    accentBg: 'bg-emerald-50 text-emerald-600',
    targetPortal: '/store',
    tokenKey: 'qb_customer_token',
    userKey: 'qb_customer_user'
  },
  {
    id: 'MERCHANT',
    title: 'Merchant Hub',
    badge: 'Business Operations',
    badgeColor: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
    description: 'Manage products, receive live customer orders, track payouts, and dispatch to Quetta delivery fleet.',
    icon: Store,
    accentColor: 'border-blue-600 text-blue-600 bg-blue-600 hover:bg-blue-700',
    accentBg: 'bg-blue-50 text-blue-600',
    targetPortal: '/merchant',
    tokenKey: 'qb_merchant_token',
    userKey: 'qb_merchant_user'
  },
  {
    id: 'RIDER',
    title: 'Rider Fleet',
    badge: 'Delivery Partner',
    badgeColor: 'bg-orange-500/10 text-[#FF7900] border-orange-500/20',
    description: 'Accept zone delivery dispatches, navigate to merchants, complete drops, and track daily earnings.',
    icon: Bike,
    accentColor: 'border-[#FF7900] text-[#FF7900] bg-[#FF7900] hover:bg-[#e66c00]',
    accentBg: 'bg-orange-50 text-[#FF7900]',
    targetPortal: '/rider',
    tokenKey: 'qb_rider_token',
    userKey: 'qb_rider_user'
  }
];

export function UnifiedLoginPage() {
  const [selectedRole, setSelectedRole] = useState<UserRoleType>('BUYER');
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');

  // Form Fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [shopName, setShopName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('Food & Dining');
  const [zone, setZone] = useState('Jinnah Road');
  const [vehicleType, setVehicleType] = useState('Motorcycle');
  const [plateNumber, setPlateNumber] = useState('');

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Read URL query params on mount for initial role/mode preference
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roleParam = params.get('role')?.toUpperCase();
    if (roleParam === 'MERCHANT' || roleParam === 'RIDER' || roleParam === 'BUYER') {
      setSelectedRole(roleParam as UserRoleType);
    }
    const modeParam = params.get('mode')?.toUpperCase();
    if (modeParam === 'REGISTER') {
      setMode('REGISTER');
    }
  }, []);

  const activeRoleConfig = ROLES.find((r) => r.id === selectedRole) || ROLES[0];

  const handleRoleSwitch = (newRole: UserRoleType) => {
    setSelectedRole(newRole);
    setError(null);
    setSuccessMsg(null);
  };

  const handleModeSwitch = (newMode: 'LOGIN' | 'REGISTER') => {
    setMode(newMode);
    setError(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'LOGIN') {
        if (!identifier.trim() || !password.trim()) {
          throw new Error('Please enter your email/phone and password.');
        }

        const res = await apiClient.post('/auth/login', {
          identifier: identifier.trim(),
          password: password.trim()
        });

        if (!res?.success || !res?.data) {
          throw new Error(res?.error?.message || 'Authentication failed.');
        }

        if (res.data.mfaRequired) {
          throw new Error(
            'Administrator accounts cannot sign in through the Buyer/Merchant/Rider portal. Use the secure Admin Console.'
          );
        }

        const user = res.data.user;
        const token = res.data.accessToken;

        // Role Authorization Validation
        const roles = Array.isArray(user?.roles) ? user.roles : [user?.role];
        const isAuthorized = roles.includes(selectedRole) || (selectedRole === 'BUYER' && (roles.includes('CUSTOMER') || roles.includes('BUYER')));

        if (!isAuthorized) {
          throw new Error(
            `Access restricted: This account does not hold the ${selectedRole} role. Please select your assigned portal or register below.`
          );
        }

        // Store role-specific credentials in localStorage
        localStorage.setItem(activeRoleConfig.tokenKey, token);
        localStorage.setItem(activeRoleConfig.userKey, JSON.stringify(user));

        // Shared master identity
        localStorage.setItem('qb_user', JSON.stringify(user));
        localStorage.setItem('qb_token', token);

        setSuccessMsg(`Login successful! Redirecting to ${activeRoleConfig.title}...`);

        setTimeout(() => {
          navigateToPortal(activeRoleConfig.targetPortal);
        }, 600);
      } else {
        // REGISTRATION FLOW
        if (!identifier.trim() || !password.trim() || !fullName.trim()) {
          throw new Error('Please fill in all required registration fields.');
        }

        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters long.');
        }

        if (selectedRole === 'BUYER') {
          const res = await apiClient.post('/auth/register-customer', {
            email: identifier.trim().toLowerCase(),
            password: password.trim(),
            fullName: fullName.trim(),
            phone: phone.trim() || undefined,
            defaultZone: zone
          });

          if (!res?.success || !res?.data) {
            throw new Error(res?.error?.message || 'Customer registration failed.');
          }

          const user = res.data.user;
          const token = res.data.accessToken;

          localStorage.setItem(activeRoleConfig.tokenKey, token);
          localStorage.setItem(activeRoleConfig.userKey, JSON.stringify(user));
          localStorage.setItem('qb_user', JSON.stringify(user));
          localStorage.setItem('qb_token', token);

          setSuccessMsg('Buyer account created successfully! Entering storefront...');
          setTimeout(() => {
            navigateToPortal('/store');
          }, 600);
        } else if (selectedRole === 'MERCHANT') {
          if (!shopName.trim()) {
            throw new Error('Please enter your shop or business name.');
          }

          const res = await apiClient.post('/auth/register-merchant', {
            email: identifier.trim().toLowerCase(),
            phone: phone.trim() || '03001234567',
            password: password.trim(),
            ownerName: fullName.trim(),
            shopName: shopName.trim(),
            businessCategory,
            zone,
            address: `${zone}, Quetta`
          });

          if (!res?.success || !res?.data) {
            throw new Error(res?.error?.message || 'Merchant registration failed.');
          }

          const user = res.data.user;
          const token = res.data.accessToken;

          localStorage.setItem(activeRoleConfig.tokenKey, token);
          localStorage.setItem(activeRoleConfig.userKey, JSON.stringify(user));

          setSuccessMsg('Merchant application submitted! Redirecting to merchant hub...');
          setTimeout(() => {
            navigateToPortal('/merchant');
          }, 800);
        } else if (selectedRole === 'RIDER') {
          const res = await apiClient.post('/auth/register-rider', {
            email: identifier.trim().toLowerCase(),
            phone: phone.trim() || '03001234567',
            password: password.trim(),
            fullName: fullName.trim(),
            zone: zone || 'Jinnah Road',
            vehicleType: vehicleType || 'Motorcycle (Honda 125/70)',
            plateNumber: plateNumber.trim() || 'QTA-Pending',
            cnicMasked: '54400-0000000-0'
          });

          if (!res?.success || !res?.data) {
            throw new Error(res?.error?.message || 'Rider application failed.');
          }

          const user = res.data.user;
          const token = res.data.accessToken;

          localStorage.setItem(activeRoleConfig.tokenKey, token);
          localStorage.setItem(activeRoleConfig.userKey, JSON.stringify(user));

          setSuccessMsg('Rider application submitted! Redirecting to rider portal...');
          setTimeout(() => {
            navigateToPortal('/rider');
          }, 800);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Authentication error. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-slate-900 font-sans flex flex-col justify-between selection:bg-[#FF7900] selection:text-white">
      {/* ── Top Brand Header ────────────────────────────────────────── */}
      <header className="bg-[#0B2450] text-white border-b border-slate-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div 
            className="flex items-center space-x-3 cursor-pointer select-none"
            onClick={() => navigateToPortal('/')}
          >
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#FF7900] to-amber-400 flex items-center justify-center shadow-lg shadow-[#FF7900]/25">
              <ShoppingBag className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <span className="text-2xl font-black tracking-tight text-white leading-none">
                  Quetta<span className="text-[#FF7900]">Bazaar</span>
                </span>
                <span className="text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                  Secure Auth
                </span>
              </div>
              <p className="text-[10px] text-slate-300 font-medium tracking-wide mt-1">
                One Platform. Three Opportunities.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateToPortal('/store')}
            className="text-xs sm:text-sm font-bold text-slate-300 hover:text-white flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-900/60 hover:bg-slate-900 border border-slate-700/80 transition-all"
          >
            <ArrowLeft className="w-4 h-4 text-[#FF7900]" />
            <span>Continue as Guest</span>
          </button>
        </div>
      </header>

      {/* ── Main Auth Canvas ─────────────────────────────────────────── */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 w-full flex flex-col items-center justify-center">
        
        {/* Intro Headline */}
        <div className="text-center max-w-xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center space-x-2 bg-[#FF7900]/10 border border-[#FF7900]/30 text-[#FF7900] px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3">
            <KeyRound className="w-3.5 h-3.5" />
            <span>Unified Single-Account Authentication</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
            Sign in to your Portal
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">
            Select your specialized role below to access authorized marketplace features.
          </p>
        </div>

        {/* Role Selection Tabs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full max-w-3xl mb-8">
          {ROLES.map((role) => {
            const Icon = role.icon;
            const isSelected = selectedRole === role.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => handleRoleSwitch(role.id)}
                className={`p-5 rounded-2xl border-2 text-left transition-all relative flex flex-col justify-between ${
                  isSelected
                    ? `bg-white border-slate-900 shadow-xl shadow-slate-200/80 -translate-y-1`
                    : `bg-white/80 hover:bg-white border-slate-200 hover:border-slate-300 shadow-sm`
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className={`w-12 h-12 rounded-xl ${role.accentBg} flex items-center justify-center`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="font-extrabold text-slate-900 text-base">{role.title}</div>
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border mt-1 ${role.badgeColor}`}>
                    {role.badge}
                  </span>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    {role.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Auth Form Card */}
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200/90 shadow-2xl p-6 sm:p-8 relative">
          
          {/* Mode Switcher: Login vs Register */}
          <div className="flex items-center p-1 bg-slate-100 rounded-2xl mb-6">
            <button
              type="button"
              onClick={() => handleModeSwitch('LOGIN')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition-all text-center ${
                mode === 'LOGIN'
                  ? 'bg-white text-slate-900 shadow-md'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('REGISTER')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition-all text-center ${
                mode === 'REGISTER'
                  ? 'bg-white text-slate-900 shadow-md'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {selectedRole === 'BUYER' ? 'New Customer' : selectedRole === 'MERCHANT' ? 'Register Business' : 'Apply as Rider'}
            </button>
          </div>

          {/* Role Header Indicator */}
          <div className="flex items-center space-x-2.5 mb-5 pb-4 border-b border-slate-100">
            <div className={`w-8 h-8 rounded-lg ${activeRoleConfig.accentBg} flex items-center justify-center flex-shrink-0`}>
              <activeRoleConfig.icon className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">
                {mode === 'LOGIN' ? `Access ${activeRoleConfig.title}` : `Join as ${selectedRole.charAt(0) + selectedRole.slice(1).toLowerCase()}`}
              </div>
              <div className="text-[11px] text-slate-400">
                Redirects to {activeRoleConfig.targetPortal} upon authorization
              </div>
            </div>
          </div>

          {/* Feedback Alerts */}
          {error && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs flex items-start space-x-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-start space-x-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            
            {/* Registration specific fields */}
            {mode === 'REGISTER' && (
              <>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Asad Ullah Khan"
                      className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl pl-9 pr-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none"
                    />
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Contact Phone</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 03001234567"
                      className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl pl-9 pr-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none"
                    />
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  </div>
                </div>

                {selectedRole === 'MERCHANT' && (
                  <>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Shop / Business Name</label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={shopName}
                          onChange={(e) => setShopName(e.target.value)}
                          placeholder="e.g. Bolan Spices & Kitchen"
                          className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl pl-9 pr-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none"
                        />
                        <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Business Category</label>
                      <select
                        value={businessCategory}
                        onChange={(e) => setBusinessCategory(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none"
                      >
                        <option value="Food & Dining">Food & Dining</option>
                        <option value="Groceries">Groceries</option>
                        <option value="Dry Fruits">Dry Fruits</option>
                        <option value="Electronics">Electronics</option>
                        <option value="Fashion">Fashion</option>
                        <option value="Pharmacy & Wellness">Pharmacy & Wellness</option>
                        <option value="General permitted">General Permitted Goods</option>
                      </select>
                    </div>
                  </>
                )}

                {selectedRole === 'RIDER' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Vehicle Type</label>
                      <select
                        value={vehicleType}
                        onChange={(e) => setVehicleType(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none"
                      >
                        <option value="Motorcycle">Motorcycle</option>
                        <option value="Scooter">Scooter</option>
                        <option value="Bicycle">Bicycle</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Plate Number</label>
                      <input
                        type="text"
                        value={plateNumber}
                        onChange={(e) => setPlateNumber(e.target.value)}
                        placeholder="e.g. QTA-4491"
                        className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl px-3 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Primary Quetta Zone</label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none"
                  >
                    <option value="Jinnah Road">Jinnah Road</option>
                    <option value="Quetta Cantt">Quetta Cantt</option>
                    <option value="Satellite Town">Satellite Town</option>
                    <option value="Brewery Road">Brewery Road</option>
                    <option value="Zarghoon Road">Zarghoon Road</option>
                    <option value="Liaquat Bazaar">Liaquat Bazaar</option>
                  </select>
                </div>
              </>
            )}

            {/* Email / Identifier */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {mode === 'LOGIN' ? 'Email Address or Phone' : 'Account Email Address'}
              </label>
              <div className="relative">
                <input
                  type={mode === 'LOGIN' ? 'text' : 'email'}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={mode === 'LOGIN' ? 'name@example.pk or 03001234567' : 'name@example.pk'}
                  className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl pl-9 pr-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-bold text-slate-700">Password</label>
                {mode === 'LOGIN' && (
                  <span 
                    onClick={() => navigateToPortal('/store?auth=forgot')} 
                    className="text-[11px] text-[#FF7900] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-50 border border-slate-300 focus:border-[#FF7900] rounded-xl pl-9 pr-10 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className={`w-full text-white font-extrabold py-3.5 px-4 rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2 mt-2 disabled:opacity-50 ${activeRoleConfig.accentColor}`}
            >
              {loading ? (
                <span>Authenticating with QuettaBazaar...</span>
              ) : (
                <>
                  <span>{mode === 'LOGIN' ? `Sign In to ${activeRoleConfig.title}` : `Complete ${activeRoleConfig.title} Registration`}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Guest Browsing Helper */}
          <div className="mt-6 pt-5 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-500">
              Just browsing? You can browse products without logging in.
            </p>
            <button
              type="button"
              onClick={() => navigateToPortal('/store')}
              className="mt-2 text-xs font-bold text-slate-900 hover:text-[#FF7900] inline-flex items-center space-x-1"
            >
              <span>Explore Marketplace as Guest</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

        </div>

      </main>

      {/* ── Minimal Footer ────────────────────────────────────────── */}
      <footer className="bg-[#061A36] text-slate-400 text-xs py-6 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>© 2026 QuettaBazaar. Baluchistan's Premier Unified Marketplace. Secure RBAC Session Gateway.</p>
          <div className="flex space-x-4">
            <span onClick={() => navigateToPortal('/')} className="hover:text-white cursor-pointer">Homepage</span>
            <span>•</span>
            <span onClick={() => navigateToPortal('/store')} className="hover:text-white cursor-pointer">Shops</span>
            <span>•</span>
            <span onClick={() => navigateToPortal('/merchant')} className="hover:text-white cursor-pointer">Merchant</span>
            <span>•</span>
            <span onClick={() => navigateToPortal('/rider')} className="hover:text-white cursor-pointer">Rider</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default UnifiedLoginPage;
