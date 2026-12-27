import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Clock, MapPin, Navigation, Search, ShieldCheck, Star } from 'lucide-react';
import { AppRoute, useAuth } from '../context/AuthContext';
import { KNOWN_PLACES } from '../lib/geo';
import { LuggageSize, RideMatchResult } from '../lib/types';
import { CostCalculatorCard } from '../components/CostCalculatorCard';
import { RouteMap3D } from '../components/RouteMap3D';
import { VisualSeatStrip } from '../components/VisualSeatStrip';

interface FindRidePageProps {
  navigate: (route: AppRoute) => void;
  initialPickup?: string;
  initialDestination?: string;
}

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function FindRidePage({ navigate, initialPickup = '', initialDestination = '' }: FindRidePageProps) {
  const { user, apiFetch, refreshNotifications } = useAuth();
  const [pickup, setPickup] = useState(initialPickup);
  const [destination, setDestination] = useState(initialDestination);
  const [travelDate, setTravelDate] = useState(getTomorrowIso());
  const [preferredTime, setPreferredTime] = useState('08:30');
  const [flexibleMinutes, setFlexibleMinutes] = useState(120);
  const [passengers, setPassengers] = useState(1);
  const [luggage, setLuggage] = useState<LuggageSize>('small');

  const [results, setResults] = useState<RideMatchResult[]>([]);
  const [resolvedPickup, setResolvedPickup] = useState<{ name: string; lat: number; lng: number } | null>(null);
  const [resolvedDropoff, setResolvedDropoff] = useState<{ name: string; lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMatch, setSelectedMatch] = useState<RideMatchResult | null>(null);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingFeedback, setBookingFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const runSearch = async (override?: { p: string; d: string; date?: string }) => {
    setLoading(true);
    setError(null);
    const p = override ? override.p : pickup;
    const d = override ? override.d : destination;
    const dt = override?.date ?? travelDate;

    try {
      const params = new URLSearchParams({
        pickup: p,
        destination: d,
        date: dt,
        time: preferredTime,
        flex: String(flexibleMinutes),
        passengers: String(passengers),
        luggage,
      });
      const res = await fetch(`/api/rides/search?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed.');
      if (data.validationError) {
        setError(data.validationError);
      }
      setResults(data.results || []);
      setResolvedPickup(data.resolvedPickup || null);
      setResolvedDropoff(data.resolvedDropoff || null);
      if (data.results && data.results.length > 0) {
        setSelectedMatch(data.results[0]);
      } else {
        setSelectedMatch(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search rides.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch();
  };

  const handleApplyPartialExample = (p: string, d: string) => {
    setPickup(p);
    setDestination(d);
    runSearch({ p, d });
  };

  const handleSaveRoute = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!pickup || !destination) return;
    try {
      await apiFetch('/api/saved-routes', {
        method: 'POST',
        body: JSON.stringify({
          label: `${pickup} to ${destination}`,
          pickupLocation: pickup,
          destination,
          preferredTime,
        }),
      });
      setSavedNotice('Route saved to your Seeker Dashboard.');
      setTimeout(() => setSavedNotice(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save route.');
    }
  };

  const handleRequestSeat = async (match: RideMatchResult) => {
    if (!user) {
      navigate('/login');
      return;
    }
    setBookingSubmitting(true);
    setBookingFeedback(null);
    try {
      await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          rideId: match.ride.id,
          pickupRouteIndex: match.matchedPickupStop.orderIndex,
          dropoffRouteIndex: match.matchedDropoffStop.orderIndex,
          seatsRequested: passengers,
          luggageSize: luggage,
          notes: bookingNotes,
        }),
      });
      setBookingFeedback({
        type: 'ok',
        text: `Seat request submitted for ${match.matchedPickupStop.name} → ${match.matchedDropoffStop.name}. Track approval in your dashboard.`,
      });
      setBookingNotes('');
      await refreshNotifications();
      await runSearch();
    } catch (err) {
      setBookingFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not submit seat request.',
      });
    } finally {
      setBookingSubmitting(false);
    }
  };

  return (
    <div className="bg-[#FAFAF9] min-h-screen pb-14 text-stone-900">
      {/* Grounded Editorial Search Header */}
      <div className="bg-white border-b border-stone-200 pt-7 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#0F766E]">
                Corridor &amp; Partial-Segment Matcher
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight mt-1">
                Find a Shared Ride Along Your Route
              </h1>
              <p className="text-sm text-stone-600 mt-1">
                Matches pickup proximity, travel direction, detour limits, and real-time seat reuse across legs.
              </p>
            </div>

            <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 text-xs shrink-0">
              <span className="text-stone-500 whitespace-nowrap">Quick examples:</span>
              <button
                type="button"
                onClick={() => handleApplyPartialExample('Kukatpally', 'Miyapur')}
                className="px-3 py-1.5 rounded-lg bg-[#FAFAF9] border border-stone-200 hover:border-[#0F766E] text-stone-800 font-medium whitespace-nowrap cursor-pointer transition-colors"
              >
                Kukatpally → Miyapur
              </button>
              <button
                type="button"
                onClick={() => handleApplyPartialExample('Kondapur', 'Madhapur')}
                className="px-3 py-1.5 rounded-lg bg-[#FAFAF9] border border-stone-200 hover:border-[#0F766E] text-stone-800 font-medium whitespace-nowrap cursor-pointer transition-colors"
              >
                Kondapur → Madhapur
              </button>
              <button
                type="button"
                onClick={() => handleApplyPartialExample('Ameerpet', 'HITEC City')}
                className="px-3 py-1.5 rounded-lg bg-[#FAFAF9] border border-stone-200 hover:border-[#0F766E] text-stone-800 font-medium whitespace-nowrap cursor-pointer transition-colors"
              >
                Ameerpet → HITEC City
              </button>
            </div>
          </div>

          {/* Search Form */}
          <form onSubmit={handleSubmit} className="bg-[#FAFAF9] rounded-xl border border-stone-200 p-4 sm:p-5 space-y-4">
            <datalist id="seatsync-places">
              {KNOWN_PLACES.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.area}, {p.city}
                </option>
              ))}
            </datalist>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label htmlFor="search-pickup" className="block text-xs font-semibold text-stone-700 mb-1">
                  Pickup Location
                </label>
                <input
                  id="search-pickup"
                  list="seatsync-places"
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  placeholder="e.g. Kukatpally"
                  className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 placeholder:text-stone-400 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="search-dest" className="block text-xs font-semibold text-stone-700 mb-1">
                  Destination
                </label>
                <input
                  id="search-dest"
                  list="seatsync-places"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g. Miyapur"
                  className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 placeholder:text-stone-400 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="search-date" className="block text-xs font-semibold text-stone-700 mb-1">
                  Travel Date
                </label>
                <input
                  id="search-date"
                  type="date"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="search-time" className="block text-xs font-semibold text-stone-700 mb-1">
                  Preferred Time
                </label>
                <input
                  id="search-time"
                  type="time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="search-flex" className="block text-xs font-semibold text-stone-700 mb-1">
                  Time Flexibility
                </label>
                <select
                  id="search-flex"
                  value={flexibleMinutes}
                  onChange={(e) => setFlexibleMinutes(Number(e.target.value))}
                  className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 px-3 py-2 text-sm"
                >
                  <option value={30}>± 30 mins</option>
                  <option value={60}>± 1 hour</option>
                  <option value={120}>± 2 hours</option>
                  <option value={240}>± 4 hours</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="search-seats" className="block text-xs font-semibold text-stone-700 mb-1">
                    Seats
                  </label>
                  <select
                    id="search-seats"
                    value={passengers}
                    onChange={(e) => setPassengers(Number(e.target.value))}
                    className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 px-2.5 py-2 text-sm tabular-nums"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="search-luggage" className="block text-xs font-semibold text-stone-700 mb-1">
                    Luggage
                  </label>
                  <select
                    id="search-luggage"
                    value={luggage}
                    onChange={(e) => setLuggage(e.target.value as LuggageSize)}
                    className="w-full rounded-lg bg-white border border-stone-300 focus:border-[#0F766E] focus:outline-none text-stone-900 px-2 py-2 text-sm"
                  >
                    <option value="none">None</option>
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                >
                  <Search className="w-4 h-4" />
                  Search Rides
                </button>
                {pickup && destination && (
                  <button
                    type="button"
                    onClick={handleSaveRoute}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
                  >
                    <BookmarkPlus className="w-4 h-4 text-[#0F766E]" />
                    Save Route
                  </button>
                )}
                {(pickup || destination) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickup('');
                      setDestination('');
                      runSearch({ p: '', d: '' });
                    }}
                    className="text-xs font-medium text-stone-600 hover:text-[#0F766E] cursor-pointer"
                  >
                    Show all active rides
                  </button>
                )}
              </div>
              {savedNotice && <span className="text-xs font-semibold text-[#0F766E]">{savedNotice}</span>}
            </div>
          </form>
        </div>
      </div>

      {/* Results & Interactive Map Split */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-5">
        {error && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
            {error}
          </div>
        )}

        {bookingFeedback && (
          <div
            className={`rounded-xl p-4 text-sm border ${
              bookingFeedback.type === 'ok'
                ? 'bg-[#ECFDF5] border-[#0F766E]/30 text-stone-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {bookingFeedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Match List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between text-sm text-stone-600">
              <span className="font-semibold text-stone-900 tabular-nums">
                {loading ? 'Scanning active corridors...' : `${results.length} compatible ride${results.length === 1 ? '' : 's'} found`}
              </span>
              {resolvedPickup && resolvedDropoff && (
                <span className="text-xs text-stone-500">
                  Corridor: {resolvedPickup.name} → {resolvedDropoff.name}
                </span>
              )}
            </div>

            {!loading && results.length === 0 && (
              <div className="bg-white rounded-xl border border-stone-200 p-8 text-center space-y-3">
                <p className="font-display text-lg font-bold text-stone-900">
                  No compatible rides matched this exact query
                </p>
                <p className="text-sm text-stone-600 max-w-md mx-auto">
                  Try widening your time flexibility, clearing the date filter, or browsing all active rides on the corridor.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPickup('');
                    setDestination('');
                    setTravelDate('');
                    runSearch({ p: '', d: '', date: '' });
                  }}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                >
                  Browse All Active Rides
                </button>
              </div>
            )}

            {results.map((match) => {
              const isSelected = selectedMatch?.ride.id === match.ride.id;
              return (
                <div
                  key={match.ride.id}
                  className={`bg-white rounded-xl border p-5 sm:p-6 space-y-4 transition-colors ${
                    isSelected
                      ? 'border-[#0F766E] ring-1 ring-[#0F766E]/25'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  {/* Top Match Header & Price */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-[#0F766E] tabular-nums">
                        {match.compatibilityLabel} · Match {match.matchScore}/100 · +{match.estimatedDetourKm} km detour (~{match.estimatedAdditionalMinutes} min)
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <div>
                          <div className="font-display text-lg font-bold text-stone-900">
                            {match.matchedPickupStop.name}
                          </div>
                          <div className="text-xs text-stone-500 tabular-nums inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#0F766E]" /> {match.ride.departureTime}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 px-2 min-w-[72px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                          <span className="flex-1 h-px bg-stone-300" />
                          <Navigation className="w-3.5 h-3.5 text-[#0F766E]" />
                        </div>

                        <div>
                          <div className="font-display text-lg font-bold text-stone-900">
                            {match.matchedDropoffStop.name}
                          </div>
                          <div className="text-xs text-stone-500 tabular-nums">
                            {match.costBreakdown.passengerDistanceKm} km leg · {match.ride.travelDate}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-2xl font-bold text-stone-900 tabular-nums">
                        ₹{match.costBreakdown.estimatedPassengerContribution}
                      </div>
                      <div className="text-xs text-stone-500">Est. expense share</div>
                    </div>
                  </div>

                  {/* Driver & Vehicle Metadata Line */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 pt-2 border-t border-stone-100">
                    <span className="font-semibold text-stone-900">{match.driver.fullName}</span>
                    {match.driver.verificationStatus === 'verified' && (
                      <span className="inline-flex items-center gap-1 text-[#0F766E] font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified Driver
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-500" />
                      {match.driver.averageRating > 0 ? match.driver.averageRating.toFixed(1) : 'New'} ({match.driver.completedTrips} trips)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {match.vehicle.makeModel} ({match.vehicle.color}, {match.vehicle.vehicleType})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#0F766E] tabular-nums">
                      {match.availableSeatsOnSegment} seat{match.availableSeatsOnSegment === 1 ? '' : 's'} free on leg
                    </span>
                  </div>

                  {/* Visual Seat Capacity & Route Timeline */}
                  <VisualSeatStrip
                    stops={match.ride.stops}
                    segmentOccupancies={match.segmentOccupancies}
                    matchedPickupIndex={match.matchedPickupStop.orderIndex}
                    matchedDropoffIndex={match.matchedDropoffStop.orderIndex}
                    totalSeatsOffered={match.ride.availablePassengerSeats}
                    availableSeatsOnMatchedSegment={match.availableSeatsOnSegment}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedMatch(match)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 hover:text-[#0F766E] cursor-pointer"
                    >
                      <MapPin className="w-4 h-4 text-[#0F766E]" />
                      {isSelected ? 'Inspecting Route & Cost Split' : 'View on Google Maps'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMatch(match);
                        handleRequestSeat(match);
                      }}
                      disabled={bookingSubmitting}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {user ? `Request ${passengers} Seat${passengers > 1 ? 's' : ''}` : 'Login to Request Seat'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Interactive Google Map + Cost Breakdown & Request Notes */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-22">
            {selectedMatch ? (
              <>
                <RouteMap3D
                  stops={selectedMatch.ride.stops}
                  passengerPickup={resolvedPickup}
                  passengerDropoff={resolvedDropoff}
                  matchedPickupStopName={selectedMatch.matchedPickupStop.name}
                  matchedDropoffStopName={selectedMatch.matchedDropoffStop.name}
                  maxDetourKm={selectedMatch.ride.maxDetourKm}
                  heightClass="h-72 sm:h-80"
                />

                <CostCalculatorCard breakdown={selectedMatch.costBreakdown} seatsRequested={passengers} />

                <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-3">
                  <h4 className="font-display text-sm font-bold text-stone-900">
                    Pickup &amp; Journey Notes
                  </h4>
                  <div className="text-xs text-stone-600 space-y-1.5">
                    <div>
                      <span className="font-semibold text-stone-900">Pickup landmarks: </span>
                      {selectedMatch.ride.preferences.preferredPickupNotes || 'Confirmed upon acceptance'}
                    </div>
                    <div>
                      <span className="font-semibold text-stone-900">Luggage allowance: </span>
                      {selectedMatch.ride.luggageCapacity} ({selectedMatch.ride.preferences.luggageRestrictions || 'Standard'})
                    </div>
                    <div>
                      <span className="font-semibold text-stone-900">Instructions: </span>
                      {selectedMatch.ride.preferences.travelInstructions || 'Arrive 5 minutes before departure'}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="booking-note" className="block text-xs font-semibold text-stone-700 mb-1">
                      Optional note to driver
                    </label>
                    <input
                      id="booking-note"
                      value={bookingNotes}
                      onChange={(e) => setBookingNotes(e.target.value)}
                      placeholder="e.g. Waiting near metro pillar 812"
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={bookingSubmitting}
                    onClick={() => handleRequestSeat(selectedMatch)}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {bookingSubmitting
                      ? 'Submitting Request...'
                      : user
                        ? `Confirm Request (${selectedMatch.matchedPickupStop.name} → ${selectedMatch.matchedDropoffStop.name})`
                        : 'Sign in to Request This Seat'}
                  </button>
                </div>
              </>
            ) : (
              <RouteMap3D
                stops={[]}
                passengerPickup={resolvedPickup}
                passengerDropoff={resolvedDropoff}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
