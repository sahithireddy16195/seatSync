import { Booking, Ride, SegmentOccupancy } from './types';

/**
 * Computes seat occupancy on every route segment [i -> i+1] based on accepted bookings.
 * Pending, rejected, and cancelled bookings do not lock seat capacity.
 */
export function getSegmentOccupancy(
  ride: Pick<Ride, 'stops' | 'availablePassengerSeats'>,
  bookings: Pick<Booking, 'id' | 'rideId' | 'pickupRouteIndex' | 'dropoffRouteIndex' | 'seatsRequested' | 'status'>[],
  rideId?: string,
  excludeBookingId?: string
): SegmentOccupancy[] {
  const stopCount = ride.stops.length;
  if (stopCount < 2) return [];

  const segmentCounts = new Array<number>(stopCount - 1).fill(0);

  for (const booking of bookings) {
    if (rideId && booking.rideId !== rideId) continue;
    if (excludeBookingId && booking.id === excludeBookingId) continue;
    if (booking.status !== 'accepted') continue;

    const start = Math.max(0, Math.min(stopCount - 1, booking.pickupRouteIndex));
    const end = Math.max(0, Math.min(stopCount - 1, booking.dropoffRouteIndex));
    if (start >= end) continue;

    for (let seg = start; seg < end; seg++) {
      segmentCounts[seg] += booking.seatsRequested;
    }
  }

  return segmentCounts.map((occupied, idx) => ({
    fromStop: ride.stops[idx].name,
    toStop: ride.stops[idx + 1].name,
    segmentIndex: idx,
    occupiedSeats: occupied,
    totalAvailableSeats: ride.availablePassengerSeats,
    remainingSeats: Math.max(0, ride.availablePassengerSeats - occupied),
  }));
}

/**
 * Returns the minimum remaining seats across all segments in [pickupRouteIndex, dropoffRouteIndex - 1].
 */
export function getAvailableSeatsForSegment(
  ride: Pick<Ride, 'id' | 'stops' | 'availablePassengerSeats' | 'status'>,
  bookings: Pick<Booking, 'id' | 'rideId' | 'pickupRouteIndex' | 'dropoffRouteIndex' | 'seatsRequested' | 'status'>[],
  pickupRouteIndex: number,
  dropoffRouteIndex: number,
  excludeBookingId?: string
): number {
  if (ride.status !== 'active') return 0;
  if (pickupRouteIndex < 0 || dropoffRouteIndex >= ride.stops.length || pickupRouteIndex >= dropoffRouteIndex) {
    return 0;
  }

  const occupancies = getSegmentOccupancy(ride, bookings, ride.id, excludeBookingId);
  let minRemaining = ride.availablePassengerSeats;

  for (let seg = pickupRouteIndex; seg < dropoffRouteIndex; seg++) {
    const segOcc = occupancies[seg];
    if (!segOcc) return 0;
    if (segOcc.remainingSeats < minRemaining) {
      minRemaining = segOcc.remainingSeats;
    }
  }

  return Math.max(0, minRemaining);
}

/**
 * Validates whether a booking for `seatsRequested` along [pickupRouteIndex -> dropoffRouteIndex]
 * can be safely allocated without exceeding vehicle capacity on any overlapping leg.
 */
export function canAllocateSeats(
  ride: Pick<Ride, 'id' | 'stops' | 'availablePassengerSeats' | 'status'>,
  bookings: Pick<Booking, 'id' | 'rideId' | 'pickupRouteIndex' | 'dropoffRouteIndex' | 'seatsRequested' | 'status'>[],
  pickupRouteIndex: number,
  dropoffRouteIndex: number,
  seatsRequested: number,
  excludeBookingId?: string
): { allowed: boolean; remainingSeats: number; reason?: string } {
  if (ride.status !== 'active') {
    return { allowed: false, remainingSeats: 0, reason: `Ride is currently ${ride.status}.` };
  }
  if (!Number.isInteger(seatsRequested) || seatsRequested < 1) {
    return { allowed: false, remainingSeats: 0, reason: 'Seats requested must be at least 1.' };
  }
  if (
    !Number.isInteger(pickupRouteIndex) ||
    !Number.isInteger(dropoffRouteIndex) ||
    pickupRouteIndex < 0 ||
    dropoffRouteIndex >= ride.stops.length ||
    pickupRouteIndex >= dropoffRouteIndex
  ) {
    return {
      allowed: false,
      remainingSeats: 0,
      reason: 'Pickup stop must precede drop-off stop along the route.',
    };
  }

  const remainingSeats = getAvailableSeatsForSegment(
    ride,
    bookings,
    pickupRouteIndex,
    dropoffRouteIndex,
    excludeBookingId
  );

  if (remainingSeats < seatsRequested) {
    return {
      allowed: false,
      remainingSeats,
      reason:
        remainingSeats === 0
          ? 'No seats remain on one or more overlapping segments of this journey.'
          : `Only ${remainingSeats} seat(s) available on the overlapping route segment.`,
    };
  }

  return { allowed: true, remainingSeats };
}
