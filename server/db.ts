import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { calculateRouteDistanceKm, resolvePlaceCoordinates } from '../src/lib/geo';
import {
  AppNotification,
  Booking,
  CostSharingPolicy,
  RecurringSchedule,
  Report,
  Review,
  Ride,
  RouteStop,
  SavedRoute,
  UserPublic,
  VerificationRequest,
  Vehicle,
} from '../src/lib/types';
import { hashPassword } from './auth';

export interface StoredUser extends UserPublic {
  passwordHash: string;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: number;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface SeatSyncDatabase {
  users: StoredUser[];
  vehicles: Vehicle[];
  rides: Ride[];
  bookings: Booking[];
  reviews: Review[];
  notifications: AppNotification[];
  reports: Report[];
  verificationRequests: VerificationRequest[];
  recurringSchedules: RecurringSchedule[];
  savedRoutes: SavedRoute[];
  contactSubmissions: ContactSubmission[];
  costSharingPolicy: CostSharingPolicy;
  adminCredentialHash: string | null;
  revokedTokenJtis: string[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'seatsync-db.json');

function formatDateOffset(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildStops(names: string[]): RouteStop[] {
  return names.map((name, idx) => {
    const resolved = resolvePlaceCoordinates(name);
    if (!resolved) {
      throw new Error(`Seed stop not found: ${name}`);
    }
    return {
      name: resolved.name,
      coords: resolved.coords,
      orderIndex: idx,
    };
  });
}

function createInitialSeedDatabase(): SeatSyncDatabase {
  const nowIso = new Date().toISOString();
  const tomorrow = formatDateOffset(1);
  const dayAfter = formatDateOffset(2);
  const yesterday = formatDateOffset(-1);

  const demoPasswordHash = hashPassword('SeatSyncDemo!2026');

  const providerId = 'usr_provider_rohan';
  const provider2Id = 'usr_provider_meera';
  const seekerId = 'usr_seeker_ananya';
  const seeker2Id = 'usr_seeker_karthik';
  const adminId = 'usr_admin_primary';

  const users: StoredUser[] = [
    {
      id: providerId,
      fullName: 'Rohan Verma',
      email: 'rohan.provider@seatsync.demo',
      phone: '+91 98490 11223',
      role: 'provider',
      photoUrl: '',
      verificationStatus: 'verified',
      emailVerified: true,
      phoneVerified: true,
      averageRating: 4.8,
      reviewCount: 1,
      completedTrips: 14,
      cancelledTrips: 0,
      emergencyContactName: 'Priya Verma',
      emergencyContactPhone: '+91 98490 99881',
      bio: 'Software architect commuting daily between Kukatpally and Gachibowli IT corridor.',
      suspended: false,
      blockedUserIds: [],
      createdAt: '2026-09-12T08:00:00.000Z',
      passwordHash: demoPasswordHash,
    },
    {
      id: provider2Id,
      fullName: 'Meera Nair',
      email: 'meera.provider@seatsync.demo',
      phone: '+91 98490 44556',
      role: 'provider',
      photoUrl: '',
      verificationStatus: 'verified',
      emailVerified: true,
      phoneVerified: true,
      averageRating: 4.9,
      reviewCount: 0,
      completedTrips: 9,
      cancelledTrips: 0,
      emergencyContactName: 'Arjun Nair',
      emergencyContactPhone: '+91 98490 77662',
      bio: 'Product lead commuting from Secunderabad to HITEC City on weekdays.',
      suspended: false,
      blockedUserIds: [],
      createdAt: '2026-10-05T08:00:00.000Z',
      passwordHash: demoPasswordHash,
    },
    {
      id: seekerId,
      fullName: 'Ananya Sharma',
      email: 'ananya.seeker@seatsync.demo',
      phone: '+91 98490 22334',
      role: 'seeker',
      photoUrl: '',
      verificationStatus: 'pending',
      emailVerified: true,
      phoneVerified: false,
      averageRating: 5.0,
      reviewCount: 1,
      completedTrips: 5,
      cancelledTrips: 0,
      emergencyContactName: 'Rajesh Sharma',
      emergencyContactPhone: '+91 98490 88770',
      bio: 'Postgraduate student commuting toward HITEC City & Gachibowli when family car is unavailable.',
      suspended: false,
      blockedUserIds: [],
      createdAt: '2026-10-18T09:30:00.000Z',
      passwordHash: demoPasswordHash,
    },
    {
      id: seeker2Id,
      fullName: 'Karthik Reddy',
      email: 'karthik.seeker@seatsync.demo',
      phone: '+91 98490 33445',
      role: 'seeker',
      photoUrl: '',
      verificationStatus: 'unverified',
      emailVerified: true,
      phoneVerified: false,
      averageRating: 0,
      reviewCount: 0,
      completedTrips: 2,
      cancelledTrips: 0,
      emergencyContactName: 'Lakshmi Reddy',
      emergencyContactPhone: '+91 98490 66550',
      bio: 'UX analyst travelling between Madhapur and Financial District.',
      suspended: false,
      blockedUserIds: [],
      createdAt: '2026-11-02T10:15:00.000Z',
      passwordHash: demoPasswordHash,
    },
    {
      id: adminId,
      fullName: 'SeatSync Administrator',
      email: 'sahithirallaguda@gmail.com',
      phone: '+91 90000 00001',
      role: 'admin',
      photoUrl: '',
      verificationStatus: 'verified',
      emailVerified: true,
      phoneVerified: true,
      averageRating: 0,
      reviewCount: 0,
      completedTrips: 0,
      cancelledTrips: 0,
      emergencyContactName: 'Operations Desk',
      emergencyContactPhone: '+91 90000 00002',
      bio: 'Platform safety, verification, and policy administrator.',
      suspended: false,
      blockedUserIds: [],
      createdAt: nowIso,
      passwordHash: crypto.randomBytes(32).toString('hex'), // unreachable until claimed or ADMIN_PASSCODE set
    },
  ];

  const vehicles: Vehicle[] = [
    {
      id: 'veh_honda_city',
      ownerId: providerId,
      makeModel: 'Honda City ZX',
      registrationNumber: 'TS09EF4821',
      color: 'Deep Navy',
      vehicleType: 'Sedan',
      totalCapacity: 4,
      registrationDocName: 'TS09EF4821_RC.pdf',
      insuranceDocName: 'HondaCity_Insurance_2027.pdf',
      drivingLicenseNumber: 'TS0920170048291',
      verificationStatus: 'verified',
      createdAt: '2026-09-12T08:15:00.000Z',
    },
    {
      id: 'veh_hyundai_i20',
      ownerId: provider2Id,
      makeModel: 'Hyundai i20 Asta',
      registrationNumber: 'TS07GH1930',
      color: 'Metallic Silver',
      vehicleType: 'Hatchback',
      totalCapacity: 3,
      registrationDocName: 'TS07GH1930_RC.pdf',
      insuranceDocName: 'i20_Insurance_2027.pdf',
      drivingLicenseNumber: 'TS0720190088120',
      verificationStatus: 'verified',
      createdAt: '2026-10-05T08:30:00.000Z',
    },
  ];

  const stopsCorridor1 = buildStops(['Kukatpally', 'KPHB Colony', 'Miyapur', 'Kondapur', 'Madhapur', 'Gachibowli']);
  const stopsCorridor2 = buildStops(['Secunderabad', 'Begumpet', 'Ameerpet', 'Jubilee Hills', 'Madhapur', 'HITEC City']);
  const stopsCorridor3 = buildStops(['Kukatpally', 'JNTU College', 'Kondapur', 'HITEC City', 'Gachibowli', 'Financial District']);

  const rides: Ride[] = [
    {
      id: 'ride_corridor_1',
      driverId: providerId,
      vehicleId: 'veh_honda_city',
      startingLocation: 'Kukatpally',
      destination: 'Gachibowli',
      stops: stopsCorridor1,
      totalDistanceKm: calculateRouteDistanceKm(stopsCorridor1),
      travelDate: tomorrow,
      departureTime: '08:30',
      expectedArrivalTime: '09:20',
      totalPassengerCapacity: 4,
      availablePassengerSeats: 3,
      luggageCapacity: 'medium',
      maxDetourKm: 4.5,
      expenses: {
        fuelExpense: 220,
        tollExpense: 30,
        otherExpense: 10,
        totalEstimatedExpense: 260,
        expectedPerSeatContribution: 65,
      },
      preferences: {
        intermediatePickupsAllowed: true,
        intermediateDropoffsAllowed: true,
        preferredPickupNotes: 'Near Kukatpally Metro Pillar 812 or bus bay',
        allowedDropoffNotes: 'Main road junctions along Miyapur, Kondapur, Madhapur, or Gachibowli',
        luggageRestrictions: 'One medium backpack or laptop bag per passenger',
        travelInstructions: 'Leaving promptly at 08:30 AM. Please arrive 5 minutes early.',
        specialPreferences: 'Smoke-free cabin, calm morning music',
      },
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ride_corridor_2',
      driverId: provider2Id,
      vehicleId: 'veh_hyundai_i20',
      startingLocation: 'Secunderabad',
      destination: 'HITEC City',
      stops: stopsCorridor2,
      totalDistanceKm: calculateRouteDistanceKm(stopsCorridor2),
      travelDate: tomorrow,
      departureTime: '09:00',
      expectedArrivalTime: '09:50',
      totalPassengerCapacity: 3,
      availablePassengerSeats: 2,
      luggageCapacity: 'small',
      maxDetourKm: 3.5,
      expenses: {
        fuelExpense: 240,
        tollExpense: 0,
        otherExpense: 20,
        totalEstimatedExpense: 260,
        expectedPerSeatContribution: 85,
      },
      preferences: {
        intermediatePickupsAllowed: true,
        intermediateDropoffsAllowed: true,
        preferredPickupNotes: 'Paradise Metro or Ameerpet Metro Gate B',
        allowedDropoffNotes: 'Jubilee Hills Checkpost, Madhapur, Cyber Towers',
        luggageRestrictions: 'Laptop bag or small handbag only',
        travelInstructions: 'Regular office commute along green line to HITEC City.',
        specialPreferences: 'No eating inside car',
      },
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ride_corridor_3',
      driverId: providerId,
      vehicleId: 'veh_honda_city',
      startingLocation: 'Kukatpally',
      destination: 'Financial District',
      stops: stopsCorridor3,
      totalDistanceKm: calculateRouteDistanceKm(stopsCorridor3),
      travelDate: dayAfter,
      departureTime: '08:45',
      expectedArrivalTime: '09:40',
      totalPassengerCapacity: 4,
      availablePassengerSeats: 3,
      luggageCapacity: 'large',
      maxDetourKm: 5,
      expenses: {
        fuelExpense: 260,
        tollExpense: 40,
        otherExpense: 0,
        totalEstimatedExpense: 300,
        expectedPerSeatContribution: 75,
      },
      preferences: {
        intermediatePickupsAllowed: true,
        intermediateDropoffsAllowed: true,
        preferredPickupNotes: 'Kukatpally Y Junction or JNTU Main Gate',
        allowedDropoffNotes: 'Kondapur, Cyber Towers, Gachibowli Circle, Waverock',
        luggageRestrictions: 'Cabin trolley or backpack fits in boot',
        travelInstructions: 'Planned office trip; happy to share empty seats.',
        specialPreferences: 'AC on, quiet ride',
      },
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ride_completed_1',
      driverId: providerId,
      vehicleId: 'veh_honda_city',
      startingLocation: 'Kukatpally',
      destination: 'Gachibowli',
      stops: stopsCorridor1,
      totalDistanceKm: calculateRouteDistanceKm(stopsCorridor1),
      travelDate: yesterday,
      departureTime: '08:30',
      expectedArrivalTime: '09:15',
      totalPassengerCapacity: 4,
      availablePassengerSeats: 3,
      luggageCapacity: 'medium',
      maxDetourKm: 4,
      expenses: {
        fuelExpense: 220,
        tollExpense: 30,
        otherExpense: 0,
        totalEstimatedExpense: 250,
        expectedPerSeatContribution: 60,
      },
      preferences: {
        intermediatePickupsAllowed: true,
        intermediateDropoffsAllowed: true,
        preferredPickupNotes: 'Kukatpally Metro',
        allowedDropoffNotes: 'Gachibowli',
        luggageRestrictions: 'Backpack',
        travelInstructions: 'Morning commute',
        specialPreferences: 'Smoke-free',
      },
      status: 'completed',
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-26T10:00:00.000Z',
    },
  ];

  // Demonstrate dynamic seat allocation on ride_corridor_1:
  // Karthik booked Madhapur -> Gachibowli (segments 4->5), leaving Kukatpally -> Madhapur (0->4) completely open!
  const bookings: Booking[] = [
    {
      id: 'bkg_karthik_seg',
      rideId: 'ride_corridor_1',
      passengerId: seeker2Id,
      pickupLocation: 'Madhapur',
      dropoffLocation: 'Gachibowli',
      pickupCoords: stopsCorridor1[4].coords,
      dropoffCoords: stopsCorridor1[5].coords,
      pickupRouteIndex: 4,
      dropoffRouteIndex: 5,
      passengerDistanceKm: 4.7,
      seatsRequested: 1,
      luggageSize: 'small',
      estimatedContribution: 35,
      status: 'accepted',
      notes: 'Waiting near Madhapur main junction',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'bkg_ananya_completed',
      rideId: 'ride_completed_1',
      passengerId: seekerId,
      pickupLocation: 'Kukatpally',
      dropoffLocation: 'Madhapur',
      pickupCoords: stopsCorridor1[0].coords,
      dropoffCoords: stopsCorridor1[4].coords,
      pickupRouteIndex: 0,
      dropoffRouteIndex: 4,
      passengerDistanceKm: 13.8,
      seatsRequested: 1,
      luggageSize: 'small',
      estimatedContribution: 55,
      status: 'completed',
      notes: 'College morning trip',
      reviewSubmitted: true,
      createdAt: '2026-12-20T09:00:00.000Z',
      updatedAt: '2026-12-26T10:00:00.000Z',
    },
  ];

  const reviews: Review[] = [
    {
      id: 'rev_1',
      rideId: 'ride_completed_1',
      bookingId: 'bkg_ananya_completed',
      reviewerId: seekerId,
      revieweeId: providerId,
      rating: 5,
      comment: 'Punctual departure at Kukatpally Metro, very polite driving, and clear expense split.',
      createdAt: '2026-12-26T11:00:00.000Z',
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'notif_1',
      userId: providerId,
      type: 'booking_accepted',
      title: 'Confirmed passenger segment',
      message: 'Karthik Reddy is confirmed for Madhapur → Gachibowli (1 seat). Segments Kukatpally → Madhapur remain open.',
      relatedRideId: 'ride_corridor_1',
      relatedBookingId: 'bkg_karthik_seg',
      read: false,
      createdAt: nowIso,
    },
    {
      id: 'notif_2',
      userId: seekerId,
      type: 'departure_reminder',
      title: 'Rides available on your saved corridor',
      message: 'New morning rides match your Kukatpally → Gachibowli corridor for tomorrow.',
      relatedRideId: 'ride_corridor_1',
      read: false,
      createdAt: nowIso,
    },
  ];

  const verificationRequests: VerificationRequest[] = [
    {
      id: 'ver_ananya_id',
      userId: seekerId,
      documentType: 'identity',
      documentNumber: 'ID-STUDENT-4491',
      documentFileName: 'college_id_ananya.pdf',
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const recurringSchedules: RecurringSchedule[] = [
    {
      id: 'rec_weekday_1',
      driverId: providerId,
      vehicleId: 'veh_honda_city',
      title: 'Weekday Office Commute (Mon–Fri)',
      startingLocation: 'Kukatpally',
      destination: 'Gachibowli',
      stops: stopsCorridor1,
      weekdays: [1, 2, 3, 4, 5],
      departureTime: '08:30',
      expectedArrivalTime: '09:20',
      availablePassengerSeats: 3,
      luggageCapacity: 'medium',
      maxDetourKm: 4.5,
      expenses: {
        fuelExpense: 220,
        tollExpense: 30,
        otherExpense: 10,
        totalEstimatedExpense: 260,
        expectedPerSeatContribution: 65,
      },
      preferences: {
        intermediatePickupsAllowed: true,
        intermediateDropoffsAllowed: true,
        preferredPickupNotes: 'Kukatpally Metro Pillar 812',
        allowedDropoffNotes: 'Miyapur, Kondapur, Madhapur, Gachibowli',
        luggageRestrictions: 'Backpack only',
        travelInstructions: 'Scheduled weekday office run',
        specialPreferences: 'Smoke-free',
      },
      paused: false,
      skippedDates: [],
      createdAt: nowIso,
    },
  ];

  const savedRoutes: SavedRoute[] = [
    {
      id: 'saved_1',
      userId: seekerId,
      label: 'Morning College Route',
      pickupLocation: 'Kukatpally',
      destination: 'Madhapur',
      preferredTime: '08:30',
      createdAt: nowIso,
    },
  ];

  const reports: Report[] = [];

  const costSharingPolicy: CostSharingPolicy = {
    includeDriverInSplit: true,
    allowTollSplitting: true,
    maxContributionPerKmInr: 12,
    platformPolicyNote:
      'SeatSync supports lawful, non-commercial expense sharing. Passenger contributions strictly split eligible fuel and toll costs proportional to distance.',
    updatedAt: nowIso,
  };

  return {
    users,
    vehicles,
    rides,
    bookings,
    reviews,
    notifications,
    reports,
    verificationRequests,
    recurringSchedules,
    savedRoutes,
    contactSubmissions: [],
    costSharingPolicy,
    adminCredentialHash: null,
    revokedTokenJtis: [],
  };
}

let dbCache: SeatSyncDatabase | null = null;
let lockChain: Promise<void> = Promise.resolve();

function ensureDbLoaded(): SeatSyncDatabase {
  if (dbCache) return dbCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      dbCache = JSON.parse(raw) as SeatSyncDatabase;
      return dbCache;
    } catch {
      // Fall back to fresh seed if corrupted
    }
  }
  dbCache = createInitialSeedDatabase();
  fs.writeFileSync(DB_PATH, JSON.stringify(dbCache, null, 2), 'utf8');
  return dbCache;
}

function persistDb(db: SeatSyncDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function readDb(): SeatSyncDatabase {
  return ensureDbLoaded();
}

export async function withDbLock<T>(fn: (db: SeatSyncDatabase) => T | Promise<T>): Promise<T> {
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = lockChain;
  lockChain = next;
  await prev;

  try {
    const db = ensureDbLoaded();
    const result = await fn(db);
    persistDb(db);
    return result;
  } finally {
    release();
  }
}

export function toPublicUser(user: StoredUser): UserPublic {
  const { passwordHash: _ph, passwordResetTokenHash: _pr, passwordResetExpiresAt: _pe, ...pub } = user;
  return pub;
}
