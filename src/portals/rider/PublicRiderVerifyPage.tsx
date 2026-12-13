import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, MapPin, Calendar, ArrowLeft } from 'lucide-react';
import { apiClient } from '../../api/client';

export function PublicRiderVerifyPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [card, setCard] = useState<any>(null);

  useEffect(() => {
    const parts = window.location.pathname.split('/').filter(Boolean);
    const token = parts[parts.length - 1];
    if (!token) {
      setError('Invalid verification link.');
      setLoading(false);
      return;
    }

    apiClient
      .get(`/rider-onboarding/verify-card/${encodeURIComponent(token)}`)
      .then((res) => {
        if (res.success && res.data) {
          setCard(res.data);
        } else {
          setError('Rider ID could not be verified.');
        }
      })
      .catch((err) => {
        setError(err.message || 'Official Rider ID not found.');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#061A36] text-white flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#0B2450] border border-[#FF7900]/40 rounded-3xl shadow-2xl overflow-hidden">
        <div className="bg-[#FF7900] px-6 py-4 flex items-center justify-between text-[#061A36]">
          <div className="flex items-center gap-2 font-black text-sm">
            <ShieldCheck className="w-5 h-5" />
            <span>QuettaBazaar Official Rider Verification</span>
          </div>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="py-10 text-center text-slate-300 text-sm">Verifying Rider Credential...</div>
          ) : error ? (
            <div className="py-8 text-center space-y-3">
              <AlertTriangle className="w-12 h-12 text-rose-400 mx-auto" />
              <h2 className="text-lg font-black text-white">Verification Failed</h2>
              <p className="text-xs text-rose-300">{error}</p>
            </div>
          ) : (
            <div className="space-y-5 text-center">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF7900]">
                  Verified Fleet Partner
                </div>
                <h1 className="text-2xl font-black text-white mt-1">{card.fullName}</h1>
                <div className="font-mono text-sm font-black text-amber-300 mt-1">{card.riderCode}</div>
              </div>

              <div className="flex items-center justify-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-black inline-flex items-center gap-1 ${
                    card.accountStatus === 'ACTIVE'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Status: {card.accountStatus}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                  {card.verificationStatus}
                </span>
              </div>

              <div className="bg-[#061A36] rounded-2xl p-4 text-xs text-slate-300 space-y-2 border border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#FF7900]" /> Zone
                  </span>
                  <span className="font-bold text-white">{card.zone}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#FF7900]" /> Issued Date
                  </span>
                  <span className="font-bold text-white">
                    {new Date(card.idCardIssuedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400">
                For privacy & security, CNIC numbers, phone numbers, and residential addresses are never shown publicly.
              </p>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-white/10 text-center">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF7900] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to QuettaBazaar</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
