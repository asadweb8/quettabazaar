import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  Wallet,
  Settings,
  History
} from 'lucide-react';
import { apiClient, API_BASE } from '../../api/client';
import { DigitalRiderIdCard } from '../rider/DigitalRiderIdCard';

/**
 * Fetches a private document with Admin JWT Authorization header and returns an object URL.
 */
function PrivateDocPreview({
  riderId,
  docKey,
  label,
  token
}: {
  riderId: string;
  docKey: string;
  label: string;
  token: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const loadDoc = async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await fetch(`${API_BASE}/admin/riders/${riderId}/document/${encodeURIComponent(docKey)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Document unavailable');
      const blob = await res.blob();
      setBlobUrl(URL.createObjectURL(blob));
    } catch (e: any) {
      setErr(e.message || 'Failed to load document');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  return (
    <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-slate-200">{label}</span>
        {!blobUrl && (
          <button
            type="button"
            onClick={loadDoc}
            disabled={loading}
            className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-[10px] font-bold inline-flex items-center gap-1"
          >
            <Eye className="w-3 h-3" />
            <span>{loading ? 'Loading...' : 'View Securely'}</span>
          </button>
        )}
      </div>
      {err && <div className="text-[10px] text-rose-400">{err}</div>}
      {blobUrl && (
        <img src={blobUrl} alt={label} className="w-full max-h-48 object-contain rounded-lg bg-slate-950 border border-slate-700" />
      )}
    </div>
  );
}

export function AdminRiderInspectionModal({
  riderId,
  token,
  onClose,
  onUpdated
}: {
  riderId: string;
  token: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState<any>(null);
  const [showFullCnic, setShowFullCnic] = useState(false);
  const [adminNotes, setAdminNotes] = useState('');
  const [docRequestNote, setDocRequestNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadDetails = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(`/admin/riders/${riderId}/details`, token);
      if (res.success && res.data) {
        setDetails(res.data);
        setAdminNotes(res.data.adminNotes || '');
        setDocRequestNote(res.data.requestedDocumentsNote || '');
      }
    } catch (e: any) {
      setErr(e.message || 'Failed to load rider details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [riderId]);

  const sendVerificationUpdate = async (payload: any) => {
    if (payload.applicationStatus === 'REJECTED' && (!adminNotes || !adminNotes.trim())) {
      setErr('A rejection reason is required.');
      return;
    }
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiClient.put(`/admin/riders/${riderId}/verify`, payload, token);
      if (res.success) {
        setMsg(res.message || 'Verification updated.');
        await loadDetails();
        onUpdated();
      }
    } catch (e: any) {
      setErr(e.message || 'Update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePaymentDecision = async (paymentId: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiClient.put(
        `/admin/rider-payments/${paymentId}/verify`,
        { decision, reviewNotes: adminNotes || undefined },
        token
      );
      if (res.success) {
        setMsg(res.message || `Payment ${decision}.`);
        await loadDetails();
        onUpdated();
      }
    } catch (e: any) {
      setErr(e.message || 'Payment verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#0B1530] border border-slate-700 rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 text-xs text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <div className="text-[11px] font-bold text-[#FF7900] uppercase">
              Rider Verification Management • {details?.applicationRef || riderId}
            </div>
            <h3 className="text-lg font-black text-white">
              {details?.fullName || 'Loading Rider...'}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {msg && (
          <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 font-bold">
            {msg}
          </div>
        )}
        {err && (
          <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold">
            {err}
          </div>
        )}

        {loading || !details ? (
          <div className="py-10 text-center text-slate-400">Loading complete verification profile...</div>
        ) : (
          <div className="space-y-5">
            {details.riderCode && details.qrVerifyToken && details.idCardIssuedAt && (
              <DigitalRiderIdCard
                riderCode={details.riderCode}
                fullName={details.fullName}
                zone={details.zone || 'Quetta'}
                verificationStatus={details.verificationStatus || 'PENDING'}
                idCardIssuedAt={details.idCardIssuedAt}
                qrVerifyToken={details.qrVerifyToken}
                token={token}
                photoEndpoint={`/admin/riders/${encodeURIComponent(riderId)}/document/profilePhoto`}
              />
            )}

            {/* Activation Checklist */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] text-slate-400">Application</div>
                <div className="font-black text-amber-300">{details.status}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] text-slate-400">Identity (CNIC)</div>
                <div className="font-black text-cyan-300">{details.identityStatus}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] text-slate-400">Driving Licence</div>
                <div className="font-black text-cyan-300">{details.licenceStatus}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] text-slate-400">Fee (PKR 5,000)</div>
                <div className="font-black text-emerald-300">{details.paymentStatus}</div>
              </div>
            </div>

            {/* Personal, Identity & Motorcycle Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
                <h4 className="font-black text-[#FF7900]">Personal & Contact Details</h4>
                <div>Full Name: <strong>{details.fullName}</strong></div>
                <div>Father's Name: <strong>{details.fatherName || '—'}</strong></div>
                <div>Age / DOB: <strong>{details.age ? `${details.age} yrs` : '—'}</strong> ({details.dateOfBirth ? new Date(details.dateOfBirth).toLocaleDateString() : '—'})</div>
                <div>Phone: <strong>{details.user?.phone}</strong></div>
                <div>Email: <strong>{details.user?.email}</strong></div>
                <div>Address: <strong>{details.residentialAddress || '—'}</strong></div>
                <div>Operating Zone: <strong>{details.zone}</strong></div>
                <div>Submitted At: <strong>{details.submittedAt ? new Date(details.submittedAt).toLocaleString() : '—'}</strong></div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
                <h4 className="font-black text-[#FF7900]">Identity, Licence & Motorcycle</h4>
                <div className="flex items-center justify-between">
                  <span>
                    CNIC: <strong className="font-mono">{showFullCnic && details.cnicFullRestricted ? details.cnicFullRestricted : details.cnicMasked || '—'}</strong>
                  </span>
                  {details.cnicFullRestricted && (
                    <button
                      type="button"
                      onClick={() => setShowFullCnic(!showFullCnic)}
                      className="text-[10px] text-cyan-400 hover:underline inline-flex items-center gap-1"
                    >
                      {showFullCnic ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{showFullCnic ? 'Mask' : 'Reveal'}</span>
                    </button>
                  )}
                </div>
                <div>Licence #: <strong>{details.licenceNumber || '—'}</strong></div>
                <div>Licence Expiry: <strong>{details.licenceExpiry ? new Date(details.licenceExpiry).toLocaleDateString() : '—'}</strong></div>
                <div>Motorcycle: <strong>{details.motorcycleMake || ''} {details.motorcycleModel || details.vehicleType} ({details.motorcycleYear || '—'})</strong></div>
                <div>Ownership: <strong>{details.ownershipType || '—'}</strong></div>
                <div>Registration: <strong>{details.isRegistered ? `Registered (${details.plateNumber})` : 'Not Registered'}</strong></div>
                {details.flaggedUnregistered && (
                  <div className="p-2 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Flagged: Unregistered motorcycle requires legal eligibility review</span>
                  </div>
                )}
              </div>
            </div>

            {/* Secure Private Documents */}
            <div className="space-y-2">
              <h4 className="font-black text-white flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-cyan-400" />
                <span>Private Encrypted Documents (Admin Only)</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {details.documentsAvailable?.profilePhoto && (
                  <PrivateDocPreview riderId={riderId} docKey="profilePhoto" label="Rider Photograph" token={token} />
                )}
                {details.documentsAvailable?.cnicFront && (
                  <PrivateDocPreview riderId={riderId} docKey="cnicFront" label="CNIC Front" token={token} />
                )}
                {details.documentsAvailable?.cnicBack && (
                  <PrivateDocPreview riderId={riderId} docKey="cnicBack" label="CNIC Back" token={token} />
                )}
                {details.documentsAvailable?.licenceFront && (
                  <PrivateDocPreview riderId={riderId} docKey="licenceFront" label="Driving Licence Front" token={token} />
                )}
                {details.documentsAvailable?.licenceBack && (
                  <PrivateDocPreview riderId={riderId} docKey="licenceBack" label="Driving Licence Back" token={token} />
                )}
                {details.documentsAvailable?.registrationDoc && (
                  <PrivateDocPreview riderId={riderId} docKey="registrationDoc" label="Motorcycle Registration Doc" token={token} />
                )}
              </div>
            </div>

            {/* Payment Verification Section */}
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
              <h4 className="font-black text-emerald-400 flex items-center gap-1.5">
                <Wallet className="w-4 h-4" />
                <span>Registration Fee Payments (PKR 5,000)</span>
              </h4>
              {(!details.feePayments || details.feePayments.length === 0) ? (
                <div className="text-slate-400">No fee payment receipt submitted yet.</div>
              ) : (
                details.feePayments.map((p: any) => (
                  <div key={p.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-black text-white">{p.paymentMethod}</span> • TxID:{' '}
                        <span className="font-mono text-[#FF7900]">{p.transactionId}</span> • PKR {p.amountPkr.toLocaleString()}
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300">
                        {p.status}
                      </span>
                    </div>
                    <PrivateDocPreview riderId={riderId} docKey={`paymentReceipt:${p.id}`} label="Payment Receipt Screenshot" token={token} />
                    {p.status !== 'APPROVED' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handlePaymentDecision(p.id, 'APPROVED')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black"
                        >
                          Approve PKR 5,000 Payment
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handlePaymentDecision(p.id, 'REJECTED')}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold"
                        >
                          Reject Payment
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Granular Verification & Notes */}
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
              <h4 className="font-black text-white">Verification Controls & Notes</h4>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => sendVerificationUpdate({ identityStatus: 'APPROVED' })}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-bold"
                >
                  Approve Identity (CNIC)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => sendVerificationUpdate({ licenceStatus: 'APPROVED' })}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-bold"
                >
                  Approve Driving Licence
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => sendVerificationUpdate({ applicationStatus: 'APPROVED', adminNotes })}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve Application</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => sendVerificationUpdate({ applicationStatus: 'REJECTED', adminNotes })}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold inline-flex items-center gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject Application</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-slate-400 mb-1">Internal Admin Verification Notes</label>
                  <textarea
                    rows={2}
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    placeholder="Internal review notes..."
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Request Missing / Clearer Documents from Rider</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={docRequestNote}
                      onChange={(e) => setDocRequestNote(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                      placeholder="e.g. Upload clearer CNIC back photo"
                    />
                    <button
                      type="button"
                      disabled={busy || !docRequestNote.trim()}
                      onClick={() =>
                        sendVerificationUpdate({
                          applicationStatus: 'DOCUMENTS_REQUIRED',
                          requestedDocumentsNote: docRequestNote.trim(),
                          adminNotes
                        })
                      }
                      className="px-3 py-2 rounded-xl bg-amber-500 text-slate-950 font-black"
                    >
                      Request Docs
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Audit Trail */}
            {details.auditLogs?.length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
                <h4 className="font-black text-slate-300 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-amber-400" />
                  <span>Admin Audit Log</span>
                </h4>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {details.auditLogs.map((log: any) => (
                    <div key={log.id} className="text-[11px] text-slate-400 flex items-center justify-between border-b border-slate-800/60 py-1">
                      <span>
                        <strong className="text-amber-300">{log.action}</strong> — {log.details}
                      </span>
                      <span>{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminPaymentSettingsSection({ token }: { token: string }) {
  const [configs, setConfigs] = useState<any[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const loadConfigs = async () => {
    try {
      const res = await apiClient.get('/admin/payment-configs', token);
      if (res.success && Array.isArray(res.data)) {
        setConfigs(res.data);
      }
    } catch {}
  };

  useEffect(() => {
    loadConfigs();
  }, [token]);

  const handleSave = async (cfg: any) => {
    setSaving(cfg.method);
    setNotice('');
    try {
      const res = await apiClient.put(`/admin/payment-configs/${cfg.method}`, cfg, token);
      if (res.success) {
        setNotice(`${cfg.method} payment settings saved.`);
        await loadConfigs();
      }
    } catch (err: any) {
      setNotice(err.message || 'Failed to save settings.');
    } finally {
      setSaving(null);
    }
  };

  const updateField = (method: string, field: string, value: any) => {
    setConfigs((prev) =>
      prev.map((c) => (c.method === method ? { ...c, [field]: value } : c))
    );
  };

  return (
    <section className="bg-[#0B1530] border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">
              Rider Registration Fee (PKR 5,000) — Payment Account Settings
            </h2>
            <p className="text-xs text-slate-400">
              All methods remain disabled until official QuettaBazaar receiving account details are configured and enabled.
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-200 text-xs font-bold">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {configs.map((cfg) => (
          <div key={cfg.method} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-black text-white text-sm">{cfg.method}</span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(cfg.isEnabled)}
                  onChange={(e) => updateField(cfg.method, 'isEnabled', e.target.checked)}
                />
                <span className="text-[11px] font-bold text-slate-300">
                  {cfg.isEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </label>
            </div>
            <input
              type="text"
              placeholder="Official Account Title"
              value={cfg.accountTitle || ''}
              onChange={(e) => updateField(cfg.method, 'accountTitle', e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <input
              type="text"
              placeholder="Account Number / IBAN"
              value={cfg.accountNumberOrIban || ''}
              onChange={(e) => updateField(cfg.method, 'accountNumberOrIban', e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <input
              type="text"
              placeholder="Bank / Provider Name"
              value={cfg.bankOrProviderName || ''}
              onChange={(e) => updateField(cfg.method, 'bankOrProviderName', e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <textarea
              rows={2}
              placeholder="Payment instructions for riders..."
              value={cfg.instructions || ''}
              onChange={(e) => updateField(cfg.method, 'instructions', e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <button
              type="button"
              disabled={saving === cfg.method}
              onClick={() => handleSave(cfg)}
              className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black transition"
            >
              {saving === cfg.method ? 'Saving...' : `Save ${cfg.method}`}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
