import React from 'react';
import { CostBreakdown } from '../lib/types';

interface CostCalculatorCardProps {
  breakdown: CostBreakdown;
  seatsRequested?: number;
}

export function CostCalculatorCard({ breakdown, seatsRequested = 1 }: CostCalculatorCardProps) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
      <div className="px-5 py-4 border-b border-stone-200 flex items-baseline justify-between gap-4">
        <div>
          <h4 className="font-display text-sm font-bold text-stone-900">
            Estimated cost share
          </h4>
          <p className="text-xs text-stone-500 mt-0.5">
            Proportional split of eligible fuel and toll costs
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="font-mono text-2xl font-bold text-[#0F766E] tabular-nums">
            ₹{breakdown.estimatedPassengerContribution}
          </div>
          <div className="text-xs text-stone-500">
            for {seatsRequested} {seatsRequested === 1 ? 'seat' : 'seats'}
          </div>
        </div>
      </div>

      <dl className="px-5 divide-y divide-stone-100 text-xs">
        <div className="py-2.5 flex items-center justify-between gap-4">
          <dt className="text-stone-600">Total journey expense</dt>
          <dd className="font-mono font-semibold text-stone-900 tabular-nums">
            ₹{breakdown.totalEligibleExpense}
          </dd>
        </div>
        <div className="py-2.5 flex items-center justify-between gap-4">
          <dt className="text-stone-600">Your distance / total route</dt>
          <dd className="font-mono font-semibold text-stone-900 tabular-nums">
            {breakdown.passengerDistanceKm} / {breakdown.totalJourneyDistanceKm} km
          </dd>
        </div>
        <div className="py-2.5 flex items-center justify-between gap-4">
          <dt className="text-stone-600">Toll allocation</dt>
          <dd className="font-mono font-semibold text-stone-900 tabular-nums">
            ₹{breakdown.tollAllocation}
          </dd>
        </div>
        <div className="py-2.5 flex items-center justify-between gap-4">
          <dt className="text-stone-600">Driver’s share ({breakdown.totalOccupants} occupants)</dt>
          <dd className="font-mono font-semibold text-[#0F766E] tabular-nums">
            ₹{breakdown.estimatedDriverShare}
          </dd>
        </div>
      </dl>

      <div className="px-5 py-3 bg-[#FAFAF9] border-t border-stone-200 text-xs text-stone-600 leading-relaxed">
        <span className="font-semibold text-stone-800">How it’s calculated: </span>
        {breakdown.explanation} Settled directly between riders and drivers.
      </div>
    </div>
  );
}
