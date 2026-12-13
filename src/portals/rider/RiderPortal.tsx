import React, { useState, useEffect } from 'react';
import { Bike, User, Lock, Mail, Phone, MapPin, CheckCircle2, Clock, AlertTriangle, ShieldAlert, LogOut, ArrowRight, Navigation, Compass, CheckCircle, RefreshCw, X, Shield, PhoneCall, Key } from 'lucide-react';
import { apiClient } from '../../api/client';
import { RiderApplicationWizard } from './RiderApplicationWizard';
import { RiderApplicationStatusDashboard } from './RiderApplicationStatusDashboard';
import { DigitalRiderIdCard } from './DigitalRiderIdCard';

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

const VEHICLE_TYPES = [
  'Motorcycle (Honda 125/70)',
  'Electric Scooter',
  'Bicycle',
  'Delivery Van / Pickup'
];
export function RiderPortal() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('qb_rider_token'));
  const [user, setUser] = useState<any>(() => {
    try {
      const saved = localStorage.getItem('qb_rider_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('REGISTER');

  // Login Form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Operational State
  const [profileData, setProfileData] = useState<any>(null);
  const [offers, setOffers] = useState<any[]>([]);
  const [availableDeliveries, setAvailableDeliveries] = useState<any[]>([]);
  const [availableMeta, setAvailableMeta] = useState<{ canAccept: boolean; reason: string | null; hasActiveDelivery: boolean }>({
    canAccept: false,
    reason: null,
    hasActiveDelivery: false
  });
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [reviewData, setReviewData] = useState<any>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);

  // (Old 4-digit PIN modal removed — delivery is now confirmed via 6-digit Buyer OTP)

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Two-Stage OTP State
  const [pickupOtps, setPickupOtps] = useState<Record<string, { otp?: string; expiresAt?: string; resendAvailableAt?: string }>>({});
  const [deliveryOtpInputs, setDeliveryOtpInputs] = useState<Record<string, string>>({});
  const [deliveryOtpVerifyingId, setDeliveryOtpVerifyingId] = useState<string | null>(null);
  const [deliveryOtpErrors, setDeliveryOtpErrors] = useState<Record<string, string>>({});

  const fetchRiderData = async () => {
    if (!token) return;
    setDataLoading(true);
    try {
      const meRes = await apiClient.get('/auth/me', token);
      if (meRes.success && meRes.data) {
        const u = meRes.data;
        const hasRiderRole = u.roles?.includes('RIDER') || u.role === 'RIDER';
        if (!hasRiderRole) {
          localStorage.removeItem('qb_rider_token');
          localStorage.removeItem('qb_rider_user');
          setToken(null);
          setUser(null);
          setError('Access Denied: Your account does not have rider privileges. Please apply as a delivery partner.');
          setDataLoading(false);
          return;
        }

        setUser(u);
        localStorage.setItem('qb_rider_user', JSON.stringify(u));
      }

      if (meRes.data?.riderAccount?.status === 'APPROVED' && meRes.data?.riderAccount?.verificationStatus === 'VERIFIED') {
        const [profRes, delivRes, offersRes, availRes, reviewRes] = await Promise.all([
          apiClient.get('/rider-portal/my-profile', token),
          apiClient.get('/rider-portal/my-deliveries', token),
          apiClient.get('/rider-portal/offers', token).catch(() => ({ data: [] })),
          apiClient.get('/rider-portal/available-deliveries', token).catch(() => ({ data: { deliveries: [], canAccept: false, reason: null, hasActiveDelivery: false } })),
          apiClient.get('/rider-portal/my-reviews', token).catch(() => ({ data: null }))
        ]);

        if (profRes.success) {
          setProfileData(profRes.data);
          setIsOnline(profRes.data.isOnline ?? true);
        }
        if (delivRes.success) {
          setDeliveries(delivRes.data);
          // Fetch Stage 1 Pickup OTP for any active pre-pickup runs
          const activePickups = (delivRes.data || []).filter((d: any) =>
            ['ACCEPTED', 'ARRIVED_AT_PICKUP'].includes(d.status)
          );
          if (activePickups.length > 0) {
            const otpEntries = await Promise.all(
              activePickups.map(async (d: any) => {
                try {
                  const oRes = await apiClient.get(`/otp/pickup/${d.fulfilmentOrderId}`, token);
                  return [d.fulfilmentOrderId, oRes.data];
                } catch {
                  return [d.fulfilmentOrderId, null];
                }
              })
            );
            setPickupOtps((prev) => {
              const next = { ...prev };
              for (const [fId, data] of otpEntries) {
                if (data) next[fId as string] = data;
              }
              return next;
            });
          }
        }
        if (offersRes.success) setOffers(offersRes.data);
        if (availRes.success && availRes.data) {
          setAvailableDeliveries(availRes.data.deliveries || []);
          setAvailableMeta({
            canAccept: Boolean(availRes.data.canAccept),
            reason: availRes.data.reason || null,
            hasActiveDelivery: Boolean(availRes.data.hasActiveDelivery)
          });
        }
        if (reviewRes.success) setReviewData(reviewRes.data);
      }
    } catch (err: any) {
      if (err.status === 401 || err.code === 'INVALID_TOKEN' || err.code === 'SESSION_INVALIDATED' || err.code === 'UNAUTHORIZED') {
        localStorage.removeItem('qb_rider_token');
        localStorage.removeItem('qb_rider_user');
        setToken(null);
        setUser(null);
        setError('Your rider session has expired. Please sign in again.');
      } else {
        setError(err.message || 'Failed to load rider data.');
      }
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchRiderData();
      // Auto-polling every 4 seconds for live offers and run progress
      const timer = setInterval(() => {
        fetchRiderData();
      }, 4000);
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

        if (!u.roles?.includes('RIDER') && u.role !== 'RIDER') {
          throw new Error('This account does not have rider privileges. Please apply as a delivery partner.');
        }

        localStorage.setItem('qb_rider_token', t);
        localStorage.setItem('qb_rider_user', JSON.stringify(u));
        setToken(t);
        setUser(u);
      }
    } catch (err: any) {
      setError(err.message || 'Rider login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleOnline = async () => {
    if (!token) return;
    try {
      const newStatus = !isOnline;
      await apiClient.put('/rider-portal/toggle-online', { isOnline: newStatus }, token);
      setIsOnline(newStatus);
      setActionSuccess(`Status updated: You are now ${newStatus ? 'ONLINE and receiving delivery offers' : 'OFFLINE'}`);
      fetchRiderData();
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to toggle availability.');
    }
  };

  // Accept FCFS Available Delivery
  const handleAcceptAvailableDelivery = async (fulfilmentOrderId: string) => {
    if (!token) return;
    setAcceptingId(fulfilmentOrderId);
    setError('');
    try {
      await apiClient.post(`/rider-portal/available-deliveries/${fulfilmentOrderId}/accept`, {}, token);
      setActionSuccess('Delivery accepted! Assigned to you under My Active Delivery.');
      await fetchRiderData();
      setTimeout(() => setActionSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Could not accept delivery. It may have already been assigned.');
      fetchRiderData();
    } finally {
      setAcceptingId(null);
    }
  };

  // Cancel Pre-Pickup Assignment
  const handleCancelAssignment = async (assignmentId: string) => {
    if (!token) return;
    const reason = prompt('Optional reason for cancelling pickup:', 'Unable to reach pickup point');
    if (reason === null) return;
    setCancellingId(assignmentId);
    setError('');
    try {
      await apiClient.post(`/rider-portal/deliveries/${assignmentId}/cancel`, { reason }, token);
      setActionSuccess('Assignment cancelled and returned to Available Deliveries.');
      await fetchRiderData();
      setTimeout(() => setActionSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to cancel assignment.');
    } finally {
      setCancellingId(null);
    }
  };

  // Accept Offer
  const handleAcceptOffer = async (offerId: string) => {
    if (!token) return;
    try {
      const res = await apiClient.post(`/rider-portal/offers/${offerId}/accept`, {}, token);
      setActionSuccess('Offer accepted! Dropoff address and customer details unlocked under Active Runs.');
      fetchRiderData();
      setTimeout(() => setActionSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to accept delivery offer.');
    }
  };

  // Decline Offer
  const handleDeclineOffer = async (offerId: string) => {
    if (!token) return;
    const reason = prompt('Please specify reason for declining offer (optional):', 'Distance too far / busy');
    if (reason === null) return;

    try {
      await apiClient.post(`/rider-portal/offers/${offerId}/decline`, { reason }, token);
      setActionSuccess('Offer declined. Delivery will be reallocated to another courier.');
      fetchRiderData();
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to decline offer.');
    }
  };

  // Update Delivery Run Progress (ARRIVED_AT_PICKUP, IN_TRANSIT, ARRIVED_AT_BUYER)
  const handleUpdateProgress = async (assignmentId: string, status: string) => {
    if (!token) return;
    try {
      await apiClient.put(
        `/rider-portal/deliveries/${assignmentId}/progress`,
        { status },
        token
      );
      setActionSuccess(`Delivery run updated to: ${status}`);
      fetchRiderData();
      setTimeout(() => setActionSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to progress delivery.');
    }
  };

  // Resend Stage 1 Pickup OTP
  const handleResendPickupOtp = async (fulfilmentOrderId: string) => {
    if (!token) return;
    try {
      const res = await apiClient.post(`/otp/pickup/${fulfilmentOrderId}/resend`, {}, token);
      if (res.success && res.data) {
        setPickupOtps((prev) => ({
          ...prev,
          [fulfilmentOrderId]: {
            ...prev[fulfilmentOrderId],
            otp: res.data.otp,
            expiresAt: res.data.expiresAt,
            resendAvailableAt: res.data.resendAvailableAt
          }
        }));
        setActionSuccess('Fresh 6-digit Pickup OTP generated.');
        setTimeout(() => setActionSuccess(''), 4000);
      }
    } catch (err: any) {
      setError(err.message || 'Could not resend Pickup OTP.');
    }
  };

  // Stage 2: Rider enters Buyer's 6-digit Delivery OTP
  const handleVerifyDeliveryOtp = async (fulfilmentOrderId: string) => {
    if (!token) return;
    const otp = (deliveryOtpInputs[fulfilmentOrderId] || '').trim();
    setDeliveryOtpErrors((prev) => ({ ...prev, [fulfilmentOrderId]: '' }));

    if (!/^\d{6}$/.test(otp)) {
      setDeliveryOtpErrors((prev) => ({
        ...prev,
        [fulfilmentOrderId]: 'Please enter the 6-digit Delivery OTP provided by the buyer.'
      }));
      return;
    }

    setDeliveryOtpVerifyingId(fulfilmentOrderId);
    try {
      const res = await apiClient.post(
        `/otp/delivery/${fulfilmentOrderId}/verify`,
        { otp },
        token
      );
      setActionSuccess(res.message || 'Delivery Successfully Confirmed! Order Status: DELIVERED');
      setDeliveryOtpInputs((prev) => ({ ...prev, [fulfilmentOrderId]: '' }));
      fetchRiderData();
      setTimeout(() => setActionSuccess(''), 6000);
    } catch (err: any) {
      setDeliveryOtpErrors((prev) => ({
        ...prev,
        [fulfilmentOrderId]: err.message || 'Delivery OTP verification failed.'
      }));
    } finally {
      setDeliveryOtpVerifyingId(null);
    }
  };

  const handleLogout = async () => {
    try {
      if (token) await apiClient.post('/auth/logout', {}, token);
    } catch {}
    localStorage.removeItem('qb_rider_token');
    localStorage.removeItem('qb_rider_user');
    setToken(null);
    setUser(null);
    setProfileData(null);
    setDeliveries([]);
    setOffers([]);
  };

  const riderStatus = user?.riderAccount?.status === 'APPROVED' && user?.riderAccount?.verificationStatus !== 'VERIFIED'
    ? 'UNVERIFIED'
    : user?.riderAccount?.status || 'PENDING';
  const hasSubmittedPendingApplication =
    riderStatus === 'PENDING' && Boolean(user?.riderAccount?.submittedAt);

  // Logged In Experience
  if (token && user) {
    return (
      <div className="min-h-screen bg-[#071326] text-white selection:bg-orange-500 selection:text-slate-950 pb-20">
        {/* Header */}
        <header className="bg-[#0B1E3B] border-b border-orange-500/20 px-6 py-3.5 flex flex-wrap items-center justify-between sticky top-0 z-30 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-blue-600 text-slate-950 font-black flex items-center justify-center text-lg shadow-lg shadow-orange-500/20">
              <Bike className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-base flex items-center gap-2">
                <span>{profileData?.fullName || user.riderAccount?.fullName || 'QuettaBazaar Fleet Partner'}</span>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                  riderStatus === 'APPROVED' ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' :
                  riderStatus === 'PENDING' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                  'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}>
                  {riderStatus}
                </span>
              </div>
              <div className="text-xs text-orange-400/80">
                Operating Zone: {user.riderAccount?.zone || 'Jinnah Road'} • Vehicle: {user.riderAccount?.plateNumber || 'Verified'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {riderStatus === 'APPROVED' && (
              <button
                onClick={handleToggleOnline}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                  isOnline
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
                <span>{isOnline ? 'On Duty (Online)' : 'Off Duty (Offline)'}</span>
              </button>
            )}

            <button
              onClick={fetchRiderData}
              disabled={dataLoading}
              className="p-2 rounded-xl bg-blue-950/80 border border-blue-800 text-orange-300 hover:text-white transition"
              title="Refresh Deliveries"
            >
              <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
            </button>

            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="px-3 py-1.5 rounded-xl bg-blue-950/80 border border-blue-800 hover:border-orange-600 text-orange-300 hover:text-white font-bold text-xs transition inline-flex items-center gap-1"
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
            <CheckCircle className="w-4 h-4 text-orange-400 flex-shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {error && (
          <div className="bg-rose-500/20 border-b border-rose-500/30 text-rose-300 px-6 py-2.5 text-xs font-bold flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')} className="hover:text-white">✕</button>
          </div>
        )}

        {hasSubmittedPendingApplication && (
          <RiderApplicationStatusDashboard token={token} />
        )}

        {/* Unsubmitted applications and existing resubmission flows */}
        {(riderStatus !== 'APPROVED' && !hasSubmittedPendingApplication) && (
          <div className="space-y-4">
            {riderStatus === 'REJECTED' && (
              <div className="max-w-4xl mx-auto px-4 pt-6">
                <div className="p-4 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
                  <span>Your rider application was rejected or suspended. Please contact Quetta Fleet Administration for details.</span>
                </div>
              </div>
            )}
            <RiderApplicationWizard token={token} onRefreshParent={fetchRiderData} />
          </div>
        )}

        {/* APPROVED (Operational Console) */}
        {riderStatus === 'APPROVED' && (
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
            {profileData?.riderCode && profileData?.qrVerifyToken && profileData?.idCardIssuedAt && (
              <section className="bg-[#0B1E3B] border border-[#FF7900]/30 rounded-3xl p-6 shadow-xl">
                <DigitalRiderIdCard
                  riderCode={profileData.riderCode}
                  fullName={profileData.fullName || user.riderAccount?.fullName}
                  zone={profileData.zone || user.riderAccount?.zone || 'Quetta'}
                  verificationStatus={profileData.verificationStatus || 'VERIFIED'}
                  idCardIssuedAt={profileData.idCardIssuedAt}
                  qrVerifyToken={profileData.qrVerifyToken}
                  token={token}
                />
              </section>
            )}
            {/* INCOMING DELIVERY OFFERS (High Priority Banner) */}
            {offers.length > 0 && (
              <div className="bg-gradient-to-r from-orange-950/90 via-[#0B254A] to-blue-950/90 border-2 border-orange-400 rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in duration-300">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-800/60 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-orange-400 animate-ping" />
                    <h3 className="text-base font-black text-white">
                      New Delivery Offer Dispatched ({offers.length})
                    </h3>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-orange-400 text-slate-950">
                    Action Required
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {offers.map((offer) => (
                    <div key={offer.offerId} className="p-4 rounded-2xl bg-[#061426] border border-orange-700/60 space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="text-[11px] text-slate-400 font-mono">Run #{offer.orderReference}</div>
                          <div className="font-extrabold text-white text-base mt-0.5">{offer.pickupShop}</div>
                          <div className="text-xs text-slate-400">{offer.pickupAddress}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-black text-emerald-400">PKR {offer.estimatedEarningPkr}</div>
                          <div className="text-[10px] text-orange-300 font-bold">Estimated Payout</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-[#091D36] p-2.5 rounded-xl border border-blue-900">
                        <div>
                          <span className="text-slate-400 text-[10px] block">DELIVERY AREA</span>
                          <span className="font-bold text-amber-300">{offer.deliveryZone}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] block">ESTIMATED RUN</span>
                          <span className="font-bold text-white">{offer.estimatedDistanceKm} km</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="text-xs text-amber-400 font-bold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 animate-pulse" />
                          <span>Expires in {offer.secondsRemaining}s</span>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => handleDeclineOffer(offer.offerId)}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition"
                          >
                            Decline
                          </button>
                          <button
                            onClick={() => handleAcceptOffer(offer.offerId)}
                            className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-orange-400 to-blue-500 hover:from-orange-300 hover:to-blue-400 text-slate-950 font-black text-xs transition shadow-lg shadow-orange-500/20"
                          >
                            Accept Delivery Run
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Offline Alert if rider is offline */}
            {!isOnline && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-400" />
                  <span>You are currently <strong>Offline</strong>. Toggle to <strong>On Duty</strong> in the top header to receive nearby orders.</span>
                </div>
                <button
                  onClick={handleToggleOnline}
                  className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs hover:bg-amber-300 transition"
                >
                  Go Online
                </button>
              </div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#0B1E3B] border border-blue-900/60 rounded-2xl p-5 shadow-lg">
                <div className="text-xs text-slate-400 font-bold uppercase">Active Runs</div>
                <div className="text-2xl font-black text-orange-400 mt-1">
                  {deliveries.filter((d) => d.status !== 'DELIVERED').length}
                </div>
                <div className="text-[11px] text-slate-400 mt-2 font-medium">In transit / pickup</div>
              </div>

              <div className="bg-[#0B1E3B] border border-blue-900/60 rounded-2xl p-5 shadow-lg">
                <div className="text-xs text-slate-400 font-bold uppercase">Completed Deliveries</div>
                <div className="text-2xl font-black text-white mt-1">{profileData?.completedTrips || 0}</div>
                <div className="text-[11px] text-emerald-400 mt-2 font-medium">Verified completed</div>
              </div>

              <div className="bg-[#0B1E3B] border border-blue-900/60 rounded-2xl p-5 shadow-lg">
                <div className="text-xs text-slate-400 font-bold uppercase">Rider Rating</div>
                <div className="text-2xl font-black text-amber-400 mt-1">
                  {Number(reviewData?.averageRating ?? profileData?.rating ?? 0).toFixed(1)} ★
                </div>
                <div className="text-[11px] text-slate-400 mt-2 font-medium">
                  {reviewData?.reviewCount ?? 0} reviews
                </div>
              </div>

              <div className="bg-[#0B1E3B] border border-blue-900/60 rounded-2xl p-5 shadow-lg">
                <div className="text-xs text-slate-400 font-bold uppercase">Total Earnings</div>
                <div className="text-2xl font-black text-emerald-400 mt-1">
                  PKR {Number(profileData?.totalEarningsPkr || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-2 font-medium">Direct settlement</div>
              </div>
            </div>

            <div className="bg-[#0B1E3B] border border-blue-900/60 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-blue-950 pb-4">
                <div>
                  <h3 className="text-lg font-black text-white">Customer Reviews</h3>
                  <p className="text-xs text-slate-400">Verified delivered-order feedback</p>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black text-amber-400">{Number(reviewData?.averageRating || 0).toFixed(1)} ★</div>
                  <div className="text-[11px] text-slate-400">{reviewData?.reviewCount || 0} reviews</div>
                </div>
              </div>
              {reviewData?.reviews?.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {reviewData.reviews.map((review: any) => (
                    <div key={review.id} className="rounded-2xl border border-blue-900/60 bg-[#101E3F] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-black text-amber-400">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
                        <span className="text-[10px] text-slate-400">{new Date(review.createdAt).toLocaleDateString()}</span>
                      </div>
                      <p className="mt-2 text-xs text-slate-200">{review.comment || 'No written comment.'}</p>
                      <div className="mt-3 text-[10px] font-bold text-slate-500">{review.customerName} • {review.orderNumber}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-slate-400">No customer reviews yet.</div>
              )}
            </div>

            {/* AVAILABLE DELIVERIES — FIRST-COME, FIRST-SERVED POOL */}
            <div className="bg-[#0B1E3B] border border-orange-500/40 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-950 pb-4">
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF7900] animate-pulse" />
                    <span>Available Deliveries</span>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#FF7900]/20 text-[#FF7900]">
                      {availableDeliveries.length} Ready
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    First-come, first-served across Quetta. First eligible rider to confirm gets the delivery.
                  </p>
                </div>
                {availableMeta.hasActiveDelivery && (
                  <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    Complete your active delivery before accepting another
                  </span>
                )}
              </div>

              {availableDeliveries.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No unassigned deliveries ready for pickup right now. Auto-refreshing every 4 seconds...
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {availableDeliveries.map((reqItem) => (
                    <div key={reqItem.fulfilmentOrderId} className="p-4 rounded-2xl bg-[#061A36] border border-blue-900/70 space-y-3">
                      <div className="flex justify-between items-start gap-3">
                        <div>
                          <div className="text-[11px] text-slate-400 font-mono">Ref #{reqItem.orderReference}</div>
                          <div className="font-extrabold text-white text-sm mt-0.5">{reqItem.pickupShop}</div>
                          <div className="text-[11px] text-slate-400">Pickup Area: <span className="text-slate-200 font-semibold">{reqItem.pickupArea}</span></div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-lg font-black text-emerald-400">PKR {reqItem.expectedEarningPkr}</div>
                          <div className="text-[10px] text-[#FF7900] font-bold uppercase">Rider Earning</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs bg-[#0B2450] p-2.5 rounded-xl border border-blue-900/60">
                        <div>
                          <span className="text-slate-400 text-[10px] block">PICKUP</span>
                          <span className="font-bold text-white">{reqItem.pickupArea}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] block">DELIVERY AREA</span>
                          <span className="font-bold text-amber-300">{reqItem.deliveryArea}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] block">DISTANCE</span>
                          <span className="font-bold text-slate-200">{reqItem.estimatedDistanceKm ? `${reqItem.estimatedDistanceKm} km` : '—'}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-400">
                          {reqItem.itemCount} item{reqItem.itemCount === 1 ? '' : 's'} • Buyer details unlock after acceptance
                        </span>
                        <button
                          onClick={() => handleAcceptAvailableDelivery(reqItem.fulfilmentOrderId)}
                          disabled={!availableMeta.canAccept || acceptingId === reqItem.fulfilmentOrderId}
                          className="px-4 py-2 rounded-xl bg-[#FF7900] hover:bg-orange-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-xs transition shadow-lg shadow-orange-500/20"
                        >
                          {acceptingId === reqItem.fulfilmentOrderId ? 'Accepting...' : 'Accept Delivery'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Deliveries List */}
            <div className="bg-[#0B1E3B] border border-blue-900/60 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-blue-950 pb-4">
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    <span>My Active Delivery & History</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300">
                      Rider Isolation
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">Pickup points, customer dropoff address, and step-by-step delivery progress</p>
                </div>
              </div>

              {deliveries.length === 0 ? (
                <div className="py-14 text-center text-slate-400 text-sm">
                  No deliveries currently assigned. Stay online to receive incoming delivery offers from merchants in your zone.
                </div>
              ) : (
                <div className="space-y-4">
                  {deliveries.map((d) => {
                    return (
                      <div key={d.id} className="p-5 rounded-2xl bg-[#08172E] border border-blue-900/60 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-950 pb-3">
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-orange-300 text-sm">
                              Run #{d.fulfilmentOrder?.fulfilmentNumber || d.id.slice(0, 8)}
                            </span>
                            <span className="text-xs text-slate-400">Order: {d.fulfilmentOrder?.order?.orderNumber}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase ${
                              d.status === 'DELIVERED' ? 'bg-emerald-500/20 text-emerald-400' :
                              d.status === 'ARRIVED_AT_BUYER' ? 'bg-cyan-500/20 text-cyan-300' :
                              d.status === 'IN_TRANSIT' ? 'bg-amber-500/20 text-amber-400' :
                              d.status === 'PICKED_UP' ? 'bg-blue-500/20 text-blue-400' :
                              d.status === 'ARRIVED_AT_PICKUP' ? 'bg-purple-500/20 text-purple-400' :
                              'bg-orange-500/20 text-orange-400'
                            }`}>
                              {d.status}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          {/* Pickup Info */}
                          <div className="p-3.5 rounded-xl bg-[#051020] border border-blue-950 space-y-1.5">
                            <div className="text-slate-400 font-bold flex items-center gap-1.5 text-[10px]">
                              <span className="w-2 h-2 rounded-full bg-amber-400" />
                              <span>1. PICKUP AT MERCHANT SHOP</span>
                            </div>
                            <div className="font-extrabold text-white text-sm">
                              {d.fulfilmentOrder?.shop?.shopName || 'Merchant Shop'}
                            </div>
                            <div className="text-slate-400">{d.fulfilmentOrder?.shop?.address}</div>
                            <div className="text-orange-400 font-semibold">{d.fulfilmentOrder?.shop?.zone}</div>
                          </div>

                          {/* Dropoff Info */}
                          <div className="p-3.5 rounded-xl bg-[#051020] border border-blue-950 space-y-1.5">
                            <div className="text-slate-400 font-bold flex items-center gap-1.5 text-[10px]">
                              <span className="w-2 h-2 rounded-full bg-emerald-400" />
                              <span>2. DROPOFF TO CUSTOMER</span>
                            </div>
                            <div className="font-extrabold text-white text-sm">
                              {d.fulfilmentOrder?.order?.customer?.fullName || 'Customer'}
                            </div>
                            <div className="text-slate-400">{d.fulfilmentOrder?.order?.deliveryAddressText}</div>
                            <div className="text-emerald-400 font-semibold">
                              Zone: {d.fulfilmentOrder?.order?.deliveryZone}
                            </div>
                            {d.fulfilmentOrder?.order?.orderNotes && (
                              <div className="text-amber-300 italic">"{d.fulfilmentOrder?.order?.orderNotes}"</div>
                            )}
                          </div>
                        </div>

                        {/* Stage 1: Pickup OTP Display (Rider shows to Merchant) */}
                        {(d.status === 'ACCEPTED' || d.status === 'ARRIVED_AT_PICKUP') && (() => {
                          const pOtp = pickupOtps[d.fulfilmentOrderId];
                          return (
                            <div className="p-4 rounded-2xl bg-[#061A36] border border-[#FF7900]/40 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <Key className="w-4 h-4 text-[#FF7900]" />
                                  <span className="text-xs font-black uppercase tracking-wider text-[#FF7900]">
                                    Stage 1 — Merchant Pickup OTP
                                  </span>
                                </div>
                                {pOtp?.expiresAt && (
                                  <span className="text-[11px] text-slate-400">
                                    Expires {new Date(pOtp.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="px-4 py-2 rounded-xl bg-[#0B2450] border border-orange-500/40 font-mono text-2xl font-black tracking-[0.35em] text-[#FF7900]">
                                  {pOtp?.otp || '••••••'}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleResendPickupOtp(d.fulfilmentOrderId)}
                                  className="px-3 py-2 rounded-xl bg-blue-950 hover:bg-blue-900 border border-blue-800 text-xs font-bold text-orange-300 transition"
                                >
                                  Resend Pickup OTP
                                </button>
                              </div>

                              <p className="text-[11px] text-slate-300">
                                Show this 6-digit Pickup OTP and your CNIC to <span className="font-bold text-white">{d.fulfilmentOrder?.shop?.shopName}</span>. The merchant will enter this code to release the parcel.
                              </p>
                            </div>
                          );
                        })()}

                        {/* Stage 2: Delivery Verification (Rider enters Buyer's Delivery OTP) */}
                        {(d.status === 'IN_TRANSIT' || d.status === 'ARRIVED_AT_BUYER') && (
                          <div className="p-4 rounded-2xl bg-[#061A36] border border-emerald-500/40 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/60 pb-2">
                              <div className="flex items-center gap-2">
                                <Shield className="w-4 h-4 text-emerald-400" />
                                <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
                                  DELIVERY VERIFICATION
                                </span>
                              </div>
                              <span className="text-[11px] font-bold text-slate-300">
                                Buyer: <span className="text-white">{d.fulfilmentOrder?.order?.customer?.fullName || 'Customer'}</span> • Status: <span className="text-emerald-300">{d.status === 'ARRIVED_AT_BUYER' ? 'Arrived at destination' : 'Out for delivery'}</span>
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={deliveryOtpInputs[d.fulfilmentOrderId] || ''}
                                onChange={(e) => setDeliveryOtpInputs((prev) => ({
                                  ...prev,
                                  [d.fulfilmentOrderId]: e.target.value.replace(/\D/g, '').slice(0, 6)
                                }))}
                                placeholder="Enter Buyer's 6-digit Delivery OTP"
                                className="flex-1 min-w-[200px] bg-[#0B2450] border border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm font-mono font-black tracking-[0.25em] text-emerald-300 placeholder:tracking-normal placeholder:font-sans placeholder:text-xs focus:outline-none focus:border-emerald-400"
                              />
                              <button
                                type="button"
                                disabled={deliveryOtpVerifyingId === d.fulfilmentOrderId}
                                onClick={() => handleVerifyDeliveryOtp(d.fulfilmentOrderId)}
                                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider transition"
                              >
                                {deliveryOtpVerifyingId === d.fulfilmentOrderId ? 'Verifying...' : 'VERIFY DELIVERY'}
                              </button>
                            </div>

                            {deliveryOtpErrors[d.fulfilmentOrderId] && (
                              <div className="text-[11px] font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                                {deliveryOtpErrors[d.fulfilmentOrderId]}
                              </div>
                            )}

                            <p className="text-[11px] text-slate-400">
                              Ask the buyer for their 6-digit Delivery OTP after handing over the parcel. Order status changes to DELIVERED automatically upon verification.
                            </p>
                          </div>
                        )}

                        {/* Progression Action Steps */}
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-blue-950">
                          {['ASSIGNED', 'ACCEPTED', 'ARRIVED_AT_PICKUP'].includes(d.status) && (
                            <button
                              onClick={() => handleCancelAssignment(d.id)}
                              disabled={cancellingId === d.id}
                              className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-bold text-xs transition"
                            >
                              {cancellingId === d.id ? 'Cancelling...' : 'Cancel Assignment'}
                            </button>
                          )}

                          {d.status === 'ACCEPTED' && (
                            <button
                              onClick={() => handleUpdateProgress(d.id, 'ARRIVED_AT_PICKUP')}
                              className="px-4 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-black text-xs transition"
                            >
                              1. Arrived at Merchant Pickup
                            </button>
                          )}

                          {d.status === 'ARRIVED_AT_PICKUP' && (
                            <span className="text-xs text-amber-300 font-bold px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                              Awaiting Merchant Pickup OTP & CNIC Verification
                            </span>
                          )}

                          {d.status === 'PICKED_UP' && (
                            <button
                              onClick={() => handleUpdateProgress(d.id, 'IN_TRANSIT')}
                              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition"
                            >
                              2. Out for Delivery (Send Buyer Delivery OTP)
                            </button>
                          )}

                          {d.status === 'IN_TRANSIT' && (
                            <button
                              onClick={() => handleUpdateProgress(d.id, 'ARRIVED_AT_BUYER')}
                              className="px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs transition"
                            >
                              3. Arrived at Buyer Destination
                            </button>
                          )}

                          {d.status === 'DELIVERED' && (
                            <span className="text-emerald-400 font-bold text-xs flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 rounded-xl">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Delivery Successfully Confirmed! Order Status: DELIVERED</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>
        )}

        {/* Old 4-digit PIN modal removed — delivery is now confirmed via 6-digit Buyer OTP in the Rider Portal delivery card */}
      </div>
    );
  }

  // Not Logged In: Rider Registration Wizard (Default) or Rider Sign In
  if (mode === 'REGISTER') {
    return (
      <div className="min-h-screen bg-[#071326] text-white selection:bg-orange-500 selection:text-slate-950 pb-20">
        {/* Navigation Bar */}
        <header className="bg-[#0B1E3B] border-b border-orange-500/20 px-6 py-4 flex flex-wrap items-center justify-between sticky top-0 z-30 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-blue-600 text-slate-950 font-black flex items-center justify-center text-lg shadow-lg shadow-orange-500/20">
              <Bike className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-base flex items-center gap-2">
                <span>QuettaBazaar</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider bg-orange-500/20 text-orange-400 border border-orange-500/30">
                  Fleet Registration
                </span>
              </div>
              <div className="text-xs text-orange-400/80">
                Official Multi-Step Delivery Partner Application
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="px-3.5 py-1.5 rounded-xl bg-blue-950/80 border border-blue-800 hover:border-orange-500 text-orange-300 hover:text-white font-bold text-xs transition inline-flex items-center gap-1"
            >
              <span>← Storefront</span>
            </a>

            <button
              onClick={() => { setMode('LOGIN'); setError(''); }}
              className="px-4 py-1.5 rounded-xl bg-[#FF7900] hover:bg-orange-500 text-[#061A36] font-black text-xs transition shadow-md shadow-orange-500/20 flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5" />
              <span>Rider Sign In</span>
            </button>
          </div>
        </header>

        {/* Multi-Step Application Wizard */}
        <main className="max-w-5xl mx-auto px-4 py-4">
          <RiderApplicationWizard
            onTokenAcquired={(newToken, newUser) => {
              setToken(newToken);
              setUser(newUser);
            }}
            onSwitchToLogin={() => setMode('LOGIN')}
          />
        </main>
      </div>
    );
  }

  // Not Logged In: Rider Sign In Experience
  return (
    <div className="min-h-screen bg-[#071326] flex flex-col lg:flex-row text-white selection:bg-orange-500 selection:text-slate-950">
      <div className="lg:w-1/2 p-8 sm:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-blue-900/40 relative overflow-hidden bg-gradient-to-br from-[#0B1E3B] via-[#081830] to-[#050F20]">
        <div className="absolute top-1/4 -left-20 w-80 h-80 rounded-full bg-orange-500/10 blur-3xl pointer-events-none" />

        <div className="flex items-center gap-3 relative z-10">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-blue-600 text-slate-950 font-black text-xl flex items-center justify-center shadow-lg shadow-orange-500/20">
            <Bike className="w-6 h-6" />
          </div>
          <div>
            <div className="font-extrabold text-2xl tracking-tight text-white flex items-center gap-2">
              QuettaBazaar
              <span className="text-[10px] font-bold px-2 py-0.5 bg-orange-500/20 text-orange-400 rounded-full border border-orange-500/30">
                Fleet Partner Hub
              </span>
            </div>
            <div className="text-xs text-orange-400/90 font-medium">Delivery Operations & Dispatch Console</div>
          </div>
        </div>

        <div className="my-10 space-y-6 max-w-lg relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-300 text-xs font-bold">
            <Compass className="w-4 h-4" />
            <span>Automated Courier Offers & Dispatch</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Receive orders in your zone with zero downtime.
          </h1>

          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Real-time delivery offers, 5-stage run progression, transparent payouts per trip, and PIN-secured handoffs.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="p-3.5 rounded-xl bg-blue-950/60 border border-blue-900">
              <div className="font-black text-orange-400 text-lg">90s Offers</div>
              <div className="text-xs text-slate-400">Accept or decline on the go</div>
            </div>
            <div className="p-3.5 rounded-xl bg-blue-950/60 border border-blue-900">
              <div className="font-black text-emerald-400 text-lg">Instant Settlement</div>
              <div className="text-xs text-slate-400">Delivery fees credited immediately</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-orange-500/60 relative z-10">
          QuettaBazaar Multi-Vendor Platform • Rider Fleet Portal v2.0
        </div>
      </div>

      <div className="lg:w-1/2 p-6 sm:p-14 flex items-center justify-center bg-[#071326]">
        <div className="w-full max-w-md bg-[#0B1E3B]/90 border border-blue-900/60 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-xl">
          <div className="flex border-b border-blue-900 pb-4 mb-6">
            <button
              onClick={() => { setMode('LOGIN'); setError(''); }}
              className="flex-1 pb-2 font-black text-sm text-orange-400 border-b-2 border-orange-400 transition"
            >
              Rider Sign In
            </button>
            <button
              onClick={() => { setMode('REGISTER'); setError(''); }}
              className="flex-1 pb-2 font-black text-sm text-slate-400 hover:text-white transition"
            >
              Join Delivery Fleet
            </button>
          </div>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400" />
              <div>{error}</div>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Rider Email or Phone
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-orange-500/60 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="rider@example.com"
                  className="w-full bg-[#071326] border border-blue-900 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-orange-400 transition"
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
                  className="w-full bg-[#071326] border border-blue-900 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-orange-400 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-gradient-to-r from-orange-500 to-blue-600 hover:from-orange-400 hover:to-blue-500 text-slate-950 font-black rounded-xl shadow-lg shadow-orange-500/20 transition flex items-center justify-center gap-2 text-sm disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : 'Sign In to Rider Fleet'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-blue-900 text-center space-y-3">
            <button
              type="button"
              onClick={() => { setMode('REGISTER'); setError(''); }}
              className="text-xs text-[#FF7900] hover:text-orange-400 font-bold transition flex items-center justify-center gap-1.5 w-full"
            >
              <span>New to QuettaBazaar? Open Rider Application Wizard →</span>
            </button>

            <div>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  window.history.pushState(null, '', '/');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                className="text-xs text-slate-400 hover:text-slate-300 font-semibold transition inline-flex items-center gap-1.5"
              >
                <span>← Return to Customer Storefront</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
