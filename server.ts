import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import { calculateCostSharing } from './src/lib/costSharing';
import {
  KNOWN_PLACES,
  calculateRouteDistanceKm,
  distanceBetweenStopIndicesKm,
  resolvePlaceCoordinates,
} from './src/lib/geo';
import { matchRidesForQuery } from './src/lib/matching';
import { canAllocateSeats, getSegmentOccupancy } from './src/lib/seatAllocation';
import {
  Booking,
  LuggageSize,
  RecurringSchedule,
  Report,
  Review,
  Ride,
  RouteStop,
  UserPublic,
  UserRole,
  VerificationRequest,
  Vehicle,
} from './src/lib/types';
import { isValidEmail, isValidPhone, sanitizeText, validateRideInput } from './src/lib/validation';
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from './server/auth';
import { StoredUser, readDb, toPublicUser, withDbLock } from './server/db';

dotenv.config();

interface AuthedRequest extends Request {
  user?: StoredUser;
  tokenJti?: string;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    return next();
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function authenticate(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
  }
  const db = readDb();
  if (db.revokedTokenJtis.includes(payload.jti)) {
    return res.status(401).json({ error: 'Session has been logged out.' });
  }
  const user = db.users.find((u) => u.id === payload.uid);
  if (!user) {
    return res.status(401).json({ error: 'Account not found.' });
  }
  if (user.suspended) {
    return res.status(403).json({ error: 'Account is suspended. Contact SeatSync support.' });
  }
  req.user = user;
  req.tokenJti = payload.jti;
  return next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    return next();
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'SeatSync API' });
  });

  // Public location catalog & coordinate search
  app.get('/api/locations', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const list = q
      ? KNOWN_PLACES.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.area.toLowerCase().includes(q) ||
            p.city.toLowerCase().includes(q)
        )
      : KNOWN_PLACES;
    res.json({ locations: list });
  });

  app.get('/api/cost-policy', (_req, res) => {
    const db = readDb();
    res.json({ policy: db.costSharingPolicy });
  });

  // ============================================================================
  // AUTHENTICATION ROUTES
  // ============================================================================
  app.post('/api/auth/register', rateLimit(20, 60_000), async (req, res) => {
    const fullName = sanitizeText(req.body?.fullName, 100);
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const phone = sanitizeText(req.body?.phone, 24);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
    const requestedRole = req.body?.role === 'provider' ? 'provider' : req.body?.role === 'seeker' ? 'seeker' : null;

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ error: 'Please provide a valid 10-15 digit mobile number.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }
    if (!requestedRole) {
      return res.status(400).json({ error: 'Please select Ride Provider or Ride Seeker.' });
    }

    const result = await withDbLock((db) => {
      const exists = db.users.some((u) => u.email.toLowerCase() === email);
      if (exists) {
        return { error: 'An account with this email address already exists.', status: 409 as const };
      }

      const now = new Date().toISOString();
      const newUser: StoredUser = {
        id: makeId('usr'),
        fullName,
        email,
        phone,
        role: requestedRole,
        photoUrl: '',
        verificationStatus: 'unverified',
        emailVerified: true,
        phoneVerified: false,
        averageRating: 0,
        reviewCount: 0,
        completedTrips: 0,
        cancelledTrips: 0,
        emergencyContactName: '',
        emergencyContactPhone: '',
        bio: '',
        suspended: false,
        blockedUserIds: [],
        createdAt: now,
        passwordHash: hashPassword(password),
      };

      db.users.push(newUser);
      db.notifications.unshift({
        id: makeId('notif'),
        userId: newUser.id,
        type: 'system_alert',
        title: 'Welcome to SeatSync',
        message:
          requestedRole === 'provider'
            ? 'Add your vehicle details and post an upcoming journey to start sharing vacant seats.'
            : 'Search for rides along your commute corridor and request seats transparently.',
        read: false,
        createdAt: now,
      });

      const token = signSessionToken(newUser.id, newUser.role);
      return { user: toPublicUser(newUser), token, status: 201 as const };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(201).json({ user: result.user, token: result.token });
  });

  app.post('/api/auth/login', rateLimit(30, 60_000), async (req, res) => {
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }

    const db = readDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || user.role === 'admin' || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.suspended) {
      return res.status(403).json({ error: 'This account has been suspended by an administrator.' });
    }

    const token = signSessionToken(user.id, user.role);
    return res.json({ user: toPublicUser(user), token });
  });

  // Safe non-admin demo account login for evaluation convenience
  app.post('/api/auth/demo-login', rateLimit(30, 60_000), (req, res) => {
    const role = req.body?.role === 'provider' ? 'provider' : req.body?.role === 'seeker' ? 'seeker' : null;
    if (!role) {
      return res.status(400).json({ error: 'Demo login is only available for provider or seeker.' });
    }
    const db = readDb();
    const targetEmail = role === 'provider' ? 'rohan.provider@seatsync.demo' : 'ananya.seeker@seatsync.demo';
    const user = db.users.find((u) => u.email === targetEmail);
    if (!user || user.suspended) {
      return res.status(404).json({ error: 'Demo user is currently unavailable.' });
    }
    const token = signSessionToken(user.id, user.role);
    return res.json({ user: toPublicUser(user), token });
  });

  app.post('/api/auth/logout', authenticate, async (req: AuthedRequest, res) => {
    if (req.tokenJti) {
      await withDbLock((db) => {
        if (!db.revokedTokenJtis.includes(req.tokenJti!)) {
          db.revokedTokenJtis.push(req.tokenJti!);
          if (db.revokedTokenJtis.length > 500) {
            db.revokedTokenJtis = db.revokedTokenJtis.slice(-500);
          }
        }
      });
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', authenticate, (req: AuthedRequest, res) => {
    res.json({ user: toPublicUser(req.user!) });
  });

  app.post('/api/auth/forgot-password', rateLimit(10, 60_000), async (req, res) => {
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const out = await withDbLock((db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === email && u.role !== 'admin');
      if (!user) {
        return { devResetCode: null };
      }
      const resetCode = crypto.randomBytes(4).toString('hex').toUpperCase();
      user.passwordResetTokenHash = crypto.createHash('sha256').update(resetCode).digest('hex');
      user.passwordResetExpiresAt = Date.now() + 15 * 60 * 1000;
      return { devResetCode: resetCode };
    });

    // In production, this code is emailed via an SMTP provider; in local dev preview without SMTP we return a clearly labelled dev code
    res.json({
      message:
        'If an account exists for that email, a password reset code has been generated.',
      ...(process.env.NODE_ENV !== 'production' && out.devResetCode ? { devResetCode: out.devResetCode } : {}),
    });
  });

  app.post('/api/auth/reset-password', rateLimit(15, 60_000), async (req, res) => {
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const resetCode = sanitizeText(req.body?.resetCode, 32).toUpperCase();
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!isValidEmail(email) || !resetCode || newPassword.length < 8) {
      return res.status(400).json({ error: 'Email, reset code, and a new password (min 8 chars) are required.' });
    }

    const result = await withDbLock((db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === email && u.role !== 'admin');
      if (!user || !user.passwordResetTokenHash || !user.passwordResetExpiresAt) {
        return { error: 'Invalid or expired reset code.', status: 400 as const };
      }
      if (Date.now() > user.passwordResetExpiresAt) {
        return { error: 'Reset code has expired. Please request a new one.', status: 400 as const };
      }
      const providedHash = crypto.createHash('sha256').update(resetCode).digest('hex');
      if (providedHash !== user.passwordResetTokenHash) {
        return { error: 'Invalid reset code.', status: 400 as const };
      }
      user.passwordHash = hashPassword(newPassword);
      delete user.passwordResetTokenHash;
      delete user.passwordResetExpiresAt;
      return { status: 200 as const };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({ message: 'Password updated successfully. You may now log in.' });
  });

  // ============================================================================
  // PROFILE, VEHICLES & VERIFICATION
  // ============================================================================
  app.patch('/api/profile', authenticate, async (req: AuthedRequest, res) => {
    const fullName = sanitizeText(req.body?.fullName, 100);
    const phone = sanitizeText(req.body?.phone, 24);
    const bio = sanitizeText(req.body?.bio, 400);
    const emergencyContactName = sanitizeText(req.body?.emergencyContactName, 100);
    const emergencyContactPhone = sanitizeText(req.body?.emergencyContactPhone, 24);

    if (fullName && fullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (phone && !isValidPhone(phone)) {
      return res.status(400).json({ error: 'Invalid phone number format.' });
    }

    const updated = await withDbLock((db) => {
      const user = db.users.find((u) => u.id === req.user!.id)!;
      if (fullName) user.fullName = fullName;
      if (phone) user.phone = phone;
      if (typeof req.body?.bio === 'string') user.bio = bio;
      if (typeof req.body?.emergencyContactName === 'string') user.emergencyContactName = emergencyContactName;
      if (typeof req.body?.emergencyContactPhone === 'string') user.emergencyContactPhone = emergencyContactPhone;
      return toPublicUser(user);
    });

    res.json({ user: updated });
  });

  app.get('/api/vehicles', authenticate, (req: AuthedRequest, res) => {
    const db = readDb();
    const vehicles = db.vehicles.filter((v) => v.ownerId === req.user!.id);
    res.json({ vehicles });
  });

  app.post('/api/vehicles', authenticate, requireRole('provider', 'admin'), async (req: AuthedRequest, res) => {
    const makeModel = sanitizeText(req.body?.makeModel, 80);
    const registrationNumber = sanitizeText(req.body?.registrationNumber, 24).toUpperCase();
    const color = sanitizeText(req.body?.color, 40);
    const vehicleType = ['Sedan', 'Hatchback', 'SUV', 'MPV', 'EV'].includes(req.body?.vehicleType)
      ? req.body.vehicleType
      : 'Sedan';
    const totalCapacity = Number(req.body?.totalCapacity);
    const registrationDocName = sanitizeText(req.body?.registrationDocName, 120);
    const insuranceDocName = sanitizeText(req.body?.insuranceDocName, 120);
    const drivingLicenseNumber = sanitizeText(req.body?.drivingLicenseNumber, 40).toUpperCase();

    if (!makeModel || !registrationNumber || !color || !drivingLicenseNumber) {
      return res.status(400).json({ error: 'Make/model, registration number, color, and driving license are required.' });
    }
    if (!Number.isInteger(totalCapacity) || totalCapacity < 1 || totalCapacity > 8) {
      return res.status(400).json({ error: 'Total passenger capacity must be between 1 and 8.' });
    }

    const vehicle = await withDbLock((db) => {
      const now = new Date().toISOString();
      const newVehicle: Vehicle = {
        id: makeId('veh'),
        ownerId: req.user!.id,
        makeModel,
        registrationNumber,
        color,
        vehicleType,
        totalCapacity,
        registrationDocName: registrationDocName || 'Pending upload',
        insuranceDocName: insuranceDocName || 'Pending upload',
        drivingLicenseNumber,
        // Never mark verified merely on upload; requires explicit admin verification review
        verificationStatus: 'pending',
        createdAt: now,
      };
      db.vehicles.push(newVehicle);

      if (registrationDocName) {
        db.verificationRequests.push({
          id: makeId('ver'),
          userId: req.user!.id,
          vehicleId: newVehicle.id,
          documentType: 'vehicle_registration',
          documentNumber: registrationNumber,
          documentFileName: registrationDocName,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        });
      }
      return newVehicle;
    });

    res.status(201).json({ vehicle });
  });

  app.delete('/api/vehicles/:id', authenticate, async (req: AuthedRequest, res) => {
    const vehicleId = req.params.id;
    const out = await withDbLock((db) => {
      const idx = db.vehicles.findIndex((v) => v.id === vehicleId && v.ownerId === req.user!.id);
      if (idx === -1) return { error: 'Vehicle not found.', status: 404 as const };
      const inActiveRide = db.rides.some((r) => r.vehicleId === vehicleId && r.status === 'active');
      if (inActiveRide) {
        return { error: 'Cannot remove a vehicle assigned to an active ride.', status: 400 as const };
      }
      db.vehicles.splice(idx, 1);
      return { status: 200 as const };
    });
    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ ok: true });
  });

  app.get('/api/verifications/mine', authenticate, (req: AuthedRequest, res) => {
    const db = readDb();
    res.json({
      requests: db.verificationRequests.filter((v) => v.userId === req.user!.id),
    });
  });

  app.post('/api/verifications', authenticate, async (req: AuthedRequest, res) => {
    const documentType = ['identity', 'driving_license', 'vehicle_registration', 'vehicle_insurance'].includes(
      req.body?.documentType
    )
      ? req.body.documentType
      : null;
    const documentNumber = sanitizeText(req.body?.documentNumber, 60);
    const documentFileName = sanitizeText(req.body?.documentFileName, 120);
    const vehicleId = typeof req.body?.vehicleId === 'string' ? req.body.vehicleId : undefined;

    if (!documentType || !documentNumber || !documentFileName) {
      return res.status(400).json({ error: 'Document type, reference number, and filename are required.' });
    }

    const reqDoc = await withDbLock((db) => {
      const now = new Date().toISOString();
      const item: VerificationRequest = {
        id: makeId('ver'),
        userId: req.user!.id,
        vehicleId,
        documentType,
        documentNumber,
        documentFileName,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      db.verificationRequests.unshift(item);

      const user = db.users.find((u) => u.id === req.user!.id);
      if (user && user.verificationStatus === 'unverified') {
        user.verificationStatus = 'pending';
      }
      return item;
    });

    res.status(201).json({ verificationRequest: reqDoc });
  });

  // ============================================================================
  // RIDES & SMART SEARCH ROUTES
  // ============================================================================
  app.get('/api/rides/search', (req, res) => {
    const pickupLocation = sanitizeText(req.query.pickup, 120);
    const destination = sanitizeText(req.query.destination, 120);
    const travelDate = sanitizeText(req.query.date, 20);
    const preferredTime = sanitizeText(req.query.time, 10);
    const flexibleMinutes = req.query.flex ? Math.min(360, Math.max(15, Number(req.query.flex))) : 180;
    const passengers = req.query.passengers ? Math.min(6, Math.max(1, Number(req.query.passengers))) : 1;
    const luggage = (['none', 'small', 'medium', 'large'].includes(String(req.query.luggage))
      ? req.query.luggage
      : 'small') as LuggageSize;

    const db = readDb();
    const usersById: Record<string, UserPublic> = {};
    for (const u of db.users) usersById[u.id] = toPublicUser(u);
    const vehiclesById: Record<string, Vehicle> = {};
    for (const v of db.vehicles) vehiclesById[v.id] = v;

    // If no pickup/destination supplied, browse upcoming active rides transparently
    if (!pickupLocation && !destination) {
      const activeRides = db.rides
        .filter((r) => r.status === 'active' && (!travelDate || r.travelDate === travelDate))
        .map((ride) => {
          const driver = usersById[ride.driverId];
          const vehicle = vehiclesById[ride.vehicleId];
          const segmentOccupancies = getSegmentOccupancy(ride, db.bookings, ride.id);
          const minRemaining = segmentOccupancies.reduce(
            (min, seg) => Math.min(min, seg.remainingSeats),
            ride.availablePassengerSeats
          );
          const costBreakdown = calculateCostSharing({
            ride,
            passengerDistanceKm: ride.totalDistanceKm,
            seatsRequested: passengers,
            currentConfirmedPassengersOnSegment: ride.availablePassengerSeats - minRemaining,
            policy: db.costSharingPolicy,
          });
          return {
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
            matchedPickupStop: ride.stops[0],
            matchedDropoffStop: ride.stops[ride.stops.length - 1],
            pickupProximityKm: 0,
            dropoffProximityKm: 0,
            estimatedDetourKm: 0,
            estimatedAdditionalMinutes: 0,
            passengerDistanceKm: ride.totalDistanceKm,
            availableSeatsOnSegment: minRemaining,
            segmentOccupancies,
            costBreakdown,
            matchScore: 100,
            compatibilityLabel: 'Direct Corridor Match' as const,
            timeDifferenceMinutes: 0,
          };
        })
        .filter((m) => m.availableSeatsOnSegment >= passengers);

      return res.json({
        results: activeRides,
        resolvedPickup: null,
        resolvedDropoff: null,
      });
    }

    const matchOutput = matchRidesForQuery({
      query: {
        pickupLocation,
        destination,
        travelDate,
        preferredTime: preferredTime || undefined,
        flexibleMinutes,
        passengers,
        luggage,
      },
      rides: db.rides,
      bookings: db.bookings,
      usersById,
      vehiclesById,
      policy: db.costSharingPolicy,
    });

    return res.json(matchOutput);
  });

  app.get('/api/rides/mine', authenticate, (req: AuthedRequest, res) => {
    const db = readDb();
    const myRides = db.rides.filter((r) => r.driverId === req.user!.id);
    const enriched = myRides.map((ride) => {
      const rideBookings = db.bookings
        .filter((b) => b.rideId === ride.id)
        .map((b) => {
          const passenger = db.users.find((u) => u.id === b.passengerId);
          return {
            ...b,
            passengerName: passenger?.fullName || 'Passenger',
            passengerRating: passenger?.averageRating || 0,
            passengerVerified: passenger?.verificationStatus || 'unverified',
          };
        });
      return {
        ...ride,
        vehicle: db.vehicles.find((v) => v.id === ride.vehicleId) || null,
        segmentOccupancies: getSegmentOccupancy(ride, db.bookings, ride.id),
        bookings: rideBookings,
      };
    });
    res.json({ rides: enriched });
  });

  app.post('/api/rides', authenticate, requireRole('provider', 'admin'), async (req: AuthedRequest, res) => {
    const body = req.body || {};
    const startingLocation = sanitizeText(body.startingLocation, 120);
    const destination = sanitizeText(body.destination, 120);
    const intermediateStopsRaw: string[] = Array.isArray(body.intermediateStops) ? body.intermediateStops : [];
    const travelDate = sanitizeText(body.travelDate, 20);
    const departureTime = sanitizeText(body.departureTime, 10);
    const expectedArrivalTime = sanitizeText(body.expectedArrivalTime, 10);
    const vehicleId = sanitizeText(body.vehicleId, 60);
    const totalPassengerCapacity = Number(body.totalPassengerCapacity);
    const availablePassengerSeats = Number(body.availablePassengerSeats);
    const luggageCapacity = (['none', 'small', 'medium', 'large'].includes(body.luggageCapacity)
      ? body.luggageCapacity
      : 'medium') as LuggageSize;
    const maxDetourKm = Number(body.maxDetourKm ?? 3);
    const fuelExpense = Number(body.fuelExpense ?? 0);
    const tollExpense = Number(body.tollExpense ?? 0);
    const otherExpense = Number(body.otherExpense ?? 0);
    const expectedPerSeatContribution = Number(body.expectedPerSeatContribution ?? 0);

    // Build ordered RouteStop array with verified coordinates
    const stopNames = [startingLocation, ...intermediateStopsRaw.map((s) => sanitizeText(s, 120)).filter(Boolean), destination];
    const stops: RouteStop[] = [];
    for (let i = 0; i < stopNames.length; i++) {
      const resolved = resolvePlaceCoordinates(stopNames[i]);
      if (!resolved) {
        return res.status(400).json({
          error: `Could not resolve coordinates for stop "${stopNames[i]}". Select a suggested corridor stop or enter "lat, lng".`,
        });
      }
      stops.push({
        name: resolved.name,
        coords: resolved.coords,
        orderIndex: i,
      });
    }

    const validation = validateRideInput({
      startingLocation,
      destination,
      stops,
      travelDate,
      departureTime,
      expectedArrivalTime,
      totalPassengerCapacity,
      availablePassengerSeats,
      luggageCapacity,
      maxDetourKm,
      fuelExpense,
      tollExpense,
      otherExpense,
      expectedPerSeatContribution,
    });

    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const out = await withDbLock((db) => {
      const vehicle = db.vehicles.find((v) => v.id === vehicleId && v.ownerId === req.user!.id);
      if (!vehicle) {
        return { error: 'Please select one of your registered vehicles.', status: 400 as const };
      }
      if (availablePassengerSeats > vehicle.totalCapacity) {
        return {
          error: `Available seats (${availablePassengerSeats}) cannot exceed your vehicle's capacity (${vehicle.totalCapacity}).`,
          status: 400 as const,
        };
      }

      const now = new Date().toISOString();
      const totalDistanceKm = Math.max(1, calculateRouteDistanceKm(stops));
      const totalEstimatedExpense = Math.round((fuelExpense + tollExpense + otherExpense) * 100) / 100;

      const newRide: Ride = {
        id: makeId('ride'),
        driverId: req.user!.id,
        vehicleId: vehicle.id,
        startingLocation: stops[0].name,
        destination: stops[stops.length - 1].name,
        stops,
        totalDistanceKm,
        travelDate,
        departureTime,
        expectedArrivalTime: expectedArrivalTime || departureTime,
        totalPassengerCapacity,
        availablePassengerSeats,
        luggageCapacity,
        maxDetourKm,
        expenses: {
          fuelExpense,
          tollExpense,
          otherExpense,
          totalEstimatedExpense,
          expectedPerSeatContribution,
        },
        preferences: {
          intermediatePickupsAllowed: body.intermediatePickupsAllowed !== false,
          intermediateDropoffsAllowed: body.intermediateDropoffsAllowed !== false,
          preferredPickupNotes: sanitizeText(body.preferredPickupNotes, 200),
          allowedDropoffNotes: sanitizeText(body.allowedDropoffNotes, 200),
          luggageRestrictions: sanitizeText(body.luggageRestrictions, 200),
          travelInstructions: sanitizeText(body.travelInstructions, 300),
          specialPreferences: sanitizeText(body.specialPreferences, 200),
        },
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };

      db.rides.unshift(newRide);
      return { ride: newRide, status: 201 as const };
    });

    if ('error' in out) {
      return res.status(out.status).json({ error: out.error });
    }
    return res.status(201).json({ ride: out.ride });
  });

  app.post('/api/rides/:id/cancel', authenticate, async (req: AuthedRequest, res) => {
    const rideId = req.params.id;
    const reason = sanitizeText(req.body?.reason, 200) || 'Journey cancelled by ride provider.';

    const out = await withDbLock((db) => {
      const ride = db.rides.find((r) => r.id === rideId);
      if (!ride) return { error: 'Ride not found.', status: 404 as const };
      if (ride.driverId !== req.user!.id && req.user!.role !== 'admin') {
        return { error: 'You are not authorized to cancel this ride.', status: 403 as const };
      }
      if (ride.status !== 'active') {
        return { error: `Cannot cancel a ride that is already ${ride.status}.`, status: 400 as const };
      }

      const now = new Date().toISOString();
      ride.status = 'cancelled';
      ride.cancellationReason = reason;
      ride.updatedAt = now;

      const driver = db.users.find((u) => u.id === ride.driverId);
      if (driver) driver.cancelledTrips += 1;

      const impactedBookings = db.bookings.filter(
        (b) => b.rideId === ride.id && (b.status === 'pending' || b.status === 'accepted')
      );
      for (const b of impactedBookings) {
        b.status = 'cancelled';
        b.cancelledBy = 'driver';
        b.cancellationReason = reason;
        b.updatedAt = now;
        db.notifications.unshift({
          id: makeId('notif'),
          userId: b.passengerId,
          type: 'ride_cancelled',
          title: 'Ride Cancelled by Driver',
          message: `The ride ${ride.startingLocation} → ${ride.destination} on ${ride.travelDate} was cancelled: ${reason}`,
          relatedRideId: ride.id,
          relatedBookingId: b.id,
          read: false,
          createdAt: now,
        });
      }

      return { ride, impactedCount: impactedBookings.length, status: 200 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ ride: out.ride, impactedCount: out.impactedCount });
  });

  app.post('/api/rides/:id/complete', authenticate, async (req: AuthedRequest, res) => {
    const rideId = req.params.id;
    const out = await withDbLock((db) => {
      const ride = db.rides.find((r) => r.id === rideId);
      if (!ride) return { error: 'Ride not found.', status: 404 as const };
      if (ride.driverId !== req.user!.id && req.user!.role !== 'admin') {
        return { error: 'Unauthorized to complete this ride.', status: 403 as const };
      }
      if (ride.status !== 'active') {
        return { error: `Ride is already ${ride.status}.`, status: 400 as const };
      }

      const now = new Date().toISOString();
      ride.status = 'completed';
      ride.updatedAt = now;

      const driver = db.users.find((u) => u.id === ride.driverId);
      if (driver) driver.completedTrips += 1;

      for (const b of db.bookings) {
        if (b.rideId !== ride.id) continue;
        if (b.status === 'accepted') {
          b.status = 'completed';
          b.updatedAt = now;
          const pax = db.users.find((u) => u.id === b.passengerId);
          if (pax) pax.completedTrips += 1;
          db.notifications.unshift({
            id: makeId('notif'),
            userId: b.passengerId,
            type: 'review_reminder',
            title: 'Journey Completed — Leave a Review',
            message: `Your trip from ${b.pickupLocation} to ${b.dropoffLocation} is complete. Share your feedback.`,
            relatedRideId: ride.id,
            relatedBookingId: b.id,
            read: false,
            createdAt: now,
          });
        } else if (b.status === 'pending') {
          b.status = 'rejected';
          b.updatedAt = now;
        }
      }
      return { ride, status: 200 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ ride: out.ride });
  });

  // ============================================================================
  // BOOKINGS & CONCURRENCY-SAFE DYNAMIC SEAT ALLOCATION
  // ============================================================================
  app.get('/api/bookings/mine', authenticate, (req: AuthedRequest, res) => {
    const db = readDb();
    const myBookings = db.bookings
      .filter((b) => b.passengerId === req.user!.id)
      .map((b) => {
        const ride = db.rides.find((r) => r.id === b.rideId);
        const driver = ride ? db.users.find((u) => u.id === ride.driverId) : undefined;
        const vehicle = ride ? db.vehicles.find((v) => v.id === ride.vehicleId) : undefined;
        return {
          ...b,
          ride: ride || null,
          driver: driver ? toPublicUser(driver) : null,
          vehicle: vehicle || null,
        };
      });
    res.json({ bookings: myBookings });
  });

  app.post('/api/bookings', authenticate, async (req: AuthedRequest, res) => {
    const rideId = sanitizeText(req.body?.rideId, 64);
    const pickupRouteIndex = Number(req.body?.pickupRouteIndex);
    const dropoffRouteIndex = Number(req.body?.dropoffRouteIndex);
    const seatsRequested = Number(req.body?.seatsRequested ?? 1);
    const luggageSize = (['none', 'small', 'medium', 'large'].includes(req.body?.luggageSize)
      ? req.body.luggageSize
      : 'small') as LuggageSize;
    const notes = sanitizeText(req.body?.notes, 250);

    const out = await withDbLock((db) => {
      const ride = db.rides.find((r) => r.id === rideId);
      if (!ride) return { error: 'Ride not found.', status: 404 as const };
      if (ride.driverId === req.user!.id) {
        return { error: 'You cannot book a seat on your own ride.', status: 400 as const };
      }
      if (ride.status !== 'active') {
        return { error: 'This ride is no longer accepting bookings.', status: 400 as const };
      }

      const duplicate = db.bookings.some(
        (b) =>
          b.rideId === ride.id &&
          b.passengerId === req.user!.id &&
          (b.status === 'pending' || b.status === 'accepted')
      );
      if (duplicate) {
        return { error: 'You already have an active or pending booking for this ride.', status: 409 as const };
      }

      const allocation = canAllocateSeats(
        ride,
        db.bookings,
        pickupRouteIndex,
        dropoffRouteIndex,
        seatsRequested
      );
      if (!allocation.allowed) {
        return { error: allocation.reason || 'Insufficient seats for this route segment.', status: 409 as const };
      }

      const pickupStop = ride.stops[pickupRouteIndex];
      const dropoffStop = ride.stops[dropoffRouteIndex];
      const passengerDistanceKm = Math.max(
        1,
        distanceBetweenStopIndicesKm(ride.stops, pickupRouteIndex, dropoffRouteIndex)
      );

      const segmentOcc = getSegmentOccupancy(ride, db.bookings, ride.id);
      const maxOccupied = segmentOcc
        .slice(pickupRouteIndex, dropoffRouteIndex)
        .reduce((max, s) => Math.max(max, s.occupiedSeats), 0);

      // Server computes authoritative estimated contribution (never trust client price)
      const costBreakdown = calculateCostSharing({
        ride,
        passengerDistanceKm,
        seatsRequested,
        currentConfirmedPassengersOnSegment: maxOccupied,
        policy: db.costSharingPolicy,
      });

      const now = new Date().toISOString();
      const newBooking: Booking = {
        id: makeId('bkg'),
        rideId: ride.id,
        passengerId: req.user!.id,
        pickupLocation: pickupStop.name,
        dropoffLocation: dropoffStop.name,
        pickupCoords: pickupStop.coords,
        dropoffCoords: dropoffStop.coords,
        pickupRouteIndex,
        dropoffRouteIndex,
        passengerDistanceKm,
        seatsRequested,
        luggageSize,
        estimatedContribution: costBreakdown.estimatedPassengerContribution,
        status: 'pending',
        notes,
        createdAt: now,
        updatedAt: now,
      };

      db.bookings.unshift(newBooking);
      db.notifications.unshift({
        id: makeId('notif'),
        userId: ride.driverId,
        type: 'booking_request',
        title: 'New Seat Request',
        message: `${req.user!.fullName} requested ${seatsRequested} seat(s) for ${pickupStop.name} → ${dropoffStop.name}.`,
        relatedRideId: ride.id,
        relatedBookingId: newBooking.id,
        read: false,
        createdAt: now,
      });

      return { booking: newBooking, costBreakdown, status: 201 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    return res.status(201).json({ booking: out.booking, costBreakdown: out.costBreakdown });
  });

  app.patch('/api/bookings/:id/decision', authenticate, async (req: AuthedRequest, res) => {
    const bookingId = req.params.id;
    const decision = req.body?.decision === 'accepted' ? 'accepted' : req.body?.decision === 'rejected' ? 'rejected' : null;
    if (!decision) {
      return res.status(400).json({ error: 'Decision must be "accepted" or "rejected".' });
    }

    const out = await withDbLock((db) => {
      const booking = db.bookings.find((b) => b.id === bookingId);
      if (!booking) return { error: 'Booking not found.', status: 404 as const };

      const ride = db.rides.find((r) => r.id === booking.rideId);
      if (!ride) return { error: 'Associated ride not found.', status: 404 as const };

      if (ride.driverId !== req.user!.id && req.user!.role !== 'admin') {
        return { error: 'Only the ride provider can accept or reject booking requests.', status: 403 as const };
      }
      if (booking.status !== 'pending') {
        return { error: `Booking is already ${booking.status}.`, status: 400 as const };
      }

      if (decision === 'accepted') {
        const allocation = canAllocateSeats(
          ride,
          db.bookings,
          booking.pickupRouteIndex,
          booking.dropoffRouteIndex,
          booking.seatsRequested,
          booking.id
        );
        if (!allocation.allowed) {
          return { error: allocation.reason || 'Segment capacity exceeded.', status: 409 as const };
        }
      }

      const now = new Date().toISOString();
      booking.status = decision;
      booking.updatedAt = now;

      db.notifications.unshift({
        id: makeId('notif'),
        userId: booking.passengerId,
        type: decision === 'accepted' ? 'booking_accepted' : 'booking_rejected',
        title: decision === 'accepted' ? 'Booking Confirmed' : 'Booking Request Declined',
        message:
          decision === 'accepted'
            ? `Your seat for ${booking.pickupLocation} → ${booking.dropoffLocation} on ${ride.travelDate} (${ride.departureTime}) is confirmed.`
            : `Your request for ${booking.pickupLocation} → ${booking.dropoffLocation} on ${ride.travelDate} was declined.`,
        relatedRideId: ride.id,
        relatedBookingId: booking.id,
        read: false,
        createdAt: now,
      });

      return { booking, segmentOccupancies: getSegmentOccupancy(ride, db.bookings, ride.id), status: 200 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ booking: out.booking, segmentOccupancies: out.segmentOccupancies });
  });

  app.post('/api/bookings/:id/cancel', authenticate, async (req: AuthedRequest, res) => {
    const bookingId = req.params.id;
    const reason = sanitizeText(req.body?.reason, 200) || 'Cancelled by passenger.';

    const out = await withDbLock((db) => {
      const booking = db.bookings.find((b) => b.id === bookingId);
      if (!booking) return { error: 'Booking not found.', status: 404 as const };
      if (booking.passengerId !== req.user!.id && req.user!.role !== 'admin') {
        return { error: 'You cannot cancel another user’s booking.', status: 403 as const };
      }
      if (booking.status !== 'pending' && booking.status !== 'accepted') {
        return { error: `Cannot cancel a booking with status "${booking.status}".`, status: 400 as const };
      }

      const now = new Date().toISOString();
      const wasAccepted = booking.status === 'accepted';
      booking.status = 'cancelled';
      booking.cancelledBy = 'passenger';
      booking.cancellationReason = reason;
      booking.updatedAt = now;

      const ride = db.rides.find((r) => r.id === booking.rideId);
      if (ride) {
        db.notifications.unshift({
          id: makeId('notif'),
          userId: ride.driverId,
          type: 'booking_cancelled',
          title: wasAccepted ? 'Confirmed Seat Released' : 'Booking Request Withdrawn',
          message: `${req.user!.fullName} cancelled their ${booking.pickupLocation} → ${booking.dropoffLocation} booking (${reason}).`,
          relatedRideId: ride.id,
          relatedBookingId: booking.id,
          read: false,
          createdAt: now,
        });
      }

      return { booking, status: 200 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ booking: out.booking });
  });

  // ============================================================================
  // RECURRING SCHEDULES
  // ============================================================================
  app.get('/api/recurring', authenticate, (req: AuthedRequest, res) => {
    const db = readDb();
    res.json({
      schedules: db.recurringSchedules.filter((s) => s.driverId === req.user!.id),
    });
  });

  app.post('/api/recurring', authenticate, requireRole('provider', 'admin'), async (req: AuthedRequest, res) => {
    const body = req.body || {};
    const title = sanitizeText(body.title, 100);
    const startingLocation = sanitizeText(body.startingLocation, 120);
    const destination = sanitizeText(body.destination, 120);
    const weekdays: number[] = Array.isArray(body.weekdays)
      ? body.weekdays.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
      : [];
    const departureTime = sanitizeText(body.departureTime, 10);
    const expectedArrivalTime = sanitizeText(body.expectedArrivalTime, 10);
    const vehicleId = sanitizeText(body.vehicleId, 60);
    const availablePassengerSeats = Number(body.availablePassengerSeats ?? 2);

    if (!title || !startingLocation || !destination || weekdays.length === 0 || !departureTime) {
      return res.status(400).json({ error: 'Title, locations, weekdays, and departure time are required.' });
    }
    const startRes = resolvePlaceCoordinates(startingLocation);
    const destRes = resolvePlaceCoordinates(destination);
    if (!startRes || !destRes) {
      return res.status(400).json({ error: 'Could not resolve start or destination coordinates.' });
    }

    const out = await withDbLock((db) => {
      const vehicle = db.vehicles.find((v) => v.id === vehicleId && v.ownerId === req.user!.id);
      if (!vehicle) return { error: 'Selected vehicle not found.', status: 400 as const };

      const stops: RouteStop[] = [
        { name: startRes.name, coords: startRes.coords, orderIndex: 0 },
        { name: destRes.name, coords: destRes.coords, orderIndex: 1 },
      ];
      const schedule: RecurringSchedule = {
        id: makeId('rec'),
        driverId: req.user!.id,
        vehicleId: vehicle.id,
        title,
        startingLocation: startRes.name,
        destination: destRes.name,
        stops,
        weekdays,
        departureTime,
        expectedArrivalTime: expectedArrivalTime || departureTime,
        availablePassengerSeats: Math.min(vehicle.totalCapacity, Math.max(1, availablePassengerSeats)),
        luggageCapacity: 'medium',
        maxDetourKm: Number(body.maxDetourKm ?? 4),
        expenses: {
          fuelExpense: Number(body.fuelExpense ?? 200),
          tollExpense: Number(body.tollExpense ?? 0),
          otherExpense: 0,
          totalEstimatedExpense: Number(body.fuelExpense ?? 200) + Number(body.tollExpense ?? 0),
          expectedPerSeatContribution: Number(body.expectedPerSeatContribution ?? 60),
        },
        preferences: {
          intermediatePickupsAllowed: true,
          intermediateDropoffsAllowed: true,
          preferredPickupNotes: sanitizeText(body.preferredPickupNotes, 150),
          allowedDropoffNotes: sanitizeText(body.allowedDropoffNotes, 150),
          luggageRestrictions: 'Standard cabin bag',
          travelInstructions: 'Recurring commute schedule',
          specialPreferences: '',
        },
        paused: false,
        skippedDates: [],
        createdAt: new Date().toISOString(),
      };
      db.recurringSchedules.unshift(schedule);
      return { schedule, status: 201 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.status(201).json({ schedule: out.schedule });
  });

  app.patch('/api/recurring/:id', authenticate, async (req: AuthedRequest, res) => {
    const out = await withDbLock((db) => {
      const sched = db.recurringSchedules.find((s) => s.id === req.params.id && s.driverId === req.user!.id);
      if (!sched) return { error: 'Schedule not found.', status: 404 as const };
      if (typeof req.body?.paused === 'boolean') sched.paused = req.body.paused;
      if (typeof req.body?.skipDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.skipDate)) {
        if (!sched.skippedDates.includes(req.body.skipDate)) {
          sched.skippedDates.push(req.body.skipDate);
        }
      }
      return { schedule: sched, status: 200 as const };
    });
    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ schedule: out.schedule });
  });

  app.post('/api/recurring/:id/generate', authenticate, async (req: AuthedRequest, res) => {
    const out = await withDbLock((db) => {
      const sched = db.recurringSchedules.find((s) => s.id === req.params.id && s.driverId === req.user!.id);
      if (!sched) return { error: 'Schedule not found.', status: 404 as const };
      if (sched.paused) return { error: 'Schedule is currently paused.', status: 400 as const };

      const vehicle = db.vehicles.find((v) => v.id === sched.vehicleId);
      if (!vehicle) return { error: 'Vehicle not found.', status: 400 as const };

      const created: Ride[] = [];
      const now = new Date();
      for (let offset = 1; offset <= 7; offset++) {
        const d = new Date(now);
        d.setDate(d.getDate() + offset);
        if (!sched.weekdays.includes(d.getDay())) continue;
        const isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (sched.skippedDates.includes(isoDate)) continue;
        const alreadyExists = db.rides.some(
          (r) => r.recurringScheduleId === sched.id && r.travelDate === isoDate && r.status === 'active'
        );
        if (alreadyExists) continue;

        const ride: Ride = {
          id: makeId('ride'),
          driverId: sched.driverId,
          vehicleId: sched.vehicleId,
          startingLocation: sched.startingLocation,
          destination: sched.destination,
          stops: sched.stops,
          totalDistanceKm: Math.max(1, calculateRouteDistanceKm(sched.stops)),
          travelDate: isoDate,
          departureTime: sched.departureTime,
          expectedArrivalTime: sched.expectedArrivalTime,
          totalPassengerCapacity: vehicle.totalCapacity,
          availablePassengerSeats: sched.availablePassengerSeats,
          luggageCapacity: sched.luggageCapacity,
          maxDetourKm: sched.maxDetourKm,
          expenses: sched.expenses,
          preferences: sched.preferences,
          status: 'active',
          recurringScheduleId: sched.id,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        db.rides.unshift(ride);
        created.push(ride);
      }
      return { created, status: 201 as const };
    });
    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.status(201).json({ createdCount: out.created.length, rides: out.created });
  });

  // ============================================================================
  // REVIEWS, NOTIFICATIONS, SAVED ROUTES, REPORTS & CONTACT
  // ============================================================================
  app.get('/api/reviews/user/:userId', (req, res) => {
    const db = readDb();
    const list = db.reviews
      .filter((r) => r.revieweeId === req.params.userId)
      .map((r) => {
        const reviewer = db.users.find((u) => u.id === r.reviewerId);
        return { ...r, reviewerName: reviewer?.fullName || 'SeatSync Member' };
      });
    res.json({ reviews: list });
  });

  app.post('/api/reviews', authenticate, async (req: AuthedRequest, res) => {
    const bookingId = sanitizeText(req.body?.bookingId, 64);
    const rating = Number(req.body?.rating);
    const comment = sanitizeText(req.body?.comment, 400);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    const out = await withDbLock((db) => {
      const booking = db.bookings.find((b) => b.id === bookingId);
      if (!booking) return { error: 'Booking not found.', status: 404 as const };
      if (booking.passengerId !== req.user!.id) {
        return { error: 'Only the passenger on this booking can submit a review.', status: 403 as const };
      }
      if (booking.status !== 'completed') {
        return { error: 'Reviews can only be submitted after the trip is completed.', status: 400 as const };
      }
      if (booking.reviewSubmitted) {
        return { error: 'You have already reviewed this trip.', status: 409 as const };
      }
      const ride = db.rides.find((r) => r.id === booking.rideId);
      if (!ride) return { error: 'Ride not found.', status: 404 as const };

      const review: Review = {
        id: makeId('rev'),
        rideId: ride.id,
        bookingId: booking.id,
        reviewerId: req.user!.id,
        revieweeId: ride.driverId,
        rating,
        comment: comment || 'Great journey.',
        createdAt: new Date().toISOString(),
      };
      db.reviews.unshift(review);
      booking.reviewSubmitted = true;

      const driver = db.users.find((u) => u.id === ride.driverId);
      if (driver) {
        const driverReviews = db.reviews.filter((r) => r.revieweeId === driver.id);
        driver.reviewCount = driverReviews.length;
        driver.averageRating =
          Math.round((driverReviews.reduce((s, r) => s + r.rating, 0) / driverReviews.length) * 10) / 10;
      }

      return { review, status: 201 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.status(201).json({ review: out.review });
  });

  app.get('/api/notifications', authenticate, (req: AuthedRequest, res) => {
    const db = readDb();
    const list = db.notifications.filter((n) => n.userId === req.user!.id).slice(0, 40);
    res.json({ notifications: list });
  });

  app.patch('/api/notifications/:id/read', authenticate, async (req: AuthedRequest, res) => {
    await withDbLock((db) => {
      const n = db.notifications.find((item) => item.id === req.params.id && item.userId === req.user!.id);
      if (n) n.read = true;
    });
    res.json({ ok: true });
  });

  app.patch('/api/notifications/read-all', authenticate, async (req: AuthedRequest, res) => {
    await withDbLock((db) => {
      for (const n of db.notifications) {
        if (n.userId === req.user!.id) n.read = true;
      }
    });
    res.json({ ok: true });
  });

  app.get('/api/saved-routes', authenticate, (req: AuthedRequest, res) => {
    const db = readDb();
    res.json({ routes: db.savedRoutes.filter((r) => r.userId === req.user!.id) });
  });

  app.post('/api/saved-routes', authenticate, async (req: AuthedRequest, res) => {
    const label = sanitizeText(req.body?.label, 80) || 'Saved Commute';
    const pickupLocation = sanitizeText(req.body?.pickupLocation, 120);
    const destination = sanitizeText(req.body?.destination, 120);
    const preferredTime = sanitizeText(req.body?.preferredTime, 10) || '08:30';
    if (!pickupLocation || !destination) {
      return res.status(400).json({ error: 'Pickup and destination are required.' });
    }

    const saved = await withDbLock((db) => {
      const route = {
        id: makeId('saved'),
        userId: req.user!.id,
        label,
        pickupLocation,
        destination,
        preferredTime,
        createdAt: new Date().toISOString(),
      };
      db.savedRoutes.unshift(route);
      return route;
    });

    res.status(201).json({ route: saved });
  });

  app.delete('/api/saved-routes/:id', authenticate, async (req: AuthedRequest, res) => {
    await withDbLock((db) => {
      db.savedRoutes = db.savedRoutes.filter(
        (r) => !(r.id === req.params.id && r.userId === req.user!.id)
      );
    });
    res.json({ ok: true });
  });

  app.post('/api/reports', authenticate, async (req: AuthedRequest, res) => {
    const reportedUserId = sanitizeText(req.body?.reportedUserId, 64);
    const rideId = sanitizeText(req.body?.rideId, 64) || undefined;
    const category = (['behavior', 'safety', 'no_show', 'pricing_dispute', 'fraud', 'other'].includes(
      req.body?.category
    )
      ? req.body.category
      : 'other') as Report['category'];
    const description = sanitizeText(req.body?.description, 500);
    const alsoBlock = Boolean(req.body?.alsoBlock);

    if (!reportedUserId || !description) {
      return res.status(400).json({ error: 'Reported user and description are required.' });
    }

    const report = await withDbLock((db) => {
      const now = new Date().toISOString();
      const item: Report = {
        id: makeId('rep'),
        reporterId: req.user!.id,
        reportedUserId,
        rideId,
        category,
        description,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };
      db.reports.unshift(item);

      if (alsoBlock) {
        const me = db.users.find((u) => u.id === req.user!.id);
        if (me && !me.blockedUserIds.includes(reportedUserId)) {
          me.blockedUserIds.push(reportedUserId);
        }
      }
      return item;
    });

    res.status(201).json({ report });
  });

  app.post('/api/contact', rateLimit(10, 60_000), async (req, res) => {
    const name = sanitizeText(req.body?.name, 100);
    const email = sanitizeText(req.body?.email, 120);
    const subject = sanitizeText(req.body?.subject, 140);
    const message = sanitizeText(req.body?.message, 1000);

    if (!name || !isValidEmail(email) || !message) {
      return res.status(400).json({ error: 'Name, valid email, and message are required.' });
    }

    await withDbLock((db) => {
      db.contactSubmissions.unshift({
        id: makeId('msg'),
        name,
        email,
        subject: subject || 'General Inquiry',
        message,
        createdAt: new Date().toISOString(),
      });
    });

    res.status(201).json({ message: 'Thank you for contacting SeatSync. Your message has been recorded.' });
  });

  // ============================================================================
  // ADMINISTRATOR PORTAL (Env Passcode or First-Run Atomic Claim + Strict RBAC)
  // ============================================================================
  app.get('/api/admin/status', (_req, res) => {
    const db = readDb();
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const claimed = Boolean(db.adminCredentialHash);
    res.json({
      adminConfigured: envConfigured || claimed,
      envConfigured,
    });
  });

  app.post('/api/admin/claim', rateLimit(10, 60_000), async (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      return res.status(403).json({ error: 'Admin passcode is managed via server environment configuration.' });
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (passcode.length < 8) {
      return res.status(400).json({ error: 'Admin passcode must be at least 8 characters.' });
    }

    const out = await withDbLock((db) => {
      if (db.adminCredentialHash) {
        return { error: 'Admin access has already been claimed.', status: 409 as const };
      }
      db.adminCredentialHash = hashPassword(passcode);
      const adminUser = db.users.find((u) => u.role === 'admin');
      if (!adminUser) return { error: 'Admin account record missing.', status: 500 as const };
      const token = signSessionToken(adminUser.id, 'admin');
      return { user: toPublicUser(adminUser), token, status: 201 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.status(201).json({ user: out.user, token: out.token });
  });

  app.post('/api/admin/login', rateLimit(20, 60_000), (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode) {
      return res.status(400).json({ error: 'Admin passcode is required.' });
    }

    const db = readDb();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let authorized = false;

    if (envPasscode) {
      const a = Buffer.from(passcode, 'utf8');
      const b = Buffer.from(envPasscode, 'utf8');
      authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (db.adminCredentialHash) {
      authorized = verifyPassword(passcode, db.adminCredentialHash);
    } else {
      return res.status(400).json({ error: 'Admin access has not been claimed yet.' });
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Invalid administrator passcode.' });
    }

    const adminUser = db.users.find((u) => u.role === 'admin');
    if (!adminUser) {
      return res.status(500).json({ error: 'Admin account not found.' });
    }
    const token = signSessionToken(adminUser.id, 'admin');
    return res.json({ user: toPublicUser(adminUser), token });
  });

  app.get('/api/admin/overview', authenticate, requireRole('admin'), (_req, res) => {
    const db = readDb();
    const providers = db.users.filter((u) => u.role === 'provider');
    const seekers = db.users.filter((u) => u.role === 'seeker');
    const activeRides = db.rides.filter((r) => r.status === 'active');
    const completedRides = db.rides.filter((r) => r.status === 'completed');
    const cancelledRides = db.rides.filter((r) => r.status === 'cancelled');

    res.json({
      stats: {
        totalUsers: db.users.filter((u) => u.role !== 'admin').length,
        totalProviders: providers.length,
        totalSeekers: seekers.length,
        totalRides: db.rides.length,
        activeRides: activeRides.length,
        completedRides: completedRides.length,
        cancelledRides: cancelledRides.length,
        totalBookings: db.bookings.length,
        pendingVerifications: db.verificationRequests.filter((v) => v.status === 'pending').length,
        openReports: db.reports.filter((r) => r.status === 'open' || r.status === 'under_review').length,
      },
      users: db.users.filter((u) => u.role !== 'admin').map(toPublicUser),
      rides: db.rides,
      verificationRequests: db.verificationRequests.map((vr) => {
        const user = db.users.find((u) => u.id === vr.userId);
        return { ...vr, userName: user?.fullName || 'Unknown', userEmail: user?.email || '' };
      }),
      reports: db.reports.map((rep) => {
        const reporter = db.users.find((u) => u.id === rep.reporterId);
        const reported = db.users.find((u) => u.id === rep.reportedUserId);
        return {
          ...rep,
          reporterName: reporter?.fullName || 'Unknown',
          reportedName: reported?.fullName || 'Unknown',
        };
      }),
      costSharingPolicy: db.costSharingPolicy,
      contactSubmissions: db.contactSubmissions,
    });
  });

  app.patch('/api/admin/users/:id/suspend', authenticate, requireRole('admin'), async (req, res) => {
    const suspended = Boolean(req.body?.suspended);
    const out = await withDbLock((db) => {
      const target = db.users.find((u) => u.id === req.params.id && u.role !== 'admin');
      if (!target) return { error: 'User not found.', status: 404 as const };
      target.suspended = suspended;
      return { user: toPublicUser(target), status: 200 as const };
    });
    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ user: out.user });
  });

  app.patch('/api/admin/verifications/:id', authenticate, requireRole('admin'), async (req, res) => {
    const status = req.body?.status === 'verified' ? 'verified' : req.body?.status === 'rejected' ? 'rejected' : null;
    const notes = sanitizeText(req.body?.notes, 200);
    if (!status) return res.status(400).json({ error: 'Status must be verified or rejected.' });

    const out = await withDbLock((db) => {
      const vr = db.verificationRequests.find((item) => item.id === req.params.id);
      if (!vr) return { error: 'Verification request not found.', status: 404 as const };
      const now = new Date().toISOString();
      vr.status = status;
      vr.reviewerNotes = notes;
      vr.updatedAt = now;

      const user = db.users.find((u) => u.id === vr.userId);
      if (user) {
        user.verificationStatus = status;
        db.notifications.unshift({
          id: makeId('notif'),
          userId: user.id,
          type: 'verification_update',
          title: status === 'verified' ? 'Verification Approved' : 'Verification Needs Attention',
          message:
            status === 'verified'
              ? `Your ${vr.documentType.replace('_', ' ')} verification was approved by an administrator.`
              : `Your ${vr.documentType.replace('_', ' ')} verification was rejected${notes ? `: ${notes}` : '.'}`,
          read: false,
          createdAt: now,
        });
      }
      if (vr.vehicleId) {
        const vehicle = db.vehicles.find((v) => v.id === vr.vehicleId);
        if (vehicle) vehicle.verificationStatus = status;
      }

      return { verificationRequest: vr, status: 200 as const };
    });

    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ verificationRequest: out.verificationRequest });
  });

  app.patch('/api/admin/reports/:id', authenticate, requireRole('admin'), async (req, res) => {
    const status = ['open', 'under_review', 'resolved', 'dismissed'].includes(req.body?.status)
      ? req.body.status
      : null;
    const adminNotes = sanitizeText(req.body?.adminNotes, 300);
    if (!status) return res.status(400).json({ error: 'Invalid report status.' });

    const out = await withDbLock((db) => {
      const rep = db.reports.find((r) => r.id === req.params.id);
      if (!rep) return { error: 'Report not found.', status: 404 as const };
      rep.status = status;
      rep.adminNotes = adminNotes;
      rep.updatedAt = new Date().toISOString();
      return { report: rep, status: 200 as const };
    });
    if ('error' in out) return res.status(out.status).json({ error: out.error });
    res.json({ report: out.report });
  });

  app.patch('/api/admin/cost-policy', authenticate, requireRole('admin'), async (req, res) => {
    const includeDriverInSplit =
      typeof req.body?.includeDriverInSplit === 'boolean' ? req.body.includeDriverInSplit : true;
    const allowTollSplitting =
      typeof req.body?.allowTollSplitting === 'boolean' ? req.body.allowTollSplitting : true;
    const maxContributionPerKmInr = Math.max(1, Math.min(50, Number(req.body?.maxContributionPerKmInr ?? 12)));
    const platformPolicyNote = sanitizeText(req.body?.platformPolicyNote, 300);

    const policy = await withDbLock((db) => {
      db.costSharingPolicy = {
        includeDriverInSplit,
        allowTollSplitting,
        maxContributionPerKmInr,
        platformPolicyNote: platformPolicyNote || db.costSharingPolicy.platformPolicyNote,
        updatedAt: new Date().toISOString(),
      };
      return db.costSharingPolicy;
    });
    res.json({ policy });
  });

  // ============================================================================
  // VITE / STATIC SPA SERVING
  // ============================================================================
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SeatSync server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SeatSync server:', err);
  process.exit(1);
});
