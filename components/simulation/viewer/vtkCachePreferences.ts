export const VTK_CACHE_PREFERENCES_STORAGE_KEY = 'pfm.vtk.cache-preferences.v2';
export const VTK_CACHE_LEGACY_PREFERENCES_STORAGE_KEY = 'pfm.vtk.cache-preferences.v1';
export const VTK_CACHE_DEFAULT_INTERVAL = 1;
export const VTK_CACHE_DEFAULT_MULTIPLIER = 5;
export const VTK_CACHE_MAX_MULTIPLIER = 100;

// Root와 piece XML payload는 browser memory LRU에 저장한다. 응답의 byte metadata를
// 합산해 cache를 제한하며 entry 개수는 용량 판단에 사용하지 않는다.
const MEBIBYTE = 1024 * 1024;

export const VTK_CACHE_BROWSER_BYTE_BUDGET = 250 * MEBIBYTE;
export const VTK_CACHE_BROWSER_CLEANUP_TARGET_BYTES = 200 * MEBIBYTE;
export const VTK_CACHE_BACKGROUND_WARM_TARGET_BYTES = 200 * MEBIBYTE;

export interface VtkCachePreferences {
  interval: number;
  multiplier: number;
}

export const DEFAULT_VTK_CACHE_PREFERENCES: VtkCachePreferences = {
  interval: VTK_CACHE_DEFAULT_INTERVAL,
  multiplier: VTK_CACHE_DEFAULT_MULTIPLIER,
};

type CachePreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function getVtkCacheMaxMultiplier(): number {
  return VTK_CACHE_MAX_MULTIPLIER;
}

export function normalizeVtkCacheInterval(
  value: unknown,
  fallback = VTK_CACHE_DEFAULT_INTERVAL,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;

  return Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(value)));
}

export function normalizeVtkCacheMultiplier(
  value: unknown,
  fallback = VTK_CACHE_DEFAULT_MULTIPLIER,
  maxMultiplier = VTK_CACHE_MAX_MULTIPLIER,
): number {
  const normalizedMaximum = Number.isFinite(maxMultiplier)
    ? Math.min(
      VTK_CACHE_MAX_MULTIPLIER,
      Math.max(0, Math.trunc(maxMultiplier)),
    )
    : VTK_CACHE_MAX_MULTIPLIER;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return Math.min(normalizedMaximum, Math.max(0, Math.trunc(fallback)));
  }

  return Math.min(normalizedMaximum, Math.max(0, Math.trunc(value)));
}

export function normalizeVtkCachePreferences(
  value: unknown,
  maxMultiplier = VTK_CACHE_MAX_MULTIPLIER,
): VtkCachePreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      interval: VTK_CACHE_DEFAULT_INTERVAL,
      multiplier: normalizeVtkCacheMultiplier(
        VTK_CACHE_DEFAULT_MULTIPLIER,
        0,
        maxMultiplier,
      ),
    };
  }

  const preferences = value as Partial<VtkCachePreferences> & {
    previousSteps?: unknown;
    nextSteps?: unknown;
  };
  const legacyMultiplier = Math.max(
    typeof preferences.previousSteps === 'number' ? preferences.previousSteps : 0,
    typeof preferences.nextSteps === 'number' ? preferences.nextSteps : 0,
  );
  const multiplier = preferences.multiplier ?? (
    'previousSteps' in preferences || 'nextSteps' in preferences
      ? legacyMultiplier
      : VTK_CACHE_DEFAULT_MULTIPLIER
  );

  return {
    interval: normalizeVtkCacheInterval(
      preferences.interval,
      VTK_CACHE_DEFAULT_INTERVAL,
    ),
    multiplier: normalizeVtkCacheMultiplier(
      multiplier,
      VTK_CACHE_DEFAULT_MULTIPLIER,
      maxMultiplier,
    ),
  };
}

export function getVtkCacheWindowCapacity(preferences: VtkCachePreferences): number {
  const normalized = normalizeVtkCachePreferences(preferences);
  return normalized.multiplier * 2 + 1;
}

export function readVtkCachePreferences(
  storage: Pick<CachePreferenceStorage, 'getItem'> | null,
): VtkCachePreferences {
  if (!storage) return { ...DEFAULT_VTK_CACHE_PREFERENCES };

  try {
    const serialized = storage.getItem(VTK_CACHE_PREFERENCES_STORAGE_KEY)
      ?? storage.getItem(VTK_CACHE_LEGACY_PREFERENCES_STORAGE_KEY);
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
