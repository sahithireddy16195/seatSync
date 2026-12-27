import React, { useEffect, useMemo, useState } from 'react';
import { Armchair, ArrowLeft, ArrowRight, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { AppRoute, useAuth } from '../context/AuthContext';
import { calculateCostSharing } from '../lib/costSharing';
import { KNOWN_PLACES, calculateRouteDistanceKm, resolvePlaceCoordinates } from '../lib/geo';
import { LuggageSize, RouteStop, Vehicle } from '../lib/types';
import { RouteMap3D } from '../components/RouteMap3D';
import { CostCalculatorCard } from '../components/CostCalculatorCard';

interface PostRidePageProps {
  navigate: (route: AppRoute) => void;
  onCreated?: () => void;
}

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function PostRidePage({ navigate, onCreated }: PostRidePageProps) {
  const { user, policy, apiFetch } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(true);

  const [startingLocation, setStartingLocation] = useState('Kukatpally');
  const [destination, setDestination] = useState('Gachibowli');
  const [intermediateStops, setIntermediateStops] = useState<string[]>(['Miyapur', 'Madhapur']);
  const [newStopInput, setNewStopInput] = useState('');

  const [travelDate, setTravelDate] = useState(getTomorrowIso());
  const [departureTime, setDepartureTime] = useState('08:30');
  const [expectedArrivalTime, setExpectedArrivalTime] = useState('09:20');

  const [vehicleId, setVehicleId] = useState('');
  const [totalPassengerCapacity, setTotalPassengerCapacity] = useState(4);
  const [availablePassengerSeats, setAvailablePassengerSeats] = useState(3);
  const [luggageCapacity, setLuggageCapacity] = useState<LuggageSize>('medium');

  const [maxDetourKm, setMaxDetourKm] = useState(4);
  const [intermediatePickupsAllowed, setIntermediatePickupsAllowed] = useState(true);
  const [intermediateDropoffsAllowed, setIntermediateDropoffsAllowed] = useState(true);
  const [preferredPickupNotes, setPreferredPickupNotes] = useState('Main metro junction or bus stop');
  const [allowedDropoffNotes, setAllowedDropoffNotes] = useState('Corridor main road junctions');

  const [fuelExpense, setFuelExpense] = useState(220);
  const [tollExpense, setTollExpense] = useState(30);
  const [otherExpense, setOtherExpense] = useState(0);
  const [expectedPerSeatContribution, setExpectedPerSeatContribution] = useState(65);
  const [travelInstructions, setTravelInstructions] = useState('Existing daily office commute; punctual departure.');
  const [luggageRestrictions, setLuggageRestrictions] = useState('One medium backpack per passenger');
  const [specialPreferences, setSpecialPreferences] = useState('Smoke-free cabin');

  const [alsoCreateRecurring, setAlsoCreateRecurring] = useState(false);
  const [recurringTitle, setRecurringTitle] = useState('Weekday Morning Commute');
  const [recurringWeekdays, setRecurringWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoadingVehicles(false);
      return;
    }
    apiFetch<{ vehicles: Vehicle[] }>('/api/vehicles')
      .then((d) => {
        setVehicles(d.vehicles);
        if (d.vehicles.length > 0) {
          setVehicleId(d.vehicles[0].id);
          setTotalPassengerCapacity(d.vehicles[0].totalCapacity);
          setAvailablePassengerSeats(Math.min(3, d.vehicles[0].totalCapacity));
        }
      })
      .catch(() => {})
      .finally(() => setLoadingVehicles(false));
  }, [user, apiFetch]);

  const resolvedStops: RouteStop[] = useMemo(() => {
    const names = [startingLocation, ...intermediateStops, destination].filter((s) => s.trim().length > 0);
    const out: RouteStop[] = [];
    names.forEach((name, idx) => {
      const r = resolvePlaceCoordinates(name);
      if (r) {
        out.push({ name: r.name, coords: r.coords, orderIndex: idx });
      }
    });
    return out;
  }, [startingLocation, intermediateStops, destination]);

  const totalDistanceKm = useMemo(() => Math.max(1, calculateRouteDistanceKm(resolvedStops)), [resolvedStops]);

  const previewBreakdown = useMemo(() => {
    const defaultPolicy = policy || {
      includeDriverInSplit: true,
      allowTollSplitting: true,
      maxContributionPerKmInr: 12,
      platformPolicyNote: '',
      updatedAt: '',
    };
    return calculateCostSharing({
      ride: {
        totalDistanceKm,
        expenses: {
          fuelExpense,
          tollExpense,
          otherExpense,
          totalEstimatedExpense: fuelExpense + tollExpense + otherExpense,
          expectedPerSeatContribution,
        },
      },
      passengerDistanceKm: totalDistanceKm,
      seatsRequested: 1,
      currentConfirmedPassengersOnSegment: 0,
      policy: defaultPolicy,
    });
  }, [totalDistanceKm, fuelExpense, tollExpense, otherExpense, expectedPerSeatContribution, policy]);

  if (!user) {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#FAFAF9] py-16 px-4">
        <div className="max-w-lg mx-auto bg-white text-stone-900 rounded-xl border border-stone-200 p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold">Offer a Ride on SeatSync</h1>
          <p className="text-sm text-stone-600">
            Sign in as a Ride Provider to post an existing journey, specify intermediate corridor stops, and split eligible travel expenses.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/signup')}
              className="px-5 py-2.5 text-sm font-semibold text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer transition-colors"
            >
              Register as Provider
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'seeker') {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#FAFAF9] py-16 px-4">
        <div className="max-w-lg mx-auto bg-white rounded-xl border border-stone-200 p-8 text-center space-y-4">
          <h1 className="font-display text-xl font-bold text-stone-900">Ride Provider Account Required</h1>
          <p className="text-sm text-stone-600">
            You are currently signed in as a Ride Seeker ({user.fullName}). Register a Ride Provider account or log in with a Provider profile to publish rides and manage vehicles.
          </p>
          <button
            type="button"
            onClick={() => navigate('/seeker-dashboard')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
          >
            Go to Seeker Dashboard
          </button>
        </div>
      </div>
    );
  }

  const handleAddStop = () => {
    const trimmed = newStopInput.trim();
    if (!trimmed) return;
    setIntermediateStops((prev) => [...prev, trimmed]);
    setNewStopInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!vehicleId) {
      setError('Please add a vehicle in your Provider Dashboard before posting a ride.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/rides', {
        method: 'POST',
        body: JSON.stringify({
          startingLocation,
          destination,
          intermediateStops,
          travelDate,
          departureTime,
          expectedArrivalTime,
          vehicleId,
          totalPassengerCapacity,
          availablePassengerSeats,
          luggageCapacity,
          maxDetourKm,
          intermediatePickupsAllowed,
          intermediateDropoffsAllowed,
          preferredPickupNotes,
          allowedDropoffNotes,
          fuelExpense,
          tollExpense,
          otherExpense,
          expectedPerSeatContribution,
          travelInstructions,
          luggageRestrictions,
          specialPreferences,
        }),
      });

      if (alsoCreateRecurring && recurringWeekdays.length > 0) {
        await apiFetch('/api/recurring', {
          method: 'POST',
          body: JSON.stringify({
            title: recurringTitle || `${startingLocation} → ${destination}`,
            startingLocation,
            destination,
            weekdays: recurringWeekdays,
            departureTime,
            expectedArrivalTime,
            vehicleId,
            availablePassengerSeats,
            maxDetourKm,
            fuelExpense,
            tollExpense,
            expectedPerSeatContribution,
            preferredPickupNotes,
            allowedDropoffNotes,
          }),
        });
      }

      setSuccess('Your planned journey has been published and is now available for live corridor route matching.');
      if (onCreated) onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish ride.');
    } finally {
      setSubmitting(false);
    }
  };

  const WEEKDAYS = [
    { idx: 1, label: 'Mon' },
    { idx: 2, label: 'Tue' },
    { idx: 3, label: 'Wed' },
    { idx: 4, label: 'Thu' },
    { idx: 5, label: 'Fri' },
    { idx: 6, label: 'Sat' },
    { idx: 0, label: 'Sun' },
  ];

  const seatButtons = Array.from({ length: Math.min(6, Math.max(1, totalPassengerCapacity)) }, (_, i) => i + 1);

  return (
    <div className="bg-[#FAFAF9] min-h-screen pb-14 text-stone-900">
      {/* Grounded Header + 3-Step Horizontal Stepper */}
      <div className="bg-white border-b border-stone-200 py-7">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#0F766E]">Share Vacant Seats</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
                Post an Already-Planned Journey
              </h1>
              <p className="text-sm text-stone-600 mt-1">
                Configure your corridor stops, available seats, and eligible expenses in three guided steps.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/provider-dashboard')}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer transition-colors"
            >
              Back to Provider Dashboard
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {[
              { id: 1, title: '1. Route & Stops' },
              { id: 2, title: '2. Schedule & Seats' },
              { id: 3, title: '3. Expenses & Publish' },
            ].map((item) => {
              const active = step === item.id;
              const completed = step > item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStep(item.id as 1 | 2 | 3)}
                  className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-[#0F766E] text-white border-[#0F766E] font-semibold'
                      : completed
                        ? 'bg-[#ECFDF5] text-[#0F766E] border-[#0F766E]/30 font-semibold'
                        : 'bg-[#FAFAF9] text-stone-600 border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <span className="text-xs sm:text-sm truncate">{item.title}</span>
                  {completed && <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-5">
        {error && <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">{error}</div>}
        {success && (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#0F766E]/30 p-4 text-sm text-stone-900 flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">{success}</span>
            <button
              type="button"
              onClick={() => navigate('/provider-dashboard')}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer"
            >
              View in My Rides
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white rounded-xl border border-stone-200 p-6 space-y-6">
            <datalist id="post-places">
              {KNOWN_PLACES.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.area}
                </option>
              ))}
            </datalist>

            {/* STEP 1: Route & Intermediate Stops */}
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold text-stone-900">
                    Step 1: Corridor Route &amp; Intermediate Stops
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Add stops along your planned drive so partial-route passengers can join and alight seamlessly.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="post-start" className="block text-xs font-semibold text-stone-700 mb-1">
                      Starting Location
                    </label>
                    <input
                      id="post-start"
                      list="post-places"
                      required
                      value={startingLocation}
                      onChange={(e) => setStartingLocation(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-dest" className="block text-xs font-semibold text-stone-700 mb-1">
                      Final Destination
                    </label>
                    <input
                      id="post-dest"
                      list="post-places"
                      required
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-stone-700 mb-2">
                    Intermediate Stops (ordered along route)
                  </span>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {intermediateStops.map((stop, idx) => (
                      <span
                        key={`${stop}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F4F2] border border-stone-200 text-xs font-semibold text-stone-800"
                      >
                        {idx + 1}. {stop}
                        <button
                          type="button"
                          aria-label={`Remove stop ${stop}`}
                          onClick={() => setIntermediateStops((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-stone-500 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      list="post-places"
                      value={newStopInput}
                      onChange={(e) => setNewStopInput(e.target.value)}
                      placeholder="Add stop (e.g. Kondapur or 17.4622, 78.3568)"
                      className="flex-1 rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleAddStop}
                      className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-[#0F766E]" /> Add Stop
                    </button>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                  >
                    Continue to Schedule &amp; Seats
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Schedule, Vehicle & Visual Cabin Seats */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold text-stone-900">
                    Step 2: Departure Schedule &amp; Vacant Seats
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Select your registered vehicle, departure time, and how many vacant seats you are sharing.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="post-date" className="block text-xs font-semibold text-stone-700 mb-1">
                      Travel Date
                    </label>
                    <input
                      id="post-date"
                      type="date"
                      required
                      value={travelDate}
                      onChange={(e) => setTravelDate(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-dep" className="block text-xs font-semibold text-stone-700 mb-1">
                      Departure Time
                    </label>
                    <input
                      id="post-dep"
                      type="time"
                      required
                      value={departureTime}
                      onChange={(e) => setDepartureTime(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-arr" className="block text-xs font-semibold text-stone-700 mb-1">
                      Expected Arrival
                    </label>
                    <input
                      id="post-arr"
                      type="time"
                      required
                      value={expectedArrivalTime}
                      onChange={(e) => setExpectedArrivalTime(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>

                {loadingVehicles ? (
                  <p className="text-xs text-stone-500">Loading your registered vehicles...</p>
                ) : vehicles.length === 0 ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-center justify-between gap-3">
                    <span>You have not added a vehicle yet. Register your car in Profile &amp; Vehicle Settings first.</span>
                    <button
                      type="button"
                      onClick={() => navigate('/provider-dashboard')}
                      className="px-3 py-1.5 font-semibold text-white bg-stone-900 rounded-lg shrink-0 cursor-pointer"
                    >
                      Add Vehicle
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="post-vehicle" className="block text-xs font-semibold text-stone-700 mb-1">
                          Vehicle
                        </label>
                        <select
                          id="post-vehicle"
                          value={vehicleId}
                          onChange={(e) => {
                            const v = vehicles.find((item) => item.id === e.target.value);
                            setVehicleId(e.target.value);
                            if (v) {
                              setTotalPassengerCapacity(v.totalCapacity);
                              setAvailablePassengerSeats(Math.min(availablePassengerSeats, v.totalCapacity));
                            }
                          }}
                          className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm bg-white"
                        >
                          {vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.makeModel} ({v.registrationNumber}) · {v.totalCapacity} seats
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="post-luggage" className="block text-xs font-semibold text-stone-700 mb-1">
                          Luggage Capacity
                        </label>
                        <select
                          id="post-luggage"
                          value={luggageCapacity}
                          onChange={(e) => setLuggageCapacity(e.target.value as LuggageSize)}
                          className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm bg-white"
                        >
                          <option value="none">None</option>
                          <option value="small">Small (Backpack)</option>
                          <option value="medium">Medium (Cabin bag)</option>
                          <option value="large">Large (Suitcase)</option>
                        </select>
                      </div>
                    </div>

                    {/* Visual Cabin Seat Picker */}
                    <div>
                      <span className="block text-xs font-semibold text-stone-700 mb-2">
                        Vacant Passenger Seats to Share
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {seatButtons.map((count) => {
                          const selected = availablePassengerSeats === count;
                          return (
                            <button
                              key={count}
                              type="button"
                              onClick={() => setAvailablePassengerSeats(count)}
                              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                                selected
                                  ? 'bg-[#ECFDF5] border-[#0F766E] text-stone-900'
                                  : 'bg-[#FAFAF9] border-stone-200 text-stone-600 hover:border-stone-300'
                              }`}
                            >
                              <Armchair className={`w-4 h-4 ${selected ? 'text-[#0F766E]' : 'text-stone-400'}`} />
                              <div>
                                <div className="font-mono text-sm font-bold tabular-nums">{count} {count === 1 ? 'Seat' : 'Seats'}</div>
                                <div className="text-[10px] text-stone-500">Available</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-stone-800 border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                  >
                    Continue to Expenses &amp; Publish
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Detour, Expenses & Publish */}
            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold text-stone-900">
                    Step 3: Detour Limits, Eligible Expenses &amp; Publish
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    SeatSync computes fair passenger contributions directly from your estimated fuel and toll costs.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="post-detour" className="block text-xs font-semibold text-stone-700 mb-1">
                      Max Detour (km)
                    </label>
                    <input
                      id="post-detour"
                      type="number"
                      min={0}
                      max={30}
                      step={0.5}
                      value={maxDetourKm}
                      onChange={(e) => setMaxDetourKm(Number(e.target.value))}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-fuel" className="block text-xs font-semibold text-stone-700 mb-1">
                      Fuel Expense (₹)
                    </label>
                    <input
                      id="post-fuel"
                      type="number"
                      min={0}
                      value={fuelExpense}
                      onChange={(e) => setFuelExpense(Number(e.target.value))}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-toll" className="block text-xs font-semibold text-stone-700 mb-1">
                      Toll Expense (₹)
                    </label>
                    <input
                      id="post-toll"
                      type="number"
                      min={0}
                      value={tollExpense}
                      onChange={(e) => setTollExpense(Number(e.target.value))}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-other" className="block text-xs font-semibold text-stone-700 mb-1">
                      Other Eligible (₹)
                    </label>
                    <input
                      id="post-other"
                      type="number"
                      min={0}
                      value={otherExpense}
                      onChange={(e) => setOtherExpense(Number(e.target.value))}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 text-sm text-stone-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={intermediatePickupsAllowed}
                      onChange={(e) => setIntermediatePickupsAllowed(e.target.checked)}
                    />
                    Allow intermediate pickups
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={intermediateDropoffsAllowed}
                      onChange={(e) => setIntermediateDropoffsAllowed(e.target.checked)}
                    />
                    Allow intermediate drop-offs
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="post-pickup-notes" className="block text-xs font-semibold text-stone-700 mb-1">
                      Preferred Pickup Locations
                    </label>
                    <input
                      id="post-pickup-notes"
                      value={preferredPickupNotes}
                      onChange={(e) => setPreferredPickupNotes(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-dropoff-notes" className="block text-xs font-semibold text-stone-700 mb-1">
                      Allowed Drop-off Locations
                    </label>
                    <input
                      id="post-dropoff-notes"
                      value={allowedDropoffNotes}
                      onChange={(e) => setAllowedDropoffNotes(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="post-instructions" className="block text-xs font-semibold text-stone-700 mb-1">
                      Travel Instructions
                    </label>
                    <input
                      id="post-instructions"
                      value={travelInstructions}
                      onChange={(e) => setTravelInstructions(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-luggage-notes" className="block text-xs font-semibold text-stone-700 mb-1">
                      Luggage &amp; Cabin Preferences
                    </label>
                    <input
                      id="post-luggage-notes"
                      value={luggageRestrictions}
                      onChange={(e) => setLuggageRestrictions(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Recurring option */}
                <div className="rounded-lg bg-[#FAFAF9] border border-stone-200 p-4 space-y-3">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold text-stone-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alsoCreateRecurring}
                      onChange={(e) => setAlsoCreateRecurring(e.target.checked)}
                    />
                    Also save as a recurring weekly commute schedule
                  </label>

                  {alsoCreateRecurring && (
                    <div className="space-y-3 pt-2">
                      <input
                        value={recurringTitle}
                        onChange={(e) => setRecurringTitle(e.target.value)}
                        placeholder="Schedule label (e.g. Mon–Fri Office Commute)"
                        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      />
                      <div className="flex flex-wrap gap-2">
                        {WEEKDAYS.map((wd) => {
                          const active = recurringWeekdays.includes(wd.idx);
                          return (
                            <button
                              key={wd.idx}
                              type="button"
                              onClick={() =>
                                setRecurringWeekdays((prev) =>
                                  active ? prev.filter((d) => d !== wd.idx) : [...prev, wd.idx]
                                )
                              }
                              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                                active
                                  ? 'bg-[#0F766E] text-white border-[#0F766E]'
                                  : 'bg-white text-stone-600 border-stone-300'
                              }`}
                            >
                              {wd.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-stone-800 border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || vehicles.length === 0}
                    className="flex-1 sm:flex-none px-6 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {submitting ? 'Publishing Journey...' : 'Publish Ride to SeatSync'}
                  </button>
                </div>
              </div>
            )}
          </form>

          {/* Live Map & Cost Preview */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-22">
            <RouteMap3D stops={resolvedStops} maxDetourKm={maxDetourKm} heightClass="h-72 sm:h-80" />
            <CostCalculatorCard breakdown={previewBreakdown} />
          </div>
        </div>
      </div>
    </div>
  );
}
