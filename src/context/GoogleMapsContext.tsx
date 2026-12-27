import React, { createContext, useContext } from 'react';

const GoogleMapsEnabledContext = createContext<boolean>(false);

export const GoogleMapsEnabledProvider = GoogleMapsEnabledContext.Provider;

export function useGoogleMapsEnabled(): boolean {
  return useContext(GoogleMapsEnabledContext);
}
