import React, { useEffect, useState } from 'react';
import { Car, Check, Pause, Play, UserCheck } from 'lucide-react';

interface DemoPassenger {
  id: string;
  name: string;
  role: string;
  fromIdx: number;
  toIdx: number;
  seatNumber: 1 | 2 | 3;
  contributionInr: number;
}

const STOPS = ['Kukatpally', 'Miyapur', 'Kondapur', 'Gachibowli'] as const;

const DEMO_PASSENGERS: DemoPassenger[] = [
  {
    id: 'ananya',
    name: 'Ananya (Student)',
    role: 'Leg 1 only',
    fromIdx: 0,
    toIdx: 1,
    seatNumber: 1,
    contributionInr: 42,
  },
  {
    id: 'karthik',
    name: 'Karthik (Analyst)',
    role: 'Reuses Seat 1 on Leg 3',
    fromIdx: 2,
    toIdx: 3,
    seatNumber: 1,
    contributionInr: 38,
  },
  {
    id: 'meera',
    name: 'Meera (Designer)',
    role: 'Legs 2–3',
    fromIdx: 1,
    toIdx: 3,
    seatNumber: 2,
    contributionInr: 76,
  },
];

export function DynamicSeatDemo() {
  const [activeLeg, setActiveLeg] = useState<number>(0);
  const [enabledIds, setEnabledIds] = useState<string[]>(['ananya', 'karthik', 'meera']);
  const [autoPlay, setAutoPlay] = useState<boolean>(true);

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setActiveLeg((prev) => (prev + 1) % 3);
    }, 2200);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  const togglePassenger = (pid: string) => {
    setEnabledIds((prev) =>
      prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]
    );
  };

  const activePassengers = DEMO_PASSENGERS.filter((p) => enabledIds.includes(p.id));
  const getSeatOccupantOnLeg = (seatNum: 1 | 2 | 3, legIdx: number) =>
    activePassengers.find(
      (p) => p.seatNumber === seatNum && legIdx >= p.fromIdx && legIdx < p.toIdx
    );

  const carPercent = activeLeg === 0 ? 18 : activeLeg === 1 ? 50 : 82;
  const totalSeatsUsedPeak = Math.max(
    ...[0, 1, 2].map(
      (leg) =>
        ([1, 2, 3] as const).filter((s) => Boolean(getSeatOccupantOnLeg(s, leg))).length
    )
  );
  const totalCollected = activePassengers.reduce((acc, p) => acc + p.contributionInr, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-semibold text-[#0F766E]">
            Segment-based seat sharing
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            How Dynamic Segment Seat Allocation Works
          </h2>
          <p className="text-sm text-stone-600 leading-relaxed">
            Instead of locking one seat for an entire trip, SeatSync tracks occupancy leg by leg so riders with non-overlapping stops share the same physical seat.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAutoPlay((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white text-stone-800 border border-stone-300 hover:border-stone-400 cursor-pointer whitespace-nowrap shrink-0"
        >
          {autoPlay ? <Pause className="w-3.5 h-3.5 text-[#0F766E]" /> : <Play className="w-3.5 h-3.5 text-[#0F766E]" />}
          {autoPlay ? 'Pause Demo' : 'Auto-Play Legs'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Clean hairline-divided rider list + inline totals */}
        <div className="lg:col-span-5 space-y-5">
          <div className="text-xs font-semibold text-stone-700">
            Riders along Rohan’s morning drive
          </div>

          <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200 overflow-hidden">
            {DEMO_PASSENGERS.map((p) => {
              const active = enabledIds.includes(p.id);
              const ridingNow = active && activeLeg >= p.fromIdx && activeLeg < p.toIdx;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePassenger(p.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                    ridingNow
                      ? 'bg-[#ECFDF5]'
                      : active
                        ? 'bg-white hover:bg-stone-50'
                        : 'bg-stone-50/60 text-stone-400 hover:bg-stone-50'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-stone-900 flex items-center gap-2">
                      <span className={active ? 'text-stone-900' : 'text-stone-400'}>{p.name}</span>
                      <span className="font-mono text-xs font-medium text-[#0F766E]">
                        Seat {p.seatNumber}
                      </span>
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">
                      {STOPS[p.fromIdx]} → {STOPS[p.toIdx]} · {p.role}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-bold text-stone-900 tabular-nums">
                      ₹{p.contributionInr}
                    </div>
                    <div className={`text-xs ${ridingNow ? 'text-[#0F766E] font-semibold' : 'text-stone-500'}`}>
                      {active ? (ridingNow ? 'In car now' : 'Booked') : 'Click to add'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 pt-2 border-t border-stone-200 divide-x divide-stone-200">
            <div className="pr-3">
              <div className="text-xs text-stone-500">Passengers served</div>
              <div className="font-mono text-xl font-bold text-stone-900 tabular-nums mt-0.5">
                {activePassengers.length}
              </div>
            </div>
            <div className="px-3">
              <div className="text-xs text-stone-500">Peak seats used</div>
              <div className="font-mono text-xl font-bold text-[#0F766E] tabular-nums mt-0.5">
                {totalSeatsUsedPeak} / 3
              </div>
            </div>
            <div className="pl-3">
              <div className="text-xs text-stone-500">Total shared</div>
              <div className="font-mono text-xl font-bold text-stone-900 tabular-nums mt-0.5">
                ₹{totalCollected}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Single clean card for leg timeline + 4-seat cabin */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 p-6 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-800">
                Active leg: {STOPS[activeLeg]} → {STOPS[activeLeg + 1]}
              </span>
              <span className="font-mono text-stone-500 tabular-nums">
                Leg {activeLeg + 1} of 3
              </span>
            </div>

            <div className="relative pt-7 pb-1">
              <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden">
                <div
                  className="h-full bg-[#0F766E] transition-all duration-500 ease-out"
                  style={{ width: `${((activeLeg + 1) / 3) * 100}%` }}
                />
              </div>

              <div
                className="absolute top-0 -translate-x-1/2 transition-all duration-500 ease-out flex flex-col items-center"
                style={{ left: `${carPercent}%` }}
              >
                <span className="px-2 py-0.5 rounded bg-stone-900 text-white text-[11px] font-medium inline-flex items-center gap-1">
                  <Car className="w-3 h-3 text-[#34D399]" /> In transit
                </span>
              </div>

              <div className="flex justify-between mt-3">
                {STOPS.map((stop, idx) => (
                  <button
                    key={stop}
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setActiveLeg(Math.min(2, idx));
                    }}
                    className={`text-left cursor-pointer transition-colors text-xs ${
                      idx === activeLeg || idx === activeLeg + 1
                        ? 'text-stone-900 font-semibold'
                        : 'text-stone-400 hover:text-stone-600'
                    }`}
                  >
                    {stop}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[0, 1, 2].map((leg) => (
                <button
                  key={leg}
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setActiveLeg(leg);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer text-left truncate ${
                    activeLeg === leg
                      ? 'bg-[#0F766E] text-white border-[#0F766E]'
                      : 'bg-[#FAFAF9] text-stone-700 border-stone-200 hover:border-stone-300'
                  }`}
                >
                  Leg {leg + 1}: {STOPS[leg]} → {STOPS[leg + 1]}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-5 border-t border-stone-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-stone-800">
                Cabin occupancy on Leg {activeLeg + 1}
              </span>
              <span className="text-[#0F766E] font-medium">
                {activeLeg === 0 && enabledIds.includes('ananya')
                  ? 'Seat 1 occupied by Ananya (exits at Miyapur)'
                  : activeLeg === 1
                    ? 'Seat 1 is vacant between Miyapur & Kondapur'
                    : enabledIds.includes('karthik')
                      ? 'Seat 1 reused by Karthik from Kondapur'
                      : 'Click Karthik to preview Seat 1 reuse'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-stone-200 bg-[#FAFAF9] p-3 space-y-1">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>Driver</span>
                  <UserCheck className="w-3.5 h-3.5 text-stone-700" />
                </div>
                <div className="font-display text-sm font-bold text-stone-900">Rohan Verma</div>
                <div className="text-xs text-stone-500">Full route</div>
              </div>

              {([1, 2, 3] as const).map((seatNum) => {
                const occ = getSeatOccupantOnLeg(seatNum, activeLeg);
                return (
                  <div
                    key={seatNum}
                    className={`rounded-lg border p-3 space-y-1 transition-colors ${
                      occ
                        ? 'bg-[#ECFDF5] border-[#0F766E]/40 text-stone-900'
                        : 'bg-white border-dashed border-stone-300 text-stone-500'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-stone-700">Seat {seatNum}</span>
                      {occ && <Check className="w-3.5 h-3.5 text-[#0F766E]" />}
                    </div>
                    <div className="font-display text-sm font-bold text-stone-900 truncate">
                      {occ ? occ.name.split(' ')[0] : 'Available'}
                    </div>
                    <div className="text-xs text-stone-500 truncate">
                      {occ ? `${STOPS[occ.fromIdx]} → ${STOPS[occ.toIdx]}` : 'Open to book'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
