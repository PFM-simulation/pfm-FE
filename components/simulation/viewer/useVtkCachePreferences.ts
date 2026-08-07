'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  DEFAULT_VTK_CACHE_PREFERENCES,
  VTK_CACHE_PREFERENCES_STORAGE_KEY,
  normalizeVtkCacheInterval,
  normalizeVtkCacheMultiplier,
  readVtkCachePreferences,
  writeVtkCachePreferences,
  type VtkCachePreferences,
} from './vtkCachePreferences';

export interface UseVtkCachePreferencesResult {
  preferences: VtkCachePreferences;
  setInterval: (interval: number) => void;
  setMultiplier: (multiplier: number) => void;
}

function getBrowserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useVtkCachePreferences(): UseVtkCachePreferencesResult {
  const [preferences, setPreferences] = useState<VtkCachePreferences>(
    DEFAULT_VTK_CACHE_PREFERENCES,
  );

  useEffect(() => {
    setPreferences(readVtkCachePreferences(getBrowserStorage()));

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== VTK_CACHE_PREFERENCES_STORAGE_KEY) return;
      setPreferences(readVtkCachePreferences(getBrowserStorage()));
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const updatePreferences = useCallback((
    update: (current: VtkCachePreferences) => VtkCachePreferences,
  ) => {
    setPreferences(current => {
      const next = update(current);
      const storage = getBrowserStorage();
      if (storage) {
        try {
          writeVtkCachePreferences(storage, next);
        } catch {
          // Keep the in-memory preference when browser storage is unavailable.
        }
      }
      return next;
    });
  }, []);

  const setInterval = useCallback((interval: number) => {
    updatePreferences(current => ({
      ...current,
      interval: normalizeVtkCacheInterval(interval, current.interval),
    }));
  }, [updatePreferences]);

  const setMultiplier = useCallback((multiplier: number) => {
    updatePreferences(current => ({
      ...current,
      multiplier: normalizeVtkCacheMultiplier(multiplier, current.multiplier),
    }));
  }, [updatePreferences]);

  return {
    preferences,
    setInterval,
    setMultiplier,
  };
}
