import React, { lazy, Suspense, useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { ShieldCheck, User, Lock, Mail, Phone, CheckCircle2, XCircle, AlertTriangle, LogOut, ArrowRight, ShieldAlert, Key, Users, Store, Bike, Sliders, RefreshCw, Plus, Trash2, Star } from 'lucide-react';
import { ApiError, apiClient } from '../../api/client';
import { AdminRiderInspectionModal, AdminPaymentSettingsSection } from './AdminRiderVerificationPanel';
import { AdminMerchantApplications } from './AdminMerchantApplications';
const AdminApp = lazy(() => import('../../../bazaarquetta_admin_multi_vendor_marketplace_delivery_platform'));

const AVAILABLE_ROLES = ['CUSTOMER', 'MERCHANT', 'RIDER', 'ADMIN', 'SUPER_ADMIN'];
const RIDER_STATUSES = ['ALL', 'PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED'] as const;

function isSessionError(error: unknown): error is ApiError {
  return error instanceof ApiError && (
    error.status === 401 ||
    ['INVALID_TOKEN', 'SESSION_INVALIDATED', 'UNAUTHORIZED', 'ADMIN_MFA_REQUIRED', 'ADMIN_ACCESS_DENIED'].includes(error.code)
  );
}

function isAuthorizedAdmin(u: any): boolean {
  if (!u || u.isSuspended || u.isDeleted || !u.adminAccount || u.mfaEnabled !== true) {
    return false;
  }
  const roles: string[] = Array.isArray(u.roles) ? u.roles : [u.role];
  return roles.includes('ADMIN') || roles.includes('SUPER_ADMIN');
}

export function AdminPortal() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaQrDataUrl, setMfaQrDataUrl] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [sessionRestoring, setSessionRestoring] = useState(true);
  const [accessDeniedReason, setAccessDeniedReason] = useState('');

  // Login Form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Active Admin View
  const [activeTab, setActiveTab] = useState<'PLATFORM_DASHBOARD' | 'APPROVALS_RBAC' | 'REVIEWS' | 'USER_MANAGEMENT' | 'INVENTORY' | 'DELIVERIES' | 'AUDIT_LOGS'>('APPROVALS_RBAC');

  // Security Audit Logs State
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [auditLoading, setAuditLoading] = useState(false);

  // Delivery Monitoring & Assignment State
  const [deliveryMonitoring, setDeliveryMonitoring] = useState<any>(null);
  const [deliveryLoading, setDeliveryLoading] = useState(false);
  const [manualAssignRiderMap, setManualAssignRiderMap] = useState<Record<string, string>>({});
  const [manualAssigningId, setManualAssigningId] = useState<string | null>(null);

  // User Management & Confirmation Modal State
  const [userMgmtSubTab, setUserMgmtSubTab] = useState<'MERCHANTS' | 'RIDERS'>('MERCHANTS');
  const [userActionModal, setUserActionModal] = useState<{
    targetType: 'MERCHANT' | 'RIDER';
    action: 'BLOCK' | 'UNBLOCK' | 'DELETE';
    id: string;
    name: string;
  } | null>(null);
  const [userActionReason, setUserActionReason] = useState('');
  const [userActionLoading, setUserActionLoading] = useState(false);

  // Admin Inventory Monitoring State
  const [inventoryData, setInventoryData] = useState<any>(null);
  const [invSearch, setInvSearch] = useState('');
  const [invMerchantFilter, setInvMerchantFilter] = useState('ALL');
  const [invStatusFilter, setInvStatusFilter] = useState('ALL');
  const [invLoading, setInvLoading] = useState(false);

  // Approvals & RBAC Data
  const [merchants, setMerchants] = useState<any[]>([]);
  const [riders, setRiders] = useState<any[]>([]);
  const [riderFilter, setRiderFilter] = useState<typeof RIDER_STATUSES[number]>('ALL');
  const [riderSearchDraft, setRiderSearchDraft] = useState('');
  const [riderSearch, setRiderSearch] = useState('');
  const [riderPage, setRiderPage] = useState(1);
  const [riderMeta, setRiderMeta] = useState<any>({ page: 1, totalPages: 1, total: 0 });
  const [riderCounts, setRiderCounts] = useState<Record<string, number>>({});
  const [inspectRiderId, setInspectRiderId] = useState<string | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [reviewData, setReviewData] = useState<any>(null);
  const [reviewRating, setReviewRating] = useState<string>('ALL');
  const [reviewType, setReviewType] = useState<string>('ALL');
  const [reviewDateFrom, setReviewDateFrom] = useState<string>('');
  const [reviewDateTo, setReviewDateTo] = useState<string>('');
  const [reviewSearch, setReviewSearch] = useState('');
  const [dataLoading, setDataLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState('');

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchReviewData = async () => {
    if (!token) return;
    const params = new URLSearchParams({ limit: '100' });
    if (reviewRating !== 'ALL') params.set('rating', reviewRating);
    if (reviewType !== 'ALL') params.set('targetType', reviewType);
    if (reviewDateFrom) params.set('dateFrom', reviewDateFrom);
    if (reviewDateTo) params.set('dateTo', reviewDateTo);
    if (reviewSearch.trim()) params.set('search', reviewSearch.trim());
    try {
      const res = await apiClient.get(`/admin/reviews?${params.toString()}`, token);
      if (res.success) setReviewData(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load reviews.');
    }
  };

  const fetchAdminManagementData = async (explicitToken?: string) => {
    const activeToken = explicitToken || token;
    if (!activeToken) return;
    setDataLoading(true);
    setError('');
    try {
      const riderParams = new URLSearchParams({ limit: '10', page: String(riderPage), status: riderFilter });
      if (riderSearch) riderParams.set('search', riderSearch);
      const requests = await Promise.allSettled([
        apiClient.get('/admin/merchants?limit=100', activeToken),
        apiClient.get(`/admin/riders?${riderParams.toString()}`, activeToken),
        apiClient.get('/admin/users?limit=100', activeToken)
      ]);
      const [merchRes, riderRes, userRes] = requests;
      const sessionFailure = requests.find(
        (result): result is PromiseRejectedResult => result.status === 'rejected' && isSessionError(result.reason)
      );
      if (sessionFailure) {
        setToken(null);
        setUser(null);
        setError('Your admin session has expired. Please sign in again.');
        return;
      }

      if (merchRes.status === 'fulfilled' && merchRes.value?.success && Array.isArray(merchRes.value.data)) {
        setMerchants(merchRes.value.data);
      }
      if (riderRes.status === 'fulfilled' && riderRes.value?.success && Array.isArray(riderRes.value.data)) {
        setRiders(riderRes.value.data);
        setRiderMeta(riderRes.value.meta || { page: riderPage, totalPages: 1, total: riderRes.value.data.length });
        setRiderCounts(riderRes.value.counts || {});
      }
      if (userRes.status === 'fulfilled' && userRes.value?.success && Array.isArray(userRes.value.data)) {
        setUsers(userRes.value.data);
      }
      const requestNames = ['merchant registry', 'rider registry', 'user registry'];
      const failures = requests.flatMap((result, index) => {
        if (result.status === 'rejected') {
          const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
          return [`${requestNames[index]}: ${message}`];
        }
        if (!result.value?.success) return [`${requestNames[index]} returned an unsuccessful response.`];
        return [];
      });
      if (failures.length) {
        setError(`Some administrative data could not be loaded. ${failures.join(' ')}`);
      }
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    // Detect if visitor holds a non-admin portal session cookie or token and strictly deny access
    const hasNonAdminSession = Boolean(
      window.localStorage.getItem('qb_customer_token') ||
      window.localStorage.getItem('qb_merchant_token') ||
      window.localStorage.getItem('qb_rider_token')
    );
    apiClient.post('/auth/refresh', {}).then(async (response) => {
      if (!active || !response?.data?.accessToken) {
        if (hasNonAdminSession && active) {
          setAccessDeniedReason('Access Denied: Non-administrator accounts (Customer, Merchant, Rider) cannot access the Admin Console.');
        }
        return;
      }
      const profile = await apiClient.get('/auth/me', response.data.accessToken);
      const currentUser = profile.data;
      if (!isAuthorizedAdmin(currentUser)) {
        await apiClient.post('/auth/logout', {}, response.data.accessToken).catch(() => {});
        if (active) {
          setAccessDeniedReason('Access Denied: Administrator role (ADMIN or SUPER_ADMIN) with verified MFA is required.');
        }
        return;
      }
      if (active) {
        setAccessDeniedReason('');
        setUser(currentUser);
        setToken(response.data.accessToken);
      }
    }).catch(() => {
      if (hasNonAdminSession && active) {
        setAccessDeniedReason('Access Denied: You are currently signed in to a Customer, Merchant, or Rider portal. Only explicitly authorized ADMIN and SUPER_ADMIN accounts may enter.');
      }
    }).finally(() => {
      if (active) setSessionRestoring(false);
    });
    return () => { active = false; };
  }, []);

  // Periodic server-side session & role re-verification while logged in
  useEffect(() => {
    if (!token) return;
    const interval = window.setInterval(async () => {
      try {
        const res = await apiClient.get('/auth/me', token);
        if (!res?.success || !isAuthorizedAdmin(res.data)) {
          setToken(null);
          setUser(null);
          setError('Administrator session or privileges could not be verified. Please sign in again.');
        } else {
          setUser(res.data);
        }
      } catch {
        setToken(null);
        setUser(null);
        setError('Your administrator session has expired or was revoked. Please sign in again.');
      }
    }, 60000);
    return () => window.clearInterval(interval);
  }, [token]);

  useEffect(() => {
    if (token && isAuthorizedAdmin(user)) {
      fetchAdminManagementData();
    }
  }, [token, riderFilter, riderSearch, riderPage]);

  useEffect(() => {
    if (!token || !isAuthorizedAdmin(user)) return;
    if (activeTab === 'REVIEWS') fetchReviewData();
    if (activeTab === 'INVENTORY') fetchInventoryOverview();
    if (activeTab === 'DELIVERIES') fetchDeliveryMonitoring();
    if (activeTab === 'AUDIT_LOGS') fetchAuditLogs();
  }, [token, activeTab, reviewRating, reviewType, reviewDateFrom, reviewDateTo, invMerchantFilter, invStatusFilter, auditActionFilter]);

  const fetchAuditLogs = async () => {
    if (!token) return;
    setAuditLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (auditActionFilter !== 'ALL') params.set('action', auditActionFilter);
      const res = await apiClient.get(`/admin/audit-logs?${params.toString()}`, token);
      if (res.success) setAuditLogs(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      if (isSessionError(err)) {
        setToken(null);
        setUser(null);
      }
      setError(err.message || 'Failed to load security audit logs.');
    } finally {
      setAuditLoading(false);
    }
  };

  const fetchDeliveryMonitoring = async () => {
    if (!token) return;
    setDeliveryLoading(true);
    try {
      const res = await apiClient.get('/admin/deliveries/overview', token);
      if (res.success) setDeliveryMonitoring(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load delivery monitoring data.');
    } finally {
      setDeliveryLoading(false);
    }
  };

  const handleManualAssignRider = async (fulfilmentOrderId: string) => {
    if (!token) return;
    const riderId = manualAssignRiderMap[fulfilmentOrderId];
    if (!riderId) {
      setError('Please select an eligible rider first.');
      return;
    }
    setManualAssigningId(fulfilmentOrderId);
    setError('');
    try {
      const res = await apiClient.post(`/admin/deliveries/${fulfilmentOrderId}/manual-assign`, { riderId }, token);
      if (res.success) {
        setActionNotice(res.message || 'Rider assigned successfully.');
        fetchDeliveryMonitoring();
        setTimeout(() => setActionNotice(''), 5000);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to assign rider.');
    } finally {
      setManualAssigningId(null);
    }
  };

  const fetchInventoryOverview = async () => {
    if (!token) return;
    setInvLoading(true);
    try {
      const params = new URLSearchParams();
      if (invSearch.trim()) params.set('search', invSearch.trim());
      if (invMerchantFilter !== 'ALL') params.set('merchantId', invMerchantFilter);
      if (invStatusFilter !== 'ALL') params.set('stockStatus', invStatusFilter);
      const res = await apiClient.get(`/admin/inventory/overview?${params.toString()}`, token);
      if (res.success) setInventoryData(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load inventory overview.');
    } finally {
      setInvLoading(false);
    }
  };

  const handleConfirmUserAction = async () => {
    if (!token || !userActionModal) return;
    setUserActionLoading(true);
    setError('');
    try {
      const { targetType, action, id } = userActionModal;
      const base = targetType === 'MERCHANT' ? `/admin/merchants/${id}` : `/admin/riders/${id}`;
      const body = { reason: userActionReason.trim() || undefined };
      let res: any;
      if (action === 'BLOCK') {
        res = await apiClient.post(`${base}/block`, body, token);
      } else if (action === 'UNBLOCK') {
        res = await apiClient.post(`${base}/unblock`, body, token);
      } else {
        res = await apiClient.delete(base, token, body);
      }
      if (res.success) {
        setActionNotice(res.message || `${targetType} ${action.toLowerCase()} completed.`);
        setUserActionModal(null);
        setUserActionReason('');
        fetchAdminManagementData();
        setTimeout(() => setActionNotice(''), 5000);
      }
    } catch (err: any) {
      setError(err.message || 'Administrative action failed.');
    } finally {
      setUserActionLoading(false);
    }
  };

  const moderateReview = async (reviewId: string, hide: boolean) => {
    if (!token) return;
    try {
      await apiClient.put(`/admin/reviews/${reviewId}/moderate`, {
        isModerated: hide,
        reason: hide ? 'Inappropriate content moderated by administration' : 'Moderation reversed by administration'
      }, token);
      setActionNotice(hide ? 'Review hidden and rating recalculated.' : 'Review restored and rating recalculated.');
      fetchReviewData();
    } catch (err: any) {
      setError(err.message || 'Failed to moderate review.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setAccessDeniedReason('');
    setLoading(true);

    try {
      const res = await apiClient.post('/auth/admin/login', {
        identifier: identifier.trim(),
        password: password.trim()
      });

      if (!res?.success || !res?.data?.mfaRequired || !res?.data?.mfaChallengeToken) {
        throw new Error('Administrator MFA verification is required before entering the Admin Console.');
      }

      setMfaChallengeToken(res.data.mfaChallengeToken);
      setMfaSecret(res.data.mfaSecret || null);
      if (res.data.otpauthUrl) {
        QRCode.toDataURL(res.data.otpauthUrl, { width: 180, margin: 1 })
          .then((url) => setMfaQrDataUrl(url))
          .catch(() => setMfaQrDataUrl(null));
      } else {
        setMfaQrDataUrl(null);
      }
      setPassword('');
    } catch (err: any) {
      setError(err.message || 'Administrator authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await apiClient.post('/auth/admin/mfa/verify', {
        challengeToken: mfaChallengeToken,
        code: mfaCode.trim()
      });
      if (res.success && res.data) {
        const u = res.data.user;
        if (!isAuthorizedAdmin(u) || !res.data.accessToken) {
          throw new Error('Access denied. Administrator privileges and active MFA are required.');
        }
        setAccessDeniedReason('');
        setUser(u);
        setToken(res.data.accessToken);
        setMfaChallengeToken(null);
        setMfaSecret(null);
        setMfaQrDataUrl(null);
        setMfaCode('');
      }
    } catch (err: any) {
      setError(err.message || 'MFA verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRiderStatus = async (riderId: string, status: string) => {
    if (!token) return;
    try {
      if (status === 'APPROVED') {
        setError('Rider approval must use Review Docs & Fee and the strict verification workflow.');
        return;
      }
      const reason = status === 'REJECTED'
        ? window.prompt('Enter the mandatory rejection reason:')
        : undefined;
      if (status === 'REJECTED' && (!reason || !reason.trim())) {
        setError('A rejection reason is required.');
        return;
      }
      await apiClient.put(`/admin/riders/${riderId}/status`, { status, reason }, token);
      setActionNotice(`Rider status updated to ${status}`);
      fetchAdminManagementData();
      setTimeout(() => setActionNotice(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to update rider status.');
    }
  };

  const handleUserSuspension = async (userId: string, currentSuspended: boolean) => {
    if (!token) return;
    const newStatus = !currentSuspended;
    const reason = newStatus ? prompt('Enter reason for suspension:', 'Administrative compliance policy') : null;
    if (newStatus && reason === null) return; // User cancelled prompt

    try {
      await apiClient.put(`/admin/users/${userId}/suspend`, {
        isSuspended: newStatus,
        suspensionReason: reason
      }, token);
      setActionNotice(`User account ${newStatus ? 'suspended' : 'reactivated'}`);
      fetchAdminManagementData();
      setTimeout(() => setActionNotice(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to toggle suspension.');
    }
  };

  const handleAddRole = async (userId: string, role: string) => {
    if (!token) return;
    try {
      await apiClient.post(`/admin/users/${userId}/roles`, { role }, token);
      setActionNotice(`Granted role ${role} to user.`);
      fetchAdminManagementData();
      setTimeout(() => setActionNotice(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to add role.');
    }
  };

  const handleRemoveRole = async (userId: string, role: string) => {
    if (!token) return;
    if (!confirm(`Are you sure you want to revoke role ${role} from this user?`)) return;
    try {
      await apiClient.delete(`/admin/users/${userId}/roles/${role}`, token);
      setActionNotice(`Revoked role ${role}.`);
      fetchAdminManagementData();
      setTimeout(() => setActionNotice(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to revoke role.');
    }
  };

  const handleLogout = async () => {
    try {
      if (token) await apiClient.post('/auth/logout', {}, token);
    } catch (err: any) {
      setError(err.message || 'Could not revoke the admin session.');
    }
    setToken(null);
    setUser(null);
    setMfaChallengeToken(null);
    setMfaSecret(null);
  };

  if (sessionRestoring) {
    return <div className="min-h-screen bg-[#070D1E] flex items-center justify-center text-slate-300">Restoring secure administrator session…</div>;
  }

  // Authenticated Admin Dashboard — strictly require verified ADMIN/SUPER_ADMIN role + AdminAccount + MFA
  if (token && user && isAuthorizedAdmin(user)) {
    const isSuperAdmin = Boolean(
      user.role === 'SUPER_ADMIN' ||
      (Array.isArray(user.roles) && user.roles.includes('SUPER_ADMIN'))
    );
    return (
      <div className="min-h-screen bg-[#070D1E] text-white selection:bg-amber-500 selection:text-slate-950">
        {/* Admin Navigation Bar */}
        <header className="bg-[#0B1530] border-b border-amber-500/20 px-6 py-3 flex flex-wrap items-center justify-between sticky top-0 z-40 shadow-xl">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-black flex items-center justify-center text-lg shadow-lg shadow-amber-500/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-sm flex items-center gap-2">
                <span>QuettaBazaar Operations & Command Center</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  {user.role}
                </span>
              </div>
              <div className="text-xs text-slate-400">
                Logged in as: <span className="text-white font-bold">{user.adminAccount?.fullName || user.email}</span>
              </div>
            </div>
          </div>

          {/* Tab Controls & Sign Out */}
          <div className="flex items-center gap-2">
            <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center text-xs">
              <button
                onClick={() => setActiveTab('APPROVALS_RBAC')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${activeTab === 'APPROVALS_RBAC'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
                  }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Approvals & RBAC</span>
              </button>
              <button
                onClick={() => setActiveTab('PLATFORM_DASHBOARD')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${activeTab === 'PLATFORM_DASHBOARD'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
                  }`}
              >
                <span>Live Admin Platform</span>
              </button>
              <button
                onClick={() => setActiveTab('REVIEWS')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${activeTab === 'REVIEWS'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
                  }`}
              >
                <Star className="w-3.5 h-3.5" />
                <span>Reviews & Ratings</span>
              </button>
              <button
                onClick={() => setActiveTab('USER_MANAGEMENT')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${activeTab === 'USER_MANAGEMENT'
                  ? 'bg-[#FF7900] text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
                  }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>User Management</span>
              </button>
              <button
                onClick={() => setActiveTab('INVENTORY')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${activeTab === 'INVENTORY'
                  ? 'bg-[#FF7900] text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
                  }`}
              >
                <span>Stock Overview</span>
              </button>
              <button
                onClick={() => setActiveTab('DELIVERIES')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${activeTab === 'DELIVERIES'
                  ? 'bg-[#FF7900] text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
                  }`}
              >
                <Bike className="w-3.5 h-3.5" />
                <span>Deliveries & Fleet</span>
              </button>
              <button
                onClick={() => setActiveTab('AUDIT_LOGS')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${activeTab === 'AUDIT_LOGS'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
                  }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Security & Audit</span>
              </button>
            </div>

            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white font-bold text-xs transition inline-flex items-center gap-1"
            >
              <span>View Storefront</span>
            </a>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-xs transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {actionNotice && (
          <div className="bg-amber-500/20 border-b border-amber-500/30 text-amber-300 px-6 py-2.5 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-400" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* View 1: Approvals & Role-Based Access Control Center */}
        {activeTab === 'APPROVALS_RBAC' ? (
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-10">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
              <div>
                <h1 className="text-2xl font-black text-white flex items-center gap-2">
                  <span>Access Control, Account Approvals & User Roles</span>
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Enforce operational security across Merchants, Delivery Riders, and Platform Administrators
                </p>
              </div>

              <button
                onClick={() => fetchAdminManagementData()}
                disabled={dataLoading}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-amber-400 text-xs font-bold transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Registry</span>
              </button>
            </div>

            <AdminMerchantApplications token={token} />

            {/* SECTION 2: RIDER APPLICATIONS */}
            <section className="bg-[#0B1530] border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
                    <Bike className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-white">Rider Fleet Applications & Verification</h2>
                    <p className="text-xs text-slate-400">Validate couriers, vehicle numbers, and authorize delivery access</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {RIDER_STATUSES.map((tab) => {
                    const count = tab === 'ALL'
                      ? Object.values(riderCounts).reduce((sum, value) => sum + value, 0)
                      : riderCounts[tab] || 0;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => { setRiderFilter(tab); setRiderPage(1); }}
                        className={`text-xs font-bold px-3 py-1 rounded-full border transition ${riderFilter === tab
                          ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                          : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:border-cyan-500/40'
                          }`}
                      >
                        {`${tab === 'ALL' ? 'All' : tab.replace(/_/g, ' ')} (${count})`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <form
                className="flex flex-wrap gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  setRiderSearch(riderSearchDraft.trim());
                  setRiderPage(1);
                }}
              >
                <input
                  value={riderSearchDraft}
                  onChange={(event) => setRiderSearchDraft(event.target.value)}
                  placeholder="Search rider, application reference, email, phone, or plate"
                  className="min-w-[220px] flex-1 rounded-xl border border-slate-700 bg-[#07152D] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
                <button type="submit" className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-black text-slate-950">Search</button>
                <button type="button" onClick={() => { setRiderSearchDraft(''); setRiderSearch(''); setRiderPage(1); }} className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300">Clear</button>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="pb-3 font-bold">Rider Full Name</th>
                      <th className="pb-3 font-bold">Vehicle & Plate</th>
                      <th className="pb-3 font-bold">Operating Zone</th>
                      <th className="pb-3 font-bold">Status</th>
                      <th className="pb-3 font-bold text-right">Approval Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {!dataLoading && riders.length === 0 && (
                      <tr><td colSpan={5} className="py-8 text-center text-slate-500">No riders match this filter.</td></tr>
                    )}
                    {riders.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-900/40 transition">
                          <td className="py-3 font-extrabold text-white">
                            <div>{r.fullName}</div>
                            <div className="text-[11px] text-slate-400">{r.user?.email || r.user?.phone}</div>
                          </td>
                          <td className="py-3">
                            <div className="font-bold text-slate-200">{r.vehicleType}</div>
                            <div className="font-mono text-cyan-400 text-[11px]">{r.plateNumber}</div>
                          </td>
                          <td className="py-3 text-cyan-300 font-bold">{r.zone}</td>
                          <td className="py-3">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${r.status === 'APPROVED' ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' :
                              r.status === 'PENDING' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                                'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              }`}>
                              {r.status}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setInspectRiderId(r.id)}
                                className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] transition"
                              >
                                Review Docs & Fee
                              </button>
                              {r.status !== 'REJECTED' && (
                                <button
                                  onClick={() => handleRiderStatus(r.id, 'REJECTED')}
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-[11px] transition"
                                >
                                  Reject
                                </button>
                              )}
                              {r.status !== 'SUSPENDED' && (
                                <button
                                  onClick={() => handleRiderStatus(r.id, 'SUSPENDED')}
                                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] transition"
                                >
                                  Suspend
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Page {riderMeta.page || riderPage} of {riderMeta.totalPages || 1} · {riderMeta.total || riders.length} riders</span>
                <div className="flex gap-2">
                  <button type="button" disabled={riderPage <= 1 || dataLoading} onClick={() => setRiderPage((value) => value - 1)} className="rounded-lg border border-slate-700 px-3 py-1.5 font-bold disabled:opacity-40">Previous</button>
                  <button type="button" disabled={riderPage >= (riderMeta.totalPages || 1) || dataLoading} onClick={() => setRiderPage((value) => value + 1)} className="rounded-lg border border-slate-700 px-3 py-1.5 font-bold disabled:opacity-40">Next</button>
                </div>
              </div>
            </section>

            {/* SECTION 2B: RIDER FEE PAYMENT ACCOUNT SETTINGS */}
            <AdminPaymentSettingsSection token={token} />

            {inspectRiderId && (
              <AdminRiderInspectionModal
                riderId={inspectRiderId}
                token={token}
                onClose={() => setInspectRiderId(null)}
                onUpdated={fetchAdminManagementData}
              />
            )}

            {/* SECTION 3: USER ACCOUNTS & MULTI-ROLE MANAGER */}
            <section className="bg-[#0B1530] border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-white">User Accounts & Multi-Role Permissions</h2>
                    <p className="text-xs text-slate-400">Manage multiple roles per account, security suspensions, and session revocation</p>
                  </div>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  {users.length} Platform Accounts
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="pb-3 font-bold">User Identity</th>
                      <th className="pb-3 font-bold">Assigned Roles (Multi-Role)</th>
                      <th className="pb-3 font-bold">Account State</th>
                      <th className="pb-3 font-bold text-right">Security & Role Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {users.map((u) => {
                      const userRoles: string[] = u.roles?.map((r: any) => r.role) || [u.role];
                      return (
                        <tr key={u.id} className="hover:bg-slate-900/40 transition">
                          <td className="py-3 font-extrabold text-white">
                            <div>{u.customerProfile?.fullName || u.merchantAccount?.ownerName || u.riderAccount?.fullName || u.email}</div>
                            <div className="text-[11px] text-slate-400">{u.email}</div>
                            {u.phone && <div className="text-[10px] text-slate-500">{u.phone}</div>}
                          </td>

                          <td className="py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {userRoles.map((r: string) => (
                                <span
                                  key={r}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-amber-300 border border-amber-500/30"
                                >
                                  <span>{r}</span>
                                  {isSuperAdmin && userRoles.length > 1 && u.id !== user.id && (
                                    <button
                                      onClick={() => handleRemoveRole(u.id, r)}
                                      title="Revoke role"
                                      className="hover:text-rose-400"
                                    >
                                      ×
                                    </button>
                                  )}
                                </span>
                              ))}

                              {/* Quick Add Role Dropdown (SUPER_ADMIN only) */}
                              {isSuperAdmin && u.id !== user.id && (
                                <select
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleAddRole(u.id, e.target.value);
                                      e.target.value = '';
                                    }
                                  }}
                                  className="bg-slate-950 border border-slate-800 rounded-lg px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-white"
                                  defaultValue=""
                                >
                                  <option value="" disabled>+ Role</option>
                                  {AVAILABLE_ROLES.filter((role) => !userRoles.includes(role)).map((role) => (
                                    <option key={role} value={role}>{role}</option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </td>

                          <td className="py-3">
                            {u.isSuspended ? (
                              <div>
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 font-black text-[10px] border border-rose-500/30">
                                  SUSPENDED
                                </span>
                                <div className="text-[10px] text-rose-300/80 mt-0.5">{u.suspensionReason}</div>
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-black text-[10px] border border-emerald-500/30">
                                ACTIVE
                              </span>
                            )}
                          </td>

                          <td className="py-3 text-right">
                            <button
                              onClick={() => handleUserSuspension(u.id, u.isSuspended)}
                              className={`px-3 py-1 rounded-lg font-bold text-[11px] transition ${u.isSuspended
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                : 'bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white'
                                }`}
                            >
                              {u.isSuspended ? 'Reactivate User' : 'Suspend Account'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </main>
        ) : activeTab === 'REVIEWS' ? (
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <h1 className="text-2xl font-black text-white">Reviews & Ratings Moderation</h1>
                <p className="text-xs text-slate-400 mt-1">Search, filter, hide, and restore verified buyer reviews.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <select value={reviewRating} onChange={(e) => setReviewRating(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  <option value="ALL">All ratings</option>
                  {[1,2,3,4,5].map((rating) => <option key={rating} value={rating}>{rating} star{rating > 1 ? 's' : ''}</option>)}
                </select>
                <select value={reviewType} onChange={(e) => setReviewType(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  <option value="ALL">Riders & merchants</option>
                  <option value="RIDER">Riders only</option>
                  <option value="MERCHANT">Merchants only</option>
                </select>
                <input type="date" value={reviewDateFrom} onChange={(e) => setReviewDateFrom(e.target.value)} title="From date" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
                <input type="date" value={reviewDateTo} onChange={(e) => setReviewDateTo(e.target.value)} title="To date" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
                <input value={reviewSearch} onChange={(e) => setReviewSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && fetchReviewData()} placeholder="Order, rider or merchant" className="min-w-[200px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
                <button onClick={fetchReviewData} className="rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-slate-950">Search</button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-800 bg-[#0B1530] p-4">
                <div className="text-xs text-slate-400">Visible / total reviews</div>
                <div className="mt-1 text-2xl font-black text-white">{reviewData?.reviews?.filter((r: any) => !r.isModerated).length || 0} / {reviewData?.total || 0}</div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-[#0B1530] p-4">
                <div className="text-xs text-slate-400">Merchant reviews</div>
                <div className="mt-1 text-2xl font-black text-emerald-400">{reviewData?.summary?.totalMerchantReviews || 0}</div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-[#0B1530] p-4">
                <div className="text-xs text-slate-400">Rider reviews</div>
                <div className="mt-1 text-2xl font-black text-cyan-400">{reviewData?.summary?.totalRiderReviews || 0}</div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-[#0B1530]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="p-4">Target</th>
                    <th className="p-4">Rating</th>
                    <th className="p-4">Comment</th>
                    <th className="p-4">Order</th>
                    <th className="p-4">Timestamp</th>
                    <th className="p-4 text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {(reviewData?.reviews || []).map((review: any) => (
                    <tr key={review.id} className={review.isModerated ? 'opacity-60' : ''}>
                      <td className="p-4">
                        <div className="font-bold text-white">{review.targetType === 'RIDER' ? review.rider?.fullName || 'Rider' : review.shop?.shopName || 'Merchant'}</div>
                        <div className="text-[10px] text-slate-500">{review.targetType}</div>
                      </td>
                      <td className="p-4 text-amber-400 font-black">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</td>
                      <td className="p-4 max-w-xs text-slate-300">{review.comment || '—'}</td>
                      <td className="p-4 text-slate-300">
                        <div className="font-bold">{review.order?.orderNumber}</div>
                        <div className="text-[10px] text-slate-500">{review.order?.id}</div>
                      </td>
                      <td className="p-4 text-slate-400">{new Date(review.createdAt).toLocaleString()}</td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => moderateReview(review.id, !review.isModerated)}
                          className={`rounded-lg px-3 py-1.5 font-bold ${review.isModerated ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}
                        >
                          {review.isModerated ? 'Restore' : 'Hide'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(!reviewData?.reviews?.length) && (
                    <tr><td colSpan={6} className="p-10 text-center text-slate-500">No reviews match these filters.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </main>
        ) : activeTab === 'USER_MANAGEMENT' ? (
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <h1 className="text-2xl font-black text-white">User Management</h1>
                <p className="text-xs text-slate-400 mt-1">Block, unblock, or soft-delete merchant and rider accounts while preserving historical records.</p>
              </div>
              <div className="flex items-center gap-2 bg-[#0B2450] p-1 rounded-xl border border-blue-900">
                <button
                  onClick={() => setUserMgmtSubTab('MERCHANTS')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-black transition ${
                    userMgmtSubTab === 'MERCHANTS' ? 'bg-[#FF7900] text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Merchant Management ({merchants.length})
                </button>
                <button
                  onClick={() => setUserMgmtSubTab('RIDERS')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-black transition ${
                    userMgmtSubTab === 'RIDERS' ? 'bg-[#FF7900] text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Rider Management ({riders.length})
                </button>
              </div>
            </div>

            {userMgmtSubTab === 'MERCHANTS' ? (
              <div className="overflow-x-auto rounded-3xl border border-blue-900/60 bg-[#061A36]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-blue-900/60 text-slate-400 bg-[#0B2450]/60">
                      <th className="p-4">Merchant & Shop</th>
                      <th className="p-4">Email & Phone</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Registered</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-900/40">
                    {merchants.map((m) => {
                      const isBlocked = Boolean(m.user?.isSuspended) || m.status === 'SUSPENDED';
                      return (
                        <tr key={m.id} className="hover:bg-[#0B2450]/40">
                          <td className="p-4">
                            <div className="font-extrabold text-white">{m.ownerName}</div>
                            <div className="text-[11px] text-[#FF7900] font-semibold">{m.shop?.shopName || 'No Shop'} • {m.shop?.zone || '—'}</div>
                          </td>
                          <td className="p-4 text-slate-300">
                            <div>{m.user?.email}</div>
                            <div className="text-[11px] text-slate-400">{m.user?.phone || '—'}</div>
                          </td>
                          <td className="p-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              isBlocked ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                              m.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                              'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}>
                              {isBlocked ? 'BLOCKED' : m.status}
                            </span>
                            {m.user?.suspensionReason && isBlocked && (
                              <div className="text-[10px] text-rose-300/80 mt-1 max-w-[180px] truncate">{m.user.suspensionReason}</div>
                            )}
                          </td>
                          <td className="p-4 text-slate-400">{new Date(m.joinedDate || m.user?.createdAt).toLocaleDateString()}</td>
                          <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                            {!isBlocked ? (
                              <button
                                onClick={() => { setUserActionReason(''); setUserActionModal({ targetType: 'MERCHANT', action: 'BLOCK', id: m.id, name: m.shop?.shopName || m.ownerName }); }}
                                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 font-black text-[11px] transition"
                              >
                                BLOCK
                              </button>
                            ) : (
                              <button
                                onClick={() => { setUserActionReason(''); setUserActionModal({ targetType: 'MERCHANT', action: 'UNBLOCK', id: m.id, name: m.shop?.shopName || m.ownerName }); }}
                                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 font-black text-[11px] transition"
                              >
                                UNBLOCK
                              </button>
                            )}
                            <button
                              onClick={() => { setUserActionReason(''); setUserActionModal({ targetType: 'MERCHANT', action: 'DELETE', id: m.id, name: m.shop?.shopName || m.ownerName }); }}
                              className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-black text-[11px] transition"
                            >
                              DELETE
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {merchants.length === 0 && (
                      <tr><td colSpan={5} className="p-10 text-center text-slate-400">No active merchant accounts found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-3xl border border-blue-900/60 bg-[#061A36]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-blue-900/60 text-slate-400 bg-[#0B2450]/60">
                      <th className="p-4">Rider & Vehicle</th>
                      <th className="p-4">Email & Phone</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Registered</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-900/40">
                    {riders.map((r) => {
                      const isBlocked = Boolean(r.user?.isSuspended) || r.status === 'SUSPENDED';
                      return (
                        <tr key={r.id} className="hover:bg-[#0B2450]/40">
                          <td className="p-4">
                            <div className="font-extrabold text-white">{r.fullName}</div>
                            <div className="text-[11px] text-[#FF7900] font-semibold">{r.vehicleType} • {r.plateNumber} • {r.zone}</div>
                          </td>
                          <td className="p-4 text-slate-300">
                            <div>{r.user?.email}</div>
                            <div className="text-[11px] text-slate-400">{r.user?.phone || '—'}</div>
                          </td>
                          <td className="p-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              isBlocked ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                              r.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                              'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}>
                              {isBlocked ? 'BLOCKED' : r.status}
                            </span>
                            {r.user?.suspensionReason && isBlocked && (
                              <div className="text-[10px] text-rose-300/80 mt-1 max-w-[180px] truncate">{r.user.suspensionReason}</div>
                            )}
                          </td>
                          <td className="p-4 text-slate-400">{new Date(r.user?.createdAt || Date.now()).toLocaleDateString()}</td>
                          <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                            {!isBlocked ? (
                              <button
                                onClick={() => { setUserActionReason(''); setUserActionModal({ targetType: 'RIDER', action: 'BLOCK', id: r.id, name: r.fullName }); }}
                                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 font-black text-[11px] transition"
                              >
                                BLOCK
                              </button>
                            ) : (
                              <button
                                onClick={() => { setUserActionReason(''); setUserActionModal({ targetType: 'RIDER', action: 'UNBLOCK', id: r.id, name: r.fullName }); }}
                                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 font-black text-[11px] transition"
                              >
                                UNBLOCK
                              </button>
                            )}
                            <button
                              onClick={() => { setUserActionReason(''); setUserActionModal({ targetType: 'RIDER', action: 'DELETE', id: r.id, name: r.fullName }); }}
                              className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-black text-[11px] transition"
                            >
                              DELETE
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {riders.length === 0 && (
                      <tr><td colSpan={5} className="p-10 text-center text-slate-400">No active rider accounts found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </main>
        ) : activeTab === 'INVENTORY' ? (
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <h1 className="text-2xl font-black text-white">Stock Overview</h1>
                <p className="text-xs text-slate-400 mt-1">Read-only platform-wide inventory monitoring across all active merchants.</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <input
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fetchInventoryOverview()}
                  placeholder="Search product, SKU, or shop..."
                  className="min-w-[200px] rounded-xl border border-blue-800 bg-[#061A36] px-3 py-2 text-white"
                />
                <select
                  value={invMerchantFilter}
                  onChange={(e) => setInvMerchantFilter(e.target.value)}
                  className="rounded-xl border border-blue-800 bg-[#061A36] px-3 py-2 text-white"
                >
                  <option value="ALL">All Merchants</option>
                  {(inventoryData?.merchants || []).map((m: any) => (
                    <option key={m.merchantId} value={m.merchantId}>{m.shopName}</option>
                  ))}
                </select>
                <select
                  value={invStatusFilter}
                  onChange={(e) => setInvStatusFilter(e.target.value)}
                  className="rounded-xl border border-blue-800 bg-[#061A36] px-3 py-2 text-white"
                >
                  <option value="ALL">All Stock Status</option>
                  <option value="IN_STOCK">IN STOCK</option>
                  <option value="LOW_STOCK">LOW STOCK</option>
                  <option value="OUT_OF_STOCK">OUT OF STOCK</option>
                </select>
                <button
                  onClick={fetchInventoryOverview}
                  className="rounded-xl bg-[#FF7900] px-4 py-2 font-black text-slate-950"
                >
                  {invLoading ? 'Loading...' : 'Refresh'}
                </button>
              </div>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-blue-900/60 bg-[#0B2450] p-4">
                <div className="text-xs text-slate-300 font-bold uppercase">Total Products</div>
                <div className="mt-1 text-2xl font-black text-white">{inventoryData?.summary?.totalProducts ?? 0}</div>
              </div>
              <div className="rounded-2xl border border-blue-900/60 bg-[#0B2450] p-4">
                <div className="text-xs text-slate-300 font-bold uppercase">Total Available Units</div>
                <div className="mt-1 text-2xl font-black text-[#FF7900]">{inventoryData?.summary?.totalAvailableUnits ?? 0}</div>
              </div>
              <div className="rounded-2xl border border-amber-500/40 bg-[#0B2450] p-4">
                <div className="text-xs text-amber-300 font-bold uppercase">Low-Stock Products</div>
                <div className="mt-1 text-2xl font-black text-amber-400">{inventoryData?.summary?.lowStockCount ?? 0}</div>
              </div>
              <div className="rounded-2xl border border-rose-500/40 bg-[#0B2450] p-4">
                <div className="text-xs text-rose-300 font-bold uppercase">Out-of-Stock Products</div>
                <div className="mt-1 text-2xl font-black text-rose-400">{inventoryData?.summary?.outOfStockCount ?? 0}</div>
              </div>
            </div>

            {/* Merchant-wise Inventory Summary */}
            <div className="overflow-x-auto rounded-3xl border border-blue-900/60 bg-[#061A36]">
              <div className="px-5 py-3 border-b border-blue-900/60 font-black text-sm text-white">Merchant-wise Inventory</div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-blue-900/60 text-slate-400 bg-[#0B2450]/60">
                    <th className="p-3.5">Shop / Merchant</th>
                    <th className="p-3.5">Products</th>
                    <th className="p-3.5">Available Units</th>
                    <th className="p-3.5">Low Stock</th>
                    <th className="p-3.5">Out of Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-900/40">
                  {(inventoryData?.merchants || []).map((m: any) => (
                    <tr key={m.merchantId} className="hover:bg-[#0B2450]/40">
                      <td className="p-3.5">
                        <div className="font-extrabold text-white">{m.shopName}</div>
                        <div className="text-[11px] text-slate-400">{m.ownerName}</div>
                      </td>
                      <td className="p-3.5 font-mono font-bold text-white">{m.totalProducts}</td>
                      <td className="p-3.5 font-mono font-black text-[#FF7900]">{m.totalUnits}</td>
                      <td className="p-3.5 font-mono font-bold text-amber-400">{m.lowStockCount}</td>
                      <td className="p-3.5 font-mono font-bold text-rose-400">{m.outOfStockCount}</td>
                    </tr>
                  ))}
                  {(!inventoryData?.merchants?.length) && (
                    <tr><td colSpan={5} className="p-8 text-center text-slate-400">No merchant inventory records found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Product-wise Inventory Table */}
            <div className="overflow-x-auto rounded-3xl border border-blue-900/60 bg-[#061A36]">
              <div className="px-5 py-3 border-b border-blue-900/60 font-black text-sm text-white">Product-wise Inventory</div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-blue-900/60 text-slate-400 bg-[#0B2450]/60">
                    <th className="p-3.5">Product / SKU</th>
                    <th className="p-3.5">Merchant</th>
                    <th className="p-3.5">Price</th>
                    <th className="p-3.5">Available Qty</th>
                    <th className="p-3.5">Threshold</th>
                    <th className="p-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-900/40">
                  {(inventoryData?.products || []).map((p: any) => (
                    <tr key={p.id} className="hover:bg-[#0B2450]/40">
                      <td className="p-3.5">
                        <div className="font-extrabold text-white">{p.name}</div>
                        <div className="text-[11px] text-slate-400">{p.categoryName}{p.sku ? ` • SKU: ${p.sku}` : ''}</div>
                      </td>
                      <td className="p-3.5 text-slate-300">{p.shopName}</td>
                      <td className="p-3.5 font-mono text-white">PKR {Number(p.pricePkr).toLocaleString()}</td>
                      <td className="p-3.5 font-mono font-black text-white">{p.stockQty}</td>
                      <td className="p-3.5 font-mono text-slate-400">{p.lowStockThreshold}</td>
                      <td className="p-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          p.stockStatus === 'IN_STOCK' ? 'bg-emerald-500/20 text-emerald-300' :
                          p.stockStatus === 'LOW_STOCK' ? 'bg-amber-500/20 text-amber-300' :
                          'bg-rose-500/20 text-rose-300'
                        }`}>
                          {p.stockStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(!inventoryData?.products?.length) && (
                    <tr><td colSpan={6} className="p-8 text-center text-slate-400">No products match the current filters.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </main>
        ) : activeTab === 'DELIVERIES' ? (
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <h1 className="text-2xl font-black text-white">FCFS Delivery Pool & Fleet Monitoring</h1>
                <p className="text-xs text-slate-400 mt-1">
                  Monitor available delivery requests, active rider assignments, manual reassignments, and cancellation history.
                </p>
              </div>
              <button
                onClick={fetchDeliveryMonitoring}
                disabled={deliveryLoading}
                className="px-4 py-2 rounded-xl bg-[#0B2450] hover:bg-blue-900 border border-[#FF7900]/40 text-xs font-bold text-white flex items-center gap-1.5 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${deliveryLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Live</span>
              </button>
            </div>

            {deliveryMonitoring && (
              <>
                {/* KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-[#0B2450] border border-[#FF7900]/40 rounded-2xl p-4">
                    <div className="text-[11px] text-slate-400 uppercase font-bold">Available Requests (FCFS)</div>
                    <div className="text-2xl font-black text-[#FF7900] mt-1">{deliveryMonitoring.unassignedDeliveries?.length || 0}</div>
                  </div>
                  <div className="bg-[#0B2450] border border-blue-900 rounded-2xl p-4">
                    <div className="text-[11px] text-slate-400 uppercase font-bold">Online Approved Riders</div>
                    <div className="text-2xl font-black text-emerald-400 mt-1">{deliveryMonitoring.availableOnlineRiders?.length || 0}</div>
                  </div>
                  <div className="bg-[#0B2450] border border-blue-900 rounded-2xl p-4">
                    <div className="text-[11px] text-slate-400 uppercase font-bold">Active Assignments</div>
                    <div className="text-2xl font-black text-white mt-1">{deliveryMonitoring.activeAssignments?.length || 0}</div>
                  </div>
                  <div className="bg-[#0B2450] border border-blue-900 rounded-2xl p-4">
                    <div className="text-[11px] text-slate-400 uppercase font-bold">Completed Deliveries</div>
                    <div className="text-2xl font-black text-cyan-400 mt-1">{deliveryMonitoring.completedDeliveries?.length || 0}</div>
                  </div>
                </div>

                {/* Unassigned FCFS Pool + Manual Assign */}
                <div className="bg-[#061A36] border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
                  <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                    <h2 className="text-sm font-black text-white">Unassigned Ready-for-Pickup Requests</h2>
                    <span className="text-[11px] text-slate-400">Visible to all eligible online riders</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#0B2450] text-slate-300 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-3">Order Ref</th>
                          <th className="px-4 py-3">Merchant Shop</th>
                          <th className="px-4 py-3">Pickup → Delivery Area</th>
                          <th className="px-4 py-3">Fee</th>
                          <th className="px-4 py-3">Manual Assign Rider</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {(deliveryMonitoring.unassignedDeliveries || []).length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-400">No unassigned requests waiting right now.</td>
                          </tr>
                        ) : (
                          deliveryMonitoring.unassignedDeliveries.map((u: any) => (
                            <tr key={u.id} className="hover:bg-[#0B2450]/40">
                              <td className="px-4 py-3 font-mono font-bold text-[#FF7900]">{u.fulfilmentNumber}</td>
                              <td className="px-4 py-3 font-bold text-white">{u.shop?.shopName}</td>
                              <td className="px-4 py-3 text-slate-300">{u.shop?.zone} → {u.order?.deliveryZone}</td>
                              <td className="px-4 py-3 font-bold text-emerald-400">PKR {Number(u.deliveryFeePkr)}</td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <select
                                    value={manualAssignRiderMap[u.id] || ''}
                                    onChange={(e) => setManualAssignRiderMap((prev) => ({ ...prev, [u.id]: e.target.value }))}
                                    className="bg-[#0B2450] border border-blue-800 rounded-lg px-2 py-1 text-xs text-white"
                                  >
                                    <option value="">Select Rider...</option>
                                    {(deliveryMonitoring.availableOnlineRiders || []).map((r: any) => (
                                      <option key={r.id} value={r.id}>
                                        {r.fullName} ({r.zone} • {r.activeRunsCount} active)
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    onClick={() => handleManualAssignRider(u.id)}
                                    disabled={manualAssigningId === u.id}
                                    className="px-3 py-1 rounded-lg bg-[#FF7900] hover:bg-orange-400 text-slate-950 font-black text-[11px]"
                                  >
                                    {manualAssigningId === u.id ? 'Assigning...' : 'Assign'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Active Assignments */}
                <div className="bg-[#061A36] border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
                  <div className="px-5 py-4 border-b border-slate-800">
                    <h2 className="text-sm font-black text-white">Active Rider Assignments</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#0B2450] text-slate-300 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-3">Order Ref</th>
                          <th className="px-4 py-3">Assigned Rider</th>
                          <th className="px-4 py-3">Route</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Assigned At</th>
                          <th className="px-4 py-3">Reassign Rider</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {(deliveryMonitoring.activeAssignments || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-slate-400">No active assignments.</td>
                          </tr>
                        ) : (
                          deliveryMonitoring.activeAssignments.map((a: any) => (
                            <tr key={a.id} className="hover:bg-[#0B2450]/40">
                              <td className="px-4 py-3 font-mono font-bold text-white">{a.fulfilmentOrder?.fulfilmentNumber}</td>
                              <td className="px-4 py-3 font-bold text-[#FF7900]">{a.rider?.fullName} ({a.rider?.plateNumber})</td>
                              <td className="px-4 py-3 text-slate-300">{a.fulfilmentOrder?.shop?.zone} → {a.fulfilmentOrder?.order?.deliveryZone}</td>
                              <td className="px-4 py-3">
                                <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold text-[10px]">{a.status}</span>
                              </td>
                              <td className="px-4 py-3 text-slate-400">{new Date(a.assignedAt).toLocaleString()}</td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <select
                                    value={manualAssignRiderMap[a.fulfilmentOrderId] || ''}
                                    onChange={(e) => setManualAssignRiderMap((prev) => ({ ...prev, [a.fulfilmentOrderId]: e.target.value }))}
                                    className="bg-[#0B2450] border border-blue-800 rounded-lg px-2 py-1 text-xs text-white"
                                  >
                                    <option value="">Reassign to...</option>
                                    {(deliveryMonitoring.availableOnlineRiders || []).map((r: any) => (
                                      <option key={r.id} value={r.id}>{r.fullName} ({r.zone})</option>
                                    ))}
                                  </select>
                                  <button
                                    onClick={() => handleManualAssignRider(a.fulfilmentOrderId)}
                                    disabled={manualAssigningId === a.fulfilmentOrderId}
                                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-[#FF7900] hover:text-slate-950 text-white font-bold text-[11px]"
                                  >
                                    Reassign
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Assignment, Cancellation & Reassignment Audit History */}
                <div className="bg-[#061A36] border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
                  <div className="px-5 py-4 border-b border-slate-800">
                    <h2 className="text-sm font-black text-white">Assignment, Cancellation & Reassignment History</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#0B2450] text-slate-300 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-3">Timestamp</th>
                          <th className="px-4 py-3">Order Ref</th>
                          <th className="px-4 py-3">Event</th>
                          <th className="px-4 py-3">Actor</th>
                          <th className="px-4 py-3">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {(deliveryMonitoring.recentAssignmentHistory || []).length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-400">No assignment history recorded yet.</td>
                          </tr>
                        ) : (
                          deliveryMonitoring.recentAssignmentHistory.map((h: any) => (
                            <tr key={h.id} className="hover:bg-[#0B2450]/40">
                              <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">{new Date(h.createdAt).toLocaleString()}</td>
                              <td className="px-4 py-2.5 font-mono font-bold text-white">{h.fulfilmentOrder?.fulfilmentNumber}</td>
                              <td className="px-4 py-2.5">
                                <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                                  h.status.includes('CANCEL') || h.status.includes('TIMEOUT')
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : h.status.includes('ADMIN')
                                      ? 'bg-[#FF7900]/20 text-[#FF7900]'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                }`}>
                                  {h.status}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-slate-300">{h.actorName || h.actorType}</td>
                              <td className="px-4 py-2.5 text-slate-400">{h.notes}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </main>
        ) : activeTab === 'AUDIT_LOGS' ? (
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <h1 className="text-2xl font-black text-white">Security &amp; Administrative Audit Logs</h1>
                <p className="text-xs text-slate-400 mt-1">
                  Immutable trail of admin MFA sign-ins, failed logins, rate-limit blocks, role escalations, and privileged actions.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  <option value="ALL">All Audit Events</option>
                  <option value="ADMIN_LOGIN">Admin Login / MFA</option>
                  <option value="UNAUTHORIZED">Unauthorized Access Attempts</option>
                  <option value="PRIVILEGE">Privilege Escalation Blocks</option>
                  <option value="RATE_LIMITED">Rate Limit Blocks</option>
                  <option value="USER_ROLE">Role Grants &amp; Revocations</option>
                  <option value="USER_SUSPENDED">Account Suspensions</option>
                </select>
                <button
                  onClick={fetchAuditLogs}
                  disabled={auditLoading}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black flex items-center gap-1.5 transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh Logs</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-[#0B1530]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60">
                    <th className="p-4">Timestamp</th>
                    <th className="p-4">Action</th>
                    <th className="p-4">Actor / Admin User ID</th>
                    <th className="p-4">Target</th>
                    <th className="p-4">IP Address</th>
                    <th className="p-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {auditLogs.map((log: any) => {
                    const isAlert =
                      String(log.action).includes('FAILED') ||
                      String(log.action).includes('UNAUTHORIZED') ||
                      String(log.action).includes('PRIVILEGE') ||
                      String(log.action).includes('RATE_LIMITED');
                    return (
                      <tr key={log.id} className="hover:bg-slate-900/50">
                        <td className="p-4 text-slate-400 whitespace-nowrap">{new Date(log.createdAt).toLocaleString()}</td>
                        <td className="p-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            isAlert ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {log.action}
                          </span>
                        </td>
                        <td className="p-4 font-mono text-[11px] text-slate-300">{log.adminUserId}</td>
                        <td className="p-4 text-slate-300">{log.targetType} · <span className="font-mono text-[11px] text-slate-400">{log.targetId}</span></td>
                        <td className="p-4 font-mono text-[11px] text-slate-400">{log.ipAddress || '—'}</td>
                        <td className="p-4 text-slate-300 max-w-md break-all">{log.details || '—'}</td>
                      </tr>
                    );
                  })}
                  {auditLogs.length === 0 && (
                    <tr><td colSpan={6} className="p-10 text-center text-slate-500">No audit log records found for this filter.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </main>
        ) : (
          /* View 2: Existing Platform Admin App */
          <Suspense fallback={<div className="p-8 text-center text-sm text-slate-300">Loading admin platform…</div>}>
            <AdminApp token={token} user={user} />
          </Suspense>
        )}

        {/* Confirmation Dialog for BLOCK / UNBLOCK / DELETE */}
        {userActionModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#0B2450] border border-[#FF7900] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <h3 className="text-base font-black text-white">
                {userActionModal.action === 'BLOCK'
                  ? 'Confirm Account Block'
                  : userActionModal.action === 'UNBLOCK'
                    ? 'Confirm Account Unblock'
                    : 'Confirm Soft Delete'}
              </h3>
              <p className="text-xs text-slate-200 leading-relaxed">
                {userActionModal.action === 'BLOCK'
                  ? 'Are you sure you want to block this account?'
                  : userActionModal.action === 'DELETE'
                    ? 'Are you sure you want to delete this account? Historical records will be preserved.'
                    : `Are you sure you want to restore access for "${userActionModal.name}"?`}
              </p>
              <div className="text-xs text-[#FF7900] font-bold">
                Account: {userActionModal.name} ({userActionModal.targetType})
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">Administrative Reason</label>
                <textarea
                  rows={2}
                  value={userActionReason}
                  onChange={(e) => setUserActionReason(e.target.value)}
                  placeholder="Enter reason for audit log..."
                  className="w-full bg-[#061A36] border border-blue-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-[#FF7900]"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserActionModal(null)}
                  className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={userActionLoading}
                  onClick={handleConfirmUserAction}
                  className={`flex-1 py-2 rounded-xl font-black text-xs ${
                    userActionModal.action === 'DELETE'
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : userActionModal.action === 'BLOCK'
                        ? 'bg-[#FF7900] hover:bg-orange-400 text-slate-950'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  }`}
                >
                  {userActionLoading ? 'Processing...' : `Confirm ${userActionModal.action}`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Not Logged In: Dedicated Admin Login & Super Admin Bootstrap
  return (
    <div className="min-h-screen bg-[#070D1E] flex flex-col lg:flex-row text-white selection:bg-amber-500 selection:text-slate-950">
      {/* Left Brand Panel */}
      <div className="lg:w-1/2 p-8 sm:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800 relative overflow-hidden bg-gradient-to-br from-[#0B1530] via-[#081024] to-[#050B18]">
        <div className="absolute top-1/4 -left-20 w-80 h-80 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

        <div className="flex items-center gap-3 relative z-10">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-black text-xl flex items-center justify-center shadow-lg shadow-amber-500/20">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="font-extrabold text-2xl tracking-tight text-white flex items-center gap-2">
              QuettaBazaar
              <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded-full border border-amber-500/30">
                Admin Console
              </span>
            </div>
            <div className="text-xs text-amber-400/90 font-medium">Balochistan Operations Command Center</div>
          </div>
        </div>

        <div className="my-10 space-y-6 max-w-lg relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
            <Key className="w-4 h-4" />
            <span>Role-Based Access Control & Approvals</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Centralized governance for vendors, riders & orders.
          </h1>

          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Audit live market activity, approve merchant store applications, verify delivery fleet credentials, and manage platform security policies.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="font-black text-amber-400 text-lg">RBAC Engine</div>
              <div className="text-xs text-slate-400">Strict backend-enforced permissions</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="font-black text-emerald-400 text-lg">DB Revocation</div>
              <div className="text-xs text-slate-400">Immediate session termination</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500 relative z-10">
          QuettaBazaar Multi-Vendor Platform • Admin Portal v2.0
        </div>
      </div>

      {/* Administrator Login */}
      <div className="lg:w-1/2 p-6 sm:p-14 flex items-center justify-center bg-[#070D1E]">
        <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-xl">
          <h2 className="text-xl font-black text-white mb-6">
            {mfaChallengeToken ? 'Administrator MFA verification' : 'Administrator Sign In'}
          </h2>

          {accessDeniedReason && (
            <div className="mb-6 p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 flex-shrink-0 text-rose-400" />
              <div>
                <div className="font-black uppercase tracking-wider text-[10px] text-rose-300 mb-0.5">Restricted Portal</div>
                <div>{accessDeniedReason}</div>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400" />
              <div>{error}</div>
            </div>
          )}

          {!mfaChallengeToken && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                  Admin Email
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin@quettabazaar.com"
                    className="w-full bg-slate-950/80 border border-slate-700 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-950/80 border border-slate-700 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                  />
                </div>
              </div>


              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black rounded-xl shadow-lg shadow-amber-500/20 transition flex items-center justify-center gap-2 text-sm disabled:opacity-50"
              >
                {loading ? 'Authenticating...' : 'Sign In to Admin Console'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mfaChallengeToken && (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              {mfaSecret && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-3">
                  <div>
                    First-time MFA setup: scan this QR code in your authenticator app (or enter the setup key manually), then enter the current six-digit code.
                  </div>
                  {mfaQrDataUrl && (
                    <div className="flex justify-center">
                      <div className="bg-white p-2.5 rounded-xl shadow">
                        <img
                          src={mfaQrDataUrl}
                          alt="Administrator MFA QR Code"
                          className="w-40 h-40"
                        />
                      </div>
                    </div>
                  )}
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-amber-300/80 font-bold mb-1">
                      Manual Setup Key
                    </div>
                    <code className="block break-all select-all text-amber-100 bg-slate-950/70 p-2 rounded-lg border border-amber-500/20">
                      {mfaSecret}
                    </code>
                  </div>
                </div>
              )}
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                Authenticator code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={mfaCode}
                  onChange={(event) => setMfaCode(event.target.value)}
                  className="mt-2 w-full bg-slate-950/80 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-white"
                />
              </label>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-black rounded-xl disabled:opacity-50"
              >
                {loading ? 'Verifying…' : 'Verify and continue'}
              </button>
              <button
                type="button"
                onClick={() => { setMfaChallengeToken(null); setMfaSecret(null); setMfaQrDataUrl(null); setMfaCode(''); }}
                className="w-full text-sm text-slate-400 hover:text-white"
              >
                Back to sign in
              </button>
            </form>
          )}

          <div className="pt-4 mt-4 border-t border-slate-800 text-center">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-xs text-amber-400 hover:text-amber-300 font-semibold transition inline-flex items-center gap-1.5"
            >
              <span>← Return to Customer Storefront</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
