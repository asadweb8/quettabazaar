import React, { useState } from 'react';
import { Mail, Lock, User, ArrowRight, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiClient } from './api/client';

interface LoginPageProps {
  onSuccess: (user: any, token: string, portal: 'customer' | 'admin') => void;
}

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');

  // Form Fields
  const [email, setEmail] = useState('amina.tareen@example.pk');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [zone, setZone] = useState('Satellite Town');

  // UI State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'LOGIN') {
        const res = await apiClient.post('/auth/login', {
          email: email.trim(),
          password: password.trim()
        });

        if (res.success && res.data) {
          if (res.data.mfaRequired) {
            setError('Administrator accounts must sign in through the dedicated Admin Portal.');
            return;
          }
          const user = res.data.user;
          const roles: string[] = Array.isArray(user?.roles) ? user.roles : [user?.role];
          if (roles.includes('ADMIN') || roles.includes('SUPER_ADMIN')) {
            setError('Administrator accounts must sign in through the dedicated Admin Portal.');
            return;
          }
          onSuccess(user, res.data.accessToken, 'customer');
        }
      } else {
        const res = await apiClient.post('/auth/register', {
          email: email.trim(),
          password: password.trim(),
          fullName: fullName.trim(),
          phone: phone.trim() || undefined,
          defaultZone: zone,
          role: 'CUSTOMER'
        });

        if (res.success && res.data) {
          const user = res.data.user;
          onSuccess(user, res.data.accessToken, 'customer');
        }
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1530] flex flex-col lg:flex-row">
      {/* Left Brand & Story Panel */}
      <div className="lg:w-1/2 p-8 sm:p-14 flex flex-col justify-between text-white border-b lg:border-b-0 lg:border-r border-white/10 relative overflow-hidden">
        {/* Background glow circle */}
        <div className="absolute top-1/4 -left-20 w-80 h-80 rounded-full bg-[#FACC15]/10 blur-3xl pointer-events-none" />

        <div className="flex items-center gap-3 relative z-10">
          <div className="w-12 h-12 rounded-2xl bg-[#FACC15] text-[#0B1530] font-black text-xl flex items-center justify-center shadow-lg">
            QB
          </div>
          <div>
            <div className="font-extrabold text-2xl tracking-tight text-white">QuettaBazaar</div>
            <div className="text-xs text-[#FACC15] font-semibold">Balochistan Operations • Pakistan</div>
          </div>
        </div>

        <div className="my-10 space-y-6 max-w-lg relative z-10">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FACC15]/15 border border-[#FACC15]/30 text-[#FACC15] text-xs font-extrabold">
            <ShieldCheck className="w-4 h-4" />
            <span>Secure Database Authentication</span>
          </span>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Connecting Quetta Shoppers with Local Merchants.
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed">
            Welcome to QuettaBazaar. Please sign in to access your multi-merchant storefront,
            order tracking, saved delivery addresses, or central administrative command console.
          </p>

          <div className="grid grid-cols-2 gap-3 text-xs pt-2">
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-[#FACC15] font-bold">12 Categories</div>
              <div className="text-slate-400 mt-0.5">Dining, Groceries, Tech, Shawls & More</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-[#FACC15] font-bold">8 Quetta Zones</div>
              <div className="text-slate-400 mt-0.5">Jinnah Rd, Cantt, Satellite Town & Brewery</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400 border-t border-white/10 pt-4 relative z-10 flex items-center justify-between">
          <span>QuettaBazaar Multi-Vendor Platform</span>
          <span className="text-[#FACC15] font-bold">MySQL Database Connected</span>
        </div>
      </div>

      {/* Right Login / Register Form Panel */}
      <div className="lg:w-1/2 bg-[#F8FAFC] flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200/90 p-8 space-y-6">
          <div>
            <h2 className="text-2xl font-black text-slate-900">
              {mode === 'LOGIN' ? 'Customer Sign In' : 'Create Customer Account'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Access local Quetta shops, multi-merchant cart &amp; order tracking
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'REGISTER' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Amina Tareen"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:border-[#0B1530]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 300 8314401"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:border-[#0B1530]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Your Quetta Zone
                  </label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#0B1530]"
                  >
                    <option value="Satellite Town">Satellite Town</option>
                    <option value="Jinnah Road">Jinnah Road</option>
                    <option value="Quetta Cantt">Quetta Cantt</option>
                    <option value="Sariab Road">Sariab Road</option>
                    <option value="Zarghoon Road">Zarghoon Road</option>
                    <option value="Brewery Road">Brewery Road</option>
                    <option value="Airport Road">Airport Road</option>
                    <option value="Hanna Valley">Hanna Valley</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:border-[#0B1530]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:border-[#0B1530]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0B1530] font-black text-xs shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <span>
                {loading
                  ? 'Authenticating with Database...'
                  : mode === 'LOGIN'
                    ? 'Sign In to QuettaBazaar'
                    : 'Register Account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Quick Demo Pre-fills Note */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] text-slate-600 space-y-1">
            <div className="font-bold text-slate-800">Customer Account:</div>
            <div>
              • <strong>Customer:</strong> <span className="text-[#0B1530]">amina.tareen@example.pk</span>
            </div>
          </div>

          {(
            <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-100">
              {mode === 'LOGIN' ? (
                <p>
                  Don't have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('REGISTER');
                      setError('');
                    }}
                    className="font-black text-[#0B1530] hover:underline"
                  >
                    Register New Account
                  </button>
                </p>
              ) : (
                <p>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('LOGIN');
                      setError('');
                    }}
                    className="font-black text-[#0B1530] hover:underline"
                  >
                    Sign In Here
                  </button>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
