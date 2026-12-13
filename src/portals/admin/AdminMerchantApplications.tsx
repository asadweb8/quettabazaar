import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Eye, EyeOff, FileCheck2, Search, ShieldCheck, X } from 'lucide-react';
import { API_BASE, apiClient } from '../../api/client';

const STATUSES = ['ALL', 'PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED'];

function SecureDocumentPreview({
  merchantId,
  document,
  token
}: {
  merchantId: string;
  document: any;
  token: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const loadDocument = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(
        `${API_BASE}/admin/merchants/${encodeURIComponent(merchantId)}/documents/${encodeURIComponent(document.id)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!response.ok) throw new Error(`Private document request failed (HTTP ${response.status}).`);
      setUrl(URL.createObjectURL(await response.blob()));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Private document could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-slate-700 bg-[#07152D] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold text-white">{document.documentType.replace(/_/g, ' ')}</div>
          <div className="mt-0.5 text-[9px] text-slate-400">
            {document.originalFileName || 'Private document'} · v{document.version} · {document.status}
            {document.isCurrent ? '' : ' · superseded'}
          </div>
          {document.reviewReason && <div className="mt-1 text-[9px] text-amber-200">{document.reviewReason}</div>}
        </div>
        {!url && (
          <button type="button" onClick={loadDocument} disabled={loading} className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50">
            <Eye className="h-3 w-3" />{loading ? 'Loading…' : 'View securely'}
          </button>
        )}
      </div>
      {error && <div role="alert" className="text-[10px] text-rose-300">{error}</div>}
      {url && (document.mimeType === 'application/pdf'
        ? <iframe title={`${document.documentType} version ${document.version}`} src={url} className="h-72 w-full rounded-lg border border-slate-700 bg-white" />
        : <img src={url} alt={`${document.documentType} version ${document.version}`} className="max-h-72 w-full rounded-lg border border-slate-700 bg-slate-950 object-contain" />)}
    </div>
  );
}

export function AdminMerchantApplications({ token }: { token: string }) {
  const [applications, setApplications] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1, total: 0 });
  const [status, setStatus] = useState('ALL');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [zone, setZone] = useState('');
  const [submittedFrom, setSubmittedFrom] = useState('');
  const [submittedTo, setSubmittedTo] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [details, setDetails] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [notice, setNotice] = useState('');
  const [showCnic, setShowCnic] = useState(false);

  const loadApplications = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10', status });
      if (search) params.set('search', search);
      if (category) params.set('category', category);
      if (zone) params.set('zone', zone);
      if (submittedFrom) params.set('submittedFrom', submittedFrom);
      if (submittedTo) params.set('submittedTo', submittedTo);
      const response = await apiClient.get(`/admin/merchants?${params.toString()}`, token);
      if (!response.success || !Array.isArray(response.data)) throw new Error('The merchant application registry returned an invalid response.');
      setApplications(response.data);
      setCounts(response.counts || {});
      setMeta(response.meta || { page: 1, totalPages: 1, total: response.data.length });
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
      const [applicationResponse, historyResponse] = await Promise.all([
        apiClient.get(`/admin/merchants/${id}`, token),
        apiClient.get(`/admin/merchants/${id}/history`, token)
      ]);
      if (!applicationResponse.success || !applicationResponse.data) throw new Error('Merchant application details are unavailable.');
      setDetails(applicationResponse.data);
      setHistory(Array.isArray(historyResponse.data) ? historyResponse.data : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Merchant application details could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    void loadApplications();
  }, [token, page, status, search, category, zone, submittedFrom, submittedTo]);

  useEffect(() => {
    if (selectedId) void loadDetails(selectedId);
  }, [selectedId, token]);

  const runAction = async (key: string, operation: () => Promise<any>, requiresReason = false) => {
    if (!selectedId) return;
    if (requiresReason && !reason.trim()) {
      setError('Enter an explanation before continuing.');
      return;
    }
    setBusyAction(key);
    setError('');
    setNotice('');
    try {
      await operation();
      setNotice('Application updated and administrator action recorded.');
      setReason('');
      await Promise.all([loadApplications(), loadDetails(selectedId)]);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The requested review action failed.');
    } finally {
      setBusyAction('');
    }
  };

  const reviewDocument = (document: any, documentStatus: 'APPROVED' | 'REJECTED' | 'RESUBMIT_REQUIRED') => {
    const needsReason = documentStatus !== 'APPROVED';
    const reviewReason = needsReason ? reason.trim() : reason.trim() || 'Verified by authorized administrator.';
    return runAction(`document-${document.id}-${documentStatus}`, () =>
      apiClient.put(`/admin/merchants/${selectedId}/documents/${document.id}/status`, {
        status: documentStatus,
        reason: reviewReason
      }, token), needsReason);
  };

  const currentStatus = details?.status || '';
  const finalPage = Number(meta.totalPages) || 1;
  const totalApplications = Number(meta.total) || 0;

  return (
    <section className="space-y-5 rounded-3xl border border-slate-800 bg-[#0B1530] p-5 shadow-xl sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500/10 p-2.5 text-emerald-300"><ShieldCheck className="h-5 w-5" /></div>
          <div>
            <h2 className="text-base font-black text-white">Merchant verification registry</h2>
            <p className="text-[10px] text-slate-400">Search, privately review documents, and record every decision.</p>
          </div>
        </div>
        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold text-emerald-200">{totalApplications} matching applications</span>
      </div>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setSearch(searchDraft.trim());
        }}
      >
        <label className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Reference, owner, email, phone, shop…" className="w-full rounded-xl border border-slate-700 bg-[#07152D] py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-orange-400 focus:outline-none" />
        </label>
        <button type="submit" className="rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-orange-400">Search</button>
        <button type="button" onClick={() => { setSearchDraft(''); setSearch(''); setCategory(''); setZone(''); setSubmittedFrom(''); setSubmittedTo(''); setPage(1); }} className="rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800">Clear</button>
        <button type="button" onClick={() => void loadApplications()} disabled={loading} className="rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:opacity-40">Refresh</button>
      </form>

      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[10px] font-bold text-slate-400">Type
          <input value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} placeholder="e.g. Food & Dining" className="mt-1 block rounded-xl border border-slate-700 bg-[#07152D] px-3 py-2 text-xs text-white" />
        </label>
        <label className="text-[10px] font-bold text-slate-400">Zone
          <input value={zone} onChange={(event) => { setZone(event.target.value); setPage(1); }} placeholder="e.g. Jinnah Road" className="mt-1 block rounded-xl border border-slate-700 bg-[#07152D] px-3 py-2 text-xs text-white" />
        </label>
        <label className="text-[10px] font-bold text-slate-400">Submitted from
          <input type="date" value={submittedFrom} onChange={(event) => { setSubmittedFrom(event.target.value); setPage(1); }} className="mt-1 block rounded-xl border border-slate-700 bg-[#07152D] px-3 py-2 text-xs text-white" />
        </label>
        <label className="text-[10px] font-bold text-slate-400">Submitted to
          <input type="date" value={submittedTo} onChange={(event) => { setSubmittedTo(event.target.value); setPage(1); }} className="mt-1 block rounded-xl border border-slate-700 bg-[#07152D] px-3 py-2 text-xs text-white" />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUSES.map((value) => (
          <button key={value} type="button" onClick={() => { setStatus(value); setPage(1); }} className={`rounded-full border px-3 py-1.5 text-[10px] font-bold transition ${status === value ? 'border-orange-400 bg-orange-500 text-slate-950' : 'border-slate-700 bg-[#07152D] text-slate-300 hover:border-orange-500/50'}`}>
            {value.replace(/_/g, ' ')} <span className="opacity-75">{value === 'ALL' ? Object.values(counts).reduce((sum, count) => sum + count, 0) : counts[value] || 0}</span>
          </button>
        ))}
      </div>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {notice && <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200"><CheckCircle2 className="h-4 w-4" />{notice}</div>}

      <div className="overflow-x-auto rounded-2xl border border-slate-800">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="bg-[#07152D] text-slate-400">
            <tr>
              <th className="px-4 py-3">Application / submitted</th>
              <th className="px-4 py-3">Owner / contact</th>
              <th className="px-4 py-3">Business</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {!loading && applications.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">No applications match this search.</td></tr>}
            {applications.map((application) => (
              <tr key={application.id} className="hover:bg-slate-900/50">
                <td className="px-4 py-3">
                  <div className="font-mono font-bold text-orange-200">{application.applicationRef || 'Reference unavailable'}</div>
                  <div className="mt-1 text-[10px] text-slate-500">{application.submittedAt ? new Date(application.submittedAt).toLocaleString() : 'Legacy record'}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-bold text-white">{application.ownerName}</div>
                  <div className="text-[10px] text-slate-400">{application.user?.email} · {application.user?.phone}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-bold text-slate-200">{application.shop?.shopName || '—'}</div>
                  <div className="text-[10px] text-slate-400">{application.shop?.category} · {application.shop?.zone}</div>
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-1 text-[9px] font-black uppercase text-slate-200">{application.status.replace(/_/g, ' ')}</span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button type="button" onClick={() => { setSelectedId(application.id); setDetails(null); setHistory([]); setReason(''); setError(''); setNotice(''); }} className="rounded-lg bg-amber-400 px-3 py-1.5 text-[10px] font-black text-slate-950 hover:bg-amber-300">Open application</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {loading && <div className="text-center text-[10px] text-slate-400">Loading application registry…</div>}
      <div className="flex items-center justify-between text-[10px] text-slate-400">
        <span>Page {meta.page || page} of {finalPage} · {totalApplications} results</span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 font-bold disabled:opacity-40"><ChevronLeft className="h-3 w-3" />Previous</button>
          <button type="button" disabled={page >= finalPage || loading} onClick={() => setPage((value) => value + 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 font-bold disabled:opacity-40">Next<ChevronRight className="h-3 w-3" /></button>
        </div>
      </div>

      {selectedId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6">
          <div className="max-h-[94vh] w-full max-w-6xl overflow-y-auto rounded-3xl border border-slate-700 bg-[#0B1530] p-5 text-xs text-white shadow-2xl sm:p-7">
            <div className="sticky top-0 z-10 -mx-5 -mt-5 mb-5 flex items-center justify-between border-b border-slate-800 bg-[#0B1530]/95 px-5 py-4 backdrop-blur sm:-mx-7 sm:-mt-7 sm:px-7">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-orange-300">{details?.applicationRef || 'Merchant application'}</div>
                <h3 className="mt-1 text-xl font-black">{details?.shop?.shopName || details?.ownerName || 'Application details'}</h3>
              </div>
              <button type="button" onClick={() => { setSelectedId(null); setDetails(null); }} aria-label="Close application" className="rounded-xl bg-slate-800 p-2 text-slate-200 hover:bg-slate-700"><X className="h-4 w-4" /></button>
            </div>

            {detailLoading || !details ? <div className="py-12 text-center text-slate-400">Loading private application data…</div> : (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ['Status', details.status],
                    ['Submitted', details.submittedAt ? new Date(details.submittedAt).toLocaleString() : 'Legacy record'],
                    ['Identity', details.identityStatus],
                    ['Business verification', details.businessStatus]
                  ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-800 bg-[#07152D] p-3"><div className="text-[9px] font-bold uppercase text-slate-500">{label}</div><div className="mt-1 font-bold text-white">{value}</div></div>)}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="space-y-3 rounded-2xl border border-slate-800 bg-[#07152D] p-4">
                    <h4 className="font-black text-white">Owner information</h4>
                    <dl className="grid grid-cols-2 gap-3 text-[10px]">
                      {[
                        ['Full name', details.ownerName],
                        ["Father's name", details.fatherName],
                        ['Date of birth', details.dateOfBirth ? new Date(details.dateOfBirth).toLocaleDateString() : 'Not provided'],
                        ['Email', details.user?.email],
                        ['Mobile', details.user?.phone],
                        ['Residential address', details.residentialAddress || 'Not provided']
                      ].map(([label, value]) => <div key={label}><dt className="text-slate-500">{label}</dt><dd className="mt-0.5 break-words font-bold text-slate-200">{value || '—'}</dd></div>)}
                    </dl>
                    <div className="flex items-center justify-between rounded-lg border border-slate-800 p-2.5">
                      <span className="text-[10px] text-slate-400">CNIC <strong className="ml-1 font-mono text-slate-200">{showCnic ? details.cnicNumber || 'Unavailable' : details.cnicMasked || 'Not provided'}</strong></span>
                      <button type="button" onClick={() => setShowCnic((value) => !value)} className="inline-flex items-center gap-1 text-[9px] font-bold text-cyan-200">{showCnic ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}{showCnic ? 'Hide' : 'Reveal'}</button>
                    </div>
                    <div className="text-[9px] text-slate-500">Revealing identity details is audited by the server.</div>
                  </section>
                  <section className="space-y-3 rounded-2xl border border-slate-800 bg-[#07152D] p-4">
                    <h4 className="font-black text-white">Business information</h4>
                    <dl className="grid grid-cols-2 gap-3 text-[10px]">
                      {[
                        ['Business name', details.shop?.shopName],
                        ['Category', details.shop?.category],
                        ['Operating zone', details.shop?.zone],
                        ['Shop contact', details.shop?.contactPhone],
                        ['Opening hours', details.shop?.openingHours],
                        ['Business address', details.shop?.address],
                        ['Description', details.shop?.description]
                      ].map(([label, value]) => <div key={label} className="col-span-2 sm:col-span-1"><dt className="text-slate-500">{label}</dt><dd className="mt-0.5 break-words font-bold text-slate-200">{value || '—'}</dd></div>)}
                    </dl>
                  </section>
                </div>

                <section className="space-y-3 rounded-2xl border border-slate-800 bg-[#07152D] p-4">
                  <h4 className="font-black text-white">Private verification documents</h4>
                  {!details.documents?.length && <div className="text-[10px] text-amber-200">No documents have been uploaded for this application.</div>}
                  <div className="grid gap-3 lg:grid-cols-2">
                    {(details.documents || []).map((document: any) => (
                      <div key={document.id} className="space-y-2">
                        <SecureDocumentPreview merchantId={selectedId} document={document} token={token} />
                        {document.isCurrent && ['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(currentStatus) && (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={Boolean(busyAction)} onClick={() => reviewDocument(document, 'APPROVED')} className="rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-[9px] font-bold text-emerald-200 disabled:opacity-40">Approve document</button>
                            <button type="button" disabled={Boolean(busyAction)} onClick={() => reviewDocument(document, 'RESUBMIT_REQUIRED')} className="rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[9px] font-bold text-amber-200 disabled:opacity-40">Request replacement</button>
                            <button type="button" disabled={Boolean(busyAction)} onClick={() => reviewDocument(document, 'REJECTED')} className="rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-[9px] font-bold text-rose-200 disabled:opacity-40">Reject document</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#07152D] p-4">
                    <h4 className="font-black text-white">Review notes</h4>
                    <label className="block text-[10px] text-slate-400">
                      Reason or notes (required for rejection, document requests, suspension, or restoration)
                      <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} rows={3} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#0B1530] p-3 text-xs text-white focus:border-orange-400 focus:outline-none" placeholder="Explain the decision or list missing information…" />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {['PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED'].includes(currentStatus) && (
                        <>
                          {currentStatus === 'PENDING' && <button type="button" disabled={Boolean(busyAction)} onClick={() => runAction('under-review', () => apiClient.put(`/admin/merchants/${selectedId}/status`, { status: 'UNDER_REVIEW' }, token))} className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-[10px] font-bold text-cyan-200 disabled:opacity-40">Start review</button>}
                          <button type="button" disabled={Boolean(busyAction)} onClick={() => runAction('request-documents', () => apiClient.post(`/admin/merchants/${selectedId}/request-documents`, { explanation: reason.trim() }, token), true)} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10px] font-bold text-amber-200 disabled:opacity-40">Request documents / correction</button>
                          <button type="button" disabled={Boolean(busyAction)} onClick={() => runAction('reject', () => apiClient.post(`/admin/merchants/${selectedId}/reject`, { reason: reason.trim() }, token), true)} className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[10px] font-bold text-rose-200 disabled:opacity-40">Reject</button>
                          <button type="button" disabled={Boolean(busyAction)} onClick={() => runAction('approve', () => apiClient.post(`/admin/merchants/${selectedId}/approve`, {}, token))} className="rounded-lg bg-emerald-500 px-3 py-2 text-[10px] font-black text-slate-950 disabled:opacity-40">Approve after verification</button>
                          <button type="button" disabled={Boolean(busyAction)} onClick={() => runAction('business-review', () => apiClient.put(`/admin/merchants/${selectedId}/verification`, { businessStatus: 'APPROVED', reason: reason.trim() }, token), true)} className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-[10px] font-bold text-indigo-200 disabled:opacity-40">Approve business verification</button>
                        </>
                      )}
                      {currentStatus === 'APPROVED' && <button type="button" disabled={Boolean(busyAction)} onClick={() => runAction('suspend', () => apiClient.post(`/admin/merchants/${selectedId}/suspend`, { reason: reason.trim() }, token), true)} className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[10px] font-bold text-rose-200 disabled:opacity-40">Suspend merchant</button>}
                      {currentStatus === 'SUSPENDED' && <button type="button" disabled={Boolean(busyAction)} onClick={() => runAction('restore', () => apiClient.post(`/admin/merchants/${selectedId}/unblock`, { reason: reason.trim() }, token), true)} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[10px] font-bold text-emerald-200 disabled:opacity-40">Restore eligible merchant</button>}
                    </div>
                    {busyAction && <div className="text-[10px] text-orange-200">Saving {busyAction.replace(/-/g, ' ')}…</div>}
                  </div>

                  <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#07152D] p-4">
                    <h4 className="font-black text-white">Application and admin decision history</h4>
                    <ol className="max-h-80 space-y-3 overflow-y-auto">
                      {history.length === 0 && <li className="text-[10px] text-slate-500">No administrative history is recorded.</li>}
                      {history.map((event) => {
                        let eventDetails: any = {};
                        try { eventDetails = JSON.parse(event.details || '{}'); } catch { eventDetails = { note: event.details }; }
                        return (
                          <li key={event.id} className="border-l border-slate-700 pl-3">
                            <div className="text-[10px] font-bold text-slate-200">{event.action.replace(/_/g, ' ')}</div>
                            <div className="text-[9px] text-slate-500">{new Date(event.createdAt).toLocaleString()} · Admin {event.adminUserId}</div>
                            {(eventDetails.from || eventDetails.to) && <div className="mt-1 text-[9px] text-cyan-200">{eventDetails.from || '—'} → {eventDetails.to || '—'}</div>}
                            {(eventDetails.reason || eventDetails.explanation || eventDetails.note) && <div className="mt-1 break-words text-[9px] text-slate-400">{eventDetails.reason || eventDetails.explanation || eventDetails.note}</div>}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
