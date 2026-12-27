import React from 'react';
import { RouteStop } from '../lib/types';
import { RouteMap3D } from './RouteMap3D';

interface RouteMapCanvasProps {
  stops: RouteStop[];
  passengerPickup?: { name: string; lat: number; lng: number } | null;
  passengerDropoff?: { name: string; lat: number; lng: number } | null;
  matchedPickupStopName?: string;
  matchedDropoffStopName?: string;
  maxDetourKm?: number;
  heightClass?: string;
  compact?: boolean;
}

/**
 * RouteMapCanvas now renders the interactive WebGL 3D Navigation Map (RouteMap3D)
 * with full corridor visualization, animated vehicle progression, camera controls,
 * and automatic software-WebGL compatibility.
 */
export function RouteMapCanvas(props: RouteMapCanvasProps) {
  return <RouteMap3D {...props} />;
}
