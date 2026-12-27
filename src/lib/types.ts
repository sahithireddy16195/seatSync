export type UserRole = 'provider' | 'seeker' | 'admin';

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export type RideStatus = 'active' | 'completed' | 'cancelled';

export type BookingStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed';

export type LuggageSize = 'none' | 'small' | 'medium' | 'large';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface KnownPlace {
  id: string;
  name: string;
  area: string;
  city: string;
  coords: Coordinates;
}

export interface RouteStop {
  name: string;
  coords: Coordinates;
  orderIndex: number;
}

export interface UserPublic {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  photoUrl: string;
  verificationStatus: VerificationStatus;
  emailVerified: boolean;
  phoneVerified: boolean;
  averageRating: number;
  reviewCount: number;
  completedTrips: number;
  cancelledTrips: number;
  emergencyContactName: string;
  emergencyContactPhone: string;
  bio: string;
  suspended: boolean;
  blockedUserIds: string[];
  createdAt: string;
}

export interface Vehicle {
  id: string;
  ownerId: string;
  makeModel: string;
  registrationNumber: string;
  color: string;
  vehicleType: 'Sedan' | 'Hatchback' | 'SUV' | 'MPV' | 'EV';
  totalCapacity: number;
  registrationDocName: string;
  insuranceDocName: string;
  drivingLicenseNumber: string;
  verificationStatus: VerificationStatus;
  createdAt: string;
}

export interface RideExpenses {
  fuelExpense: number;
  tollExpense: number;
  otherExpense: number;
  totalEstimatedExpense: number;
  expectedPerSeatContribution: number;
}

export interface RidePreferences {
  intermediatePickupsAllowed: boolean;
  intermediateDropoffsAllowed: boolean;
  preferredPickupNotes: string;
  allowedDropoffNotes: string;
  luggageRestrictions: string;
  travelInstructions: string;
  specialPreferences: string;
}

export interface Ride {
  id: string;
  driverId: string;
  vehicleId: string;
  startingLocation: string;
  destination: string;
  stops: RouteStop[];
  totalDistanceKm: number;
  travelDate: string; // YYYY-MM-DD
  departureTime: string; // HH:mm
  expectedArrivalTime: string; // HH:mm
  totalPassengerCapacity: number;
  availablePassengerSeats: number;
  luggageCapacity: LuggageSize;
  maxDetourKm: number;
  expenses: RideExpenses;
  preferences: RidePreferences;
  status: RideStatus;
  cancellationReason?: string;
  recurringScheduleId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Booking {
  id: string;
  rideId: string;
  passengerId: string;
  pickupLocation: string;
  dropoffLocation: string;
  pickupCoords: Coordinates;
  dropoffCoords: Coordinates;
  pickupRouteIndex: number;
  dropoffRouteIndex: number;
  passengerDistanceKm: number;
  seatsRequested: number;
  luggageSize: LuggageSize;
  estimatedContribution: number;
  status: BookingStatus;
  notes: string;
  cancellationReason?: string;
  cancelledBy?: 'passenger' | 'driver' | 'system';
  reviewSubmitted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  rideId: string;
  bookingId: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type:
    | 'booking_request'
    | 'booking_accepted'
    | 'booking_rejected'
    | 'ride_cancelled'
    | 'booking_cancelled'
    | 'departure_reminder'
    | 'route_change'
    | 'review_reminder'
    | 'verification_update'
    | 'system_alert';
  title: string;
  message: string;
  relatedRideId?: string;
  relatedBookingId?: string;
  read: boolean;
  createdAt: string;
}

export interface Report {
  id: string;
  reporterId: string;
  reportedUserId: string;
  rideId?: string;
  category: 'behavior' | 'safety' | 'no_show' | 'pricing_dispute' | 'fraud' | 'other';
  description: string;
  status: 'open' | 'under_review' | 'resolved' | 'dismissed';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  vehicleId?: string;
  documentType: 'identity' | 'driving_license' | 'vehicle_registration' | 'vehicle_insurance';
  documentNumber: string;
  documentFileName: string;
  status: 'pending' | 'verified' | 'rejected';
  reviewerNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringSchedule {
  id: string;
  driverId: string;
  vehicleId: string;
  title: string;
  startingLocation: string;
  destination: string;
  stops: RouteStop[];
  weekdays: number[]; // 0=Sun..6=Sat
  departureTime: string;
  expectedArrivalTime: string;
  availablePassengerSeats: number;
  luggageCapacity: LuggageSize;
  maxDetourKm: number;
  expenses: RideExpenses;
  preferences: RidePreferences;
  paused: boolean;
  skippedDates: string[];
  createdAt: string;
}

export interface SavedRoute {
  id: string;
  userId: string;
  label: string;
  pickupLocation: string;
  destination: string;
  preferredTime: string;
  createdAt: string;
}

export interface CostSharingPolicy {
  includeDriverInSplit: boolean;
  allowTollSplitting: boolean;
  maxContributionPerKmInr: number;
  platformPolicyNote: string;
  updatedAt: string;
}

export interface CostBreakdown {
  totalEligibleExpense: number;
  fuelExpense: number;
  tollAllocation: number;
  otherExpense: number;
  totalJourneyDistanceKm: number;
  passengerDistanceKm: number;
  totalOccupants: number;
  estimatedPassengerContribution: number;
  estimatedDriverShare: number;
  explanation: string;
  isEstimate: true;
}

export interface RideSearchQuery {
  pickupLocation: string;
  pickupCoords?: Coordinates;
  destination: string;
  destinationCoords?: Coordinates;
  travelDate: string;
  preferredTime?: string;
  flexibleMinutes?: number;
  passengers: number;
  luggage: LuggageSize;
}

export interface SegmentOccupancy {
  fromStop: string;
  toStop: string;
  segmentIndex: number;
  occupiedSeats: number;
  totalAvailableSeats: number;
  remainingSeats: number;
}

export interface RideMatchResult {
  ride: Ride;
  driver: Pick<UserPublic, 'id' | 'fullName' | 'verificationStatus' | 'averageRating' | 'reviewCount' | 'completedTrips'>;
  vehicle: Pick<Vehicle, 'id' | 'makeModel' | 'color' | 'vehicleType' | 'registrationNumber' | 'verificationStatus'>;
  matchedPickupStop: RouteStop;
  matchedDropoffStop: RouteStop;
  pickupProximityKm: number;
  dropoffProximityKm: number;
  estimatedDetourKm: number;
  estimatedAdditionalMinutes: number;
  passengerDistanceKm: number;
  availableSeatsOnSegment: number;
  segmentOccupancies: SegmentOccupancy[];
  costBreakdown: CostBreakdown;
  matchScore: number; // Calculated from actual geometric + schedule + detour criteria
  compatibilityLabel: 'Direct Corridor Match' | 'Partial Route Match' | 'Nearby Detour Match';
  timeDifferenceMinutes: number;
}
