import React from 'react';
import { Armchair } from 'lucide-react';
import { RouteStop, SegmentOccupancy } from '../lib/types';

interface VisualSeatStripProps {
  stops: RouteStop[];
  segmentOccupancies: SegmentOccupancy[];
  matchedPickupIndex?: number;
  matchedDropoffIndex?: number;
  totalSeatsOffered: number;
  availableSeatsOnMatchedSegment?: number;
}

export function VisualSeatStrip({
  stops,
  segmentOccupancies,
  matchedPickupIndex,
  matchedDropoffIndex,
  totalSeatsOffered,
  availableSeatsOnMatchedSegment,
}: VisualSeatStripProps) {
  const occupiedCount =
    availableSeatsOnMatchedSegment !== undefined
      ? Math.max(0, totalSeatsOffered - availableSeatsOnMatchedSegment)
      : Math.max(...segmentOccupancies.map((s) => s.occupiedSeats), 0);

  return (
    <div className="pt-3 border-t border-stone-200 space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs text-stone-600">
        <span className="font-medium text-stone-700">Leg-by-leg seat availability</span>
        <div className="flex items-center gap-1" aria-label="Visual seat capacity">
          {Array.from({ length: totalSeatsOffered }).map((_, idx) => {
            const isOccupied = idx < occupiedCount;
            return (
              <span
                key={idx}
                title={isOccupied ? 'Occupied on selected leg' : 'Available seat'}
                className={`inline-flex items-center justify-center w-6 h-6 rounded border text-[10px] ${
                  isOccupied
                    ? 'bg-stone-100 border-stone-200 text-stone-400'
                    : 'bg-[#ECFDF5] border-[#0F766E]/35 text-[#0F766E]'
                }`}
              >
                <Armchair className="w-3.5 h-3.5" />
              </span>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
        {segmentOccupancies.map((seg) => {
          const inLeg =
            matchedPickupIndex !== undefined &&
            matchedDropoffIndex !== undefined &&
            seg.segmentIndex >= matchedPickupIndex &&
            seg.segmentIndex < matchedDropoffIndex;
          const fillPct =
            seg.totalAvailableSeats > 0
              ? Math.round((seg.remainingSeats / seg.totalAvailableSeats) * 100)
              : 0;
          const stopStart = stops[seg.segmentIndex]?.name || seg.fromStop;
          const stopEnd = stops[seg.segmentIndex + 1]?.name || seg.toStop;

          return (
            <div key={seg.segmentIndex} className="text-xs space-y-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className={`truncate ${inLeg ? 'font-semibold text-[#0F766E]' : 'text-stone-600'}`}>
                  {stopStart} → {stopEnd}
                </span>
                <span className="font-mono tabular-nums text-[11px] text-stone-500 shrink-0">
                  {seg.remainingSeats}/{seg.totalAvailableSeats}
                </span>
              </div>
              <div className="h-1 rounded-full bg-stone-200 overflow-hidden">
                <div
                  className={`h-full rounded-full ${inLeg ? 'bg-[#0F766E]' : 'bg-stone-400'}`}
                  style={{ width: `${fillPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
