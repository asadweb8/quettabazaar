import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ShieldCheck, Printer, QrCode, CheckCircle2, Calendar, MapPin, UserRound } from 'lucide-react';
import { API_BASE } from '../../api/client';

interface DigitalRiderIdCardProps {
  riderCode: string;
  fullName: string;
  zone: string;
  verificationStatus: string;
  idCardIssuedAt: string;
  qrVerifyToken: string;
  token?: string | null;
  photoEndpoint?: string;
}

export function DigitalRiderIdCard({
  riderCode,
  fullName,
  zone,
  verificationStatus,
  idCardIssuedAt,
  qrVerifyToken,
  token,
  photoEndpoint = '/rider-onboarding/my-document/profilePhoto'
}: DigitalRiderIdCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoUnavailable, setPhotoUnavailable] = useState(false);
  const verifyUrl = `${window.location.origin}/rider-verify/${qrVerifyToken}`;

  useEffect(() => {
    QRCode.toDataURL(verifyUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#061A36', light: '#FFFFFF' }
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [verifyUrl]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    setPhotoUrl(null);
    setPhotoUnavailable(false);

    if (!token) {
      setPhotoUnavailable(true);
      return () => {
        active = false;
      };
    }

    fetch(`${API_BASE}${photoEndpoint}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((response) => {
        if (!response.ok) throw new Error('Rider photograph is unavailable.');
        return response.blob();
      })
      .then((photo) => {
        if (!photo.type.startsWith('image/')) throw new Error('Rider photograph is not a supported image.');
        objectUrl = URL.createObjectURL(photo);
        if (active) {
          setPhotoUrl(objectUrl);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      })
      .catch(() => {
        if (active) setPhotoUnavailable(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoEndpoint, token]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h3 className="text-lg font-black text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#FF7900]" />
            <span>Official QuettaBazaar Digital Rider ID</span>
          </h3>
          <p className="text-xs text-slate-400">
            Verified fleet credential with secure QR verification. Print for physical badge use.
          </p>
        </div>
        <button
          type="button"
          onClick={handlePrint}
          className="px-4 py-2 rounded-xl bg-[#FF7900] hover:bg-orange-500 text-white font-bold text-xs inline-flex items-center gap-2 shadow-lg transition"
        >
          <Printer className="w-4 h-4" />
          <span>Print Physical ID Card</span>
        </button>
      </div>

      {/* ID Card Frame */}
      <div className="max-w-md mx-auto bg-gradient-to-br from-[#061A36] via-[#0B2450] to-[#061A36] border-2 border-[#FF7900]/60 rounded-3xl overflow-hidden shadow-2xl text-white print:shadow-none print:border-slate-900">
        {/* Top Brand Strip */}
        <div className="bg-[#FF7900] px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#061A36] text-[#FF7900] font-black flex items-center justify-center text-xs">
              QB
            </div>
            <div>
              <div className="text-xs font-black tracking-wide text-[#061A36] uppercase">
                QuettaBazaar Fleet
              </div>
              <div className="text-[10px] font-bold text-[#061A36]/80">
                Official Delivery Partner ID
              </div>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[#061A36] text-emerald-400 text-[10px] font-black inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            {verificationStatus}
          </span>
        </div>

        {/* Card Body */}
        <div className="p-5 flex items-center gap-4">
          <div className="w-24 h-28 rounded-2xl overflow-hidden border-2 border-[#FF7900] bg-slate-900 shrink-0 flex items-center justify-center print:rounded-lg">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={`${fullName} profile photograph`}
                className="w-full h-full object-cover"
                onError={() => {
                  setPhotoUrl(null);
                  setPhotoUnavailable(true);
                }}
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-slate-400" role="img" aria-label="Rider photograph unavailable">
                <UserRound className="w-8 h-8 text-[#FF7900]" />
                <span className="text-[9px] font-bold">{photoUnavailable ? 'Photo unavailable' : 'Loading photo'}</span>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="text-[10px] uppercase tracking-widest text-[#FF7900] font-black">
              Rider Identification
            </div>
            <h4 className="text-lg font-black text-white truncate">{fullName}</h4>
            <div className="font-mono text-sm font-black text-amber-300 tracking-wider">
              {riderCode}
            </div>
            <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#FF7900]" />
              <span>Zone: {zone}</span>
            </div>
            <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#FF7900]" />
              <span>Issued: {new Date(idCardIssuedAt).toLocaleDateString()}</span>
            </div>
          </div>
        </div>

        {/* QR Footer */}
        <div className="px-5 py-3.5 bg-[#041126] border-t border-white/10 flex items-center justify-between gap-4">
          <div className="space-y-1 text-[10px] text-slate-400">
            <div className="font-bold text-slate-200 flex items-center gap-1">
              <QrCode className="w-3.5 h-3.5 text-[#FF7900]" />
              <span>Scan to Verify Rider Identity</span>
            </div>
            <div>
              Public verification confirms active fleet status only. Private documents remain protected.
            </div>
            <a
              href={`/rider-verify/${qrVerifyToken}`}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-[#FF7900] hover:underline font-bold"
            >
              Open Verification Link →
            </a>
          </div>
          {qrDataUrl && (
            <div className="p-1.5 bg-white rounded-xl shrink-0">
              <img src={qrDataUrl} alt="Rider Verification QR" className="w-20 h-20" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
