'use client';

import { createContext, useContext, type ReactNode } from 'react';

const VisualizationDownloadAvailabilityContext = createContext(true);

/** Limits optional visualization exports without changing the Integrated CSV API flow. */
export function VisualizationDownloadAvailabilityProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <VisualizationDownloadAvailabilityContext.Provider value={enabled}>
    {children}
  </VisualizationDownloadAvailabilityContext.Provider>;
}

export function useVisualizationDownloadAvailability(): boolean {
  return useContext(VisualizationDownloadAvailabilityContext);
}
