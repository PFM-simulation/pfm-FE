import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  REDUCED_MOTION_MEDIA_QUERY,
  usePrefersReducedMotion,
} from './use-prefers-reduced-motion';

describe('usePrefersReducedMotion', () => {
  let matches = false;
  let changeListener: (() => void) | undefined;

  beforeEach(() => {
    matches = false;
    changeListener = undefined;

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        get matches() {
          return matches;
        },
        media: query,
        onchange: null,
        addEventListener: (_event: string, listener: () => void) => {
          changeListener = listener;
        },
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('updates without a reload when the OS preference changes', () => {
    const { result } = renderHook(() => usePrefersReducedMotion());

    expect(window.matchMedia).toHaveBeenCalledWith(REDUCED_MOTION_MEDIA_QUERY);
    expect(result.current).toBe(false);

    act(() => {
      matches = true;
      changeListener?.();
    });

    expect(result.current).toBe(true);

    act(() => {
      matches = false;
      changeListener?.();
    });

    expect(result.current).toBe(false);
  });
});
