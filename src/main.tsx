import React, { lazy, Suspense, useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';

const UnifiedHomePage = lazy(() => import('./UnifiedHomePage').then((module) => ({ default: module.UnifiedHomePage })));
const UnifiedLoginPage = lazy(() => import('./UnifiedLoginPage').then((module) => ({ default: module.UnifiedLoginPage })));
const CustomerPortal = lazy(() => import('./portals/customer/CustomerPortal').then((module) => ({ default: module.CustomerPortal })));
const MerchantPortal = lazy(() => import('./portals/merchant/MerchantPortal').then((module) => ({ default: module.MerchantPortal })));
const RiderPortal = lazy(() => import('./portals/rider/RiderPortal').then((module) => ({ default: module.RiderPortal })));
const PublicRiderVerifyPage = lazy(() => import('./portals/rider/PublicRiderVerifyPage').then((module) => ({ default: module.PublicRiderVerifyPage })));
const AdminPortal = lazy(() => import('./portals/admin/AdminPortal').then((module) => ({ default: module.AdminPortal })));

export type PortalType = 'home' | 'login' | 'customer' | 'merchant' | 'rider' | 'rider-verify' | 'admin';

/**
 * Maps the browser's current URL pathname to one of the unified application experiences:
 * - `/` -> Unified QuettaBazaar Homepage
 * - `/login` or `/auth` or `/signin` -> Unified Role Selection & Login Page
 * - `/store` or `/store/*` or `/shop/*` -> Customer Storefront
 * - `/merchant` or `/merchant/*` -> Merchant Hub
 * - `/rider` or `/rider/*` -> Rider Fleet
 * - `/admin` or `/admin/*` -> Admin Console
 */
export function getPortalFromPath(pathname: string): PortalType {
  const clean = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/login' || clean === '/auth' || clean === '/signin' || clean.startsWith('/login/')) return 'login';
  if (clean === '/merchant' || clean.startsWith('/merchant/')) return 'merchant';
  if (clean.startsWith('/rider-verify/')) return 'rider-verify';
  if (clean === '/rider' || clean.startsWith('/rider/')) return 'rider';
  if (clean === '/admin' || clean.startsWith('/admin/')) return 'admin';
  if (clean === '/store' || clean.startsWith('/store/')) return 'customer';
  return 'home';
}

/**
 * Programmatic client-side navigation that preserves browser history.
 */
export function navigateToPortal(path: string) {
  if (window.location.pathname !== path) {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
}

function AppRoot() {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const activePortal = getPortalFromPath(currentPath);

  return (
    <div className="min-h-screen bg-slate-950 font-sans antialiased text-slate-100">
      {/* Route matching */}
      <Suspense fallback={<div className="p-8 text-center text-sm text-slate-300">Loading QuettaBazaar…</div>}>
        {activePortal === 'home' && <UnifiedHomePage />}
        {activePortal === 'login' && <UnifiedLoginPage />}
        {activePortal === 'customer' && <CustomerPortal />}
        {activePortal === 'merchant' && <MerchantPortal />}
        {activePortal === 'rider' && <RiderPortal />}
        {activePortal === 'rider-verify' && <PublicRiderVerifyPage />}
        {activePortal === 'admin' && <AdminPortal />}
      </Suspense>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppRoot />
  </React.StrictMode>
);
