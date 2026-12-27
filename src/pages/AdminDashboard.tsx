import React, { useCallback, useEffect, useState } from 'react';
import { Car, FileCheck2, Scale, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CostSharingPolicy, Report, Ride, UserPublic, VerificationRequest } from '../lib/types';
import { DashboardLayout, SidebarNavItem } from '../components/DashboardLayout';

interface AdminOverviewData {
  stats: {
    totalUsers: number;
    totalProviders: number;
    totalSeekers: number;
    totalRides: number;
    activeRides: number;
    completedRides: number;
    cancelledRides: number;
    totalBookings: number;
    pendingVerifications: number;
    openReports: number;
  };
  users: UserPublic[];
  rides: Ride[];
  verificationRequests: (VerificationRequest & { userName: string; userEmail: string })[];
  reports: (Report & { reporterName: string; reportedName: string })[];
  costSharingPolicy: CostSharingPolicy;
}

type AdminTab = 'users' | 'rides' | 'verifications' | 'reports' | 'policy';

export function AdminDashboard() {
  const { user, setSession, apiFetch } = useAuth();
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [tab, setTab] = useState<AdminTab>('users');
  const [policyForm, setPolicyForm] = useState<CostSharingPolicy | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const checkAdminStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status');
      const json = await res.json();
      setAdminConfigured(Boolean(json.adminConfigured));
    } catch {
      setAdminConfigured(false);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const overview = await apiFetch<AdminOverviewData>('/api/admin/overview');
      setData(overview);
      setPolicyForm(overview.costSharingPolicy);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load admin overview.');
    }
  }, [user, apiFetch]);

  useEffect(() => {
    checkAdminStatus();
  }, [checkAdminStatus]);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadOverview();
    }
  }, [user, loadOverview]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not claim admin access.');
      setSession(json.user, json.token);
      setAdminConfigured(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to configure admin access.');
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Invalid passcode.');
      setSession(json.user, json.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin login failed.');
    }
  };

  const handleToggleSuspend = async (targetUser: UserPublic) => {
    try {
      await apiFetch(`/api/admin/users/${targetUser.id}/suspend`, {
        method: 'PATCH',
        body: JSON.stringify({ suspended: !targetUser.suspended }),
      });
      setFeedback(`Account ${targetUser.fullName} ${targetUser.suspended ? 'reinstated' : 'suspended'}.`);
      await loadOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleVerificationDecision = async (id: string, status: 'verified' | 'rejected') => {
    try {
      await apiFetch(`/api/admin/verifications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(`Verification request marked ${status}.`);
      await loadOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleReportStatus = async (id: string, status: 'resolved' | 'dismissed') => {
    try {
      await apiFetch(`/api/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNotes: `Marked ${status} by administrator.` }),
      });
      setFeedback(`Report marked ${status}.`);
      await loadOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyForm) return;
    try {
      await apiFetch('/api/admin/cost-policy', {
        method: 'PATCH',
        body: JSON.stringify(policyForm),
      });
      setFeedback('Platform cost-sharing policy updated.');
      await loadOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to save policy.');
    }
  };

  // Gate: Non-admin or unauthenticated -> show First-Run Claim or Admin Passcode Login
  if (!user || user.role !== 'admin') {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#FAFAF9] text-stone-900 py-14 px-4">
        <div className="max-w-md mx-auto bg-white rounded-xl border border-stone-200 p-7 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-stone-100">
            <ShieldCheck className="w-5 h-5 text-[#0F766E]" />
            <h1 className="font-display text-xl font-bold text-stone-900">SeatSync Administrator Console</h1>
          </div>

          {authError && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800">{authError}</div>
          )}

          {adminConfigured === false ? (
            <form onSubmit={handleClaimAdmin} className="space-y-4">
              <p className="text-xs text-stone-600 leading-relaxed">
                No server administrator passcode is configured yet. Set the initial administrator passcode below to
                claim and lock the Admin Console (or set <code className="font-mono text-[#0F766E] font-semibold">ADMIN_PASSCODE</code>{' '}
                in server secrets).
              </p>
              <div>
                <label htmlFor="admin-claim-pass" className="block text-xs font-semibold text-stone-700 mb-1">
                  Choose Admin Passcode (min 8 characters)
                </label>
                <input
                  id="admin-claim-pass"
                  type="password"
                  required
                  minLength={8}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="admin-claim-confirm" className="block text-xs font-semibold text-stone-700 mb-1">
                  Confirm Admin Passcode
                </label>
                <input
                  id="admin-claim-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
              >
                Claim Administrator Access
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <p className="text-xs text-stone-600">
                Enter the administrator passcode to access user management, verifications, safety reports, and
                cost-sharing policies.
              </p>
              <div>
                <label htmlFor="admin-passcode" className="block text-xs font-semibold text-stone-700 mb-1">
                  Administrator Passcode
                </label>
                <input
                  id="admin-passcode"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
              >
                Unlock Admin Console
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const navItems: SidebarNavItem[] = [
    { id: 'users', label: 'Users & Access', count: data?.users.length, icon: Users },
    { id: 'rides', label: 'All Rides', count: data?.rides.length, icon: Car },
    { id: 'verifications', label: 'Verifications', count: data?.verificationRequests.length, icon: FileCheck2 },
    { id: 'reports', label: 'Safety Reports', count: data?.reports.length, icon: ShieldAlert },
    { id: 'policy', label: 'Cost-Sharing Policy', icon: Scale },
  ];

  return (
    <DashboardLayout
      roleLabel="Protected Administration"
      title="Operations & Safety"
      subtitle="Audit verification requests, monitor corridor rides, and enforce non-commercial expense caps."
      navItems={navItems}
      activeTab={tab}
      onTabChange={(id) => setTab(id as AdminTab)}
    >
      {feedback && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#0F766E]/30 p-3.5 text-sm text-stone-900">
          {feedback}
        </div>
      )}
      {authError && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-900">{authError}</div>
      )}

      {data && (
        <>
          {/* Hairline-Divided Metrics Strip */}
          <div className="bg-white rounded-xl border border-stone-200 grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
            <div className="p-4 flex flex-col justify-between">
              <div className="text-xs font-medium text-stone-500">Registered Users</div>
              <div className="font-mono text-2xl font-bold text-[#0F766E] tabular-nums mt-1.5">
                {data.stats.totalUsers}
                <span className="block text-[11px] font-sans font-normal text-stone-500 mt-0.5">
                  {data.stats.totalProviders}P / {data.stats.totalSeekers}S
                </span>
              </div>
            </div>
            {[
              { label: 'Active / Total Rides', value: `${data.stats.activeRides} / ${data.stats.totalRides}`, accent: 'text-stone-900' },
              { label: 'Total Bookings', value: data.stats.totalBookings, accent: 'text-stone-900' },
              { label: 'Pending Verifications', value: data.stats.pendingVerifications, accent: data.stats.pendingVerifications > 0 ? 'text-[#0F766E]' : 'text-stone-900' },
              { label: 'Open Reports', value: data.stats.openReports, accent: data.stats.openReports > 0 ? 'text-amber-700' : 'text-stone-900' },
            ].map((s) => (
              <div key={s.label} className="p-4 flex flex-col justify-between">
                <div className="text-xs font-medium text-stone-500">{s.label}</div>
                <div className={`font-mono text-2xl font-bold tabular-nums mt-1.5 ${s.accent}`}>{s.value}</div>
              </div>
            ))}
          </div>

          {tab === 'users' && (
            <div className="bg-white rounded-xl border border-stone-200 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAFAF9] border-b border-stone-200 text-stone-600 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Member</th>
                    <th className="py-3 px-4 font-semibold">Role</th>
                    <th className="py-3 px-4 font-semibold">Verification</th>
                    <th className="py-3 px-4 font-semibold">Trips</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {data.users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAFAF9]">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-stone-900">{u.fullName}</div>
                        <div className="text-xs text-stone-500">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4 capitalize text-xs font-medium text-stone-700">{u.role}</td>
                      <td className="py-3.5 px-4 capitalize text-xs text-stone-700">{u.verificationStatus}</td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-stone-700">{u.completedTrips}</td>
                      <td className="py-3.5 px-4 text-xs">
                        <span className={u.suspended ? 'text-red-700 font-semibold' : 'text-[#0F766E] font-semibold'}>
                          {u.suspended ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleSuspend(u)}
                          className="px-3 py-1.5 text-xs font-semibold text-stone-700 border border-stone-300 rounded-lg cursor-pointer hover:bg-stone-50"
                        >
                          {u.suspended ? 'Reinstate' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'rides' && (
            <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
              {data.rides.map((r) => (
                <div
                  key={r.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#0F766E] capitalize tabular-nums">
                      {r.status} · {r.travelDate} {r.departureTime} · {r.totalDistanceKm} km
                    </div>
                    <div className="font-display font-bold text-stone-900">
                      {r.startingLocation} → {r.destination}
                    </div>
                  </div>
                  <div className="text-xs font-mono font-semibold text-stone-700 tabular-nums">
                    Seats: {r.availablePassengerSeats} · Est. expense ₹{r.expenses.totalEstimatedExpense}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'verifications' && (
            <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
              {data.verificationRequests.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-600">
                  No verification requests submitted.
                </div>
              ) : (
                data.verificationRequests.map((vr) => (
                  <div
                    key={vr.id}
                    className="p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs text-stone-500 capitalize">
                        {vr.documentType.replace('_', ' ')} · Status: <strong className="text-stone-900">{vr.status}</strong>
                      </div>
                      <div className="font-display font-bold text-stone-900">
                        {vr.userName} ({vr.userEmail})
                      </div>
                      <div className="text-xs text-stone-600">
                        Ref: {vr.documentNumber} · File: {vr.documentFileName}
                      </div>
                    </div>
                    {vr.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleVerificationDecision(vr.id, 'verified')}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerificationDecision(vr.id, 'rejected')}
                          className="px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'reports' && (
            <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
              {data.reports.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-600">
                  No safety or conduct reports filed.
                </div>
              ) : (
                data.reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs text-stone-500 capitalize">
                        {rep.category} · Status: <strong className="text-stone-900">{rep.status}</strong>
                      </div>
                      <div className="font-display font-bold text-stone-900">
                        {rep.reporterName} reported {rep.reportedName}
                      </div>
                      <p className="text-xs text-stone-600 mt-1">{rep.description}</p>
                    </div>
                    {(rep.status === 'open' || rep.status === 'under_review') && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleReportStatus(rep.id, 'resolved')}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportStatus(rep.id, 'dismissed')}
                          className="px-4 py-2 text-xs font-semibold text-stone-700 border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'policy' && policyForm && (
            <form onSubmit={handleSavePolicy} className="bg-white rounded-xl border border-stone-200 p-6 max-w-2xl space-y-4">
              <h2 className="font-display text-lg font-bold text-stone-900">Configure Cost-Sharing Policy</h2>
              <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyForm.includeDriverInSplit}
                  onChange={(e) => setPolicyForm((p) => (p ? { ...p, includeDriverInSplit: e.target.checked } : p))}
                />
                Include driver in occupant denominator when splitting expenses
              </label>
              <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyForm.allowTollSplitting}
                  onChange={(e) => setPolicyForm((p) => (p ? { ...p, allowTollSplitting: e.target.checked } : p))}
                />
                Allow eligible toll charges in shared trip expenses
              </label>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Maximum Contribution Cap (₹ per km)
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={policyForm.maxContributionPerKmInr}
                  onChange={(e) =>
                    setPolicyForm((p) => (p ? { ...p, maxContributionPerKmInr: Number(e.target.value) } : p))
                  }
                  className="w-40 rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Policy Statement</label>
                <textarea
                  rows={3}
                  value={policyForm.platformPolicyNote}
                  onChange={(e) => setPolicyForm((p) => (p ? { ...p, platformPolicyNote: e.target.value } : p))}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
              >
                Save Cost-Sharing Policy
              </button>
            </form>
          )}
        </>
      )}
    </DashboardLayout>
  );
}
