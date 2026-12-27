import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRouteDistanceKm, haversineDistanceKm, resolvePlaceCoordinates } from './geo';
import { canAllocateSeats, getAvailableSeatsForSegment, getSegmentOccupancy } from './seatAllocation';
import { calculateCostSharing } from './costSharing';
import { matchRidesForQuery } from './matching';
import { validateRideInput } from './validation';
import { Booking, CostSharingPolicy, Ride, RouteStop, UserPublic, Vehicle } from './types';

const sampleStops: RouteStop[] = [
  { name: 'Kukatpally', coords: { lat: 17.4849, lng: 78.4138 }, orderIndex: 0 },
  { name: 'Miyapur', coords: { lat: 17.4968, lng: 78.3614 }, orderIndex: 1 },
  { name: 'Ameerpet', coords: { lat: 17.4375, lng: 78.4483 }, orderIndex: 2 },
  { name: 'Madhapur', coords: { lat: 17.4483, lng: 78.3915 }, orderIndex: 3 },
  { name: 'Gachibowli', coords: { lat: 17.4401, lng: 78.3489 }, orderIndex: 4 },
];

const linearCorridorStops: RouteStop[] = [
  { name: 'Miyapur', coords: { lat: 17.4968, lng: 78.3614 }, orderIndex: 0 },
  { name: 'Kondapur', coords: { lat: 17.4622, lng: 78.3568 }, orderIndex: 1 },
  { name: 'HITEC City', coords: { lat: 17.4435, lng: 78.3772 }, orderIndex: 2 },
  { name: 'Gachibowli', coords: { lat: 17.4401, lng: 78.3489 }, orderIndex: 3 },
];

const basePolicy: CostSharingPolicy = {
  includeDriverInSplit: true,
  allowTollSplitting: true,
  maxContributionPerKmInr: 12,
  platformPolicyNote: 'Standard cost sharing',
  updatedAt: '2026-12-27T00:00:00Z',
};

const baseRide: Ride = {
  id: 'ride-1',
  driverId: 'driver-1',
  vehicleId: 'veh-1',
  startingLocation: 'Miyapur',
  destination: 'Gachibowli',
  stops: linearCorridorStops,
  totalDistanceKm: calculateRouteDistanceKm(linearCorridorStops),
  travelDate: '2027-01-15',
  departureTime: '08:30',
  expectedArrivalTime: '09:15',
  totalPassengerCapacity: 4,
  availablePassengerSeats: 2,
  luggageCapacity: 'medium',
  maxDetourKm: 4,
  expenses: {
    fuelExpense: 240,
    tollExpense: 40,
    otherExpense: 20,
    totalEstimatedExpense: 300,
    expectedPerSeatContribution: 75,
  },
  preferences: {
    intermediatePickupsAllowed: true,
    intermediateDropoffsAllowed: true,
    preferredPickupNotes: 'Metro pillars',
    allowedDropoffNotes: 'Main junction',
    luggageRestrictions: 'Medium backpack',
    travelInstructions: 'On time departure',
    specialPreferences: 'No smoking',
  },
  status: 'active',
  createdAt: '2026-12-27T00:00:00Z',
  updatedAt: '2026-12-27T00:00:00Z',
};

test('Geographic Haversine distance computes positive realistic distances', () => {
  const kukatpally = resolvePlaceCoordinates('Kukatpally');
  const gachibowli = resolvePlaceCoordinates('Gachibowli');
  assert.ok(kukatpally && gachibowli);
  const km = haversineDistanceKm(kukatpally.coords, gachibowli.coords);
  assert.ok(km > 6 && km < 15, `Expected realistic distance, got ${km}`);
});

test('Dynamic seat allocation allows non-overlapping passengers to reuse the same physical seat', () => {
  // Ride has only 1 available seat total!
  const oneSeatRide = { ...baseRide, availablePassengerSeats: 1 };
  const bookings: Booking[] = [
    {
      id: 'b1',
      rideId: 'ride-1',
      passengerId: 'p1',
      pickupLocation: 'Miyapur',
      dropoffLocation: 'Kondapur',
      pickupCoords: linearCorridorStops[0].coords,
      dropoffCoords: linearCorridorStops[1].coords,
      pickupRouteIndex: 0,
      dropoffRouteIndex: 1,
      passengerDistanceKm: 4,
      seatsRequested: 1,
      luggageSize: 'small',
      estimatedContribution: 50,
      status: 'accepted',
      notes: '',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'b2',
      rideId: 'ride-1',
      passengerId: 'p2',
      pickupLocation: 'HITEC City',
      dropoffLocation: 'Gachibowli',
      pickupCoords: linearCorridorStops[2].coords,
      dropoffCoords: linearCorridorStops[3].coords,
      pickupRouteIndex: 2,
      dropoffRouteIndex: 3,
      passengerDistanceKm: 3,
      seatsRequested: 1,
      luggageSize: 'small',
      estimatedContribution: 40,
      status: 'accepted',
      notes: '',
      createdAt: '',
      updatedAt: '',
    },
  ];

  // Middle segment Kondapur -> HITEC City (index 1 -> 2) is completely free!
  const middleCheck = canAllocateSeats(oneSeatRide, bookings, 1, 2, 1);
  assert.equal(middleCheck.allowed, true);
  assert.equal(middleCheck.remainingSeats, 1);

  // Overlapping segment Miyapur -> HITEC City (0 -> 2) is blocked on leg 0->1
  const overlapCheck = canAllocateSeats(oneSeatRide, bookings, 0, 2, 1);
  assert.equal(overlapCheck.allowed, false);
  assert.equal(overlapCheck.remainingSeats, 0);
});

test('Dynamic seat allocation releases seats when a booking is cancelled', () => {
  const oneSeatRide = { ...baseRide, availablePassengerSeats: 1 };
  const cancelledBooking: Booking = {
    id: 'b-cancel',
    rideId: 'ride-1',
    passengerId: 'p1',
    pickupLocation: 'Miyapur',
    dropoffLocation: 'Gachibowli',
    pickupCoords: linearCorridorStops[0].coords,
    dropoffCoords: linearCorridorStops[3].coords,
    pickupRouteIndex: 0,
    dropoffRouteIndex: 3,
    passengerDistanceKm: 8,
    seatsRequested: 1,
    luggageSize: 'none',
    estimatedContribution: 100,
    status: 'cancelled',
    notes: '',
    createdAt: '',
    updatedAt: '',
  };

  assert.equal(getAvailableSeatsForSegment(oneSeatRide, [cancelledBooking], 0, 3), 1);
  const occ = getSegmentOccupancy(oneSeatRide, [cancelledBooking], 'ride-1');
  assert.equal(occ[0].occupiedSeats, 0);
});

test('Cost-sharing calculator applies transparent formula and marks result as estimate', () => {
  const breakdown = calculateCostSharing({
    ride: {
      totalDistanceKm: 20,
      expenses: {
        fuelExpense: 160,
        tollExpense: 40,
        otherExpense: 0,
        totalEstimatedExpense: 200,
        expectedPerSeatContribution: 50,
      },
    },
    passengerDistanceKm: 10,
    seatsRequested: 1,
    currentConfirmedPassengersOnSegment: 0,
    policy: basePolicy, // driver included -> 2 occupants total
  });

  // (200 * 10) / (20 * 2) = 50
  assert.equal(breakdown.estimatedPassengerContribution, 50);
  assert.equal(breakdown.estimatedDriverShare, 150);
  assert.equal(breakdown.isEstimate, true);
});

test('Smart route matching supports partial route matches and rejects reverse direction', () => {
  const driver: UserPublic = {
    id: 'driver-1',
    fullName: 'Rohan Verma',
    email: 'rohan@example.com',
    phone: '9876543210',
    role: 'provider',
    photoUrl: '',
    verificationStatus: 'verified',
    emailVerified: true,
    phoneVerified: true,
    averageRating: 4.8,
    reviewCount: 12,
    completedTrips: 20,
    cancelledTrips: 0,
    emergencyContactName: 'Priya',
    emergencyContactPhone: '9876543211',
    bio: 'Daily commuter',
    suspended: false,
    blockedUserIds: [],
    createdAt: '2026-01-01T00:00:00Z',
  };

  const vehicle: Vehicle = {
    id: 'veh-1',
    ownerId: 'driver-1',
    makeModel: 'Honda City',
    registrationNumber: 'TS09EF1234',
    color: 'Silver',
    vehicleType: 'Sedan',
    totalCapacity: 4,
    registrationDocName: 'rc.pdf',
    insuranceDocName: 'ins.pdf',
    drivingLicenseNumber: 'TS0920180012345',
    verificationStatus: 'verified',
    createdAt: '2026-01-01T00:00:00Z',
  };

  // Partial journey along the corridor: Kondapur -> HITEC City
  const forwardMatch = matchRidesForQuery({
    query: {
      pickupLocation: 'Kondapur',
      destination: 'HITEC City',
      travelDate: '2027-01-15',
      preferredTime: '08:45',
      flexibleMinutes: 60,
      passengers: 1,
      luggage: 'small',
    },
    rides: [baseRide],
    bookings: [],
    usersById: { 'driver-1': driver },
    vehiclesById: { 'veh-1': vehicle },
    policy: basePolicy,
  });

  assert.equal(forwardMatch.results.length, 1);
  assert.ok(forwardMatch.results[0].matchScore >= 50);

  // Reverse direction: Gachibowli -> Miyapur must NOT match
  const reverseMatch = matchRidesForQuery({
    query: {
      pickupLocation: 'Gachibowli',
      destination: 'Miyapur',
      travelDate: '2027-01-15',
      preferredTime: '08:30',
      flexibleMinutes: 60,
      passengers: 1,
      luggage: 'small',
    },
    rides: [baseRide],
    bookings: [],
    usersById: { 'driver-1': driver },
    vehiclesById: { 'veh-1': vehicle },
    policy: basePolicy,
  });

  assert.equal(reverseMatch.results.length, 0);
});

test('Ride validation rejects past dates, identical locations, and over-capacity seats', () => {
  const pastRes = validateRideInput({
    startingLocation: 'Kukatpally',
    destination: 'Gachibowli',
    stops: sampleStops,
    travelDate: '2025-01-01',
    departureTime: '09:00',
    expectedArrivalTime: '10:00',
    totalPassengerCapacity: 4,
    availablePassengerSeats: 2,
    luggageCapacity: 'medium',
    maxDetourKm: 3,
    fuelExpense: 150,
    tollExpense: 0,
    otherExpense: 0,
    expectedPerSeatContribution: 50,
    now: new Date('2026-12-27T12:00:00Z'),
  });
  assert.equal(pastRes.valid, false);

  const sameLocRes = validateRideInput({
    startingLocation: 'Kukatpally',
    destination: 'Kukatpally',
    stops: sampleStops,
    travelDate: '2027-02-01',
    departureTime: '09:00',
    expectedArrivalTime: '10:00',
    totalPassengerCapacity: 4,
    availablePassengerSeats: 2,
    luggageCapacity: 'medium',
    maxDetourKm: 3,
    fuelExpense: 150,
    tollExpense: 0,
    otherExpense: 0,
    expectedPerSeatContribution: 50,
    now: new Date('2026-12-27T12:00:00Z'),
  });
  assert.equal(sameLocRes.valid, false);

  const overSeatRes = validateRideInput({
    startingLocation: 'Kukatpally',
    destination: 'Gachibowli',
    stops: sampleStops,
    travelDate: '2027-02-01',
    departureTime: '09:00',
    expectedArrivalTime: '10:00',
    totalPassengerCapacity: 3,
    availablePassengerSeats: 5,
    luggageCapacity: 'medium',
    maxDetourKm: 3,
    fuelExpense: 150,
    tollExpense: 0,
    otherExpense: 0,
    expectedPerSeatContribution: 50,
    now: new Date('2026-12-27T12:00:00Z'),
  });
  assert.equal(overSeatRes.valid, false);
});
