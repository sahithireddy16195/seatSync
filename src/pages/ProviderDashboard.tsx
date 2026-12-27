import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Car,
  CheckCircle2,
  ClipboardList,
  Clock,
  Navigation,
  Plus,
  Repeat,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  XCircle,
} from 'lucide-react';
import { AppRoute, useAuth } from '../context/AuthContext';
import { Booking, RecurringSchedule, Ride, SegmentOccupancy, Vehicle, VerificationRequest } from '../lib/types';
import { DashboardLayout, SidebarNavItem } from '../components/DashboardLayout';
import { VisualSeatStrip } from '../components/VisualSeatStrip';

interface EnrichedBooking extends Booking {
  passengerName: string;
  passengerRating: number;
  passengerVerified: string;
}

interface ProviderRide extends Ride {
  vehicle: Vehicle | null;
  segmentOccupancies: SegmentOccupancy[];
  bookings: EnrichedBooking[];
}

interface ProviderDashboardProps {
  navigate: (route: AppRoute) => void;
}

type ProviderTab = 'rides' | 'requests' | 'confirmed' | 'history' | 'recurring' | 'profile';

export function ProviderDashboard({ navigate }: ProviderDashboardProps) {
  const { user, updateUser, apiFetch, refreshNotifications } = useAuth();
  const [tab, setTab] = useState<ProviderTab>('rides');
  const [rides, setRides] = useState<ProviderRide[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [schedules, setSchedules] = useState<RecurringSchedule[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Cancel Ride modal state
  const [cancellingRideId, setCancellingRideId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    bio: user?.bio || '',
    emergencyContactName: user?.emergencyContactName || '',
    emergencyContactPhone: user?.emergencyContactPhone || '',
  });

  // Add Vehicle form state
  const [vehicleForm, setVehicleForm] = useState({
    makeModel: '',
    registrationNumber: '',
    color: '',
    vehicleType: 'Sedan' as Vehicle['vehicleType'],
    totalCapacity: 4,
    registrationDocName: '',
    insuranceDocName: '',
    drivingLicenseNumber: '',
  });

  // Verification upload state
  const [verForm, setVerForm] = useState({
    documentType: 'driving_license' as VerificationRequest['documentType'],
    documentNumber: '',
    documentFileName: '',
  });

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [ridesRes, vehRes, recRes, verRes] = await Promise.all([
        apiFetch<{ rides: ProviderRide[] }>('/api/rides/mine'),
        apiFetch<{ vehicles: Vehicle[] }>('/api/vehicles'),
        apiFetch<{ schedules: RecurringSchedule[] }>('/api/recurring'),
        apiFetch<{ requests: VerificationRequest[] }>('/api/verifications/mine'),
      ]);
      setRides(ridesRes.rides);
      setVehicles(vehRes.vehicles);
      setSchedules(recRes.schedules);
      setVerifications(verRes.requests);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load dashboard data.' });
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!user || (user.role !== 'provider' && user.role !== 'admin')) {
    return (
      <div className="min-h-[60vh] bg-[#FAFAF9] py-16 px-4 text-center">
        <div className="max-w-md mx-auto bg-white text-stone-900 rounded-xl border border-stone-200 p-8 space-y-4">
          <h1 className="font-display text-xl font-bold">Ride Provider Dashboard</h1>
          <p className="text-sm text-stone-600">
            Sign in with a Ride Provider account to manage rides, incoming requests, and vehicles.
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

  const activeRides = rides.filter((r) => r.status === 'active');
  const completedRides = rides.filter((r) => r.status === 'completed');
  const pendingRequests = rides.flatMap((r) =>
    r.bookings.filter((b) => b.status === 'pending').map((b) => ({ ride: r, booking: b }))
  );
  const confirmedPassengers = rides.flatMap((r) =>
    r.bookings.filter((b) => b.status === 'accepted').map((b) => ({ ride: r, booking: b }))
  );

  const navItems: SidebarNavItem[] = [
    { id: 'rides', label: 'My Active Rides', count: activeRides.length, icon: Car },
    { id: 'requests', label: 'Incoming Requests', count: pendingRequests.length, icon: ClipboardList },
    { id: 'confirmed', label: 'Confirmed Passengers', count: confirmedPassengers.length, icon: UserCheck },
    { id: 'history', label: 'Trip History', count: completedRides.length, icon: Clock },
    { id: 'recurring', label: 'Recurring Schedules', count: schedules.length, icon: Repeat },
    { id: 'profile', label: 'Profile & Vehicles', icon: UserCog },
  ];

  const handleDecision = async (bookingId: string, decision: 'accepted' | 'rejected') => {
    setFeedback(null);
    try {
      await apiFetch(`/api/bookings/${bookingId}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      setFeedback({
        type: 'ok',
        text: decision === 'accepted' ? 'Booking request accepted and segment seat reserved.' : 'Booking request declined.',
      });
      await loadData();
      await refreshNotifications();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to update booking.' });
    }
  };

  const handleCompleteRide = async (rideId: string) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/rides/${rideId}/complete`, { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Trip marked completed. Passengers can now submit reviews.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not complete trip.' });
    }
  };

  const handleCancelRide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingRideId) return;
    try {
      await apiFetch(`/api/rides/${cancellingRideId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      setCancellingRideId(null);
      setCancelReason('');
      setFeedback({ type: 'ok', text: 'Ride cancelled and affected passengers notified.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not cancel ride.' });
    }
  };

  const handleToggleRecurring = async (sched: RecurringSchedule) => {
    try {
      await apiFetch(`/api/recurring/${sched.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ paused: !sched.paused }),
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not update schedule.' });
    }
  };

  const handleGenerateRecurring = async (schedId: string) => {
    try {
      const res = await apiFetch<{ createdCount: number }>(`/api/recurring/${schedId}/generate`, {
        method: 'POST',
      });
      setFeedback({
        type: 'ok',
        text: `Generated ${res.createdCount} upcoming ride instance(s) from schedule.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not generate rides.' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ user: typeof user }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(profileForm),
      });
      if (res.user) updateUser(res.user);
      setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Profile update failed.' });
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/vehicles', {
        method: 'POST',
        body: JSON.stringify(vehicleForm),
      });
      setVehicleForm({
        makeModel: '',
        registrationNumber: '',
        color: '',
        vehicleType: 'Sedan',
        totalCapacity: 4,
        registrationDocName: '',
        insuranceDocName: '',
        drivingLicenseNumber: '',
      });
      setFeedback({
        type: 'ok',
        text: 'Vehicle added. Verification status remains Pending until reviewed by an administrator.',
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add vehicle.' });
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    try {
      await apiFetch(`/api/vehicles/${id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not remove vehicle.' });
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/verifications', {
        method: 'POST',
        body: JSON.stringify(verForm),
      });
      setVerForm({ documentType: 'driving_license', documentNumber: '', documentFileName: '' });
      setFeedback({
        type: 'ok',
        text: 'Verification document submitted for administrator review.',
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not submit document.' });
    }
  };

  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <DashboardLayout
      roleLabel="Ride Provider Console"
      title={`Welcome, ${user.fullName}`}
      subtitle={
        <span className="tabular-nums">
          Verification: <strong className="text-stone-900 capitalize">{user.verificationStatus}</strong> · Trips:{' '}
          <strong className="text-stone-900">{user.completedTrips}</strong> · Rating:{' '}
          <strong className="text-[#0F766E]">
            {user.averageRating > 0 ? user.averageRating.toFixed(1) : 'New'}
          </strong>
        </span>
      }
      navItems={navItems}
      activeTab={tab}
      onTabChange={(id) => setTab(id as ProviderTab)}
      headerActions={
        <button
          type="button"
          onClick={() => navigate('/offer-ride')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          Post a New Ride
        </button>
      }
      sidebarFooter={
        <div className="space-y-1 text-xs text-stone-600">
          <div className="font-semibold text-stone-900">Vehicles Registered</div>
          <div className="font-mono text-lg font-bold text-[#0F766E] tabular-nums">{vehicles.length}</div>
          <p className="text-[11px] text-stone-500">Non-commercial expense sharing only.</p>
        </div>
      }
    >
      {/* Hairline-Divided Metrics Strip */}
      <div className="bg-white rounded-xl border border-stone-200 grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
        {[
          { label: 'Active Rides', value: activeRides.length, accent: 'text-[#0F766E]' },
          { label: 'Total Posted', value: rides.length, accent: 'text-stone-900' },
          { label: 'Pending Requests', value: pendingRequests.length, accent: pendingRequests.length > 0 ? 'text-[#0F766E]' : 'text-stone-900' },
          { label: 'Confirmed Seats', value: confirmedPassengers.length, accent: 'text-stone-900' },
          { label: 'Completed Rides', value: completedRides.length, accent: 'text-stone-900' },
        ].map((kpi) => (
          <div key={kpi.label} className="p-4 flex flex-col justify-between">
            <div className="text-xs font-medium text-stone-500">{kpi.label}</div>
            <div className={`font-mono text-2xl font-bold tabular-nums mt-1.5 ${kpi.accent}`}>
              {kpi.value}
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

      {loading && <div className="text-sm text-stone-500">Loading provider data...</div>}

      {/* TAB: My Active Rides */}
      {!loading && tab === 'rides' && (
        <div className="space-y-4">
          {activeRides.length === 0 ? (
            <div className="bg-white rounded-xl border border-stone-200 p-8 text-center space-y-3">
              <p className="font-display font-bold text-lg text-stone-900">No active rides posted</p>
              <p className="text-sm text-stone-600">Share your next planned commute to offset travel expenses.</p>
              <button
                type="button"
                onClick={() => navigate('/offer-ride')}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
              >
                Post a New Ride
              </button>
            </div>
          ) : (
            activeRides.map((ride) => (
              <div key={ride.id} className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-[#0F766E] tabular-nums">
                      {ride.travelDate} · Departs {ride.departureTime} · {ride.totalDistanceKm} km
                    </div>
                    <h3 className="font-display text-lg font-bold text-stone-900 flex flex-wrap items-center gap-2">
                      <span>{ride.startingLocation}</span>
                      <Navigation className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span>{ride.destination}</span>
                    </h3>
                    <p className="text-xs text-stone-500">
                      Stops: {ride.stops.map((s) => s.name).join(' → ')}
                      {ride.vehicle ? ` · ${ride.vehicle.makeModel} (${ride.vehicle.registrationNumber})` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCompleteRide(ride.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F766E] bg-[#ECFDF5] border border-[#0F766E]/30 hover:bg-[#dcfce7] rounded-lg cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E]" /> Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={() => setCancellingRideId(ride.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel Ride
                    </button>
                  </div>
                </div>

                <VisualSeatStrip
                  stops={ride.stops}
                  segmentOccupancies={ride.segmentOccupancies}
                  totalSeatsOffered={ride.availablePassengerSeats}
                />
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: Incoming Requests */}
      {!loading && tab === 'requests' && (
        <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
          {pendingRequests.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-600">
              No pending booking requests at the moment.
            </div>
          ) : (
            pendingRequests.map(({ ride, booking }) => (
              <div
                key={booking.id}
                className="p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-medium text-[#0F766E] tabular-nums">
                    {ride.travelDate} · {ride.departureTime} · {booking.seatsRequested} seat(s) · Est. ₹
                    {booking.estimatedContribution}
                  </div>
                  <h3 className="font-display text-base font-bold text-stone-900">
                    {booking.passengerName} requests {booking.pickupLocation} → {booking.dropoffLocation}
                  </h3>
                  <p className="text-xs text-stone-500">
                    Passenger verification: <span className="capitalize font-semibold">{booking.passengerVerified}</span> ·
                    Luggage: {booking.luggageSize}
                    {booking.notes ? ` · Note: "${booking.notes}"` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDecision(booking.id, 'accepted')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                  >
                    Accept Request
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(booking.id, 'rejected')}
                    className="px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer transition-colors"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: Confirmed Passengers */}
      {!loading && tab === 'confirmed' && (
        <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
          {confirmedPassengers.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-600">
              No confirmed passengers yet.
            </div>
          ) : (
            confirmedPassengers.map(({ ride, booking }) => (
              <div
                key={booking.id}
                className="p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs text-[#0F766E] font-medium tabular-nums">
                    Confirmed · {ride.travelDate} ({ride.departureTime})
                  </div>
                  <h3 className="font-display text-base font-bold text-stone-900">
                    {booking.passengerName} · {booking.pickupLocation} → {booking.dropoffLocation}
                  </h3>
                  <p className="text-xs text-stone-500 tabular-nums mt-0.5">
                    {booking.seatsRequested} seat(s) · {booking.passengerDistanceKm} km segment · Est. contribution ₹
                    {booking.estimatedContribution}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-stone-700 bg-[#FAFAF9] border border-stone-200 px-2.5 py-1 rounded-md">
                  Booking #{booking.id.slice(-6)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: Trip History */}
      {!loading && tab === 'history' && (
        <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
          {rides.filter((r) => r.status !== 'active').length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-600">
              No completed or cancelled trips recorded yet.
            </div>
          ) : (
            rides
              .filter((r) => r.status !== 'active')
              .map((ride) => (
                <div
                  key={ride.id}
                  className="p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-medium text-stone-500 capitalize tabular-nums">
                      Status: <span className="text-stone-900 font-semibold">{ride.status}</span> · {ride.travelDate} ·{' '}
                      {ride.departureTime}
                    </div>
                    <h3 className="font-display text-base font-bold text-stone-900">
                      {ride.startingLocation} → {ride.destination}
                    </h3>
                    {ride.cancellationReason && (
                      <p className="text-xs text-red-700 mt-1">Reason: {ride.cancellationReason}</p>
                    )}
                  </div>
                  <div className="text-xs font-mono font-semibold text-stone-700 tabular-nums">
                    {ride.bookings.filter((b) => b.status === 'completed').length} completed booking(s)
                  </div>
                </div>
              ))
          )}
        </div>
      )}

      {/* TAB: Recurring Schedules */}
      {!loading && tab === 'recurring' && (
        <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
          {schedules.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-stone-600">
                No recurring schedules yet. Check &quot;Also save as a recurring weekly commute schedule&quot; when
                posting a ride.
              </p>
            </div>
          ) : (
            schedules.map((sched) => (
              <div
                key={sched.id}
                className="p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-medium text-[#0F766E] flex items-center gap-1.5 tabular-nums">
                    <Calendar className="w-3.5 h-3.5" />
                    {sched.weekdays.map((d) => DAY_NAMES[d]).join(', ')} · {sched.departureTime} ·{' '}
                    {sched.paused ? 'Paused' : 'Active'}
                  </div>
                  <h3 className="font-display text-base font-bold text-stone-900">{sched.title}</h3>
                  <p className="text-xs text-stone-500">
                    {sched.startingLocation} → {sched.destination} · {sched.availablePassengerSeats} seats
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleGenerateRecurring(sched.id)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                  >
                    Generate Next 7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleRecurring(sched)}
                    className="px-4 py-2 text-xs font-semibold text-stone-800 border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
                  >
                    {sched.paused ? 'Resume' : 'Pause'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: Profile & Vehicle Settings */}
      {!loading && tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveProfile} className="bg-white rounded-xl border border-stone-200 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-stone-900">Personal &amp; Emergency Profile</h2>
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
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Short Bio</label>
              <textarea
                rows={2}
                value={profileForm.bio}
                onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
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

          {/* Vehicles & Verification */}
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-stone-200 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-stone-900">My Vehicles</h2>
              <div className="divide-y divide-stone-200 border border-stone-200 rounded-lg">
                {vehicles.map((v) => (
                  <div
                    key={v.id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm text-stone-900">
                        {v.makeModel} · {v.registrationNumber}
                      </div>
                      <div className="text-xs text-stone-600 tabular-nums">
                        {v.color} {v.vehicleType} · {v.totalCapacity} seats · Verification:{' '}
                        <span className="font-semibold text-[#0F766E] capitalize">{v.verificationStatus}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${v.makeModel}`}
                      onClick={() => handleDeleteVehicle(v.id)}
                      className="p-1.5 text-stone-500 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddVehicle} className="pt-3 border-t border-stone-200 space-y-3">
                <div className="text-sm font-bold text-stone-900">Register New Vehicle</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Make & Model (e.g. Maruti Swift)"
                    value={vehicleForm.makeModel}
                    onChange={(e) => setVehicleForm((v) => ({ ...v, makeModel: e.target.value }))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Registration No (e.g. TS09AB1234)"
                    value={vehicleForm.registrationNumber}
                    onChange={(e) => setVehicleForm((v) => ({ ...v, registrationNumber: e.target.value }))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase"
                  />
                  <input
                    required
                    placeholder="Color (e.g. White)"
                    value={vehicleForm.color}
                    onChange={(e) => setVehicleForm((v) => ({ ...v, color: e.target.value }))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={vehicleForm.vehicleType}
                    onChange={(e) => setVehicleForm((v) => ({ ...v, vehicleType: e.target.value as Vehicle['vehicleType'] }))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Sedan">Sedan</option>
                    <option value="Hatchback">Hatchback</option>
                    <option value="SUV">SUV</option>
                    <option value="MPV">MPV</option>
                    <option value="EV">EV</option>
                  </select>
                  <input
                    required
                    type="number"
                    min={1}
                    max={8}
                    placeholder="Seat capacity"
                    value={vehicleForm.totalCapacity}
                    onChange={(e) => setVehicleForm((v) => ({ ...v, totalCapacity: Number(e.target.value) }))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm tabular-nums"
                  />
                  <input
                    required
                    placeholder="Driving Licence Number"
                    value={vehicleForm.drivingLicenseNumber}
                    onChange={(e) => setVehicleForm((v) => ({ ...v, drivingLicenseNumber: e.target.value }))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase"
                  />
                  <input
                    placeholder="RC Document filename (e.g. rc.pdf)"
                    value={vehicleForm.registrationDocName}
                    onChange={(e) => setVehicleForm((v) => ({ ...v, registrationDocName: e.target.value }))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Insurance Document filename"
                    value={vehicleForm.insuranceDocName}
                    onChange={(e) => setVehicleForm((v) => ({ ...v, insuranceDocName: e.target.value }))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                >
                  Add Vehicle for Verification
                </button>
              </form>
            </div>

            <form onSubmit={handleSubmitVerification} className="bg-white rounded-xl border border-stone-200 p-6 space-y-3">
              <div className="flex items-center gap-2 font-display text-base font-bold text-stone-900">
                <ShieldCheck className="w-5 h-5 text-[#0F766E]" />
                Submit Identity / Licence Verification
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={verForm.documentType}
                  onChange={(e) =>
                    setVerForm((v) => ({ ...v, documentType: e.target.value as VerificationRequest['documentType'] }))
                  }
                  className="rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="driving_license">Driving Licence</option>
                  <option value="identity">Government / Student ID</option>
                  <option value="vehicle_insurance">Insurance Policy</option>
                </select>
                <input
                  required
                  placeholder="Document ID Number"
                  value={verForm.documentNumber}
                  onChange={(e) => setVerForm((v) => ({ ...v, documentNumber: e.target.value }))}
                  className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Document file (e.g. dl.pdf)"
                  value={verForm.documentFileName}
                  onChange={(e) => setVerForm((v) => ({ ...v, documentFileName: e.target.value }))}
                  className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 rounded-lg cursor-pointer transition-colors"
              >
                Submit for Admin Review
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
        </div>
      )}

      {/* Cancel Ride Modal */}
      {cancellingRideId && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCancelRide} className="bg-white rounded-xl border border-stone-200 max-w-md w-full p-6 space-y-4 shadow-lg">
            <h2 className="font-display text-lg font-bold text-stone-900">Cancel Posted Ride</h2>
            <p className="text-xs text-stone-600">
              All pending and confirmed passengers on this ride will be notified automatically.
            </p>
            <textarea
              required
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason (e.g., Schedule changed, vehicle maintenance)"
              className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancellingRideId(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-700 border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
              >
                Keep Ride
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Confirm Cancellation
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
