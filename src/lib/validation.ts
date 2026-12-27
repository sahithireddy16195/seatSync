import { LuggageSize, RouteStop } from './types';

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/[\s\-()+]/g, '');
  return digits.length >= 10 && digits.length <= 15 && /^\d+$/.test(digits);
}

export function sanitizeText(input: unknown, maxLength = 300): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[<>]/g, '').trim().slice(0, maxLength);
}

export interface RideValidationInput {
  startingLocation: string;
  destination: string;
  stops: RouteStop[];
  travelDate: string;
  departureTime: string;
  expectedArrivalTime: string;
  totalPassengerCapacity: number;
  availablePassengerSeats: number;
  luggageCapacity: LuggageSize;
  maxDetourKm: number;
  fuelExpense: number;
  tollExpense: number;
  otherExpense: number;
  expectedPerSeatContribution: number;
  now?: Date;
}

export function validateRideInput(input: RideValidationInput): { valid: boolean; error?: string } {
  const start = input.startingLocation.trim();
  const dest = input.destination.trim();

  if (!start || !dest) {
    return { valid: false, error: 'Starting location and final destination are required.' };
  }

  if (start.toLowerCase() === dest.toLowerCase()) {
    return { valid: false, error: 'Starting location and final destination must be different.' };
  }

  if (!Array.isArray(input.stops) || input.stops.length < 2) {
    return { valid: false, error: 'At least a starting stop and destination stop with coordinates are required.' };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.travelDate)) {
    return { valid: false, error: 'Travel date must be a valid YYYY-MM-DD date.' };
  }

  if (!/^\d{2}:\d{2}$/.test(input.departureTime)) {
    return { valid: false, error: 'Departure time must be a valid HH:mm time.' };
  }

  const now = input.now ?? new Date();
  const departureDateTime = new Date(`${input.travelDate}T${input.departureTime}:00`);
  if (Number.isNaN(departureDateTime.getTime())) {
    return { valid: false, error: 'Travel date or departure time is invalid.' };
  }

  // Disallow posting journeys in the past (with a 5-minute clock tolerance)
  if (departureDateTime.getTime() < now.getTime() - 5 * 60 * 1000) {
    return { valid: false, error: 'Cannot post a ride in the past. Please choose a future date and time.' };
  }

  if (input.expectedArrivalTime && /^\d{2}:\d{2}$/.test(input.expectedArrivalTime)) {
    const arrivalDateTime = new Date(`${input.travelDate}T${input.expectedArrivalTime}:00`);
    if (arrivalDateTime.getTime() <= departureDateTime.getTime()) {
      return { valid: false, error: 'Expected arrival time must be after departure time.' };
    }
  }

  if (!Number.isInteger(input.totalPassengerCapacity) || input.totalPassengerCapacity < 1 || input.totalPassengerCapacity > 8) {
    return { valid: false, error: 'Total passenger capacity must be between 1 and 8.' };
  }

  if (!Number.isInteger(input.availablePassengerSeats) || input.availablePassengerSeats < 1) {
    return { valid: false, error: 'Available passenger seats must be at least 1.' };
  }

  if (input.availablePassengerSeats > input.totalPassengerCapacity) {
    return { valid: false, error: 'Available seats cannot exceed total vehicle passenger capacity.' };
  }

  if (!Number.isFinite(input.maxDetourKm) || input.maxDetourKm < 0 || input.maxDetourKm > 50) {
    return { valid: false, error: 'Maximum acceptable detour must be between 0 and 50 km.' };
  }

  if (
    input.fuelExpense < 0 ||
    input.tollExpense < 0 ||
    input.otherExpense < 0 ||
    input.expectedPerSeatContribution < 0
  ) {
    return { valid: false, error: 'Expenses and contributions must be non-negative.' };
  }

  return { valid: true };
}
