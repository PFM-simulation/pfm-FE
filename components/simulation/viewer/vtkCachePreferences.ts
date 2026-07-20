export const VTK_CACHE_PREFERENCES_STORAGE_KEY = 'pfm.vtk.cache-preferences.v1';
export const VTK_CACHE_DEFAULT_PREVIOUS_STEPS = 5;
export const VTK_CACHE_DEFAULT_NEXT_STEPS = 5;
export const VTK_CACHE_MAX_STEPS_PER_DIRECTION = 10;

export interface VtkCachePreferences {
  previousSteps: number;
  nextSteps: number;
}

export const DEFAULT_VTK_CACHE_PREFERENCES: VtkCachePreferences = {
  previousSteps: VTK_CACHE_DEFAULT_PREVIOUS_STEPS,
  nextSteps: VTK_CACHE_DEFAULT_NEXT_STEPS,
};

type CachePreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function clampVtkCacheStepCount(
  value: unknown,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;

  return Math.min(
    VTK_CACHE_MAX_STEPS_PER_DIRECTION,
    Math.max(0, Math.trunc(value)),
  );
}

export function normalizeVtkCachePreferences(value: unknown): VtkCachePreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_VTK_CACHE_PREFERENCES };
  }

  const preferences = value as Partial<VtkCachePreferences>;
  return {
    previousSteps: clampVtkCacheStepCount(
      preferences.previousSteps,
      VTK_CACHE_DEFAULT_PREVIOUS_STEPS,
    ),
    nextSteps: clampVtkCacheStepCount(
      preferences.nextSteps,
      VTK_CACHE_DEFAULT_NEXT_STEPS,
    ),
  };
}

export function getVtkCacheWindowCapacity(preferences: VtkCachePreferences): number {
  const normalized = normalizeVtkCachePreferences(preferences);
  return normalized.previousSteps + 1 + normalized.nextSteps;
}

export function readVtkCachePreferences(
  storage: Pick<CachePreferenceStorage, 'getItem'> | null,
): VtkCachePreferences {
  if (!storage) return { ...DEFAULT_VTK_CACHE_PREFERENCES };

  try {
    const serialized = storage.getItem(VTK_CACHE_PREFERENCES_STORAGE_KEY);
    if (!serialized) return { ...DEFAULT_VTK_CACHE_PREFERENCES };
    return normalizeVtkCachePreferences(JSON.parse(serialized));
  } catch {
    return { ...DEFAULT_VTK_CACHE_PREFERENCES };
  }
}

export function writeVtkCachePreferences(
  storage: Pick<CachePreferenceStorage, 'setItem'>,
  preferences: VtkCachePreferences,
) {
  const normalized = normalizeVtkCachePreferences(preferences);
  storage.setItem(
    VTK_CACHE_PREFERENCES_STORAGE_KEY,
    JSON.stringify(normalized),
  );
}
