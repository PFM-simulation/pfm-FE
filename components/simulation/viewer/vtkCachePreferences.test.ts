import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_VTK_CACHE_PREFERENCES,
  VTK_CACHE_LEGACY_PREFERENCES_STORAGE_KEY,
  VTK_CACHE_PREFERENCES_STORAGE_KEY,
  getVtkCacheContentEntryBudget,
  getVtkCacheMaxMultiplier,
  getVtkCacheWindowCapacity,
  normalizeVtkCachePreferences,
  readVtkCachePreferences,
  writeVtkCachePreferences,
} from './vtkCachePreferences';

describe('vtkCachePreferences', () => {
  it('normalizes interval and multiplier to the supported integer ranges', () => {
    expect(normalizeVtkCachePreferences({
      interval: -3.2,
      multiplier: 99.8,
    }, 31)).toEqual({
      interval: 1,
      multiplier: 31,
    });
  });

  it('derives a safe multiplier limit from the shared cache entry budget', () => {
    expect(getVtkCacheMaxMultiplier(1)).toBe(500);
    expect(getVtkCacheMaxMultiplier(2)).toBe(63);
    expect(getVtkCacheMaxMultiplier(4)).toBe(31);
    expect(getVtkCacheMaxMultiplier(4, 320)).toBe(2);
  });

  it('migrates the previous directional preference to a symmetric multiplier', () => {
    const storage = {
      getItem: vi.fn((key: string) => (
        key === VTK_CACHE_LEGACY_PREFERENCES_STORAGE_KEY
          ? JSON.stringify({ previousSteps: 2, nextSteps: 7 })
          : null
      )),
    };

    expect(readVtkCachePreferences(storage)).toEqual({
      interval: 1,
      multiplier: 7,
    });
  });

  it('writes only the normalized interval and multiplier contract', () => {
    const storage = { setItem: vi.fn() };

    writeVtkCachePreferences(storage, {
      interval: 4.9,
      multiplier: 999,
    });

    expect(storage.setItem).toHaveBeenCalledWith(
      VTK_CACHE_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        interval: 4,
        multiplier: getVtkCacheMaxMultiplier(),
      }),
    );
  });

  it('falls back when stored JSON cannot be parsed', () => {
    expect(readVtkCachePreferences({ getItem: () => '{invalid' }))
      .toEqual(DEFAULT_VTK_CACHE_PREFERENCES);
  });

  it('derives capacity from the symmetric cache multiplier', () => {
    expect(getVtkCacheWindowCapacity({ interval: 3, multiplier: 8 })).toBe(17);
    expect(getVtkCacheWindowCapacity({ interval: 1, multiplier: -4 })).toBe(1);
  });

  it('expands only the single-viewer cache budget for multiplier 500', () => {
    expect(getVtkCacheContentEntryBudget(1, { interval: 1, multiplier: 500 }))
      .toBe(16_016);
    expect(getVtkCacheContentEntryBudget(2, { interval: 1, multiplier: 63 }))
      .toBe(4096);
    expect(getVtkCacheContentEntryBudget(4, { interval: 1, multiplier: 31 }))
      .toBe(4096);
  });
});
