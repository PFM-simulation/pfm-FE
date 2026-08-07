export const VTK_CACHE_PREFERENCES_STORAGE_KEY = 'pfm.vtk.cache-preferences.v2';
export const VTK_CACHE_LEGACY_PREFERENCES_STORAGE_KEY = 'pfm.vtk.cache-preferences.v1';
export const VTK_CACHE_DEFAULT_INTERVAL = 1;
export const VTK_CACHE_DEFAULT_MULTIPLIER = 5;
export const VTK_CACHE_SINGLE_VIEWER_MAX_MULTIPLIER = 500;
export const VTK_CACHE_MAX_MULTIPLIER = VTK_CACHE_SINGLE_VIEWER_MAX_MULTIPLIER;

// VTR content는 localStorage가 아닌 browser memory LRU cache에 저장한다. 실제 메모리
// quota는 브라우저가 노출하지 않으므로 앱이 보수적인 entry budget을 강제한다.
export const VTK_CACHE_BROWSER_ENTRY_BUDGET = 4096;
// base field, root/full-piece response, custom field supplemental source가 같은 timestep에서
// cache key를 나눠 쓰는 경우를 위해 pane별 timestep 하나에 최대 16 entry를 예약한다.
export const VTK_CACHE_RESOURCE_VARIANTS_PER_TIMESTEP = 16;

export interface VtkCachePreferences {
  interval: number;
  multiplier: number;
}

export const DEFAULT_VTK_CACHE_PREFERENCES: VtkCachePreferences = {
  interval: VTK_CACHE_DEFAULT_INTERVAL,
  multiplier: VTK_CACHE_DEFAULT_MULTIPLIER,
};

type CachePreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function getVtkCacheMaxMultiplier(
  paneCount = 1,
  maxContentEntries = VTK_CACHE_BROWSER_ENTRY_BUDGET,
): number {
  const normalizedPaneCount = Number.isFinite(paneCount)
    ? Math.max(1, Math.trunc(paneCount))
    : 1;
  const normalizedEntryBudget = Number.isFinite(maxContentEntries)
    ? Math.max(1, Math.trunc(maxContentEntries))
    : VTK_CACHE_BROWSER_ENTRY_BUDGET;
  if (normalizedPaneCount === 1) {
    return VTK_CACHE_SINGLE_VIEWER_MAX_MULTIPLIER;
  }

  const entriesPerCachedTimestep = (
    normalizedPaneCount * VTK_CACHE_RESOURCE_VARIANTS_PER_TIMESTEP
  );
  const timestepCapacity = Math.floor(normalizedEntryBudget / entriesPerCachedTimestep);

  return Math.max(0, Math.floor((timestepCapacity - 1) / 2));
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

export function getVtkCacheContentEntryBudget(
  paneCount: number,
  preferences: VtkCachePreferences,
): number {
  const normalizedPaneCount = Number.isFinite(paneCount)
    ? Math.max(1, Math.trunc(paneCount))
    : 1;
  if (normalizedPaneCount !== 1) return VTK_CACHE_BROWSER_ENTRY_BUDGET;

  return Math.max(
    VTK_CACHE_BROWSER_ENTRY_BUDGET,
    getVtkCacheWindowCapacity(preferences) * VTK_CACHE_RESOURCE_VARIANTS_PER_TIMESTEP,
  );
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
