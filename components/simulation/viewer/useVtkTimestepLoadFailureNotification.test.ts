import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useVtkTimestepLoadFailureNotification } from './useVtkTimestepLoadFailureNotification';

describe('useVtkTimestepLoadFailureNotification', () => {
  it('reports the selected failed timestep without replacing the selection', () => {
    const onFailure = vi.fn();
    const { rerender } = renderHook(
      ({ currentTimestep, currentEntryStatus }) => (
        useVtkTimestepLoadFailureNotification({
          currentTimestep,
          currentEntryStatus,
          onFailure,
        })
      ),
      {
        initialProps: {
          currentTimestep: 3 as number | null,
          currentEntryStatus: 'ready' as 'loading' | 'ready' | 'error' | null,
        },
      },
    );

    rerender({ currentTimestep: 12, currentEntryStatus: 'error' });
    rerender({ currentTimestep: 12, currentEntryStatus: 'error' });

    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(onFailure).toHaveBeenCalledWith(12);
  });

  it('reports a repeated failure after the selected timestep is retried', () => {
    const onFailure = vi.fn();
    const { rerender } = renderHook(
      ({ currentTimestep, currentEntryStatus }) => (
        useVtkTimestepLoadFailureNotification({
          currentTimestep,
          currentEntryStatus,
          onFailure,
        })
      ),
      {
        initialProps: {
          currentTimestep: 12 as number | null,
          currentEntryStatus: 'error' as 'loading' | 'ready' | 'error' | null,
        },
      },
    );

    rerender({ currentTimestep: 12, currentEntryStatus: 'loading' });
    rerender({ currentTimestep: 12, currentEntryStatus: 'error' });

    expect(onFailure).toHaveBeenCalledTimes(2);
    expect(onFailure).toHaveBeenNthCalledWith(1, 12);
    expect(onFailure).toHaveBeenNthCalledWith(2, 12);
  });
});
