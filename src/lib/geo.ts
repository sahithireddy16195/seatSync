import { Coordinates, KnownPlace, RouteStop } from './types';

export const KNOWN_PLACES: KnownPlace[] = [
  { id: 'kukatpally', name: 'Kukatpally', area: 'North-West Corridor', city: 'Hyderabad', coords: { lat: 17.4849, lng: 78.4138 } },
  { id: 'miyapur', name: 'Miyapur', area: 'NH65 Metro Terminal', city: 'Hyderabad', coords: { lat: 17.4968, lng: 78.3614 } },
  { id: 'jntu', name: 'JNTU College', area: 'KPHB Phase 1', city: 'Hyderabad', coords: { lat: 17.4986, lng: 78.3891 } },
  { id: 'kphb', name: 'KPHB Colony', area: 'Kukatpally Housing Board', city: 'Hyderabad', coords: { lat: 17.4932, lng: 78.4017 } },
  { id: 'nizampet', name: 'Nizampet', area: 'Bachupally Link', city: 'Hyderabad', coords: { lat: 17.5152, lng: 78.3847 } },
  { id: 'moosapet', name: 'Moosapet', area: 'Balanagar Junction', city: 'Hyderabad', coords: { lat: 17.4694, lng: 78.4262 } },
  { id: 'erragadda', name: 'Erragadda', area: 'ESI Hospital Corridor', city: 'Hyderabad', coords: { lat: 17.4547, lng: 78.4362 } },
  { id: 'sr-nagar', name: 'SR Nagar', area: 'Sanjeeva Reddy Nagar', city: 'Hyderabad', coords: { lat: 17.4437, lng: 78.4445 } },
  { id: 'ameerpet', name: 'Ameerpet', area: 'Central Interchange', city: 'Hyderabad', coords: { lat: 17.4375, lng: 78.4483 } },
  { id: 'jubilee-hills', name: 'Jubilee Hills', area: 'Checkpost Road', city: 'Hyderabad', coords: { lat: 17.4285, lng: 78.4126 } },
  { id: 'madhapur', name: 'Madhapur', area: 'HITEC Main Road', city: 'Hyderabad', coords: { lat: 17.4483, lng: 78.3915 } },
  { id: 'hitec-city', name: 'HITEC City', area: 'Cyber Towers', city: 'Hyderabad', coords: { lat: 17.4435, lng: 78.3772 } },
  { id: 'kondapur', name: 'Kondapur', area: 'Botanical Garden Rd', city: 'Hyderabad', coords: { lat: 17.4622, lng: 78.3568 } },
  { id: 'gachibowli', name: 'Gachibowli', area: 'Outer Ring Rd Junction', city: 'Hyderabad', coords: { lat: 17.4401, lng: 78.3489 } },
  { id: 'financial-district', name: 'Financial District', area: 'Nanakramguda', city: 'Hyderabad', coords: { lat: 17.4198, lng: 78.3401 } },
  { id: 'banjara-hills', name: 'Banjara Hills', area: 'Road No. 12', city: 'Hyderabad', coords: { lat: 17.4156, lng: 78.4347 } },
  { id: 'begumpet', name: 'Begumpet', area: 'Greenlands Flyover', city: 'Hyderabad', coords: { lat: 17.4441, lng: 78.4626 } },
  { id: 'secunderabad', name: 'Secunderabad', area: 'Clock Tower / Station', city: 'Hyderabad', coords: { lat: 17.4399, lng: 78.4983 } },
  { id: 'uppal', name: 'Uppal', area: 'East Ring Corridor', city: 'Hyderabad', coords: { lat: 17.4058, lng: 78.5591 } },
  { id: 'lb-nagar', name: 'LB Nagar', area: 'South-East Ring Rd', city: 'Hyderabad', coords: { lat: 17.3457, lng: 78.5522 } },
  { id: 'shamshabad', name: 'Shamshabad Airport', area: 'RGIA Corridor', city: 'Hyderabad', coords: { lat: 17.2403, lng: 78.4294 } },
];

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function calculateRouteDistanceKm(stops: RouteStop[]): number {
  if (stops.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    total += haversineDistanceKm(stops[i].coords, stops[i + 1].coords);
  }
  return Math.round(total * 100) / 100;
}

export function distanceBetweenStopIndicesKm(
  stops: RouteStop[],
  startIdx: number,
  endIdx: number
): number {
  if (stops.length < 2 || startIdx >= endIdx) return 0;
  const clampedStart = Math.max(0, startIdx);
  const clampedEnd = Math.min(stops.length - 1, endIdx);
  let total = 0;
  for (let i = clampedStart; i < clampedEnd; i++) {
    total += haversineDistanceKm(stops[i].coords, stops[i + 1].coords);
  }
  return Math.round(total * 100) / 100;
}

/**
 * Resolves a location query string against the known coordinate catalog,
 * or accepts an explicit "lat,lng" coordinate pair.
 */
export function resolvePlaceCoordinates(
  query: string,
  explicitCoords?: Coordinates
): { name: string; coords: Coordinates; resolvedFromCatalog: boolean } | null {
  if (explicitCoords && Number.isFinite(explicitCoords.lat) && Number.isFinite(explicitCoords.lng)) {
    return {
      name: query.trim() || `${explicitCoords.lat.toFixed(4)}, ${explicitCoords.lng.toFixed(4)}`,
      coords: explicitCoords,
      resolvedFromCatalog: false,
    };
  }

  const trimmed = query.trim();
  if (!trimmed) return null;

  // Support manual "lat, lng" entry
  const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {
        name: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        coords: { lat, lng },
        resolvedFromCatalog: false,
      };
    }
  }

  const lower = trimmed.toLowerCase();
  const exact = KNOWN_PLACES.find((p) => p.name.toLowerCase() === lower || p.id === lower);
  if (exact) {
    return { name: exact.name, coords: exact.coords, resolvedFromCatalog: true };
  }

  const partial = KNOWN_PLACES.find(
    (p) =>
      p.name.toLowerCase().includes(lower) ||
      lower.includes(p.name.toLowerCase()) ||
      p.area.toLowerCase().includes(lower)
  );
  if (partial) {
    return { name: partial.name, coords: partial.coords, resolvedFromCatalog: true };
  }

  return null;
}

/**
 * Projects a geographic point onto a polyline segment [A, B] using local flat-earth scaling
 * around the midpoint latitude. Returns shortest distance in km and parameter t in [0, 1].
 */
export function distancePointToSegmentKm(
  point: Coordinates,
  a: Coordinates,
  b: Coordinates
): { distanceKm: number; t: number; projected: Coordinates } {
  const meanLatRad = toRad((a.lat + b.lat) / 2);
  const kmPerDegLat = 110.574;
  const kmPerDegLng = 111.32 * Math.cos(meanLatRad);

  const ax = 0;
  const ay = 0;
  const bx = (b.lng - a.lng) * kmPerDegLng;
  const by = (b.lat - a.lat) * kmPerDegLat;
  const px = (point.lng - a.lng) * kmPerDegLng;
  const py = (point.lat - a.lat) * kmPerDegLat;

  const abLenSq = bx * bx + by * by;
  let t = 0;
  if (abLenSq > 1e-9) {
    t = Math.max(0, Math.min(1, (px * bx + py * by) / abLenSq));
  }

  const projX = ax + t * bx;
  const projY = ay + t * by;
  const dx = px - projX;
  const dy = py - projY;

  return {
    distanceKm: Math.round(Math.sqrt(dx * dx + dy * dy) * 100) / 100,
    t,
    projected: {
      lat: a.lat + t * (b.lat - a.lat),
      lng: a.lng + t * (b.lng - a.lng),
    },
  };
}

/**
 * Finds the nearest point along an ordered route's stops and segments.
 * Returns fractional route position (0..stops.length-1), nearest stop index for segment booking,
 * and perpendicular distance in km.
 */
export function projectPointOntoRoute(
  point: Coordinates,
  stops: RouteStop[]
): {
  nearestStopIndex: number;
  fractionalPosition: number;
  distanceKm: number;
  nearestStop: RouteStop;
} {
  if (stops.length === 0) {
    throw new Error('Route must have at least one stop');
  }
  if (stops.length === 1) {
    return {
      nearestStopIndex: 0,
      fractionalPosition: 0,
      distanceKm: haversineDistanceKm(point, stops[0].coords),
      nearestStop: stops[0],
    };
  }

  // First evaluate distance to every segment
  let bestDist = Infinity;
  let bestFractional = 0;

  for (let i = 0; i < stops.length - 1; i++) {
    const res = distancePointToSegmentKm(point, stops[i].coords, stops[i + 1].coords);
    if (res.distanceKm < bestDist) {
      bestDist = res.distanceKm;
      bestFractional = i + res.t;
    }
  }

  // Also determine nearest discrete stop index for clean segment indexing
  let nearestStopIdx = 0;
  let nearestStopDist = Infinity;
  for (let i = 0; i < stops.length; i++) {
    const d = haversineDistanceKm(point, stops[i].coords);
    if (d < nearestStopDist) {
      nearestStopDist = d;
      nearestStopIdx = i;
    }
  }

  return {
    nearestStopIndex: nearestStopIdx,
    fractionalPosition: bestFractional,
    distanceKm: bestDist,
    nearestStop: stops[nearestStopIdx],
  };
}
