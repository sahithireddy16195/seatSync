import React, { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  Navigation,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  UserCog,
  XCircle,
} from 'lucide-react';
import { AppRoute, useAuth } from '../context/AuthContext';
import { Booking, Ride, SavedRoute, UserPublic, Vehicle, VerificationRequest } from '../lib/types';
import { SafetySosModal } from '../components/SafetySosModal';
import { DashboardLayout, SidebarNavItem } from '../components/DashboardLayout';

interface EnrichedSeekerBooking extends Booking {
  ride: Ride | null;
  driver: UserPublic | null;
  vehicle: Vehicle | null;
}

interface SeekerDashboardProps {
  navigate: (route: AppRoute) => void;
  onSearchSavedRoute: (pickup: string, destination: string) => void;
}

type SeekerTab = 'requests' | 'confirmed' | 'completed' | 'cancelled' | 'saved' | 'profile';

export function SeekerDashboard({ navigate, onSearchSavedRoute }: SeekerDashboardProps) {
  const { user, updateUser, apiFetch } = useAuth();
  const [tab, setTab] = useState<SeekerTab>('requests');
  const [bookings, setBookings] = useState<EnrichedSeekerBooking[]>([]);
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Review state
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Safety / Report modal state
  const [safetyModal, setSafetyModal] = useState<{
    open: boolean;
    rideSummary?: string;
    reportedUserId?: string;
    reportedUserName?: string;
    rideId?: string;
  }>({ open: false });

  // Profile form
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    bio: user?.bio || '',
    emergencyContactName: user?.emergencyContactName || '',
    emergencyContactPhone: user?.emergencyContactPhone || '',
  });

  const [verForm, setVerForm] = useState({
    documentType: 'identity' as VerificationRequest['documentType'],
    documentNumber: '',
    documentFileName: '',
  });

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [bkgRes, savedRes, verRes] = await Promise.all([
        apiFetch<{ bookings: EnrichedSeekerBooking[] }>('/api/bookings/mine'),
        apiFetch<{ routes: SavedRoute[] }>('/api/saved-routes'),
        apiFetch<{ requests: VerificationRequest[] }>('/api/verifications/mine'),
      ]);
      setBookings(bkgRes.bookings);
      setSavedRoutes(savedRes.routes);
      setVerifications(verRes.requests);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load dashboard.' });
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!user) {
    return (
      <div className="min-h-[60vh] bg-[#FAFAF9] py-16 px-4 text-center">
        <div className="max-w-md mx-auto bg-white text-stone-900 rounded-xl border border-stone-200 p-8 space-y-4">
          <h1 className="font-display text-xl font-bold">Ride Seeker Dashboard</h1>
          <p className="text-sm text-stone-600">
            Sign in to manage your ride requests, confirmed trips, saved routes, and reviews.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  const pendingList = bookings.filter((b) => b.status === 'pending');
  const confirmedList = bookings.filter((b) => b.status === 'accepted');
  const completedList = bookings.filter((b) => b.status === 'completed');
  const cancelledList = bookings.filter((b) => b.status === 'cancelled' || b.status === 'rejected');

  const navItems: SidebarNavItem[] = [
    { id: 'requests', label: 'Booking Requests', count: pendingList.length, icon: Clock },
    { id: 'confirmed', label: 'Confirmed Rides', count: confirmedList.length, icon: CheckCircle2 },
    { id: 'completed', label: 'Completed Trips', count: completedList.length, icon: Star },
    { id: 'cancelled', label: 'Cancelled / Declined', count: cancelledList.length, icon: XCircle },
    { id: 'saved', label: 'Saved Routes', count: savedRoutes.length, icon: Bookmark },
    { id: 'profile', label: 'Profile & Verification', icon: UserCog },
  ];

  const handleCancelBooking = async (bookingId: string) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by passenger from dashboard.' }),
      });
      setFeedback({ type: 'ok', text: 'Booking cancelled and seat capacity released.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not cancel booking.' });
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId) return;
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({ bookingId: reviewBookingId, rating, comment: reviewComment }),
      });
      setReviewBookingId(null);
      setReviewComment('');
      setFeedback({ type: 'ok', text: 'Thank you! Your review has been submitted.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not submit review.' });
    }
  };

  const handleDeleteSavedRoute = async (id: string) => {
    try {
      await apiFetch(`/api/saved-routes/${id}`, { method: 'DELETE' });
      setSavedRoutes((prev) => prev.filter((r) => r.id !== id));
    } catch {
      // ignore
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ user: UserPublic }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(profileForm),
      });
      if (res.user) updateUser(res.user);
      setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update profile.' });
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/verifications', {
        method: 'POST',
        body: JSON.stringify(verForm),
      });
      setVerForm({ documentType: 'identity', documentNumber: '', documentFileName: '' });
      setFeedback({ type: 'ok', text: 'Identity document submitted for admin verification.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Verification submission failed.' });
    }
  };

  return (
    <>
      <DashboardLayout
        roleLabel="Ride Seeker Console"
        title={`Welcome, ${user.fullName}`}
        subtitle={
          <span className="tabular-nums">
            Verification: <strong className="text-stone-900 capitalize">{user.verificationStatus}</strong> · Trips:{' '}
            <strong className="text-[#0F766E]">{user.completedTrips}</strong>
          </span>
        }
        navItems={navItems}
        activeTab={tab}
        onTabChange={(id) => setTab(id as SeekerTab)}
        headerActions={
          <>
            <button
              type="button"
              onClick={() => setSafetyModal({ open: true })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer transition-colors"
            >
              <ShieldAlert className="w-4 h-4" />
              Safety &amp; SOS
            </button>
            <button
              type="button"
              onClick={() => navigate('/find-ride')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
            >
              <Search className="w-4 h-4" />
              Search for a Ride
            </button>
          </>
        }
        sidebarFooter={
          <div className="space-y-1 text-xs text-stone-600">
            <div className="font-semibold text-stone-900">Emergency Contact</div>
            <div className="text-stone-700 truncate">
              {user.emergencyContactName ? `${user.emergencyContactName}` : 'Not configured yet'}
            </div>
            <p className="text-[11px] text-stone-500">Add one in Profile &amp; Verification.</p>
          </div>
        }
      >
        {/* Hairline-Divided Metrics Strip */}
        <div className="bg-white rounded-xl border border-stone-200 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
          {[
            { label: 'Confirmed Rides', value: confirmedList.length, accent: 'text-[#0F766E]' },
            { label: 'Pending Requests', value: pendingList.length, accent: pendingList.length > 0 ? 'text-[#0F766E]' : 'text-stone-900' },
            { label: 'Completed Trips', value: completedList.length, accent: 'text-stone-900' },
            { label: 'Saved Routes', value: savedRoutes.length, accent: 'text-stone-900' },
          ].map((k) => (
            <div key={k.label} className="p-4 flex flex-col justify-between">
              <div className="text-xs font-medium text-stone-500">{k.label}</div>
              <div className={`font-mono text-2xl font-bold tabular-nums mt-1.5 ${k.accent}`}>
                {k.value}
              </div>
            </div>
          ))}
        </div>

        {feedback && (
          <div
            className={`rounded-xl p-4 text-sm border ${
              feedback.type === 'ok'
                ? 'bg-[#ECFDF5] border-[#0F766E]/30 text-stone-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading && <div className="text-sm text-stone-500">Loading your bookings...</div>}

        {/* TAB: Pending Requests */}
        {!loading && tab === 'requests' && (
          <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
            {pendingList.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-stone-600">You have no pending booking requests.</p>
                <button
                  type="button"
                  onClick={() => navigate('/find-ride')}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                >
                  Find a Ride
                </button>
              </div>
            ) : (
              pendingList.map((b) => (
                <div
                  key={b.id}
                  className="p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-amber-700 tabular-nums">
                      Pending Provider Approval · {b.ride?.travelDate} · {b.ride?.departureTime}
                    </div>
                    <h3 className="font-display text-base font-bold text-stone-900 flex items-center gap-2">
                      <span>{b.pickupLocation}</span>
                      <Navigation className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span>{b.dropoffLocation}</span>
                    </h3>
                    <p className="text-xs text-stone-500 tabular-nums">
                      Driver: {b.driver?.fullName} · {b.seatsRequested} seat(s) · Est. contribution ₹
                      {b.estimatedContribution}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCancelBooking(b.id)}
                    className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer transition-colors"
                  >
                    Cancel Request
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: Confirmed Rides */}
        {!loading && tab === 'confirmed' && (
          <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
            {confirmedList.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-600">
                No confirmed upcoming rides.
              </div>
            ) : (
              confirmedList.map((b) => (
                <div key={b.id} className="p-5 sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-[#0F766E] tabular-nums">
                        Confirmed · {b.ride?.travelDate} · Departs {b.ride?.departureTime}
                      </div>
                      <h3 className="font-display text-lg font-bold text-stone-900 flex items-center gap-2">
                        <span>{b.pickupLocation}</span>
                        <Navigation className="w-3.5 h-3.5 text-[#0F766E]" />
                        <span>{b.dropoffLocation}</span>
                      </h3>
                      <p className="text-xs text-stone-600 tabular-nums">
                        Driver: <strong>{b.driver?.fullName}</strong> · Vehicle: {b.vehicle?.makeModel} (
                        {b.vehicle?.color}, {b.vehicle?.registrationNumber}) · Est. ₹{b.estimatedContribution}
                      </p>
                      {b.ride?.preferences.preferredPickupNotes && (
                        <p className="text-xs text-stone-500">
                          Pickup point: {b.ride.preferences.preferredPickupNotes}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSafetyModal({
                            open: true,
                            rideSummary: `${b.pickupLocation} → ${b.dropoffLocation} on ${b.ride?.travelDate} at ${b.ride?.departureTime} with ${b.driver?.fullName} (${b.vehicle?.makeModel} ${b.vehicle?.registrationNumber})`,
                            reportedUserId: b.driver?.id,
                            reportedUserName: b.driver?.fullName,
                            rideId: b.rideId,
                          })
                        }
                        className="px-3.5 py-2 text-xs font-semibold text-[#0F766E] bg-[#ECFDF5] border border-[#0F766E]/30 hover:bg-[#dcfce7] rounded-lg cursor-pointer transition-colors"
                      >
                        Share Trip / SOS / Report
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(b.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer transition-colors"
                      >
                        Cancel Booking
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: Completed Trips */}
        {!loading && tab === 'completed' && (
          <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
            {completedList.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-600">
                No completed trips yet.
              </div>
            ) : (
              completedList.map((b) => (
                <div
                  key={b.id}
                  className="p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-medium text-stone-500 tabular-nums">
                      Completed · {b.ride?.travelDate} · Est. ₹{b.estimatedContribution}
                    </div>
                    <h3 className="font-display text-base font-bold text-stone-900">
                      {b.pickupLocation} → {b.dropoffLocation}
                    </h3>
                    <p className="text-xs text-stone-600">Driver: {b.driver?.fullName}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!b.reviewSubmitted ? (
                      <button
                        type="button"
                        onClick={() => setReviewBookingId(b.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                      >
                        <Star className="w-3.5 h-3.5" /> Rate &amp; Review
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#0F766E]">Review Submitted</span>
                    )}
                    {b.driver && (
                      <button
                        type="button"
                        onClick={() =>
                          setSafetyModal({
                            open: true,
                            reportedUserId: b.driver?.id,
                            reportedUserName: b.driver?.fullName,
                            rideId: b.rideId,
                          })
                        }
                        className="px-3 py-2 text-xs font-semibold text-stone-700 border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
                      >
                        Report
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: Cancelled / Declined */}
        {!loading && tab === 'cancelled' && (
          <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
            {cancelledList.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-600">
                No cancelled or declined bookings.
              </div>
            ) : (
              cancelledList.map((b) => (
                <div key={b.id} className="p-5">
                  <div className="text-xs font-semibold text-red-700 capitalize tabular-nums">
                    {b.status} · {b.ride?.travelDate}
                  </div>
                  <h3 className="font-display text-base font-bold text-stone-900">
                    {b.pickupLocation} → {b.dropoffLocation}
                  </h3>
                  {b.cancellationReason && (
                    <p className="text-xs text-stone-500 mt-1">Reason: {b.cancellationReason}</p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: Saved Routes */}
        {!loading && tab === 'saved' && (
          <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
            {savedRoutes.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-600">
                No saved routes yet. Save a corridor from the Find a Ride page for one-click searching.
              </div>
            ) : (
              savedRoutes.map((sr) => (
                <div
                  key={sr.id}
                  className="p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <Bookmark className="w-5 h-5 text-[#0F766E]" />
                    <div>
                      <div className="font-display font-bold text-stone-900">{sr.label}</div>
                      <div className="text-xs text-stone-500 tabular-nums">
                        {sr.pickupLocation} → {sr.destination} · Preferred {sr.preferredTime}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSearchSavedRoute(sr.pickupLocation, sr.destination)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                    >
                      Search Now
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete saved route ${sr.label}`}
                      onClick={() => handleDeleteSavedRoute(sr.id)}
                      className="p-2 text-stone-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: Profile Settings */}
        {!loading && tab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleSaveProfile} className="bg-white rounded-xl border border-stone-200 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-stone-900">Personal &amp; Emergency Details</h2>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Full Name</label>
                <input
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Mobile Number</label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Emergency Contact Name</label>
                  <input
                    value={profileForm.emergencyContactName}
                    onChange={(e) => setProfileForm((p) => ({ ...p, emergencyContactName: e.target.value }))}
                    className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Emergency Contact Phone</label>
                  <input
                    value={profileForm.emergencyContactPhone}
                    onChange={(e) => setProfileForm((p) => ({ ...p, emergencyContactPhone: e.target.value }))}
                    className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-stone-900 hover:bg-stone-800 rounded-lg cursor-pointer transition-colors"
              >
                Save Profile
              </button>
            </form>

            <form onSubmit={handleSubmitVerification} className="bg-white rounded-xl border border-stone-200 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-stone-900">Identity Verification</h2>
              <p className="text-xs text-stone-600">
                Verification status becomes Verified only after administrator review.
              </p>
              <input
                required
                placeholder="ID / Student ID Number"
                value={verForm.documentNumber}
                onChange={(e) => setVerForm((v) => ({ ...v, documentNumber: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Document File Name (e.g. college_id.pdf)"
                value={verForm.documentFileName}
                onChange={(e) => setVerForm((v) => ({ ...v, documentFileName: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
              >
                Submit Verification Document
              </button>
              {verifications.length > 0 && (
                <div className="pt-2 space-y-1 text-xs text-stone-600">
                  {verifications.map((vr) => (
                    <div key={vr.id}>
                      {vr.documentType} ({vr.documentNumber}): <strong className="capitalize">{vr.status}</strong>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        )}
      </DashboardLayout>

      {/* Review Modal */}
      {reviewBookingId && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSubmitReview} className="bg-white rounded-xl border border-stone-200 max-w-md w-full p-6 space-y-4 shadow-lg">
            <h2 className="font-display text-lg font-bold text-stone-900">Rate &amp; Review Completed Trip</h2>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Rating (1–5)</label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm bg-white"
              >
                <option value={5}>5 — Excellent &amp; Punctual</option>
                <option value={4}>4 — Good Experience</option>
                <option value={3}>3 — Satisfactory</option>
                <option value={2}>2 — Needs Improvement</option>
                <option value={1}>1 — Poor Experience</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Review Comment</label>
              <textarea
                required
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share how punctual, safe, and clear the journey was..."
                className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewBookingId(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-700 border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
              >
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}

      <SafetySosModal
        open={safetyModal.open}
        onClose={() => setSafetyModal({ open: false })}
        rideSummary={safetyModal.rideSummary}
        reportedUserId={safetyModal.reportedUserId}
        reportedUserName={safetyModal.reportedUserName}
        rideId={safetyModal.rideId}
      />
    </>
  );
}
