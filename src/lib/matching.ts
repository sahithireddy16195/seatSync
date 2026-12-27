import { calculateCostSharing } from './costSharing';
import {
  distanceBetweenStopIndicesKm,
  haversineDistanceKm,
  projectPointOntoRoute,
  resolvePlaceCoordinates,
} from './geo';
import { getAvailableSeatsForSegment, getSegmentOccupancy } from './seatAllocation';
import {
  Booking,
  CostSharingPolicy,
  LuggageSize,
  Ride,
  RideMatchResult,
  RideSearchQuery,
  UserPublic,
  Vehicle,
} from './types';

const LUGGAGE_RANK: Record<LuggageSize, number> = {
  none: 0,
  small: 1,
  medium: 2,
  large: 3,
};

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

/**
 * Smart Route-Matching Prototype Engine.
 * Evaluates geographic proximity to the route polyline, directional travel order,
 * acceptable detour threshold, departure time compatibility, luggage fit,
 * and dynamic segment seat availability.
 */
export function matchRidesForQuery(params: {
  query: RideSearchQuery;
  rides: Ride[];
  bookings: Booking[];
  usersById: Record<string, UserPublic>;
  vehiclesById: Record<string, Vehicle>;
  policy: CostSharingPolicy;
}): {
  results: RideMatchResult[];
  resolvedPickup: { name: string; lat: number; lng: number } | null;
  resolvedDropoff: { name: string; lat: number; lng: number } | null;
  validationError?: string;
} {
  const { query, rides, bookings, usersById, vehiclesById, policy } = params;

  const pickupPlace = resolvePlaceCoordinates(query.pickupLocation, query.pickupCoords);
  const dropoffPlace = resolvePlaceCoordinates(query.destination, query.destinationCoords);

  if (!pickupPlace || !dropoffPlace) {
    return {
      results: [],
      resolvedPickup: pickupPlace ? { name: pickupPlace.name, ...pickupPlace.coords } : null,
      resolvedDropoff: dropoffPlace ? { name: dropoffPlace.name, ...dropoffPlace.coords } : null,
      validationError:
        'Could not resolve geographic coordinates for pickup or destination. Choose a location from the list or enter "lat, lng".',
    };
  }

  if (haversineDistanceKm(pickupPlace.coords, dropoffPlace.coords) < 0.3) {
    return {
      results: [],
      resolvedPickup: { name: pickupPlace.name, ...pickupPlace.coords },
      resolvedDropoff: { name: dropoffPlace.name, ...dropoffPlace.coords },
      validationError: 'Pickup and destination must be distinct locations.',
    };
  }

  const flexibleMinutes = query.flexibleMinutes ?? 120;
  const preferredMinutes = query.preferredTime ? parseTimeToMinutes(query.preferredTime) : null;
  const results: RideMatchResult[] = [];

  for (const ride of rides) {
    if (ride.status !== 'active') continue;
    if (query.travelDate && ride.travelDate !== query.travelDate) continue;

    // Luggage constraint
    if (LUGGAGE_RANK[query.luggage] > LUGGAGE_RANK[ride.luggageCapacity]) {
      continue;
    }

    // Time compatibility
    let timeDiff = 0;
    if (preferredMinutes !== null) {
      timeDiff = Math.abs(parseTimeToMinutes(ride.departureTime) - preferredMinutes);
      if (timeDiff > flexibleMinutes) continue;
    }

    if (ride.stops.length < 2) continue;

    const pickupProj = projectPointOntoRoute(pickupPlace.coords, ride.stops);
    const dropoffProj = projectPointOntoRoute(dropoffPlace.coords, ride.stops);

    // Directionality rule: pickup must precede dropoff along the driver's route
    if (pickupProj.fractionalPosition >= dropoffProj.fractionalPosition - 0.05) {
      continue;
    }

    // Determine discrete stop indices for segment seat allocation
    let pickupStopIdx = pickupProj.nearestStopIndex;
    let dropoffStopIdx = dropoffProj.nearestStopIndex;
    if (pickupStopIdx >= dropoffStopIdx) {
      pickupStopIdx = Math.floor(pickupProj.fractionalPosition);
      dropoffStopIdx = Math.min(ride.stops.length - 1, Math.ceil(dropoffProj.fractionalPosition));
    }
    if (pickupStopIdx >= dropoffStopIdx) continue;

    // Intermediate pickup / drop-off preferences
    if (pickupStopIdx > 0 && !ride.preferences.intermediatePickupsAllowed) continue;
    if (dropoffStopIdx < ride.stops.length - 1 && !ride.preferences.intermediateDropoffsAllowed) continue;

    // Detour constraint: combined off-corridor deviation must fit within driver's max detour
    const estimatedDetourKm = Math.round((pickupProj.distanceKm + dropoffProj.distanceKm) * 100) / 100;
    const effectiveMaxDetour = Math.max(ride.maxDetourKm, 0);
    if (estimatedDetourKm > effectiveMaxDetour) {
      continue;
    }

    // Dynamic segment seat availability
    const availableSeatsOnSegment = getAvailableSeatsForSegment(
      ride,
      bookings,
      pickupStopIdx,
      dropoffStopIdx
    );
    if (availableSeatsOnSegment < query.passengers) {
      continue;
    }

    const segmentOccupancies = getSegmentOccupancy(ride, bookings, ride.id);
    const maxOccupiedOnSegment = segmentOccupancies
      .slice(pickupStopIdx, dropoffStopIdx)
      .reduce((max, s) => Math.max(max, s.occupiedSeats), 0);

    const passengerDistanceKm = Math.max(
      1,
      distanceBetweenStopIndicesKm(ride.stops, pickupStopIdx, dropoffStopIdx)
    );

    const costBreakdown = calculateCostSharing({
      ride,
      passengerDistanceKm,
      seatsRequested: query.passengers,
      currentConfirmedPassengersOnSegment: maxOccupiedOnSegment,
      policy,
    });

    // Real weighted match score from actual criteria:
    // 55 pts route proximity, 25 pts detour margin, 20 pts schedule alignment
    const proximityPenalty = Math.min(55, (pickupProj.distanceKm + dropoffProj.distanceKm) * 7);
    const detourRatio = effectiveMaxDetour > 0 ? estimatedDetourKm / effectiveMaxDetour : 0;
    const detourScore = Math.max(0, 25 * (1 - detourRatio));
    const timeScore =
      preferredMinutes !== null && flexibleMinutes > 0
        ? Math.max(0, 20 * (1 - timeDiff / flexibleMinutes))
        : 20;
    const matchScore = Math.max(1, Math.min(100, Math.round(55 - proximityPenalty + detourScore + timeScore)));

    const compatibilityLabel: RideMatchResult['compatibilityLabel'] =
      estimatedDetourKm <= 1.2 && pickupStopIdx === 0 && dropoffStopIdx === ride.stops.length - 1
        ? 'Direct Corridor Match'
        : estimatedDetourKm <= 2.5
          ? 'Partial Route Match'
          : 'Nearby Detour Match';

    const driver = usersById[ride.driverId];
    const vehicle = vehiclesById[ride.vehicleId];
    if (!driver || driver.suspended || !vehicle) continue;

    // Approximate detour time at 25 km/h urban speed
    const estimatedAdditionalMinutes = Math.round((estimatedDetourKm / 25) * 60);

    results.push({
      ride,
      driver: {
        id: driver.id,
        fullName: driver.fullName,
        verificationStatus: driver.verificationStatus,
        averageRating: driver.averageRating,
        reviewCount: driver.reviewCount,
        completedTrips: driver.completedTrips,
      },
      vehicle: {
        id: vehicle.id,
        makeModel: vehicle.makeModel,
        color: vehicle.color,
        vehicleType: vehicle.vehicleType,
        registrationNumber: vehicle.registrationNumber,
        verificationStatus: vehicle.verificationStatus,
      },
      matchedPickupStop: ride.stops[pickupStopIdx],
      matchedDropoffStop: ride.stops[dropoffStopIdx],
      pickupProximityKm: pickupProj.distanceKm,
      dropoffProximityKm: dropoffProj.distanceKm,
      estimatedDetourKm,
      estimatedAdditionalMinutes,
      passengerDistanceKm,
      availableSeatsOnSegment,
      segmentOccupancies,
      costBreakdown,
      matchScore,
      compatibilityLabel,
      timeDifferenceMinutes: timeDiff,
    });
  }

  results.sort((a, b) => b.matchScore - a.matchScore || a.costBreakdown.estimatedPassengerContribution - b.costBreakdown.estimatedPassengerContribution);

  return {
    results,
    resolvedPickup: { name: pickupPlace.name, ...pickupPlace.coords },
    resolvedDropoff: { name: dropoffPlace.name, ...dropoffPlace.coords },
  };
}
