import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getResultFieldTimestepContent,
  listResultFieldTimesteps,
} from '@/lib/api/results';
import {
  getSlidingTimestepWindow,
  useVtkTimestepCache,
} from './useVtkTimestepCache';

vi.mock('@/lib/api/results', () => ({
  getResultFieldTimestepContent: vi.fn(),
  listResultFieldTimesteps: vi.fn(),
}));

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

describe('getSlidingTimestepWindow', () => {
  it('keeps only the current timestep +/- radius range', () => {
    expect(getSlidingTimestepWindow([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 7, 5))
      .toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('deduplicates and sorts timesteps before applying the window', () => {
    expect(getSlidingTimestepWindow([8, 3, 5, 5, 2, 20], 5, 3))
      .toEqual([2, 3, 5, 8]);
  });

  it('returns an empty window when there is no committed current timestep', () => {
    expect(getSlidingTimestepWindow([1, 2, 3], null, 5)).toEqual([]);
  });
});

describe('useVtkTimestepCache', () => {
  const listTimestepsMock = vi.mocked(listResultFieldTimesteps);
  const getContentMock = vi.mocked(getResultFieldTimestepContent);
  const metadataResponse = {
    user_uuid: 'user-1',
    simulation_id: 'simulation-1',
    field: 'phase',
    total_timesteps: 1,
    timesteps: [7],
    first_timestep: 7,
    last_timestep: 7,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    listTimestepsMock.mockResolvedValue(metadataResponse);
    getContentMock.mockResolvedValue({
      user_uuid: 'user-1',
      simulation_id: 'simulation-1',
      field: 'phase',
      timestep: 7,
      filename: 'phase_7.pvtr',
      content: '<VTKFile />',
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: 11,
      piece_files: [],
      total_piece_files: 0,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not rewrite the cache when the current sliding window is already represented', async () => {
    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(7);
    });

    expect(result.current.cacheWindow).toEqual([7]);
    expect(result.current.cachedTimesteps).toEqual([7]);
    expect(listTimestepsMock).toHaveBeenCalledTimes(1);
    expect(getContentMock).toHaveBeenCalledTimes(1);
  });

  it('keeps silent metadata refresh in the background without setting pending state', async () => {
    const initialRefresh = createDeferred<typeof metadataResponse>();
    const backgroundRefresh = createDeferred<typeof metadataResponse>();
    listTimestepsMock.mockReturnValueOnce(initialRefresh.promise);

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.metadataPending).toBe(true);
    });

    await act(async () => {
      initialRefresh.resolve(metadataResponse);
    });

    await waitFor(() => {
      expect(result.current.metadataPending).toBe(false);
    });

    listTimestepsMock.mockReturnValueOnce(backgroundRefresh.promise);
    await act(async () => {
      void result.current.refreshMetadata({ silent: true });
      await Promise.resolve();
    });

    expect(listTimestepsMock).toHaveBeenCalledTimes(2);
    expect(result.current.metadataPending).toBe(false);

    await act(async () => {
      backgroundRefresh.resolve(metadataResponse);
    });
  });
});
