import { CostBreakdown, CostSharingPolicy, Ride } from './types';

/**
 * Transparent Cost-Sharing Calculator.
 * Model:
 *   Passenger contribution = (Eligible trip expenses × Passenger distance)
 *                            ÷ (Total journey distance × Total occupants)
 *
 * Clearly marks all figures as estimates for non-profit expense sharing.
 */
export function calculateCostSharing(params: {
  ride: Pick<Ride, 'totalDistanceKm' | 'expenses'>;
  passengerDistanceKm: number;
  seatsRequested: number;
  currentConfirmedPassengersOnSegment?: number;
  policy: CostSharingPolicy;
}): CostBreakdown {
  const { ride, passengerDistanceKm, seatsRequested, currentConfirmedPassengersOnSegment = 0, policy } = params;

  const totalJourneyDistanceKm = Math.max(1, ride.totalDistanceKm || 1);
  const clampedPassengerDist = Math.max(0.5, Math.min(totalJourneyDistanceKm, passengerDistanceKm));

  const fuelExpense = Math.max(0, ride.expenses.fuelExpense || 0);
  const tollExpense = policy.allowTollSplitting ? Math.max(0, ride.expenses.tollExpense || 0) : 0;
  const otherExpense = Math.max(0, ride.expenses.otherExpense || 0);
  const totalEligibleExpense = Math.round((fuelExpense + tollExpense + otherExpense) * 100) / 100;

  // Total occupants sharing the leg = driver (if policy includes driver) + existing confirmed + requesting seats
  const driverCount = policy.includeDriverInSplit ? 1 : 0;
  const totalOccupants = Math.max(1, driverCount + currentConfirmedPassengersOnSegment + Math.max(1, seatsRequested));

  const rawPerSeat =
    (totalEligibleExpense * clampedPassengerDist) / (totalJourneyDistanceKm * totalOccupants);
  const capPerSeat = clampedPassengerDist * policy.maxContributionPerKmInr;
  const perSeatCapped = Math.min(rawPerSeat, capPerSeat);

  const estimatedPassengerContribution = Math.round(perSeatCapped * Math.max(1, seatsRequested));

  const proportionalToll =
    Math.round(((tollExpense * clampedPassengerDist) / (totalJourneyDistanceKm * totalOccupants)) * seatsRequested);

  const estimatedDriverShare = Math.max(
    0,
    Math.round(totalEligibleExpense - estimatedPassengerContribution)
  );

  const explanation =
    `Estimate = (₹${totalEligibleExpense} eligible expenses × ${clampedPassengerDist.toFixed(1)} km passenger trip) ` +
    `÷ (${totalJourneyDistanceKm.toFixed(1)} km total route × ${totalOccupants} occupants)` +
    (seatsRequested > 1 ? ` × ${seatsRequested} seats` : '') +
    (rawPerSeat > capPerSeat
      ? ` — capped at policy limit ₹${policy.maxContributionPerKmInr}/km.`
      : '.');

  return {
    totalEligibleExpense,
    fuelExpense,
    tollAllocation: proportionalToll,
    otherExpense,
    totalJourneyDistanceKm: Math.round(totalJourneyDistanceKm * 10) / 10,
    passengerDistanceKm: Math.round(clampedPassengerDist * 10) / 10,
    totalOccupants,
    estimatedPassengerContribution,
    estimatedDriverShare,
    explanation,
    isEstimate: true,
  };
}
