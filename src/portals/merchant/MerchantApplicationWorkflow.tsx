import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Clock, Eye, EyeOff, FileCheck2, Save, ShieldCheck, Upload } from 'lucide-react';
import { API_BASE, ApiError, apiClient } from '../../api/client';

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

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const uploadTypes = [
  { type: 'PROFILE_PHOTO', label: 'Owner profile photograph', imageOnly: true, required: true },
  { type: 'CNIC_FRONT', label: 'CNIC front image', imageOnly: false, required: true },
  { type: 'CNIC_BACK', label: 'CNIC back image', imageOnly: false, required: true },
  { type: 'BUSINESS_DOCUMENT', label: 'Business ownership / authorization document', imageOnly: false, required: false },
  { type: 'BUSINESS_LICENSE', label: 'Business license (if applicable)', imageOnly: false, required: false },
  { type: 'TAX_DOCUMENT', label: 'Tax document (if applicable)', imageOnly: false, required: false },
  { type: 'OTHER', label: 'Additional supporting document', imageOnly: false, required: false }
] as const;

type UploadType = typeof uploadTypes[number]['type'];
type ApplicationForm = {
  ownerName: string;
  fatherName: string;
  dateOfBirth: string;
  phone: string;
  email: string;
  password: string;
  residentialAddress: string;
  shopName: string;
  category: string;
  description: string;
  zone: string;
  address: string;
  shopPhone: string;
  openingHours: string;
  cnicNumber: string;
};
type ExistingUser = { email?: string; phone?: string };

function readExistingCustomer(): ExistingUser | null {
  try {
    const raw = localStorage.getItem('qb_customer_user') || localStorage.getItem('qb_user');
    const value = raw ? JSON.parse(raw) : null;
    return value?.email ? value : null;
  } catch {
    return null;
  }
}

function validateFile(file: File, imageOnly: boolean): string | null {
  if (!allowedTypes.has(file.type)) return 'Choose a JPEG, PNG, WebP, or PDF file.';
  if (imageOnly && file.type === 'application/pdf') return 'Profile photographs must be an image.';
  if (file.size === 0 || file.size > MAX_FILE_SIZE) return 'Files must be between 1 byte and 5 MB.';
  return null;
}

function Field({
  label,
  children
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-300">{label}</span>
      {children}
    </label>
  );
}

const inputClass = 'w-full rounded-xl border border-slate-700 bg-[#0B1530] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-orange-400 focus:outline-none';

export function MerchantApplicationWizard({
  onSubmitted
}: {
  onSubmitted: (token: string, user: any) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const existingCustomerToken = localStorage.getItem('qb_token') || localStorage.getItem('qb_customer_token');
  const existingCustomer = readExistingCustomer();
  const [useExistingAccount, setUseExistingAccount] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [form, setForm] = useState<ApplicationForm>({
    ownerName: '',
    fatherName: '',
    dateOfBirth: '',
    phone: existingCustomer?.phone || '',
    email: existingCustomer?.email || '',
    password: '',
    residentialAddress: '',
    shopName: '',
    category: 'Food & Dining',
    description: '',
    zone: 'Jinnah Road',
    address: '',
    shopPhone: '',
    openingHours: '',
    cnicNumber: ''
  });
  const [files, setFiles] = useState<Partial<Record<UploadType, File>>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<Record<UploadType, number>>({} as Record<UploadType, number>);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<{ token: string; user: any; reference?: string; uploadErrors: string[] } | null>(null);

  useEffect(() => {
    if (useExistingAccount && !existingCustomerToken) setUseExistingAccount(false);
  }, [existingCustomerToken, useExistingAccount]);

  const setField = (key: keyof ApplicationForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const setFile = (type: UploadType, file?: File) => {
    if (!file) return;
    const definition = uploadTypes.find((item) => item.type === type)!;
    const validationError = validateFile(file, definition.imageOnly);
    if (validationError) {
      setError(`${definition.label}: ${validationError}`);
      return;
    }
    setError('');
    setFiles((current) => ({ ...current, [type]: file }));
  };

  const advance = () => {
    setError('');
    if (!formRef.current?.reportValidity()) return;
    if (step === 1) setStep(2);
    else if (step === 2) setStep(3);
    else if (step === 3) setStep(4);
  };

  const applicationDetails = () => ({
    ownerName: form.ownerName.trim(),
    fatherName: form.fatherName.trim(),
    dateOfBirth: form.dateOfBirth,
    cnicNumber: form.cnicNumber.trim(),
    residentialAddress: form.residentialAddress.trim(),
    shopName: form.shopName.trim(),
    category: form.category,
    description: form.description.trim(),
    zone: form.zone,
    address: form.address.trim(),
    shopPhone: form.shopPhone.trim(),
    openingHours: form.openingHours.trim()
  });

  const submitApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!formRef.current?.reportValidity()) return;
    if (!acceptedTerms) {
      setError('Accept the declaration before submitting your application.');
      return;
    }
    if (!files.PROFILE_PHOTO || !files.CNIC_FRONT || !files.CNIC_BACK) {
      setError('Upload your profile photograph and both CNIC images before submitting.');
      setStep(3);
      return;
    }

    setSubmitting(true);
    try {
      let accessToken: string;
      let user: any;
      let reference: string | undefined;

      if (useExistingAccount && existingCustomerToken) {
        const applicationResponse = await apiClient.post('/merchants/apply', applicationDetails(), existingCustomerToken);
        const profileResponse = await apiClient.get('/auth/me', existingCustomerToken);
        accessToken = existingCustomerToken;
        user = profileResponse.data;
        reference = applicationResponse.merchant?.applicationRef || applicationResponse.data?.merchant?.applicationRef;
      } else {
        const response = await apiClient.post('/auth/register-merchant', {
          ...applicationDetails(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password
        });
        accessToken = response.data.accessToken;
        user = response.data.user;
        reference = response.data.merchant?.applicationRef || response.data.applicationRef;
      }

      if (!accessToken || !user) {
        throw new Error('The application was created without a usable sign-in session. Contact support before submitting again.');
      }

      localStorage.setItem('qb_merchant_token', accessToken);
      localStorage.setItem('qb_merchant_user', JSON.stringify(user));
      const uploadErrors: string[] = [];
      for (const item of uploadTypes) {
        const file = files[item.type];
        if (!file) continue;
        const body = new FormData();
        body.append('document', file);
        try {
          await new Promise<void>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', `${API_BASE}/merchants/application/documents/${item.type}`);
            xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
            xhr.upload.onprogress = (event) => {
              if (event.lengthComputable) {
                setUploadProgress((current) => ({
                  ...current,
                  [item.type]: Math.round((event.loaded / event.total) * 100)
                }));
              }
            };
            xhr.onload = () => {
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
                return;
              }
              let message = `Upload failed (HTTP ${xhr.status}).`;
              try {
                const response = JSON.parse(xhr.responseText);
                message = response?.error?.message || response?.message || message;
              } catch {
                // Keep the HTTP fallback when the server does not return JSON.
              }
              reject(new ApiError(message, 'DOCUMENT_UPLOAD_FAILED', xhr.status));
            };
            xhr.onerror = () => reject(new ApiError('Document upload failed due to a network error.', 'DOCUMENT_UPLOAD_NETWORK_ERROR', 0));
            xhr.send(body);
          });
        } catch (uploadError) {
          const message = uploadError instanceof Error ? uploadError.message : String(uploadError);
          uploadErrors.push(`${item.label}: ${message}`);
        }
      }
      setConfirmation({ token: accessToken, user, reference, uploadErrors });
    } catch (submitError) {
      setError(submitError instanceof ApiError ? submitError.message : submitError instanceof Error ? submitError.message : 'Application submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmation) {
    return (
      <section className="space-y-5 text-center" aria-live="polite">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div>
          <h2 className="text-2xl font-black text-white">Application submitted</h2>
          <p className="mt-2 text-sm text-slate-300">Your selling features remain locked until an administrator completes verification.</p>
        </div>
        {confirmation.reference && (
          <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-orange-300">Application reference</div>
            <div className="mt-1 font-mono text-lg font-black text-white">{confirmation.reference}</div>
          </div>
        )}
        {confirmation.uploadErrors.length > 0 && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-left text-xs text-amber-100">
            <div className="mb-2 flex items-center gap-2 font-bold"><AlertTriangle className="h-4 w-4" />Application saved; some documents need attention</div>
            <ul className="list-disc space-y-1 pl-5">{confirmation.uploadErrors.map((item) => <li key={item}>{item}</li>)}</ul>
            <p className="mt-2">Continue to the status page to upload replacements. Do not submit a second application.</p>
          </div>
        )}
        <button
          type="button"
          onClick={() => onSubmitted(confirmation.token, confirmation.user)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-black text-slate-950 hover:bg-orange-400"
        >
          View application status <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    );
  }

  const steps = ['Owner', 'Business', 'Documents', 'Review'];

  return (
    <form ref={formRef} onSubmit={submitApplication} className="space-y-5">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-black text-white">Merchant application</h2>
            <p className="text-xs text-slate-400">Step {step} of 4 — {steps[step - 1]}</p>
          </div>
          <span className="rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-wide text-orange-300">
            Private verification
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5" aria-label="Application progress">
          {steps.map((label, index) => (
            <div key={label} className="space-y-1">
              <div className={`h-1.5 rounded-full ${index + 1 <= step ? 'bg-orange-500' : 'bg-slate-700'}`} />
              <div className={`text-[9px] font-bold ${index + 1 === step ? 'text-orange-300' : 'text-slate-500'}`}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {existingCustomerToken && (
        <label className="flex items-start gap-2 rounded-xl border border-slate-700 bg-[#0B1530] p-3 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={useExistingAccount}
            onChange={(event) => {
              setUseExistingAccount(event.target.checked);
              setError('');
            }}
            className="mt-0.5 accent-orange-500"
          />
          <span>Apply with my existing signed-in customer account{existingCustomer?.email ? ` (${existingCustomer.email})` : ''}</span>
        </label>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Owner full name">
            <input className={inputClass} required minLength={2} value={form.ownerName} onChange={(event) => setField('ownerName', event.target.value)} />
          </Field>
          <Field label="Father's full name">
            <input className={inputClass} required minLength={2} value={form.fatherName} onChange={(event) => setField('fatherName', event.target.value)} />
          </Field>
          <Field label="Date of birth">
            <input className={inputClass} type="date" required max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={(event) => setField('dateOfBirth', event.target.value)} />
          </Field>
          <Field label="Mobile number">
            <input className={inputClass} type="tel" required minLength={7} autoComplete="tel" value={form.phone} disabled={useExistingAccount} onChange={(event) => setField('phone', event.target.value)} />
          </Field>
          <Field label="Email address">
            <input className={inputClass} type="email" required autoComplete="email" value={form.email} disabled={useExistingAccount} onChange={(event) => setField('email', event.target.value)} />
          </Field>
          {!useExistingAccount && (
            <Field label="Password">
              <span className="relative block">
                <input className={`${inputClass} pr-10`} type={showPassword ? 'text' : 'password'} required minLength={8} pattern="(?=.*[A-Za-z])(?=.*\d).{8,}" title="Use at least 8 characters, including a letter and a number." autoComplete="new-password" value={form.password} onChange={(event) => setField('password', event.target.value)} />
                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-3 top-2.5 text-slate-400 hover:text-white">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </Field>
          )}
          <div className="sm:col-span-2">
            <Field label="Residential address">
              <textarea className={inputClass} rows={2} required minLength={10} value={form.residentialAddress} onChange={(event) => setField('residentialAddress', event.target.value)} />
            </Field>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Shop / business name">
            <input className={inputClass} required minLength={2} value={form.shopName} onChange={(event) => setField('shopName', event.target.value)} />
          </Field>
          <Field label="Business category">
            <select className={inputClass} value={form.category} onChange={(event) => setField('category', event.target.value)}>
              {['Food & Dining', 'Groceries', 'Electronics', 'Fashion', 'Pharmacy & Wellness', 'Other Permitted Products'].map((value) => <option key={value}>{value}</option>)}
            </select>
          </Field>
          <Field label="Operating zone in Quetta">
            <select className={inputClass} value={form.zone} onChange={(event) => setField('zone', event.target.value)}>
              {QUETTA_ZONES.map((zone) => <option key={zone}>{zone}</option>)}
            </select>
          </Field>
          <Field label="Shop contact number">
            <input className={inputClass} type="tel" required minLength={7} value={form.shopPhone} onChange={(event) => setField('shopPhone', event.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Complete business address">
              <textarea className={inputClass} rows={2} required minLength={10} value={form.address} onChange={(event) => setField('address', event.target.value)} />
            </Field>
          </div>
          <Field label="Business opening hours">
            <input className={inputClass} required minLength={3} placeholder="Daily, 9:00 AM - 10:00 PM" value={form.openingHours} onChange={(event) => setField('openingHours', event.target.value)} />
          </Field>
          <Field label="Business description">
            <input className={inputClass} required minLength={10} value={form.description} onChange={(event) => setField('description', event.target.value)} />
          </Field>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <Field label="CNIC number">
            <input className={inputClass} required inputMode="numeric" maxLength={15} pattern="^([0-9]{13}|[0-9]{5}-[0-9]{7}-[0-9])$" title="Enter 13 CNIC digits, with or without dashes." placeholder="42101-1234567-1" value={form.cnicNumber} onChange={(event) => setField('cnicNumber', event.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {uploadTypes.map((item) => (
              <label key={item.type} className="rounded-xl border border-slate-700 bg-[#0B1530] p-3">
                <span className="mb-2 block text-[11px] font-bold text-slate-200">{item.label}{item.required && <span className="text-rose-300"> *</span>}</span>
                <input
                  type="file"
                  required={item.required}
                  accept={item.imageOnly ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,application/pdf'}
                  onChange={(event) => setFile(item.type, event.target.files?.[0])}
                  className="block w-full text-[10px] text-slate-400 file:mr-2 file:rounded-lg file:border-0 file:bg-orange-500/15 file:px-2 file:py-1.5 file:font-bold file:text-orange-200"
                />
                <span className="mt-1 block text-[9px] text-slate-500">JPEG, PNG, WebP{item.imageOnly ? '' : ' or PDF'} · max 5 MB</span>
                {files[item.type] && <span className="mt-1 block truncate text-[10px] text-emerald-300">{files[item.type]?.name}</span>}
              </label>
            ))}
          </div>
          <p className="flex items-start gap-2 rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-[10px] leading-relaxed text-blue-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" />
            Verification files are stored privately and are only available to you and authorized administrators.
          </p>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-700 bg-[#0B1530] p-4">
            <div className="mb-3 flex items-center gap-2 font-black text-white"><FileCheck2 className="h-4 w-4 text-orange-400" />Review your application</div>
            <dl className="grid gap-x-5 gap-y-2 text-xs sm:grid-cols-2">
              {[
                ['Owner', form.ownerName],
                ['Father', form.fatherName],
                ['Date of birth', form.dateOfBirth],
                ['Mobile / email', `${form.phone} · ${form.email}`],
                ['Residential address', form.residentialAddress],
                ['Business', form.shopName],
                ['Category / zone', `${form.category} · ${form.zone}`],
                ['Business address', form.address],
                ['Shop contact / hours', `${form.shopPhone} · ${form.openingHours}`],
                ['Description', form.description],
                ['CNIC', form.cnicNumber]
              ].map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[9px] font-bold uppercase text-slate-500">{label}</dt>
                  <dd className="break-words text-slate-200">{value || '—'}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 space-y-1 border-t border-slate-800 pt-3 text-[10px] text-slate-400">
              {uploadTypes.map((item) => <div key={item.type}>{item.label}: <span className="text-slate-200">{files[item.type]?.name || 'Not provided'}</span></div>)}
            </div>
          </div>
          <label className="flex items-start gap-2 rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 text-[10px] leading-relaxed text-orange-100">
            <input type="checkbox" required checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} className="mt-0.5 accent-orange-500" />
            <span>I confirm that the information and documents are accurate, authorize QuettaBazaar to verify them, and understand that selling tools remain unavailable until approval.</span>
          </label>
        </div>
      )}

      {submitting && (
        <div className="space-y-2 rounded-xl border border-slate-800 bg-[#07152D] p-3" aria-live="polite">
          {uploadTypes.filter((item) => files[item.type]).map((item) => (
            <div key={item.type} className="space-y-1">
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>{item.label}</span>
                <span>{uploadProgress[item.type] || 0}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-orange-500 transition-all" style={{ width: `${uploadProgress[item.type] || 0}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-4">
        <button
          type="button"
          disabled={step === 1 || submitting}
          onClick={() => { setError(''); setStep((current) => (current - 1) as 1 | 2 | 3 | 4); }}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:invisible"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        {step < 4 ? (
          <button type="button" onClick={advance} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-orange-400">
            Continue <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-orange-400 disabled:opacity-50">
            {submitting ? 'Submitting securely…' : 'Submit application'} <CheckCircle2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </form>
  );
}

export function MerchantApplicationStatusPanel({
  token,
  application,
  onUpdated
}: {
  token: string;
  application: any;
  onUpdated: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [uploadingType, setUploadingType] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [business, setBusiness] = useState({
    category: application?.shop?.category || '',
    description: application?.shop?.description || '',
    zone: application?.shop?.zone || '',
    address: application?.shop?.address || '',
    shopPhone: application?.shop?.contactPhone || '',
    openingHours: application?.shop?.openingHours || '',
    residentialAddress: application?.residentialAddress || ''
  });
  const status = application?.status || 'PENDING';
  const canEdit = ['PENDING', 'DOCUMENTS_REQUIRED'].includes(status);
  const canUpload = ['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(status);
  const latestDocuments = new Map<string, any>();
  for (const document of application?.documents || []) {
    if (document.isCurrent) latestDocuments.set(document.documentType, document);
  }

  useEffect(() => {
    setBusiness({
      category: application?.shop?.category || '',
      description: application?.shop?.description || '',
      zone: application?.shop?.zone || '',
      address: application?.shop?.address || '',
      shopPhone: application?.shop?.contactPhone || '',
      openingHours: application?.shop?.openingHours || '',
      residentialAddress: application?.residentialAddress || ''
    });
  }, [application]);

  const uploadReplacement = async (type: string, file?: File) => {
    if (!file) return;
    const definition = uploadTypes.find((item) => item.type === type);
    const validationError = validateFile(file, definition?.imageOnly ?? false);
    if (validationError) {
      setError(`${definition?.label || type}: ${validationError}`);
      return;
    }
    setError('');
    setSuccess('');
    setUploadingType(type);
    const body = new FormData();
    body.append('document', file);
    try {
      await apiClient.post(`/merchants/application/documents/${type}`, body, token);
      setSuccess(`${definition?.label || type} uploaded. Your application is back under review.`);
      await onUpdated();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Document upload failed.');
    } finally {
      setUploadingType(null);
    }
  };

  const saveBusiness = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      await apiClient.patch('/merchants/application', {
        category: business.category,
        description: business.description,
        zone: business.zone,
        address: business.address,
        shopPhone: business.shopPhone,
        openingHours: business.openingHours,
        residentialAddress: business.residentialAddress
      }, token);
      setSuccess('Application information saved.');
      await onUpdated();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Application changes could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const statusText = status.replace(/_/g, ' ');
  const statusTone = status === 'APPROVED' ? 'text-emerald-300' : status === 'REJECTED' || status === 'SUSPENDED' ? 'text-rose-300' : status === 'DOCUMENTS_REQUIRED' ? 'text-amber-300' : 'text-blue-200';

  return (
    <section className="mx-auto max-w-4xl space-y-6 px-5 py-10 sm:px-8">
      <div className="rounded-3xl border border-slate-800 bg-[#101E3F] p-6 shadow-xl sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-3 text-orange-300"><Clock className="h-6 w-6" /></div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">Merchant verification</div>
              <h2 className={`mt-1 text-2xl font-black ${statusTone}`}>{statusText}</h2>
              <p className="mt-2 max-w-xl text-xs leading-relaxed text-slate-300">
                {status === 'DOCUMENTS_REQUIRED'
                  ? 'Review the administrator feedback below and upload the requested replacement documents.'
                  : status === 'UNDER_REVIEW'
                    ? 'Your application is being reviewed. We will update this page when a decision is recorded.'
                    : status === 'REJECTED'
                      ? 'Your application was rejected. Contact marketplace support with your reference if you believe this needs correction.'
                      : status === 'SUSPENDED'
                        ? 'Merchant operations are suspended. Contact platform administration for restoration review.'
                        : 'Your application is pending review. Selling features remain locked until approval.'}
              </p>
            </div>
          </div>
          <button onClick={onUpdated} className="rounded-xl border border-slate-700 px-3 py-2 text-[10px] font-bold text-slate-300 hover:bg-slate-800">Refresh status</button>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#0B1530] p-3"><div className="text-[9px] font-bold uppercase text-slate-500">Application reference</div><div className="mt-1 font-mono text-sm font-black text-white">{application?.applicationRef || 'Pending assignment'}</div></div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1530] p-3"><div className="text-[9px] font-bold uppercase text-slate-500">Submitted</div><div className="mt-1 text-xs font-bold text-white">{application?.submittedAt ? new Date(application.submittedAt).toLocaleString() : '—'}</div></div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1530] p-3"><div className="text-[9px] font-bold uppercase text-slate-500">Identity / business</div><div className="mt-1 text-xs font-bold text-white">{application?.identityStatus || 'PENDING'} / {application?.businessStatus || 'PENDING'}</div></div>
        </div>
        {(application?.adminFeedback || application?.requestedDocumentsNote) && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
            <div className="mb-1 font-black">Administrator feedback</div>
            <p>{application.requestedDocumentsNote || application.adminFeedback}</p>
          </div>
        )}
      </div>

      {canUpload && (
        <div className="rounded-3xl border border-slate-800 bg-[#101E3F] p-6 shadow-xl sm:p-8">
          <h3 className="text-sm font-black text-white">Verification documents</h3>
          <p className="mt-1 text-[10px] text-slate-400">Private files are limited to JPEG, PNG, WebP, or PDF and 5 MB each.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {uploadTypes.map((item) => {
              const document = latestDocuments.get(item.type);
              return (
                <label key={item.type} className="rounded-xl border border-slate-800 bg-[#0B1530] p-3">
                  <span className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-200">
                    {item.label}
                    <span className={document?.status === 'APPROVED' ? 'text-emerald-300' : document ? 'text-amber-300' : 'text-slate-500'}>{document?.status || 'MISSING'}</span>
                  </span>
                  {document?.reviewReason && <span className="mt-1 block text-[10px] text-rose-300">{document.reviewReason}</span>}
                  <input
                    type="file"
                    disabled={uploadingType === item.type}
                    accept={item.imageOnly ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,application/pdf'}
                    onChange={(event) => uploadReplacement(item.type, event.target.files?.[0])}
                    className="mt-2 block w-full text-[10px] text-slate-400 file:mr-2 file:rounded-lg file:border-0 file:bg-orange-500/15 file:px-2 file:py-1.5 file:font-bold file:text-orange-200"
                  />
                  {uploadingType === item.type && <span className="mt-1 block text-[10px] text-orange-300">Uploading securely…</span>}
                </label>
              );
            })}
          </div>
        </div>
      )}

      {canEdit && (
        <form onSubmit={saveBusiness} className="rounded-3xl border border-slate-800 bg-[#101E3F] p-6 shadow-xl sm:p-8">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div><h3 className="text-sm font-black text-white">Permitted application updates</h3><p className="mt-1 text-[10px] text-slate-400">Edits are available while pending or when corrections are requested.</p></div>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-3 py-2 text-[10px] font-black text-slate-950 disabled:opacity-50"><Save className="h-3.5 w-3.5" />{saving ? 'Saving…' : 'Save updates'}</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Residential address"><input className={inputClass} minLength={10} value={business.residentialAddress} onChange={(event) => setBusiness((value) => ({ ...value, residentialAddress: event.target.value }))} /></Field>
            <Field label="Business category"><input className={inputClass} minLength={2} value={business.category} onChange={(event) => setBusiness((value) => ({ ...value, category: event.target.value }))} /></Field>
            <Field label="Operating zone"><input className={inputClass} minLength={2} value={business.zone} onChange={(event) => setBusiness((value) => ({ ...value, zone: event.target.value }))} /></Field>
            <Field label="Shop contact number"><input className={inputClass} minLength={7} value={business.shopPhone} onChange={(event) => setBusiness((value) => ({ ...value, shopPhone: event.target.value }))} /></Field>
            <Field label="Opening hours"><input className={inputClass} minLength={3} value={business.openingHours} onChange={(event) => setBusiness((value) => ({ ...value, openingHours: event.target.value }))} /></Field>
            <Field label="Business description"><input className={inputClass} minLength={10} value={business.description} onChange={(event) => setBusiness((value) => ({ ...value, description: event.target.value }))} /></Field>
            <div className="sm:col-span-2"><Field label="Complete business address"><textarea className={inputClass} rows={2} minLength={10} value={business.address} onChange={(event) => setBusiness((value) => ({ ...value, address: event.target.value }))} /></Field></div>
          </div>
        </form>
      )}

      <div className="rounded-3xl border border-slate-800 bg-[#101E3F] p-6 shadow-xl">
        <h3 className="text-sm font-black text-white">Application history</h3>
        <ol className="mt-4 space-y-3">
          {(application?.history || []).length === 0 ? (
            <li className="text-xs text-slate-500">No administrator decisions have been recorded yet.</li>
          ) : application.history.map((event: any, index: number) => (
            <li key={`${event.action}-${event.createdAt}-${index}`} className="flex gap-3 border-l border-slate-700 pl-3">
              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-orange-400" />
              <div><div className="text-[10px] font-bold text-slate-200">{event.action.replace(/_/g, ' ')}</div><div className="text-[9px] text-slate-500">{new Date(event.createdAt).toLocaleString()}</div>{event.details && <div className="mt-1 text-[10px] text-slate-400">{(() => { try { const parsed = JSON.parse(event.details); return parsed.reason || parsed.explanation || ''; } catch { return ''; } })()}</div>}</div>
            </li>
          ))}
        </ol>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}
      {success && <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200"><CheckCircle2 className="h-4 w-4" />{success}</div>}
      <div className="flex items-center gap-2 text-[10px] text-slate-500"><Upload className="h-3.5 w-3.5" />Never email identity documents; upload them only through this private portal.</div>
    </section>
  );
}
