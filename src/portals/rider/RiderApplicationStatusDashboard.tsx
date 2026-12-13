import React, { useEffect, useState } from 'react';
import { AlertCircle, BadgeCheck, CalendarDays, Clock3, CreditCard, FileCheck2, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';

interface RiderApplication {
  applicationRef: string | null;
  submittedAt: string | null;
  status: string;
  identityStatus: string;
  paymentStatus: string;
  registrationFeePkr: number;
}

interface RiderApplicationStatusDashboardProps {
  token: string;
}

function formatStatus(status: string | null | undefined): string {
  if (!status) return 'Status unavailable';
  return status
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function formatDate(value: string | null): string {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString('en-PK');
}

export function RiderApplicationStatusDashboard({ token }: RiderApplicationStatusDashboardProps) {
  const [application, setApplication] = useState<RiderApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadApplication = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get('/rider-onboarding/my-application', token);
      if (!response.success || !response.data) {
        throw new Error(response.message || 'The application status could not be loaded.');
      }
      setApplication(response.data);
    } catch (err: any) {
      setError(err.message || 'The application status could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplication();
  }, [token]);

  const isPending = application?.status === 'PENDING' || application?.status === 'UNDER_REVIEW';

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <section className="overflow-hidden rounded-3xl border border-orange-500/25 bg-gradient-to-br from-[#0B1E3B] to-[#071326] shadow-2xl">
        <div className="border-b border-white/10 p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-300">
                <BadgeCheck className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-orange-300">Rider application</p>
                <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Application Submitted</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
                  Your application is on file. You do not need to register again.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadApplication}
              disabled={loading}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-blue-700 bg-blue-950/70 px-4 py-2.5 text-sm font-bold text-orange-200 transition hover:border-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh status
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {loading && !application ? (
            <div className="animate-pulse space-y-4" aria-label="Loading application status">
              <div className="h-20 rounded-2xl bg-white/5" />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="h-24 rounded-2xl bg-white/5" />
                <div className="h-24 rounded-2xl bg-white/5" />
              </div>
            </div>
          ) : error && !application ? (
            <div role="alert" className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-5 text-rose-100">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
                <div>
                  <p className="font-bold">Unable to load your application status</p>
                  <p className="mt-1 text-sm text-rose-100/80">{error}</p>
                  <button type="button" onClick={loadApplication} className="mt-3 text-sm font-bold text-orange-300 hover:text-orange-200">
                    Try again
                  </button>
                </div>
              </div>
            </div>
          ) : application ? (
            <div className="space-y-5">
              {error && (
                <p role="status" className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                  Status refresh failed. Showing the last successfully loaded information.
                </p>
              )}

              <div className="flex flex-col gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-5 sm:flex-row sm:items-center">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300">
                  <Clock3 className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-200">Application status</p>
                  <p className="mt-1 text-lg font-black text-white">
                    {isPending ? 'Pending Admin Review' : formatStatus(application.status)}
                  </p>
                  <p className="mt-1 text-sm text-slate-300">
                    {isPending
                      ? 'Please wait for the QuettaBazaar admin team to review your application. You will be able to access delivery work after approval.'
                      : 'This is the latest status recorded for your application.'}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-[#061A36]/70 p-5">
                  <div className="flex items-center gap-2 text-orange-300">
                    <FileCheck2 className="h-4 w-4" />
                    <h2 className="text-xs font-extrabold uppercase tracking-wider">Application reference</h2>
                  </div>
                  <p className="mt-3 break-all font-mono text-lg font-bold text-white">
                    {application.applicationRef || 'Not assigned'}
                  </p>
                  <p className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Submitted {formatDate(application.submittedAt)}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#061A36]/70 p-5">
                  <div className="flex items-center gap-2 text-orange-300">
                    <BadgeCheck className="h-4 w-4" />
                    <h2 className="text-xs font-extrabold uppercase tracking-wider">Identity verification</h2>
                  </div>
                  <p className="mt-3 text-lg font-bold text-white">{formatStatus(application.identityStatus)}</p>
                  <p className="mt-2 text-xs text-slate-400">Identity documents are reviewed by the admin team.</p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#061A36]/70 p-5 sm:col-span-2">
                  <div className="flex items-center gap-2 text-orange-300">
                    <CreditCard className="h-4 w-4" />
                    <h2 className="text-xs font-extrabold uppercase tracking-wider">Registration fee</h2>
                  </div>
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-lg font-bold text-white">{formatStatus(application.paymentStatus)}</p>
                    <p className="text-sm font-semibold text-slate-300">
                      PKR {Number(application.registrationFeePkr).toLocaleString('en-PK')}
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-center text-xs leading-5 text-slate-400">
                Please do not submit another application. Wait for an update from the QuettaBazaar admin team.
              </p>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
