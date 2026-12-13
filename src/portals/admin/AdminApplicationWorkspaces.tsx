import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  RefreshCw,
  Search,
  Store,
  X
} from 'lucide-react';
import { API_BASE, apiClient } from '../../api/client';

const MERCHANT_STATUSES = ['ALL', 'PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED'];
const RIDER_STATUSES = ['ALL', 'PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED'];

function statusClass(status: string) {
  if (status === 'APPROVED' || status === 'VERIFIED') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'PENDING' || status === 'UNDER_REVIEW') return 'border-amber-200 bg-amber-50 text-amber-700';
  if (status === 'DOCUMENTS_REQUIRED') return 'border-orange-200 bg-orange-50 text-orange-700';
  if (status === 'SUSPENDED') return 'border-slate-300 bg-slate-100 text-slate-700';
  return 'border-rose-200 bg-rose-50 text-rose-700';
}

export function AdminRiderApplicationWorkspace({ token }: { token: string }) {
  const [applications, setApplications] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [status, setStatus] = useState('ALL');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState('');
  const [details, setDetails] = useState<any>(null);
  const [tab, setTab] = useState<'personal' | 'identity' | 'licence' | 'motorcycle' | 'fee' | 'history'>('personal');
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [adminNotes, setAdminNotes] = useState('');
  const [documentNote, setDocumentNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadApplications = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10', status });
      if (search) params.set('search', search);
      const response = await apiClient.get(`/admin/riders?${params.toString()}`, token);
      if (!response.success || !Array.isArray(response.data)) throw new Error('Invalid rider registry response.');
      setApplications(response.data);
      setCounts(response.counts || {});
      setMeta(response.meta || { page, totalPages: 1, total: response.data.length });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Rider applications could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  const loadDetails = async (id: string) => {
    setDetailLoading(true);
    setError('');
    try {
      const response = await apiClient.get(`/admin/riders/${id}/details`, token);
      setDetails(response.data);
      setAdminNotes(response.data?.adminNotes || '');
      setDocumentNote(response.data?.requestedDocumentsNote || '');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Rider details could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => { void loadApplications(); }, [token, page, status, search]);
  useEffect(() => { if (selectedId) void loadDetails(selectedId); }, [selectedId, token]);

  const runVerification = async (payload: any) => {
    if (!selectedId) return;
    if (payload.applicationStatus === 'REJECTED' && !adminNotes.trim()) {
      setError('A rejection reason is required.');
      return;
    }
    setError('');
    setNotice('');
    try {
      await apiClient.put(`/admin/riders/${selectedId}/verify`, payload, token);
      setNotice('Rider verification updated.');
      await Promise.all([loadApplications(), loadDetails(selectedId)]);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Rider verification failed.');
    }
  };

  const approveFee = async (paymentId: string, decision: 'APPROVED' | 'REJECTED') => {
    setError('');
    setNotice('');
    try {
      await apiClient.put(`/admin/rider-payments/${paymentId}/verify`, { decision, reviewNotes: adminNotes }, token);
      setNotice(`Registration fee ${decision === 'APPROVED' ? 'approved' : 'rejected'}.`);
      await Promise.all([loadApplications(), loadDetails(selectedId)]);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Fee verification failed.');
    }
  };

  const privateDocumentUrl = (key: string) =>
    `${API_BASE}/admin/riders/${encodeURIComponent(selectedId)}/document/${encodeURIComponent(key)}`;

  return (
    <div className="space-y-4 text-slate-900">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-[#061A36]">Rider Applications</h1>
          <p className="mt-1 text-xs text-slate-500">Review rider identity, licence, motorcycle, fee evidence, and strict activation.</p>
        </div>
        <button type="button" onClick={() => void loadApplications()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#0B2450] shadow-sm disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([
          { label: 'Total', value: meta.total, Icon: Bike },
          { label: 'Pending', value: counts.PENDING || 0, Icon: AlertTriangle },
          { label: 'Under review', value: counts.UNDER_REVIEW || 0, Icon: FileText },
          { label: 'Approved', value: counts.APPROVED || 0, Icon: CheckCircle2 }
        ] as const).map(({ label, value, Icon }) => (
          <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><span className="text-[11px] font-bold text-slate-500">{label}</span><Icon className="h-4 w-4 text-[#FF7900]" /></div>
            <div className="mt-2 text-2xl font-black text-[#061A36]">{value}</div>
          </div>
        ))}
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">{notice}</div>}

      <div className="grid min-h-[620px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="border-b border-slate-200 bg-slate-50/70 lg:border-b-0 lg:border-r">
          <div className="border-b border-slate-200 p-3">
            <form onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchDraft.trim()); }} className="flex gap-2">
              <label className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Search rider applications…" className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#FF7900]" />
              </label>
              <button type="submit" className="rounded-xl bg-[#061A36] px-3 text-xs font-bold text-white">Search</button>
            </form>
            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
              {RIDER_STATUSES.map((value) => (
                <button key={value} type="button" onClick={() => { setStatus(value); setPage(1); }} className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-bold ${status === value ? 'border-[#061A36] bg-[#061A36] text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
                  {value === 'ALL' ? 'All' : value.replace(/_/g, ' ')} {value === 'ALL' ? meta.total : counts[value] || 0}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[520px] space-y-2 overflow-y-auto p-3">
            {loading && <div className="py-10 text-center text-xs text-slate-400">Loading riders…</div>}
            {!loading && applications.length === 0 && <div className="py-10 text-center text-xs text-slate-400">No riders match this filter.</div>}
            {applications.map((rider) => (
              <button key={rider.id} type="button" onClick={() => { setSelectedId(rider.id); setDetails(null); setTab('personal'); }} className={`w-full rounded-xl border p-3 text-left transition ${selectedId === rider.id ? 'border-[#FF7900] bg-orange-50/60 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                <div className="flex gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B2450] text-sm font-black text-white">{(rider.fullName || 'R').slice(0, 1).toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="truncate text-xs font-black text-slate-900">{rider.fullName}</div>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black ${statusClass(rider.status)}`}>{rider.status.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="mt-1 truncate text-[11px] font-bold text-slate-600">{rider.vehicleType || 'Motorcycle'} · {rider.plateNumber || 'Plate pending'}</div>
                    <div className="mt-1 truncate text-[10px] text-slate-500">{rider.user?.email}</div>
                    <div className="mt-1 flex justify-between text-[9px] text-slate-400"><span>{rider.applicationRef || 'Reference unavailable'}</span><span>{rider.zone}</span></div>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-[10px] text-slate-500">
            <span>Page {meta.page} of {meta.totalPages}</span>
            <div className="flex gap-1">
              <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" /></button>
              <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </aside>

        <section className="min-w-0">
          {!selectedId && <div className="flex h-full min-h-[560px] items-center justify-center p-8 text-center"><div><Bike className="mx-auto h-10 w-10 text-slate-300" /><div className="mt-3 text-sm font-bold text-slate-600">Select a rider application</div></div></div>}
          {selectedId && detailLoading && <div className="flex h-full min-h-[560px] items-center justify-center text-xs text-slate-500">Loading rider details…</div>}
          {selectedId && !detailLoading && details && (
            <div className="flex h-full flex-col">
              <div className="border-b border-slate-200 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div><div className="text-[10px] font-black uppercase tracking-widest text-[#FF7900]">{details.applicationRef || 'Rider application'}</div><h2 className="mt-1 text-lg font-black text-[#061A36]">{details.fullName}</h2></div>
                  <span className={`rounded-full border px-3 py-1 text-[10px] font-black ${statusClass(details.status)}`}>{details.status.replace(/_/g, ' ')}</span>
                </div>
                <div className="mt-4 flex gap-1 overflow-x-auto">
                  {([
                    ['personal', 'Personal Information'],
                    ['identity', 'Identity Documents'],
                    ['licence', 'Driving Licence'],
                    ['motorcycle', 'Motorcycle Details'],
                    ['fee', 'Registration Fee'],
                    ['history', 'Application History']
                  ] as const).map(([value, label]) => (
                    <button key={value} type="button" onClick={() => setTab(value)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold ${tab === value ? 'bg-[#061A36] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>
                  ))}
                </div>
              </div>

              <div className="max-h-[620px] flex-1 overflow-y-auto p-5">
                {tab === 'personal' && (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <h3 className="mb-2 text-xs font-black text-[#061A36]">Personal Information</h3>
                      {details.documentsAvailable?.profilePhoto && (
                        <SecureImage
                          label="Rider profile photograph"
                          token={token}
                          fetchUrl={() => fetch(privateDocumentUrl('profilePhoto'), { headers: { Authorization: `Bearer ${token}` } })}
                        />
                      )}
                      <InfoRow label="Full name" value={details.fullName} />
                      <InfoRow label="Father's name" value={details.fatherName} />
                      <InfoRow label="Date of birth" value={details.dateOfBirth ? new Date(details.dateOfBirth).toLocaleDateString() : null} />
                      <InfoRow label="Age" value={details.age} />
                      <InfoRow label="Mobile" value={details.user?.phone} />
                      <InfoRow label="Email" value={details.user?.email} />
                      <InfoRow label="Address" value={details.residentialAddress} />
                      <InfoRow label="Operating zone" value={details.zone} />
                    </div>
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <h3 className="mb-2 text-xs font-black text-[#061A36]">Activation Checklist</h3>
                      <InfoRow label="Application" value={details.status} />
                      <InfoRow label="Identity" value={details.identityStatus} />
                      <InfoRow label="Licence" value={details.licenceStatus} />
                      <InfoRow label="Registration fee" value={details.paymentStatus} />
                      <InfoRow label="Verification" value={details.verificationStatus} />
                      <InfoRow label="Rider ID" value={details.riderCode} />
                    </div>
                  </div>
                )}
                {tab === 'identity' && (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <InfoRow label="CNIC" value={details.cnicMasked} />
                      <InfoRow label="Identity status" value={details.identityStatus} />
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {details.documentsAvailable?.cnicFront && <SecureImage label="CNIC front" token={token} fetchUrl={() => fetch(privateDocumentUrl('cnicFront'), { headers: { Authorization: `Bearer ${token}` } })} />}
                      {details.documentsAvailable?.cnicBack && <SecureImage label="CNIC back" token={token} fetchUrl={() => fetch(privateDocumentUrl('cnicBack'), { headers: { Authorization: `Bearer ${token}` } })} />}
                      {details.profilePhotoPath && <SecureImage label="Rider photograph" token={token} fetchUrl={() => fetch(privateDocumentUrl('profilePhoto'), { headers: { Authorization: `Bearer ${token}` } })} />}
                    </div>
                  </div>
                )}
                {tab === 'licence' && (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <InfoRow label="Licence number" value={details.licenceNumber} />
                      <InfoRow label="Licence expiry" value={details.licenceExpiry ? new Date(details.licenceExpiry).toLocaleDateString() : null} />
                      <InfoRow label="Licence status" value={details.licenceStatus} />
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {details.documentsAvailable?.licenceFront && <SecureImage label="Licence front" token={token} fetchUrl={() => fetch(privateDocumentUrl('licenceFront'), { headers: { Authorization: `Bearer ${token}` } })} />}
                      {details.documentsAvailable?.licenceBack && <SecureImage label="Licence back" token={token} fetchUrl={() => fetch(privateDocumentUrl('licenceBack'), { headers: { Authorization: `Bearer ${token}` } })} />}
                    </div>
                  </div>
                )}
                {tab === 'motorcycle' && (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <InfoRow label="Manufacturer" value={details.motorcycleMake} />
                      <InfoRow label="Model" value={details.motorcycleModel || details.vehicleType} />
                      <InfoRow label="Manufacturing year" value={details.motorcycleYear} />
                      <InfoRow label="Ownership" value={details.ownershipType} />
                      <InfoRow label="Registration status" value={details.isRegistered ? 'Registered' : 'Unregistered'} />
                      <InfoRow label="Vehicle registration" value={details.plateNumber} />
                    </div>
                    {details.documentsAvailable?.registrationDoc && <SecureImage label="Motorcycle registration document" token={token} fetchUrl={() => fetch(privateDocumentUrl('registrationDoc'), { headers: { Authorization: `Bearer ${token}` } })} />}
                  </div>
                )}
                {tab === 'fee' && (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <InfoRow label="Required fee" value="PKR 5,000" />
                      <InfoRow label="Payment status" value={details.paymentStatus} />
                    </div>
                    {(details.feePayments || []).map((payment: any) => (
                      <div key={payment.id} className="rounded-2xl border border-slate-200 p-4">
                        <InfoRow label="Method" value={payment.paymentMethod} />
                        <InfoRow label="Transaction ID" value={payment.transactionId} />
                        <InfoRow label="Amount" value={`PKR ${Number(payment.amountPkr || 0).toLocaleString()}`} />
                        <InfoRow label="Submitted" value={payment.createdAt ? new Date(payment.createdAt).toLocaleString() : null} />
                        <InfoRow label="Decision" value={payment.status} />
                        {payment.receiptPath && <SecureImage label="Payment receipt" token={token} fetchUrl={() => fetch(privateDocumentUrl(`paymentReceipt:${payment.id}`), { headers: { Authorization: `Bearer ${token}` } })} />}
                        {payment.status !== 'APPROVED' && (
                          <div className="mt-3 flex gap-2">
                            <button type="button" onClick={() => void approveFee(payment.id, 'APPROVED')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Approve Payment</button>
                            <button type="button" onClick={() => void approveFee(payment.id, 'REJECTED')} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white">Reject Payment</button>
                          </div>
                        )}
                      </div>
                    ))}
                    {(details.feePayments || []).length === 0 && <div className="rounded-xl border border-slate-200 p-5 text-xs text-slate-500">No fee payment evidence submitted.</div>}
                  </div>
                )}
                {tab === 'history' && (
                  <div className="space-y-2">
                    {(details.auditLogs || []).length === 0 && <div className="rounded-xl border border-slate-200 p-5 text-xs text-slate-500">No administrative history recorded.</div>}
                    {(details.auditLogs || []).map((event: any) => (
                      <div key={event.id} className="rounded-xl border border-slate-200 p-3">
                        <div className="text-xs font-black text-slate-800">{event.action.replace(/_/g, ' ')}</div>
                        <div className="mt-1 text-[10px] text-slate-500">{new Date(event.createdAt).toLocaleString()}</div>
                        {event.details && <div className="mt-2 text-[10px] text-slate-600">{event.details}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-200 p-4">
                <div className="grid gap-2 md:grid-cols-2">
                  <textarea value={adminNotes} onChange={(event) => setAdminNotes(event.target.value)} rows={2} placeholder="Internal verification notes / rejection reason…" className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#FF7900]" />
                  <div>
                    <input value={documentNote} onChange={(event) => setDocumentNote(event.target.value)} placeholder="Request missing or clearer documents…" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#FF7900]" />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void runVerification({ identityStatus: 'APPROVED', adminNotes })} className="rounded-lg border border-cyan-300 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-700">Approve Identity</button>
                  <button type="button" onClick={() => void runVerification({ licenceStatus: 'APPROVED', adminNotes })} className="rounded-lg border border-cyan-300 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-700">Approve Licence</button>
                  <button type="button" onClick={() => void runVerification({ applicationStatus: 'APPROVED', adminNotes })} className="rounded-lg bg-[#061A36] px-3 py-2 text-xs font-black text-white">Approve Application</button>
                  <button type="button" onClick={() => void runVerification({ applicationStatus: 'DOCUMENTS_REQUIRED', requestedDocumentsNote: documentNote, adminNotes })} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">Request Documents</button>
                  <button type="button" onClick={() => void runVerification({ applicationStatus: 'REJECTED', adminNotes })} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white">Reject Application</button>
                  {details.status === 'APPROVED' && (
                    <button type="button" onClick={() => void runVerification({ applicationStatus: 'SUSPENDED', adminNotes })} className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">Suspend Rider</button>
                  )}
                  {details.status === 'SUSPENDED' && (
                    <button type="button" onClick={async () => {
                      setError('');
                      setNotice('');
                      try {
                        await apiClient.post(`/admin/riders/${selectedId}/unblock`, { reason: adminNotes }, token);
                        setNotice('Rider eligibility restored.');
                        await Promise.all([loadApplications(), loadDetails(selectedId)]);
                      } catch (restoreError) {
                        setError(restoreError instanceof Error ? restoreError.message : 'Rider restore failed.');
                      }
                    }} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Restore Eligible Rider</button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3 border-b border-slate-100 py-2.5 last:border-0">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      <span className="break-words text-xs font-bold text-slate-900">{value || '—'}</span>
    </div>
  );
}

function SecureImage({
  url,
  label,
  fetchUrl,
  token
}: {
  url?: string;
  label: string;
  fetchUrl: () => Promise<Response>;
  token: string;
}) {
  const [objectUrl, setObjectUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }, [objectUrl]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchUrl();
      if (!response.ok) throw new Error(`Private document request failed (HTTP ${response.status}).`);
      const blob = await response.blob();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setObjectUrl(URL.createObjectURL(blob));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Document could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
          <FileText className="h-4 w-4 text-[#FF7900]" />
          {label}
        </div>
        {!objectUrl && (
          <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#0B2450] disabled:opacity-50">
            <Eye className="h-3.5 w-3.5" />{loading ? 'Loading…' : 'View securely'}
          </button>
        )}
      </div>
      {error && <div className="mt-2 text-[10px] font-semibold text-rose-600">{error}</div>}
      {objectUrl && (
        <img src={objectUrl} alt={label} className="mt-3 max-h-56 w-full rounded-lg border border-slate-200 bg-white object-contain" />
      )}
    </div>
  );
}

export function AdminMerchantApplicationWorkspace({ token }: { token: string }) {
  const [applications, setApplications] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [status, setStatus] = useState('ALL');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState('');
  const [details, setDetails] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [tab, setTab] = useState<'basic' | 'documents' | 'shop' | 'history'>('basic');
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadApplications = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10', status });
      if (search) params.set('search', search);
      const response = await apiClient.get(`/admin/merchants?${params.toString()}`, token);
      if (!response.success || !Array.isArray(response.data)) throw new Error('Invalid merchant registry response.');
      setApplications(response.data);
      setCounts(response.counts || {});
      setMeta(response.meta || { page, totalPages: 1, total: response.data.length });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Merchant applications could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  const loadDetails = async (id: string) => {
    setDetailLoading(true);
    setError('');
    try {
      const [detailsResponse, historyResponse] = await Promise.all([
        apiClient.get(`/admin/merchants/${id}`, token),
        apiClient.get(`/admin/merchants/${id}/history`, token)
      ]);
      setDetails(detailsResponse.data);
      setHistory(Array.isArray(historyResponse.data) ? historyResponse.data : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Application details could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => { void loadApplications(); }, [token, page, status, search]);
  useEffect(() => { if (selectedId) void loadDetails(selectedId); }, [selectedId, token]);

  const runAction = async (operation: () => Promise<any>) => {
    setError('');
    setNotice('');
    try {
      await operation();
      setNotice('Decision recorded successfully.');
      await loadApplications();
      if (selectedId) await loadDetails(selectedId);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The review action failed.');
    }
  };

  const documentTypes = useMemo(() => [
    ['PROFILE_PHOTO', 'Owner profile photograph', true],
    ['CNIC_FRONT', 'CNIC front image', true],
    ['CNIC_BACK', 'CNIC back image', true],
    ['BUSINESS_DOCUMENT', 'Business ownership / authorization', false],
    ['BUSINESS_LICENSE', 'Business license', false],
    ['TAX_DOCUMENT', 'Tax document', false],
    ['OTHER', 'Additional supporting document', false]
  ] as const, []);

  const currentStatus = details?.status;

  return (
    <div className="space-y-4 text-slate-900">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-[#061A36]">Merchant Applications</h1>
          <p className="mt-1 text-xs text-slate-500">Review and verify real marketplace merchant applications.</p>
        </div>
        <button type="button" onClick={() => void loadApplications()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#0B2450] shadow-sm disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([
          { label: 'Total', value: Object.values(counts).reduce((sum, value) => sum + value, 0), Icon: Store },
          { label: 'Pending', value: counts.PENDING || 0, Icon: AlertTriangle },
          { label: 'Under review', value: counts.UNDER_REVIEW || 0, Icon: FileText },
          { label: 'Approved', value: counts.APPROVED || 0, Icon: CheckCircle2 }
        ] as const).map(({ label, value, Icon }) => (
          <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500">{label}</span>
              <Icon className="h-4 w-4 text-[#FF7900]" />
            </div>
            <div className="mt-2 text-2xl font-black text-[#061A36]">{value}</div>
          </div>
        ))}
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">{notice}</div>}

      <div className="grid min-h-[620px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="border-b border-slate-200 bg-slate-50/70 lg:border-b-0 lg:border-r">
          <div className="border-b border-slate-200 p-3">
            <form onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchDraft.trim()); }} className="flex gap-2">
              <label className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Search applications…" className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#FF7900]" />
              </label>
              <button type="submit" className="rounded-xl bg-[#061A36] px-3 text-xs font-bold text-white">Search</button>
            </form>
            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
              {MERCHANT_STATUSES.map((value) => (
                <button key={value} type="button" onClick={() => { setStatus(value); setPage(1); }} className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-bold ${status === value ? 'border-[#061A36] bg-[#061A36] text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
                  {value === 'ALL' ? 'All' : value.replace(/_/g, ' ')} {value === 'ALL' ? meta.total : counts[value] || 0}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[520px] space-y-2 overflow-y-auto p-3">
            {loading && <div className="py-10 text-center text-xs text-slate-400">Loading applications…</div>}
            {!loading && applications.length === 0 && <div className="py-10 text-center text-xs text-slate-400">No applications match this filter.</div>}
            {applications.map((application) => (
              <button key={application.id} type="button" onClick={() => { setSelectedId(application.id); setDetails(null); setHistory([]); setTab('basic'); }} className={`w-full rounded-xl border p-3 text-left transition ${selectedId === application.id ? 'border-[#FF7900] bg-orange-50/60 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                <div className="flex gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B2450] text-sm font-black text-white">
                    {(application.ownerName || 'M').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="truncate text-xs font-black text-slate-900">{application.ownerName}</div>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black ${statusClass(application.status)}`}>{application.status.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="mt-1 truncate text-[11px] font-bold text-slate-600">{application.shop?.shopName || 'Shop unavailable'}</div>
                    <div className="mt-1 truncate text-[10px] text-slate-500">{application.user?.email}</div>
                    <div className="mt-1 flex justify-between text-[9px] text-slate-400">
                      <span>{application.applicationRef || 'Reference unavailable'}</span>
                      <span>{application.submittedAt ? new Date(application.submittedAt).toLocaleDateString() : 'Legacy'}</span>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-[10px] text-slate-500">
            <span>Page {meta.page} of {meta.totalPages}</span>
            <div className="flex gap-1">
              <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" /></button>
              <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </aside>

        <section className="min-w-0">
          {!selectedId && <div className="flex h-full min-h-[560px] items-center justify-center p-8 text-center"><div><Store className="mx-auto h-10 w-10 text-slate-300" /><div className="mt-3 text-sm font-bold text-slate-600">Select a merchant application</div></div></div>}
          {selectedId && detailLoading && <div className="flex h-full min-h-[560px] items-center justify-center text-xs text-slate-500">Loading private application data…</div>}
          {selectedId && !detailLoading && details && (
            <div className="flex h-full flex-col">
              <div className="border-b border-slate-200 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-[#FF7900]">{details.applicationRef || 'Merchant application'}</div>
                    <h2 className="mt-1 text-lg font-black text-[#061A36]">{details.shop?.shopName || details.ownerName}</h2>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-[10px] font-black ${statusClass(details.status)}`}>{details.status.replace(/_/g, ' ')}</span>
                </div>
                <div className="mt-4 flex gap-1 overflow-x-auto">
                  {([
                    ['basic', 'Basic Information'],
                    ['documents', 'Documents'],
                    ['shop', 'Shop Details'],
                    ['history', 'Application History']
                  ] as const).map(([value, label]) => (
                    <button key={value} type="button" onClick={() => setTab(value)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold ${tab === value ? 'bg-[#061A36] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>
                  ))}
                </div>
              </div>

              <div className="max-h-[620px] flex-1 overflow-y-auto p-5">
                {tab === 'basic' && (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <h3 className="mb-2 text-xs font-black text-[#061A36]">Personal Information</h3>
                      {details.documents?.find((document: any) => document.documentType === 'PROFILE_PHOTO' && document.isCurrent) && (
                        <SecureImage
                          label="Owner profile photograph"
                          token={token}
                          fetchUrl={() => {
                            const document = details.documents.find((item: any) => item.documentType === 'PROFILE_PHOTO' && item.isCurrent);
                            return fetch(`${API_BASE}/admin/merchants/${encodeURIComponent(selectedId)}/documents/${encodeURIComponent(document.id)}`, { headers: { Authorization: `Bearer ${token}` } });
                          }}
                        />
                      )}
                      <InfoRow label="Full name" value={details.ownerName} />
                      <InfoRow label="Father's name" value={details.fatherName} />
                      <InfoRow label="Date of birth" value={details.dateOfBirth ? new Date(details.dateOfBirth).toLocaleDateString() : null} />
                      <InfoRow label="Mobile" value={details.user?.phone} />
                      <InfoRow label="Email" value={details.user?.email} />
                      <InfoRow label="Residential address" value={details.residentialAddress} />
                    </div>
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <h3 className="mb-2 text-xs font-black text-[#061A36]">Application Details</h3>
                      <InfoRow label="Reference" value={details.applicationRef} />
                      <InfoRow label="Submitted" value={details.submittedAt ? new Date(details.submittedAt).toLocaleString() : 'Legacy record'} />
                      <InfoRow label="Status" value={details.status} />
                      <InfoRow label="Identity" value={details.identityStatus} />
                      <InfoRow label="Business" value={details.businessStatus} />
                    </div>
                  </div>
                )}
                {tab === 'shop' && (
                  <div className="rounded-2xl border border-slate-200 p-5">
                    <h3 className="mb-3 text-xs font-black text-[#061A36]">Shop Details</h3>
                    <InfoRow label="Shop name" value={details.shop?.shopName} />
                    <InfoRow label="Category" value={details.shop?.category} />
                    <InfoRow label="Description" value={details.shop?.description} />
                    <InfoRow label="Operating zone" value={details.shop?.zone} />
                    <InfoRow label="Address" value={details.shop?.address} />
                    <InfoRow label="Shop contact" value={details.shop?.contactPhone} />
                    <InfoRow label="Opening hours" value={details.shop?.openingHours} />
                  </div>
                )}
                {tab === 'documents' && (
                  <div className="space-y-3">
                    {documentTypes.map(([type, label, required]) => {
                      const versions = (details.documents || []).filter((document: any) => document.documentType === type);
                      const current = versions.find((document: any) => document.isCurrent);
                      return (
                        <div key={type} className="rounded-2xl border border-slate-200 p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <div>
                              <div className="text-xs font-black text-slate-900">{label}</div>
                              <div className="mt-0.5 text-[10px] text-slate-500">{required ? 'Required' : 'Optional / applicable'} · {current ? current.status : 'Missing document'}</div>
                            </div>
                            {current && <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusClass(current.status)}`}>{current.status}</span>}
                          </div>
                          {!current ? <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 px-3 py-4 text-[10px] font-bold text-amber-700">No uploaded document</div> : (
                            <SecureImage
                              label={`${label} · v${current.version}`}
                              token={token}
                              fetchUrl={() => fetch(`${API_BASE}/admin/merchants/${encodeURIComponent(selectedId)}/documents/${encodeURIComponent(current.id)}`, { headers: { Authorization: `Bearer ${token}` } })}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {tab === 'history' && (
                  <div className="space-y-2">
                    {history.length === 0 && <div className="rounded-xl border border-slate-200 p-5 text-xs text-slate-500">No administrative history recorded.</div>}
                    {history.map((event) => (
                      <div key={event.id} className="rounded-xl border border-slate-200 p-3">
                        <div className="text-xs font-black text-slate-800">{event.action.replace(/_/g, ' ')}</div>
                        <div className="mt-1 text-[10px] text-slate-500">{new Date(event.createdAt).toLocaleString()} · Admin {event.adminUserId}</div>
                        {event.details && <div className="mt-2 break-words text-[10px] text-slate-600">{event.details}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-200 p-4">
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} placeholder="Rejection, suspension, or document-request reason…" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#FF7900]" />
                <div className="mt-3 flex flex-wrap gap-2">
                  {['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(currentStatus) && (
                    <>
                      <button type="button" onClick={() => runAction(() => apiClient.post(`/admin/merchants/${selectedId}/request-documents`, { explanation: reason }, token))} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">Request Documents</button>
                      <button type="button" onClick={() => runAction(() => apiClient.post(`/admin/merchants/${selectedId}/approve`, {}, token))} className="rounded-lg bg-[#061A36] px-3 py-2 text-xs font-black text-white">Approve Application</button>
                      <button type="button" onClick={() => runAction(() => apiClient.post(`/admin/merchants/${selectedId}/reject`, { reason }, token))} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white">Reject Application</button>
                    </>
                  )}
                  {currentStatus === 'APPROVED' && (
                    <button type="button" onClick={() => runAction(() => apiClient.post(`/admin/merchants/${selectedId}/suspend`, { reason }, token))} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white">Suspend Merchant</button>
                  )}
                  {currentStatus === 'SUSPENDED' && (
                    <button type="button" onClick={() => runAction(() => apiClient.post(`/admin/merchants/${selectedId}/unblock`, { reason }, token))} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Restore Eligible Merchant</button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
