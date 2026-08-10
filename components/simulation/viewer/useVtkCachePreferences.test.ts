import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  VTK_CACHE_MAX_MULTIPLIER,
  VTK_CACHE_PREFERENCES_STORAGE_KEY,
} from './vtkCachePreferences';
import { useVtkCachePreferences } from './useVtkCachePreferences';

describe('useVtkCachePreferences', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('restores and persists browser-local cache preferences', async () => {
    localStorage.setItem(VTK_CACHE_PREFERENCES_STORAGE_KEY, JSON.stringify({
      interval: 2,
      multiplier: 7,
    }));

    const { result } = renderHook(() => useVtkCachePreferences());

    await waitFor(() => {
      expect(result.current.preferences).toEqual({ interval: 2, multiplier: 7 });
    });

    act(() => {
      result.current.setInterval(8);
      result.current.setMultiplier(999);
    });

    expect(result.current.preferences).toEqual({
      interval: 8,
      multiplier: VTK_CACHE_MAX_MULTIPLIER,
    });
    expect(JSON.parse(localStorage.getItem(VTK_CACHE_PREFERENCES_STORAGE_KEY) ?? '{}'))
      .toEqual(result.current.preferences);
  });

  it('updates when another browser context changes the saved preference', async () => {
    const { result } = renderHook(() => useVtkCachePreferences());
    localStorage.setItem(VTK_CACHE_PREFERENCES_STORAGE_KEY, JSON.stringify({
      interval: 3,
      multiplier: 9,
    }));

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', {
        key: VTK_CACHE_PREFERENCES_STORAGE_KEY,
      }));
    });

    await waitFor(() => {
      expect(result.current.preferences).toEqual({ interval: 3, multiplier: 9 });
    });
  });
});
