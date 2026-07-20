import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_VTK_CACHE_PREFERENCES,
  VTK_CACHE_MAX_STEPS_PER_DIRECTION,
  VTK_CACHE_PREFERENCES_STORAGE_KEY,
  getVtkCacheWindowCapacity,
  normalizeVtkCachePreferences,
  readVtkCachePreferences,
  writeVtkCachePreferences,
} from './vtkCachePreferences';

describe('vtkCachePreferences', () => {
  it('clamps each cache direction to the supported integer range', () => {
    expect(normalizeVtkCachePreferences({
      previousSteps: -3.2,
      nextSteps: 99.8,
    })).toEqual({
      previousSteps: 0,
      nextSteps: VTK_CACHE_MAX_STEPS_PER_DIRECTION,
    });
  });

  it('uses direction defaults for malformed stored values', () => {
    const storage = {
      getItem: vi.fn(() => JSON.stringify({
        previousSteps: 'many',
        nextSteps: 3,
      })),
    };

    expect(readVtkCachePreferences(storage)).toEqual({
      previousSteps: DEFAULT_VTK_CACHE_PREFERENCES.previousSteps,
      nextSteps: 3,
    });
  });

  it('writes only the normalized preference contract', () => {
    const storage = { setItem: vi.fn() };

    writeVtkCachePreferences(storage, {
      previousSteps: 4.9,
      nextSteps: 100,
    });

    expect(storage.setItem).toHaveBeenCalledWith(
      VTK_CACHE_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        previousSteps: 4,
        nextSteps: VTK_CACHE_MAX_STEPS_PER_DIRECTION,
      }),
    );
  });

  it('falls back when stored JSON cannot be parsed', () => {
    expect(readVtkCachePreferences({ getItem: () => '{invalid' }))
      .toEqual(DEFAULT_VTK_CACHE_PREFERENCES);
  });

  it('derives capacity from previous, current, and next timesteps', () => {
    expect(getVtkCacheWindowCapacity({ previousSteps: 2, nextSteps: 8 })).toBe(11);
    expect(getVtkCacheWindowCapacity({ previousSteps: -4, nextSteps: 99 })).toBe(11);
  });
});
