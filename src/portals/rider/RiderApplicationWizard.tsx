import React, { useEffect, useState } from 'react';
import {
  User,
  CreditCard,
  Bike,
  Wallet,
  Upload,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  ArrowRight,
  ArrowLeft,
  Save,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff
} from 'lucide-react';
import { apiClient } from '../../api/client';

interface RiderApplicationWizardProps {
  token?: string | null;
  onRefreshParent?: () => void;
  onTokenAcquired?: (token: string, user: any) => void;
  onSwitchToLogin?: () => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];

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

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      reject(new Error('Invalid file type. Allowed: JPEG, PNG, WEBP, PDF.'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('File size must be 5 MB or smaller.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function calcAgeFromDob(dobStr: string): number | null {
  if (!dobStr) return null;
  const d = new Date(dobStr);
  if (isNaN(d.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age;
}

export function RiderApplicationWizard({
  token: propToken,
  onRefreshParent,
  onTokenAcquired,
  onSwitchToLogin
}: RiderApplicationWizardProps) {
  const [activeToken, setActiveToken] = useState<string | null>(() => propToken || localStorage.getItem('qb_rider_token') || null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [appData, setAppData] = useState<any>(null);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);

  // Step 1: Personal Info
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [residentialAddress, setResidentialAddress] = useState('');
  const [zone, setZone] = useState('Jinnah Road');
  const [profilePhoto, setProfilePhoto] = useState('');

  // Step 2: Identity Verification
  const [cnicNumber, setCnicNumber] = useState('');
  const [cnicFront, setCnicFront] = useState('');
  const [cnicBack, setCnicBack] = useState('');
  const [licenceNumber, setLicenceNumber] = useState('');
  const [licenceExpiry, setLicenceExpiry] = useState('');
  const [licenceFront, setLicenceFront] = useState('');
  const [licenceBack, setLicenceBack] = useState('');

  // Step 3: Motorcycle Info
  const [motorcycleMake, setMotorcycleMake] = useState('Honda');
  const [motorcycleModel, setMotorcycleModel] = useState('CG 125');
  const [motorcycleYear, setMotorcycleYear] = useState('2023');
  const [isRegistered, setIsRegistered] = useState(true);
  const [plateNumber, setPlateNumber] = useState('');
  const [ownershipType, setOwnershipType] = useState<'PERSONALLY_OWNED' | 'FAMILY_OWNED' | 'RENTED'>('PERSONALLY_OWNED');
  const [registrationDoc, setRegistrationDoc] = useState('');

  // Step 4: Payment Submission & Final Application Submission
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [selectedPayMethod, setSelectedPayMethod] = useState<'EASYPAISA' | 'JAZZCASH' | 'BANK_TRANSFER'>('EASYPAISA');
  const [transactionId, setTransactionId] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptImage, setReceiptImage] = useState('');

  const computedAge = calcAgeFromDob(dateOfBirth);

  // Sync token if prop updates
  useEffect(() => {
    if (propToken && propToken !== activeToken) {
      setActiveToken(propToken);
    }
  }, [propToken]);

  const loadApplication = async () => {
    setLoading(true);
    try {
      const calls: Promise<any>[] = [apiClient.get('/rider-onboarding/payment-methods')];
      if (activeToken) {
        calls.push(apiClient.get('/rider-onboarding/my-application', activeToken));
      }

      const [payRes, appRes] = await Promise.all(calls);

      if (payRes?.success && payRes.data?.methods) {
        setPaymentMethods(payRes.data.methods);
      }

      if (appRes?.success && appRes.data) {
        const d = appRes.data;
        setAppData(d);
        if (d.fullName) setFullName(d.fullName);
        if (d.fatherName) setFatherName(d.fatherName);
        if (d.dateOfBirth) setDateOfBirth(String(d.dateOfBirth).slice(0, 10));
        if (d.phone) setPhone(d.phone);
        if (d.email) setEmail(d.email);
        if (d.residentialAddress) setResidentialAddress(d.residentialAddress);
        if (d.zone) setZone(d.zone);
        if (d.licenceNumber) setLicenceNumber(d.licenceNumber);
        if (d.licenceExpiry) setLicenceExpiry(String(d.licenceExpiry).slice(0, 10));
        if (d.motorcycleMake) setMotorcycleMake(d.motorcycleMake);
        if (d.motorcycleModel) setMotorcycleModel(d.motorcycleModel);
        if (d.motorcycleYear) setMotorcycleYear(String(d.motorcycleYear));
        if (d.isRegistered !== undefined) setIsRegistered(Boolean(d.isRegistered));
        if (d.plateNumber && d.plateNumber !== 'PENDING' && d.plateNumber !== 'UNREGISTERED') {
          setPlateNumber(d.plateNumber);
        }
        if (d.ownershipType) setOwnershipType(d.ownershipType);

        if (d.submittedAt && d.status !== 'DRAFT' && d.status !== 'DOCUMENTS_REQUIRED') {
          setStep(4);
        }
      }
    } catch (err: any) {
      // Non-fatal if public visitor
      if (activeToken) {
        setError(err.message || 'Failed to load application state.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplication();
  }, [activeToken]);

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      setter(dataUrl);
    } catch (err: any) {
      setError(err.message || 'Invalid file selected.');
    }
  };

  // Helper to ensure rider account exists before onboarding API calls
  const ensureRiderSession = async (): Promise<string> => {
    if (activeToken) return activeToken;

    // Check if customer session exists
    const customerToken = localStorage.getItem('qb_token') || localStorage.getItem('qb_customer_token');
    if (customerToken) {
      try {
        const applyRes = await apiClient.post(
          '/riders/apply',
          {
            fullName: fullName.trim() || 'Fleet Delivery Rider',
            zone,
            vehicleType: `${motorcycleMake} ${motorcycleModel}`,
            plateNumber: isRegistered ? (plateNumber.trim() || 'PENDING') : 'UNREGISTERED',
            cnicMasked: cnicNumber.trim() || undefined
          },
          customerToken
        );
        if (applyRes.success) {
          localStorage.setItem('qb_rider_token', customerToken);
          setActiveToken(customerToken);
          const meRes = await apiClient.get('/auth/me', customerToken);
          onTokenAcquired?.(customerToken, meRes?.data || { role: 'RIDER' });
          return customerToken;
        }
      } catch (err: any) {
        // Fall back to new registration if customer apply fails
      }
    }

    // Require password for new registration
    if (!email.trim() || !phone.trim() || !fullName.trim()) {
      throw new Error('Please fill Full Name, Mobile Number, and Email Address to continue.');
    }
    if (!password.trim() || password.length < 6) {
      throw new Error('Please create a password (at least 6 characters) to secure your rider account.');
    }

    const regRes = await apiClient.post('/auth/register-rider', {
      email: email.trim(),
      phone: phone.trim(),
      password: password.trim(),
      fullName: fullName.trim(),
      zone,
      vehicleType: `${motorcycleMake} ${motorcycleModel}`,
      plateNumber: isRegistered ? (plateNumber.trim() || 'PENDING') : 'UNREGISTERED',
      cnicMasked: cnicNumber.trim() || undefined
    });

    if (!regRes.success || !regRes.data?.accessToken) {
      throw new Error(regRes.message || 'Failed to initialize rider account.');
    }

    const newToken = regRes.data.accessToken;
    const newUser = regRes.data.user;
    localStorage.setItem('qb_rider_token', newToken);
    localStorage.setItem('qb_rider_user', JSON.stringify(newUser));
    setActiveToken(newToken);
    onTokenAcquired?.(newToken, newUser);
    return newToken;
  };

  const handleApplyWithExistingCustomer = async () => {
    setError('');
    setSaving(true);
    try {
      const customerToken = localStorage.getItem('qb_token') || localStorage.getItem('qb_customer_token');
      if (!customerToken) {
        throw new Error('No active customer session found in this browser. Please fill the registration form below.');
      }
      const applyRes = await apiClient.post(
        '/riders/apply',
        {
          fullName: fullName.trim() || 'Fleet Delivery Rider',
          zone,
          vehicleType: `${motorcycleMake} ${motorcycleModel}`,
          plateNumber: isRegistered ? (plateNumber.trim() || 'PENDING') : 'PENDING'
        },
        customerToken
      );

      if (applyRes.success) {
        localStorage.setItem('qb_rider_token', customerToken);
        setActiveToken(customerToken);
        const meRes = await apiClient.get('/auth/me', customerToken);
        const u = meRes.data || { role: 'RIDER', riderAccount: applyRes.rider };
        localStorage.setItem('qb_rider_user', JSON.stringify(u));
        onTokenAcquired?.(customerToken, u);
        setSuccessMsg('Rider privileges linked to your customer account! Please complete your details below.');
        await loadApplication();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to link customer account.');
    } finally {
      setSaving(false);
    }
  };

  const validateStep1 = () => {
    if (!fullName.trim()) throw new Error('Full Name is required.');
    if (!fatherName.trim()) throw new Error("Father's Name is required.");
    if (!dateOfBirth) throw new Error('Date of Birth is required.');
    if (computedAge !== null && computedAge < 18) {
      throw new Error('Riders must be at least 18 years old to apply.');
    }
    if (!phone.trim()) throw new Error('Mobile Number is required.');
    if (!email.trim()) throw new Error('Email Address is required.');
    if (!residentialAddress.trim()) throw new Error('Residential Address is required.');
  };

  const validateStep2 = () => {
    if (!cnicNumber.trim()) throw new Error('CNIC Number is required.');
    if (!licenceNumber.trim()) throw new Error('Driving Licence Number is required.');
    if (!licenceExpiry) throw new Error('Licence Expiry Date is required.');
    const exp = new Date(licenceExpiry);
    if (exp <= new Date()) throw new Error('Driving licence has expired. A valid licence is required.');
  };

  const validateStep3 = () => {
    if (!motorcycleMake.trim()) throw new Error('Motorcycle Manufacturer is required.');
    if (!motorcycleModel.trim()) throw new Error('Motorcycle Model is required.');
    if (!motorcycleYear) throw new Error('Motorcycle Model Year is required.');
    if (isRegistered && !plateNumber.trim()) {
      throw new Error('Registration / Plate Number is required for registered motorcycles.');
    }
  };

  const handleNextStep = (targetStep: 1 | 2 | 3 | 4) => {
    setError('');
    try {
      if (targetStep === 2) {
        validateStep1();
      } else if (targetStep === 3) {
        validateStep1();
        validateStep2();
      }
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveOrSubmit = async (submitMode: 'DRAFT' | 'SUBMIT') => {
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      // Validate full application if submitting
      if (submitMode === 'SUBMIT') {
        validateStep1();
        validateStep2();
        validateStep3();
      }

      const validToken = await ensureRiderSession();

      const res = await apiClient.post(
        '/rider-onboarding/submit-application',
        {
          submitMode,
          fullName: fullName.trim(),
          fatherName: fatherName.trim(),
          dateOfBirth: dateOfBirth || undefined,
          residentialAddress: residentialAddress.trim(),
          zone,
          profilePhoto: profilePhoto || undefined,
          cnicNumber: cnicNumber.trim() || undefined,
          cnicFront: cnicFront || undefined,
          cnicBack: cnicBack || undefined,
          licenceNumber: licenceNumber.trim() || undefined,
          licenceExpiry: licenceExpiry || undefined,
          licenceFront: licenceFront || undefined,
          licenceBack: licenceBack || undefined,
          motorcycleMake: motorcycleMake.trim(),
          motorcycleModel: motorcycleModel.trim(),
          motorcycleYear: motorcycleYear ? Number(motorcycleYear) : undefined,
          isRegistered,
          plateNumber: isRegistered ? (plateNumber.trim() || 'PENDING') : 'UNREGISTERED',
          ownershipType,
          registrationDoc: registrationDoc || undefined
        },
        validToken
      );

      if (res.success) {
        setSuccessMsg(
          submitMode === 'DRAFT'
            ? `Draft saved successfully (Application Ref: ${res.data.applicationRef}).`
            : `Application submitted successfully! Reference: ${res.data.applicationRef} (Status: PENDING)`
        );
        await loadApplication();
        onRefreshParent?.();
        if (submitMode === 'SUBMIT') {
          setStep(4);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to save application.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeToken) {
      setError('Please sign in or submit your registration first.');
      return;
    }
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const res = await apiClient.post(
        '/rider-onboarding/submit-payment',
        {
          paymentMethod: selectedPayMethod,
          transactionId: transactionId.trim(),
          paymentDate,
          receiptImage
        },
        activeToken
      );
      if (res.success) {
        setSuccessMsg('PKR 5,000 payment receipt submitted for administrative verification.');
        setTransactionId('');
        setReceiptImage('');
        await loadApplication();
        onRefreshParent?.();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to submit payment receipt.');
    } finally {
      setSaving(false);
    }
  };

  const hasExistingCustomerToken = Boolean(
    !activeToken && (localStorage.getItem('qb_token') || localStorage.getItem('qb_customer_token'))
  );

  const stepsMeta = [
    { id: 1, title: 'Personal Info', subtitle: 'Name, DOB & Contact', icon: User },
    { id: 2, title: 'Identity & Licence', subtitle: 'CNIC & Driving Licence', icon: CreditCard },
    { id: 3, title: 'Motorcycle Info', subtitle: 'Vehicle & Registration', icon: Bike },
    { id: 4, title: 'Registration Fee', subtitle: 'PKR 5,000 & Status', icon: Wallet }
  ] as const;

  const docs = appData?.documentsUploaded || {};

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* Top Header Card */}
      <div className="bg-[#0B2450] border border-[#FF7900]/40 rounded-3xl p-6 shadow-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF7900] animate-pulse" />
            <span className="text-[11px] font-black uppercase tracking-wider text-[#FF7900]">
              Official Fleet Onboarding & Verification System
            </span>
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            Rider Registration & Identity Verification
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Complete the 4-step professional onboarding process to receive your official QuettaBazaar Digital Rider ID card and join our verified delivery fleet.
          </p>
        </div>

        <div className="flex flex-col items-end gap-2">
          {appData?.applicationRef ? (
            <div className="text-right">
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Application Ref</div>
              <div className="text-sm font-black font-mono text-[#FF7900] bg-[#061A36] px-3 py-1 rounded-xl border border-slate-700">
                {appData.applicationRef}
              </div>
              <div className="mt-1">
                <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                  appData.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' :
                  appData.status === 'PENDING' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' :
                  'bg-blue-500/20 text-blue-400 border-blue-500/40'
                }`}>
                  Status: {appData.status}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-right">
              <span className="text-xs font-black px-3 py-1 rounded-full bg-[#FF7900]/20 text-[#FF7900] border border-[#FF7900]/40">
                Step {step} of 4
              </span>
              {onSwitchToLogin && !activeToken && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={onSwitchToLogin}
                    className="text-xs text-slate-300 hover:text-white underline font-semibold transition"
                  >
                    Already registered? Sign In →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Existing Customer Account Quick Apply Notice */}
      {hasExistingCustomerToken && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-950/80 to-[#0B2450] border border-orange-500/40 shadow-xl flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 max-w-xl">
            <div className="text-xs font-black text-orange-300 flex items-center gap-1.5">
              <Bike className="w-4 h-4 text-orange-400" />
              <span>Customer Account Detected in Browser</span>
            </div>
            <p className="text-[11px] text-slate-300">
              You are currently signed in as a buyer. You can link your existing customer account directly to apply as a rider without creating a separate password.
            </p>
          </div>
          <button
            type="button"
            onClick={handleApplyWithExistingCustomer}
            disabled={saving}
            className="px-4 py-2 bg-gradient-to-r from-[#FF7900] to-orange-600 hover:from-orange-400 hover:to-orange-500 text-slate-950 font-black rounded-xl text-xs transition shadow-md"
          >
            {saving ? 'Linking...' : 'Apply with Current Customer Account'}
          </button>
        </div>
      )}

      {/* 4-Step Progress Indicator */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {stepsMeta.map((s) => {
          const Icon = s.icon;
          const active = step === s.id;
          const completed = (appData?.submittedAt && appData?.status !== 'DRAFT') || step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => handleNextStep(s.id as any)}
              className={`p-3.5 rounded-2xl border text-left transition relative overflow-hidden ${
                active
                  ? 'bg-gradient-to-br from-[#FF7900] to-orange-600 text-slate-950 border-[#FF7900] font-black shadow-lg shadow-orange-500/20'
                  : completed
                  ? 'bg-[#0B2450] text-emerald-300 border-emerald-500/30 hover:border-emerald-500/60 font-bold'
                  : 'bg-[#0B2450] text-slate-300 border-slate-700/80 hover:border-[#FF7900]/40 font-bold'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-slate-950' : completed ? 'text-emerald-400' : 'text-[#FF7900]'}`} />
                  <span className={`text-[10px] uppercase tracking-wider font-extrabold ${active ? 'text-slate-900' : 'opacity-70'}`}>
                    Step {s.id}
                  </span>
                </div>
                {completed && !active && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
              </div>
              <div className="text-xs font-black leading-tight">
                {s.title}
              </div>
              <div className={`text-[10px] mt-0.5 truncate ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                {s.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Global Alerts */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-3 animate-in fade-in duration-200">
          <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400" />
          <div className="flex-1">{error}</div>
          <button type="button" onClick={() => setError('')} className="text-rose-400 hover:text-white font-black">✕</button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-3 animate-in fade-in duration-200">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
          <div className="flex-1">{successMsg}</div>
          <button type="button" onClick={() => setSuccessMsg('')} className="text-emerald-400 hover:text-white font-black">✕</button>
        </div>
      )}

      {/* STEP 1: PERSONAL INFORMATION */}
      {step === 1 && (
        <div className="bg-[#0B2450] border border-slate-700/80 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="border-b border-white/10 pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-white">Step 1 — Personal Information</h3>
              <p className="text-xs text-slate-300">Enter your official personal and residential details as stated on your CNIC.</p>
            </div>
            <span className="text-[10px] text-orange-400 font-bold uppercase tracking-wider bg-orange-500/10 px-2.5 py-1 rounded-full border border-orange-500/20">
              * Required Fields
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Muhammad Tariq"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Father's Name *</label>
              <input
                type="text"
                required
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                placeholder="e.g. Haji Abdul Karim"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">
                Date of Birth * {computedAge !== null && (
                  <span className={`ml-1 font-black ${computedAge >= 18 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    (Age: {computedAge} yrs {computedAge < 18 ? '— Min 18 Required' : '✓'})
                  </span>
                )}
              </label>
              <input
                type="date"
                required
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Operating Zone *</label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              >
                {QUETTA_ZONES.map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Mobile Number *</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={Boolean(activeToken && appData?.phone)}
                placeholder="0312 1234567"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs disabled:opacity-60 focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Email Address *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={Boolean(activeToken && appData?.email)}
                placeholder="tariq.rider@example.pk"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs disabled:opacity-60 focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>
          </div>

          {!activeToken && (
            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Create Account Password *</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Used to log in to your rider fleet console.</p>
            </div>
          )}

          <div>
            <label className="block text-slate-200 text-xs font-bold mb-1.5">Residential Address *</label>
            <textarea
              rows={2}
              required
              value={residentialAddress}
              onChange={(e) => setResidentialAddress(e.target.value)}
              placeholder="House #, Street name, Sector / Area, Quetta"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
            />
          </div>

          <div>
            <label className="block text-slate-200 text-xs font-bold mb-1.5">
              Profile Photograph * {docs.profilePhoto && <span className="text-emerald-400 text-[11px] ml-1">(Saved in System ✓)</span>}
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <label className="px-4 py-2.5 rounded-xl bg-[#061A36] border border-[#FF7900]/50 text-[#FF7900] font-bold text-xs cursor-pointer inline-flex items-center gap-2 hover:bg-[#FF7900]/10 transition">
                <Upload className="w-4 h-4" />
                <span>Upload Clear Photograph (Max 5MB)</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileChange(e, setProfilePhoto)}
                />
              </label>
              {profilePhoto && (
                <div className="flex items-center gap-2 bg-[#061A36] px-3 py-1.5 rounded-xl border border-slate-700">
                  <img src={profilePhoto} alt="Profile Preview" className="w-12 h-12 rounded-lg object-cover border border-[#FF7900]" />
                  <span className="text-[11px] text-emerald-400 font-bold">Photo Attached ✓</span>
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">This official photo will appear on your QuettaBazaar Digital Rider ID card.</p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => handleSaveOrSubmit('DRAFT')}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <Save className="w-4 h-4 text-slate-400" />
              <span>{saving ? 'Saving...' : 'Save Draft'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNextStep(2)}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#FF7900] to-orange-600 hover:from-orange-400 hover:to-orange-500 text-slate-950 font-black text-xs inline-flex items-center gap-2 shadow-lg shadow-orange-500/20 transition"
            >
              <span>Continue to Step 2: Identity Verification</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: IDENTITY & DRIVING LICENCE */}
      {step === 2 && (
        <div className="bg-[#0B2450] border border-slate-700/80 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="border-b border-white/10 pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-white">Step 2 — Identity & Driving Licence Verification</h3>
              <p className="text-xs text-slate-300">Upload clear front and back photos of your original CNIC and valid Driving Licence.</p>
            </div>
            <span className="text-[10px] text-orange-400 font-bold uppercase tracking-wider bg-orange-500/10 px-2.5 py-1 rounded-full border border-orange-500/20">
              * Required Documents
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">
                CNIC Number (13 Digits) *
              </label>
              <input
                type="text"
                required
                value={cnicNumber}
                onChange={(e) => setCnicNumber(e.target.value)}
                placeholder="54400-1234567-1"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              />
              {appData?.cnicMasked && (
                <div className="text-[10px] text-cyan-400 font-mono mt-1">Encrypted on file: {appData.cnicMasked}</div>
              )}
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Driving Licence Number *</label>
              <input
                type="text"
                required
                value={licenceNumber}
                onChange={(e) => setLicenceNumber(e.target.value)}
                placeholder="e.g. QTA-DL-88421"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Licence Expiry Date *</label>
              <input
                type="date"
                required
                value={licenceExpiry}
                onChange={(e) => setLicenceExpiry(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>
          </div>

          {/* Document Uploads Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { label: 'CNIC Front Photograph *', preview: cnicFront, setter: setCnicFront, uploaded: docs.cnicFront },
              { label: 'CNIC Back Photograph *', preview: cnicBack, setter: setCnicBack, uploaded: docs.cnicBack },
              { label: 'Driving Licence Front *', preview: licenceFront, setter: setLicenceFront, uploaded: docs.licenceFront },
              { label: 'Driving Licence Back *', preview: licenceBack, setter: setLicenceBack, uploaded: docs.licenceBack }
            ].map((doc, idx) => (
              <div key={idx} className="p-4 rounded-2xl bg-[#061A36] border border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 text-xs">{doc.label}</span>
                  {doc.uploaded && (
                    <span className="text-[10px] font-black text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                      Saved ✓
                    </span>
                  )}
                </div>

                <label className="w-full py-2.5 px-3 rounded-xl bg-[#0B2450] border border-slate-700 hover:border-[#FF7900]/50 text-slate-300 font-semibold text-xs cursor-pointer flex items-center justify-center gap-2 transition">
                  <Upload className="w-3.5 h-3.5 text-[#FF7900]" />
                  <span>Choose Image or PDF (Max 5MB)</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => handleFileChange(e, doc.setter)}
                  />
                </label>

                {doc.preview && doc.preview.startsWith('data:image') && (
                  <div className="relative">
                    <img
                      src={doc.preview}
                      alt={doc.label}
                      className="w-full h-32 object-cover rounded-xl border border-slate-700 shadow-md"
                    />
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 bg-black/75 text-emerald-300 font-bold text-[10px] rounded-md">
                      Preview Ready
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => handleNextStep(1)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: Personal Info</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSaveOrSubmit('DRAFT')}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center gap-2 transition"
              >
                <Save className="w-4 h-4 text-slate-400" />
                <span>{saving ? 'Saving...' : 'Save Draft'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleNextStep(3)}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#FF7900] to-orange-600 hover:from-orange-400 hover:to-orange-500 text-slate-950 font-black text-xs inline-flex items-center gap-2 shadow-lg shadow-orange-500/20 transition"
              >
                <span>Continue to Step 3: Motorcycle Info</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: MOTORCYCLE INFORMATION */}
      {step === 3 && (
        <div className="bg-[#0B2450] border border-slate-700/80 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="border-b border-white/10 pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-white">Step 3 — Motorcycle Information</h3>
              <p className="text-xs text-slate-300">Provide details of the motorcycle you will operate for deliveries in Quetta.</p>
            </div>
            <span className="text-[10px] text-orange-400 font-bold uppercase tracking-wider bg-orange-500/10 px-2.5 py-1 rounded-full border border-orange-500/20">
              * Vehicle Details
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Manufacturer *</label>
              <select
                value={motorcycleMake}
                onChange={(e) => setMotorcycleMake(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              >
                <option value="Honda">Honda</option>
                <option value="Suzuki">Suzuki</option>
                <option value="Yamaha">Yamaha</option>
                <option value="Road Prince">Road Prince</option>
                <option value="United">United</option>
                <option value="Super Power">Super Power</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Model *</label>
              <input
                type="text"
                required
                value={motorcycleModel}
                onChange={(e) => setMotorcycleModel(e.target.value)}
                placeholder="e.g. CG 125 or CD 70"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Model Year *</label>
              <input
                type="number"
                min="2000"
                max="2027"
                required
                value={motorcycleYear}
                onChange={(e) => setMotorcycleYear(e.target.value)}
                placeholder="2023"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Registration Status *</label>
              <select
                value={isRegistered ? 'REGISTERED' : 'NOT_REGISTERED'}
                onChange={(e) => setIsRegistered(e.target.value === 'REGISTERED')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              >
                <option value="REGISTERED">Registered (Has Number Plate)</option>
                <option value="NOT_REGISTERED">Not Registered (Applied for / Pending Registration)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-200 text-xs font-bold mb-1.5">Motorcycle Ownership *</label>
              <select
                value={ownershipType}
                onChange={(e) => setOwnershipType(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
              >
                <option value="PERSONALLY_OWNED">Personally Owned</option>
                <option value="FAMILY_OWNED">Family Owned</option>
                <option value="RENTED">Rented</option>
              </select>
            </div>
          </div>

          {!isRegistered ? (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-200 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <strong>Legal Eligibility Notice:</strong> Unregistered motorcycles are <strong>not automatically rejected</strong>. Your application will be flagged for Admin legal eligibility review and temporary operating verification.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-200 text-xs font-bold mb-1.5">Registration Number (Plate) *</label>
                <input
                  type="text"
                  required
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="e.g. QTA-8921"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#061A36] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
                />
              </div>

              <div>
                <label className="block text-slate-200 text-xs font-bold mb-1.5">
                  Registration Document (Book / Smart Card) {docs.registrationDoc && <span className="text-emerald-400 text-[11px] ml-1">(Saved ✓)</span>}
                </label>
                <label className="w-full py-2.5 px-3 rounded-xl bg-[#061A36] border border-slate-700 hover:border-[#FF7900]/50 text-slate-300 font-semibold text-xs cursor-pointer flex items-center justify-center gap-2 transition">
                  <Upload className="w-3.5 h-3.5 text-[#FF7900]" />
                  <span>Upload Registration Book / Card (Max 5MB)</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => handleFileChange(e, setRegistrationDoc)}
                  />
                </label>
                {registrationDoc && registrationDoc.startsWith('data:image') && (
                  <div className="mt-2">
                    <img src={registrationDoc} alt="Reg Document Preview" className="h-24 w-full object-cover rounded-xl border border-slate-700" />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => handleNextStep(2)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: Identity Verification</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSaveOrSubmit('DRAFT')}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center gap-2 transition"
              >
                <Save className="w-4 h-4 text-slate-400" />
                <span>{saving ? 'Saving...' : 'Save Draft'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNextStep(4)}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#FF7900] to-orange-600 hover:from-orange-400 hover:to-orange-500 text-slate-950 font-black text-xs inline-flex items-center gap-2 shadow-lg shadow-orange-500/20 transition"
              >
                <span>Continue to Step 4: Review & Submit</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: REGISTRATION FEE & STATUS TRACKER */}
      {step === 4 && (
        <div className="bg-[#0B2450] border border-slate-700/80 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="border-b border-white/10 pb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#FF7900]" />
                <h3 className="text-lg font-black text-white">Step 4 — Rider Registration Package Fee</h3>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                One-time registration fee covers official QuettaBazaar onboarding, identity verification & Digital/Physical Rider ID package.
              </p>
            </div>

            <div className="text-right">
              <span className="px-3.5 py-1.5 rounded-2xl bg-[#FF7900]/20 text-[#FF7900] border border-[#FF7900]/40 font-black text-sm">
                Package Fee: PKR 5,000
              </span>
            </div>
          </div>

          {/* Verification Status Matrix */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-2xl bg-[#061A36] border border-slate-700">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Application</div>
              <div className="text-xs font-black text-white mt-0.5">{appData?.status || 'PENDING'}</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#061A36] border border-slate-700">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Identity</div>
              <div className="text-xs font-black text-white mt-0.5">{appData?.identityStatus || 'PENDING'}</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#061A36] border border-slate-700">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Driving Licence</div>
              <div className="text-xs font-black text-white mt-0.5">{appData?.licenceStatus || 'PENDING'}</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#061A36] border border-slate-700">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Registration Fee</div>
              <div className={`text-xs font-black mt-0.5 ${appData?.paymentStatus === 'APPROVED' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {appData?.paymentStatus || 'NOT_PAID'}
              </div>
            </div>
          </div>

          {/* Payment Methods Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-white uppercase tracking-wider">Authorized Payment Methods</h4>
              <span className="text-[11px] text-amber-300 font-semibold">Strict Verification Policy</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(paymentMethods.length > 0 ? paymentMethods : [
                { method: 'EASYPAISA', label: 'Easypaisa', isEnabled: false },
                { method: 'JAZZCASH', label: 'JazzCash', isEnabled: false },
                { method: 'BANK_TRANSFER', label: 'Bank Transfer', isEnabled: false }
              ]).map((m: any) => (
                <div
                  key={m.method}
                  onClick={() => m.isEnabled && setSelectedPayMethod(m.method)}
                  className={`p-4 rounded-2xl border transition ${
                    !m.isEnabled
                      ? 'bg-[#061A36]/70 border-slate-800 opacity-80 cursor-not-allowed'
                      : selectedPayMethod === m.method
                      ? 'bg-[#061A36] border-[#FF7900] ring-2 ring-[#FF7900]/30 cursor-pointer'
                      : 'bg-[#061A36] border-slate-700 hover:border-slate-500 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-black text-sm text-white">{m.label}</span>
                    {m.isEnabled ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        Available
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold inline-flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> Disabled
                      </span>
                    )}
                  </div>
                  {m.isEnabled ? (
                    <div className="space-y-1 text-[11px] text-slate-300">
                      <div>Title: <strong className="text-white">{m.accountTitle}</strong></div>
                      <div>Account / IBAN: <strong className="text-[#FF7900] font-mono">{m.accountNumberOrIban}</strong></div>
                      {m.bankOrProviderName && <div>Provider: {m.bankOrProviderName}</div>}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-300/90 leading-relaxed">
                      Payment instructions are currently being configured. Please check back later.
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Default Disabled Configuration Notice */}
            {!paymentMethods.some((m) => m.isEnabled) && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <strong>Notice:</strong> Payment instructions are currently being configured. Please check back later. No payments are accepted until official QuettaBazaar receiving accounts are published by Administration.
                </div>
              </div>
            )}
          </div>

          {/* Payment Proof Submission Form (When enabled) */}
          {paymentMethods.some((m) => m.isEnabled) && appData?.paymentStatus !== 'APPROVED' && (
            <form onSubmit={handleSubmitPayment} className="p-5 rounded-2xl bg-[#061A36] border border-slate-700 space-y-4">
              <h4 className="font-black text-white text-xs uppercase tracking-wider">
                Submit PKR 5,000 Receipt Proof ({selectedPayMethod})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-200 text-xs font-bold mb-1.5">Transaction ID (TID) *</label>
                  <input
                    type="text"
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="e.g. TID-9821734612"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B2450] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
                  />
                </div>
                <div>
                  <label className="block text-slate-200 text-xs font-bold mb-1.5">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B2450] border border-slate-700 text-white text-xs focus:outline-none focus:border-[#FF7900] transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-200 text-xs font-bold mb-1.5">Payment Receipt Screenshot *</label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  required
                  onChange={(e) => handleFileChange(e, setReceiptImage)}
                  className="block w-full text-xs text-slate-300"
                />
                {receiptImage && receiptImage.startsWith('data:image') && (
                  <img src={receiptImage} alt="Receipt" className="mt-2 h-28 rounded-xl border border-slate-700 object-cover" />
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#FF7900] hover:bg-orange-500 text-slate-950 font-black text-xs transition"
              >
                {saving ? 'Submitting Receipt...' : 'Submit Payment Proof for Verification'}
              </button>
            </form>
          )}

          {/* Terms & Conditions Acceptance and Final Submission Section */}
          <div className="p-5 rounded-2xl bg-[#061A36] border border-slate-700 space-y-4">
            <h4 className="font-black text-white text-xs uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FF7900]" />
              <span>Terms of Fleet Service & Official Declaration</span>
            </h4>

            <div className="p-3.5 rounded-xl bg-[#0B2450] border border-slate-700/80 text-[11px] text-slate-300 space-y-1.5 leading-relaxed">
              <p>
                1. I certify that all personal, CNIC, driving licence, and motorcycle information provided is accurate and authentic.
              </p>
              <p>
                2. I understand that the one-time registration package fee is PKR 5,000, and my application status will remain <strong className="text-amber-400">PENDING</strong> with fee status <strong className="text-amber-400">NOT_PAID</strong> until reviewed and authorized by Quetta Fleet Administration.
              </p>
              <p>
                3. I acknowledge that I cannot go online or accept delivery assignments until all 4 verification conditions (Application, Identity, Licence, and Fee) are approved.
              </p>
            </div>

            <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-600 text-[#FF7900] focus:ring-[#FF7900] bg-[#071326]"
              />
              <span className="text-xs text-slate-200 font-semibold leading-snug">
                I agree to the QuettaBazaar Rider Fleet Terms & Conditions and declare all provided details to be true and correct. *
              </span>
            </label>
          </div>

          {/* Action Buttons: Back, Save Draft, and Submit Full Application */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => handleNextStep(3)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: Step 3 (Motorcycle)</span>
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleSaveOrSubmit('DRAFT')}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center gap-2 transition"
              >
                <Save className="w-4 h-4 text-slate-400" />
                <span>{saving ? 'Saving...' : 'Save Draft'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!agreeTerms) {
                    setError('Please accept the Terms & Conditions checkbox before submitting your application.');
                    return;
                  }
                  handleSaveOrSubmit('SUBMIT');
                }}
                disabled={saving || (Boolean(appData?.submittedAt) && appData?.status !== 'DRAFT')}
                className={`px-6 py-2.5 rounded-xl text-xs font-black inline-flex items-center gap-2 shadow-lg transition ${
                  (Boolean(appData?.submittedAt) && appData?.status !== 'DRAFT')
                    ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 cursor-default'
                    : 'bg-gradient-to-r from-[#FF7900] to-orange-600 hover:from-orange-400 hover:to-orange-500 text-slate-950 shadow-orange-500/20'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Submitting Application...'
                    : (Boolean(appData?.submittedAt) && appData?.status !== 'DRAFT')
                    ? 'Application Already Submitted (Status: PENDING)'
                    : 'Submit Full Application (Status: PENDING)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
