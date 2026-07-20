'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  DEFAULT_VTK_CACHE_PREFERENCES,
  VTK_CACHE_PREFERENCES_STORAGE_KEY,
  clampVtkCacheStepCount,
  readVtkCachePreferences,
  writeVtkCachePreferences,
  type VtkCachePreferences,
} from './vtkCachePreferences';

export interface UseVtkCachePreferencesResult {
  preferences: VtkCachePreferences;
  setPreviousSteps: (steps: number) => void;
  setNextSteps: (steps: number) => void;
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

  const setPreviousSteps = useCallback((steps: number) => {
    updatePreferences(current => ({
      ...current,
      previousSteps: clampVtkCacheStepCount(steps, current.previousSteps),
    }));
  }, [updatePreferences]);

  const setNextSteps = useCallback((steps: number) => {
    updatePreferences(current => ({
      ...current,
      nextSteps: clampVtkCacheStepCount(steps, current.nextSteps),
    }));
  }, [updatePreferences]);

  return {
    preferences,
    setPreviousSteps,
    setNextSteps,
  };
}
