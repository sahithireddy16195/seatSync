import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Car, Compass, Layers, Map as MapIcon, Navigation, Pause, Play, RotateCcw } from 'lucide-react';
import { useGoogleMapsEnabled } from '../context/GoogleMapsContext';
import { Coordinates, RouteStop } from '../lib/types';

export interface RouteMap3DProps {
  stops: RouteStop[];
  passengerPickup?: { name: string; lat: number; lng: number } | null;
  passengerDropoff?: { name: string; lat: number; lng: number } | null;
  matchedPickupStopName?: string;
  matchedDropoffStopName?: string;
  maxDetourKm?: number;
  heightClass?: string;
  compact?: boolean;
  onStopSelect?: (stopName: string) => void;
}

type MapMode = 'roadmap' | 'hybrid' | 'terrain';

interface MapMarkerItem {
  id: string;
  title: string;
  roleLabel: string;
  coords: Coordinates;
  badgeType: 'start' | 'stop' | 'end' | 'pickup' | 'dropoff' | 'matched';
  orderNumber?: number;
}

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  source: 'routes-api' | 'direct-corridor';
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

const DEFAULT_HYDERABAD_CENTER: Coordinates = { lat: 17.458, lng: 78.415 };

function serializePoint(point: Coordinates): string {
  return `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|OverQuota/i.test(msg);
}

function interpolateAlongPath(path: Coordinates[], t: number): Coordinates {
  if (path.length === 0) return DEFAULT_HYDERABAD_CENTER;
  if (path.length === 1) return path[0];
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (path.length - 1);
  const idx = Math.min(path.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = path[idx];
  const b = path[idx + 1];
  return {
    lat: a.lat + (b.lat - a.lat) * frac,
    lng: a.lng + (b.lng - a.lng) * frac,
  };
}

interface CorridorOverlayProps {
  stops: RouteStop[];
  allPoints: Coordinates[];
  mapType: MapMode;
  recenterSignal: number;
  onRouteResolved: (summary: RouteSummary | null, path: Coordinates[], viewport: google.maps.LatLngBounds | null) => void;
}

function CorridorRouteOverlay({
  stops,
  allPoints,
  mapType,
  recenterSignal,
  onRouteResolved,
}: CorridorOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const lastViewportRef = useRef<google.maps.LatLngBounds | null>(null);

  const stopsRef = useRef(stops);
  const allPointsRef = useRef(allPoints);
  const onRouteResolvedRef = useRef(onRouteResolved);

  useEffect(() => {
    stopsRef.current = stops;
    allPointsRef.current = allPoints;
    onRouteResolvedRef.current = onRouteResolved;
  });

  const stopsKey = stops.map((s) => `${s.name}@${serializePoint(s.coords)}`).join('|');
  const pointsKey = allPoints.map(serializePoint).join('|');
  const strokeColor = mapType === 'hybrid' ? '#34D399' : '#0F766E';

  const fitBoundsToPoints = useCallback(
    (targetMap: google.maps.Map, viewport?: google.maps.LatLngBounds | null) => {
      if (viewport) {
        targetMap.fitBounds(viewport, { top: 84, right: 44, bottom: 44, left: 44 });
        return;
      }
      const pts = allPointsRef.current;
      if (pts.length === 0) return;
      if (pts.length === 1) {
        targetMap.setCenter(pts[0]);
        targetMap.setZoom(13);
        return;
      }
      const bounds = new google.maps.LatLngBounds();
      pts.forEach((pt) => bounds.extend(pt));
      targetMap.fitBounds(bounds, { top: 84, right: 44, bottom: 44, left: 44 });
    },
    []
  );

  // Re-style existing polylines if user switches between Roadmap and Satellite
  useEffect(() => {
    polylinesRef.current.forEach((polyline, idx) => {
      if (idx === 0 && polylinesRef.current.length > 1) {
        polyline.setOptions({ strokeColor: '#18181B', strokeWeight: 9, strokeOpacity: 0.35 });
      } else {
        polyline.setOptions({ strokeColor });
      }
    });
  }, [strokeColor]);

  // Handle manual Re-center button
  useEffect(() => {
    if (!map || recenterSignal === 0) return;
    fitBoundsToPoints(map, lastViewportRef.current);
  }, [map, recenterSignal, fitBoundsToPoints]);

  // Compute road route via modern Routes API (Route.computeRoutes) with strict loop prevention
  useEffect(() => {
    if (!map) return;

    const currentStops = stopsRef.current;
    const currentPoints = allPointsRef.current;

    if (currentStops.length < 2) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      lastViewportRef.current = null;
      fitBoundsToPoints(map, null);
      onRouteResolvedRef.current(null, currentPoints, null);
      return;
    }

    if (!routesLib) {
      return;
    }

    const requestKey = `${stopsKey}::${pointsKey}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    const drawFallbackCorridor = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      const fallbackPath = currentStops.map((s) => s.coords);
      const casing = new google.maps.Polyline({
        path: fallbackPath,
        strokeColor: '#18181B',
        strokeOpacity: 0.45,
        strokeWeight: 8,
        map,
      });
      const line = new google.maps.Polyline({
        path: fallbackPath,
        strokeColor,
        strokeOpacity: 0.95,
        strokeWeight: 5,
        map,
      });
      polylinesRef.current = [casing, line];
      lastViewportRef.current = null;
      fitBoundsToPoints(map, null);
      onRouteResolvedRef.current(null, fallbackPath, null);
    };

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const originStop = currentStops[0];
      const destStop = currentStops[currentStops.length - 1];
      const intermediateStops = currentStops.slice(1, -1);

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originStop.coords,
        destination: destStop.coords,
        ...(intermediateStops.length > 0
          ? { intermediates: intermediateStops.map((stop) => ({ location: stop.coords })) }
          : {}),
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          drawFallbackCorridor();
          return;
        }

        const primaryRoute = routes[0];
        const created = primaryRoute.createPolylines();
        created.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeOpacity: 0.96,
            strokeWeight: 6,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = created;

        const bounds = primaryRoute.viewport ?? null;
        lastViewportRef.current = bounds;
        fitBoundsToPoints(map, bounds);

        const extractedPath: Coordinates[] = (primaryRoute.path ?? []).map((pt) => {
          const raw = pt as unknown as { lat: number | (() => number); lng: number | (() => number) };
          return {
            lat: typeof raw.lat === 'function' ? raw.lat() : Number(raw.lat),
            lng: typeof raw.lng === 'function' ? raw.lng() : Number(raw.lng),
          };
        });

        const routePath = extractedPath.length >= 2 ? extractedPath : currentStops.map((s) => s.coords);
        onRouteResolvedRef.current(
          {
            distanceMeters: primaryRoute.distanceMeters ?? 0,
            durationMillis: primaryRoute.durationMillis ?? 0,
            source: 'routes-api',
          },
          routePath,
          bounds
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Google Maps Route.computeRoutes error:', err);
        drawFallbackCorridor();
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, stopsKey, pointsKey, strokeColor, fitBoundsToPoints]);

  // Clean up polylines on unmount
  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

export function RouteMap3D({
  stops,
  passengerPickup,
  passengerDropoff,
  matchedPickupStopName,
  matchedDropoffStopName,
  maxDetourKm,
  heightClass = 'h-72 sm:h-80',
  compact = false,
  onStopSelect,
}: RouteMap3DProps) {
  const mapsEnabled = useGoogleMapsEnabled();
  const apiStatus = useApiLoadingStatus();

  const [mapType, setMapType] = useState<MapMode>('roadmap');
  const [isPlaying, setIsPlaying] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routePath, setRoutePath] = useState<Coordinates[]>([]);
  const [carProgress, setCarProgress] = useState(0.18);

  const allPoints = useMemo(() => {
    const pts: Coordinates[] = stops.map((s) => s.coords);
    if (passengerPickup) pts.push({ lat: passengerPickup.lat, lng: passengerPickup.lng });
    if (passengerDropoff) pts.push({ lat: passengerDropoff.lat, lng: passengerDropoff.lng });
    return pts;
  }, [stops, passengerPickup, passengerDropoff]);

  const initialCenter = useMemo<Coordinates>(() => {
    if (allPoints.length === 0) return DEFAULT_HYDERABAD_CENTER;
    const sum = allPoints.reduce(
      (acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }),
      { lat: 0, lng: 0 }
    );
    return {
      lat: sum.lat / allPoints.length,
      lng: sum.lng / allPoints.length,
    };
  }, [allPoints]);

  const markers = useMemo<MapMarkerItem[]>(() => {
    const list: MapMarkerItem[] = stops.map((s, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === stops.length - 1;
      const isMatched = s.name === matchedPickupStopName || s.name === matchedDropoffStopName;
      const badgeType: MapMarkerItem['badgeType'] = isStart
        ? 'start'
        : isEnd
          ? 'end'
          : isMatched
            ? 'matched'
            : 'stop';

      const roleLabel =
        s.name === matchedPickupStopName
          ? 'Matched Pickup Stop'
          : s.name === matchedDropoffStopName
            ? 'Matched Drop-off Stop'
            : isStart
              ? 'Route Origin'
              : isEnd
                ? 'Final Destination'
                : `Intermediate Stop ${idx + 1}`;

      return {
        id: `stop-${idx}-${s.name}`,
        title: s.name,
        roleLabel,
        coords: s.coords,
        badgeType,
        orderNumber: idx + 1,
      };
    });

    if (passengerPickup) {
      list.push({
        id: 'passenger-pickup',
        title: `Pickup: ${passengerPickup.name}`,
        roleLabel: 'Passenger Pickup Point',
        coords: { lat: passengerPickup.lat, lng: passengerPickup.lng },
        badgeType: 'pickup',
      });
    }
    if (passengerDropoff) {
      list.push({
        id: 'passenger-dropoff',
        title: `Drop-off: ${passengerDropoff.name}`,
        roleLabel: 'Passenger Drop-off Point',
        coords: { lat: passengerDropoff.lat, lng: passengerDropoff.lng },
        badgeType: 'dropoff',
      });
    }

    return list;
  }, [stops, matchedPickupStopName, matchedDropoffStopName, passengerPickup, passengerDropoff]);

  const selectedMarker = useMemo(
    () => markers.find((m) => m.id === selectedMarkerId) ?? null,
    [markers, selectedMarkerId]
  );

  // Animate simulated shared car smoothly along the computed Google Maps road path
  const activeAnimationPath = useMemo(
    () => (routePath.length >= 2 ? routePath : stops.map((s) => s.coords)),
    [routePath, stops]
  );

  useEffect(() => {
    if (!isPlaying || activeAnimationPath.length < 2) return;
    const timer = window.setInterval(() => {
      setCarProgress((prev) => (prev + 0.012) % 1);
    }, 140);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeAnimationPath.length]);

  const carPosition = useMemo(
    () => (activeAnimationPath.length >= 2 ? interpolateAlongPath(activeAnimationPath, carProgress) : null),
    [activeAnimationPath, carProgress]
  );

  const handleRouteResolved = useCallback(
    (summary: RouteSummary | null, path: Coordinates[]) => {
      setRouteSummary(summary);
      setRoutePath(path);
    },
    []
  );

  if (allPoints.length === 0) {
    return (
      <div
        className={`${heightClass} rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-center text-sm text-stone-500 px-6 text-center`}
      >
        Add route stops to preview the corridor on Google Maps.
      </div>
    );
  }

  const mapsFailed =
    !mapsEnabled ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div
      className="rounded-xl border border-stone-200 bg-white overflow-hidden shadow-xs"
      data-testid="route-map-3d"
    >
      {/* Top Map Header */}
      {!compact && (
        <div className="px-4 py-2.5 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-stone-900 inline-flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-[#0F766E]" />
            Corridor route map
            {maxDetourKm !== undefined ? ` · Max detour ${maxDetourKm} km` : ''}
          </span>
          <span className="text-stone-500 tabular-nums">
            {selectedMarker
              ? selectedMarker.title
              : routeSummary
                ? `${(routeSummary.distanceMeters / 1000).toFixed(1)} km · ${Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min drive`
                : 'Drag to pan · Click pins for stop info'}
          </span>
        </div>
      )}

      {/* Map Viewport + Top-Left Control Dock */}
      <div className={`relative w-full ${heightClass} bg-stone-100 overflow-hidden`}>
        {mapsFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center text-stone-600 space-y-2 bg-stone-50">
            <Compass className="w-7 h-7 text-[#0F766E]" />
            <p className="text-sm font-semibold text-stone-900">Google Maps unavailable right now</p>
            <p className="text-xs text-stone-500 max-w-sm">
              {stops.map((s) => s.name).join(' → ')}
            </p>
          </div>
        ) : (
          <>
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={initialCenter}
              defaultZoom={12}
              mapTypeId={mapType}
              gestureHandling="greedy"
              disableDefaultUI={false}
              mapTypeControl={false}
              streetViewControl={false}
              fullscreenControl={false}
              zoomControl={true}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
              style={{ width: '100%', height: '100%' }}
              onClick={() => setSelectedMarkerId(null)}
            >
              <CorridorRouteOverlay
                stops={stops}
                allPoints={allPoints}
                mapType={mapType}
                recenterSignal={recenterSignal}
                onRouteResolved={(summary, path) => handleRouteResolved(summary, path)}
              />

              {markers.map((marker) => {
                const pinColors =
                  marker.badgeType === 'start'
                    ? { bg: '#18181B', border: '#FFFFFF', glyph: '#FFFFFF' }
                    : marker.badgeType === 'end'
                      ? { bg: '#0F766E', border: '#FFFFFF', glyph: '#FFFFFF' }
                      : marker.badgeType === 'pickup'
                        ? { bg: '#059669', border: '#FFFFFF', glyph: '#FFFFFF' }
                        : marker.badgeType === 'dropoff'
                          ? { bg: '#D97706', border: '#FFFFFF', glyph: '#FFFFFF' }
                          : marker.badgeType === 'matched'
                            ? { bg: '#0284C7', border: '#FFFFFF', glyph: '#FFFFFF' }
                            : { bg: '#44403C', border: '#FFFFFF', glyph: '#FFFFFF' };

                const glyphText =
                  marker.badgeType === 'pickup'
                    ? 'P'
                    : marker.badgeType === 'dropoff'
                      ? 'D'
                      : marker.orderNumber
                        ? String(marker.orderNumber)
                        : '•';

                return (
                  <AdvancedMarker
                    key={marker.id}
                    position={marker.coords}
                    title={marker.title}
                    onClick={() => {
                      setSelectedMarkerId(marker.id);
                      onStopSelect?.(marker.title);
                    }}
                  >
                    <Pin
                      background={pinColors.bg}
                      borderColor={pinColors.border}
                      glyphColor={pinColors.glyph}
                      glyphText={glyphText}
                      scale={marker.badgeType === 'start' || marker.badgeType === 'end' ? 1.1 : 0.95}
                    />
                  </AdvancedMarker>
                );
              })}

              {carPosition && (
                <AdvancedMarker position={carPosition} title="Active SeatSync Vehicle" zIndex={30}>
                  <div className="w-7 h-7 rounded-full bg-stone-900 border-2 border-white shadow-md flex items-center justify-center text-[#34D399]">
                    <Car className="w-3.5 h-3.5" />
                  </div>
                </AdvancedMarker>
              )}

              {selectedMarker && (
                <InfoWindow
                  position={selectedMarker.coords}
                  maxWidth={240}
                  onCloseClick={() => setSelectedMarkerId(null)}
                >
                  <div className="text-stone-900 p-0.5 space-y-1">
                    <div className="text-[11px] font-semibold text-[#0F766E]">
                      {selectedMarker.roleLabel}
                    </div>
                    <div className="text-xs font-bold text-stone-900">{selectedMarker.title}</div>
                    <div className="text-[11px] text-stone-500 tabular-nums">
                      {selectedMarker.coords.lat.toFixed(4)}, {selectedMarker.coords.lng.toFixed(4)}
                    </div>
                    {routeSummary && (
                      <div className="text-[11px] text-stone-700 pt-1 border-t border-stone-200">
                        Corridor: {(routeSummary.distanceMeters / 1000).toFixed(1)} km ·{' '}
                        {Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min
                      </div>
                    )}
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>

            {/* Compact Top-Left Control Dock */}
            <div className="absolute top-3 left-3 z-10 flex items-center gap-1 p-1 rounded-lg bg-white/95 border border-stone-200 shadow-sm max-w-[92%] overflow-x-auto">
              {(
                [
                  { id: 'roadmap', label: 'Map', icon: MapIcon },
                  { id: 'hybrid', label: 'Satellite', icon: Layers },
                  { id: 'terrain', label: 'Terrain', icon: Compass },
                ] as const
              ).map((mode) => {
                const Icon = mode.icon;
                const active = mapType === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setMapType(mode.id)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0F766E] text-white'
                        : 'text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {mode.label}
                  </button>
                );
              })}

              <span className="w-px h-4 bg-stone-200 mx-0.5 shrink-0" aria-hidden="true" />

              <button
                type="button"
                aria-label={isPlaying ? 'Pause route vehicle animation' : 'Play route vehicle animation'}
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-stone-700 hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-3 h-3 text-[#0F766E]" />
                ) : (
                  <Play className="w-3 h-3 text-[#0F766E]" />
                )}
                {isPlaying ? 'Pause' : 'Play'}
              </button>

              <button
                type="button"
                aria-label="Re-center Google Map"
                onClick={() => setRecenterSignal((n) => n + 1)}
                className="p-1 rounded-md text-stone-600 hover:text-[#0F766E] hover:bg-stone-100 shrink-0 cursor-pointer"
                title="Re-center route"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Bottom Legend Bar */}
      <div className="px-4 py-2 border-t border-stone-200 bg-[#FAFAF9] flex flex-wrap items-center justify-between gap-3 text-[11px] text-stone-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-stone-900 inline-block" /> Origin
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] inline-block" /> Route / Destination
          </span>
          {passengerPickup && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> Pickup
            </span>
          )}
          {passengerDropoff && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" /> Drop-off
            </span>
          )}
        </div>
        <span className="text-stone-500">
          Live Google Maps routing
        </span>
      </div>
    </div>
  );
}
