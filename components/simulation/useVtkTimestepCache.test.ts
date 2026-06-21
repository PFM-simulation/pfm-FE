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
      physical_time: null,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the current timestep before requesting surrounding buffer timesteps after render prefetch', async () => {
    const currentContent = createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>();
    const bufferedMetadata = {
      ...metadataResponse,
      total_timesteps: 5,
      timesteps: [7, 8, 9, 10, 11],
      first_timestep: 7,
      last_timestep: 11,
    };

    listTimestepsMock.mockResolvedValueOnce(bufferedMetadata);
    getContentMock.mockImplementation(async (_resultId, _fieldName, timestep) => {
      if (timestep === 7) {
        return currentContent.promise;
      }

      return {
        user_uuid: 'user-1',
        simulation_id: 'simulation-1',
        field: 'phase',
        timestep,
        filename: `phase_${timestep}.pvtr`,
        content: `<VTKFile timestep="${timestep}" />`,
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        size_bytes: 22,
        piece_files: [],
        total_piece_files: 0,
        physical_time: null,
      };
    });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheRadius: 4,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledTimes(1);
    });

    expect(getContentMock).toHaveBeenCalledWith('result-1', 'phase', 7, expect.objectContaining({
      includePieces: true,
    }));
    expect(result.current.loadingTimesteps).toEqual([7]);

    await act(async () => {
      currentContent.resolve({
        user_uuid: 'user-1',
        simulation_id: 'simulation-1',
        field: 'phase',
        timestep: 7,
        filename: 'phase_7.pvtr',
        content: '<VTKFile timestep="7" />',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        size_bytes: 20,
        piece_files: [],
        total_piece_files: 0,
        physical_time: null,
      });
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(7);
    });

    expect(getContentMock).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.prefetchBufferedTimesteps();
    });

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledTimes(5);
    });

    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([7, 8, 9, 10, 11]);
  });

  it('reuses a selected in-flight buffer request without aborting when capacity is available', async () => {
    const metadataWithBuffer = {
      ...metadataResponse,
      total_timesteps: 5,
      timesteps: [7, 8, 9, 10, 11],
      first_timestep: 7,
      last_timestep: 11,
    };
    const currentContent = {
      user_uuid: 'user-1',
      simulation_id: 'simulation-1',
      field: 'phase',
      timestep: 7,
      filename: 'phase_7.pvtr',
      content: '<VTKFile timestep="7" />',
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: 20,
      piece_files: [],
      total_piece_files: 0,
      physical_time: null,
    };
    const abortedBufferSignals: Array<{ timestep: number; signal: AbortSignal }> = [];
    const requestCountByTimestep = new Map<number, number>();

    listTimestepsMock.mockResolvedValueOnce(metadataWithBuffer);
    getContentMock.mockImplementation((_resultId, _fieldName, timestep, params = {}) => {
      const nextRequestCount = (requestCountByTimestep.get(timestep) ?? 0) + 1;
      requestCountByTimestep.set(timestep, nextRequestCount);

      if (timestep === 7) {
        return Promise.resolve({
          ...currentContent,
          timestep,
          filename: `phase_${timestep}.pvtr`,
        });
      }

      if (params.signal) {
        abortedBufferSignals.push({ timestep, signal: params.signal });
      }

      return new Promise(() => {});
    });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheRadius: 4,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(7);
    });

    act(() => {
      result.current.prefetchBufferedTimesteps();
    });

    await waitFor(() => {
      expect(abortedBufferSignals.map(entry => entry.timestep)).toEqual([8, 9, 10, 11]);
    });

    const bufferSignalForSelectedTimestep = abortedBufferSignals.find(entry => entry.timestep === 11)?.signal;

    act(() => {
      result.current.setCurrentTimestep(11);
    });

    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([7, 8, 9, 10, 11]);
    expect(bufferSignalForSelectedTimestep?.aborted).toBe(false);
    expect(abortedBufferSignals.every(entry => !entry.signal.aborted)).toBe(true);
  });

  it('demotes the previous current in-flight request so the selected current can take priority', async () => {
    const metadataWithNextTimestep = {
      ...metadataResponse,
      total_timesteps: 2,
      timesteps: [7, 8],
      first_timestep: 7,
      last_timestep: 8,
    };
    const contentByTimestep = new Map<number, ReturnType<typeof createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>>>();
    const signalsByTimestep = new Map<number, AbortSignal>();

    listTimestepsMock.mockResolvedValueOnce(metadataWithNextTimestep);
    getContentMock.mockImplementation((_resultId, _fieldName, timestep, params = {}) => {
      if (!contentByTimestep.has(timestep)) {
        contentByTimestep.set(
          timestep,
          createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>(),
        );
      }
      if (params.signal) {
        signalsByTimestep.set(timestep, params.signal);
      }

      return contentByTimestep.get(timestep)!.promise;
    });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheRadius: 1,
      maxInFlightRequests: 1,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([7]);
    });

    act(() => {
      result.current.setCurrentTimestep(8);
    });

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([7, 8]);
    });

    expect(signalsByTimestep.get(7)?.aborted).toBe(true);
    expect(signalsByTimestep.get(8)?.aborted).toBe(false);

    await act(async () => {
      contentByTimestep.get(8)!.resolve({
        user_uuid: 'user-1',
        simulation_id: 'simulation-1',
        field: 'phase',
        timestep: 8,
        filename: 'phase_8.pvtr',
        content: '<VTKFile timestep="8" />',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        size_bytes: 20,
        piece_files: [],
        total_piece_files: 0,
        physical_time: null,
      });
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(8);
    });
  });

  it('ignores successful content responses after loading becomes inactive', async () => {
    const pendingContent = createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>();

    listTimestepsMock.mockResolvedValueOnce(metadataResponse);
    getContentMock.mockReturnValueOnce(pendingContent.promise);

    const { result, rerender } = renderHook(
      ({ enabled }) => useVtkTimestepCache({
        resultId: 'result-1',
        fieldName: 'phase',
        enabled,
        metadataPollMs: 60_000,
      }),
      { initialProps: { enabled: true } },
    );

    await waitFor(() => {
      expect(result.current.loadingTimesteps).toEqual([7]);
    });

    rerender({ enabled: false });

    await waitFor(() => {
      expect(result.current.loadingTimesteps).toEqual([]);
    });

    await act(async () => {
      pendingContent.resolve({
        user_uuid: 'user-1',
        simulation_id: 'simulation-1',
        field: 'phase',
        timestep: 7,
        filename: 'phase_7.pvtr',
        content: '<VTKFile timestep="7" />',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        size_bytes: 20,
        piece_files: [],
        total_piece_files: 0,
        physical_time: null,
      });
    });

    expect(result.current.currentContent).toBeNull();
    expect(result.current.cachedTimesteps).toEqual([]);
  });

  it('aborts only enough buffer requests to make room for an uncached current timestep', async () => {
    const metadataWithDistantTimestep = {
      ...metadataResponse,
      total_timesteps: 6,
      timesteps: [7, 8, 9, 10, 11, 20],
      first_timestep: 7,
      last_timestep: 20,
    };
    const contentByTimestep = new Map<number, ReturnType<typeof createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>>>();
    const bufferSignals: Array<{ timestep: number; signal: AbortSignal }> = [];

    listTimestepsMock.mockResolvedValueOnce(metadataWithDistantTimestep);
    getContentMock.mockImplementation((_resultId, _fieldName, timestep, params = {}) => {
      if (!contentByTimestep.has(timestep)) {
        contentByTimestep.set(
          timestep,
          createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>(),
        );
      }
      if (params.signal) {
        bufferSignals.push({ timestep, signal: params.signal });
      }

      return contentByTimestep.get(timestep)!.promise;
    });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheRadius: 4,
      maxInFlightRequests: 4,
      metadataPollMs: 60_000,
      retainedCacheExtra: 4,
    }));

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledWith('result-1', 'phase', 7, expect.any(Object));
    });

    await act(async () => {
      contentByTimestep.get(7)!.resolve({
        user_uuid: 'user-1',
        simulation_id: 'simulation-1',
        field: 'phase',
        timestep: 7,
        filename: 'phase_7.pvtr',
        content: '<VTKFile timestep="7" />',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        size_bytes: 20,
        piece_files: [],
        total_piece_files: 0,
        physical_time: null,
      });
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(7);
    });

    act(() => {
      result.current.prefetchBufferedTimesteps();
    });

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([7, 8, 9, 10, 11]);
    });

    act(() => {
      result.current.setCurrentTimestep(20);
    });

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([7, 8, 9, 10, 11, 20]);
    });

    expect(bufferSignals.find(entry => entry.timestep === 8)?.signal.aborted).toBe(true);
    expect(bufferSignals.find(entry => entry.timestep === 9)?.signal.aborted).toBe(false);
    expect(bufferSignals.find(entry => entry.timestep === 10)?.signal.aborted).toBe(false);
    expect(bufferSignals.find(entry => entry.timestep === 11)?.signal.aborted).toBe(false);

    await act(async () => {
      contentByTimestep.get(9)!.resolve({
        user_uuid: 'user-1',
        simulation_id: 'simulation-1',
        field: 'phase',
        timestep: 9,
        filename: 'phase_9.pvtr',
        content: '<VTKFile timestep="9" />',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        size_bytes: 20,
        piece_files: [],
        total_piece_files: 0,
        physical_time: null,
      });
      contentByTimestep.get(20)!.resolve({
        user_uuid: 'user-1',
        simulation_id: 'simulation-1',
        field: 'phase',
        timestep: 20,
        filename: 'phase_20.pvtr',
        content: '<VTKFile timestep="20" />',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        size_bytes: 22,
        piece_files: [],
        total_piece_files: 0,
        physical_time: null,
      });
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(20);
    });

    act(() => {
      result.current.setCurrentTimestep(9);
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(9);
    });

    expect(result.current.cachedTimesteps).toEqual([7, 9]);
    expect(result.current.cachedContents.map(entry => entry.timestep)).toEqual([7, 9]);
    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([7, 8, 9, 10, 11, 20]);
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

  it('keeps the current timestep when switching fields if the next field has that timestep', async () => {
    const phaseMetadata = {
      ...metadataResponse,
      field: 'phase',
      total_timesteps: 3,
      timesteps: [0, 12, 24],
      first_timestep: 0,
      last_timestep: 24,
    };
    const tempMetadata = {
      ...metadataResponse,
      field: 'TEMP',
      total_timesteps: 3,
      timesteps: [0, 12, 24],
      first_timestep: 0,
      last_timestep: 24,
    };

    listTimestepsMock
      .mockResolvedValueOnce(phaseMetadata)
      .mockResolvedValueOnce(tempMetadata);

    const { result, rerender } = renderHook(
      ({ fieldName }) => useVtkTimestepCache({
        resultId: 'result-1',
        fieldName,
        metadataPollMs: 60_000,
      }),
      { initialProps: { fieldName: 'phase' } },
    );

    await waitFor(() => {
      expect(result.current.currentTimestep).toBe(0);
    });

    act(() => {
      result.current.setCurrentTimestep(12);
    });

    await waitFor(() => {
      expect(result.current.currentTimestep).toBe(12);
    });

    rerender({ fieldName: 'TEMP' });

    await waitFor(() => {
      expect(result.current.currentTimestep).toBe(12);
    });

    expect(getContentMock).toHaveBeenCalledWith('result-1', 'TEMP', 12, expect.objectContaining({
      includePieces: true,
    }));
  });

  it('ignores stale timestep content responses from the previous field', async () => {
    const phaseMetadata = {
      ...metadataResponse,
      field: 'phase',
      total_timesteps: 1,
      timesteps: [12],
      first_timestep: 12,
      last_timestep: 12,
    };
    const tempMetadata = {
      ...metadataResponse,
      field: 'TEMP',
      total_timesteps: 1,
      timesteps: [12],
      first_timestep: 12,
      last_timestep: 12,
    };
    const stalePhaseContent = createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>();
    const tempContent = {
      user_uuid: 'user-1',
      simulation_id: 'simulation-1',
      field: 'TEMP',
      timestep: 12,
      filename: 'TEMP_12.pvtr',
      content: '<VTKFile field="TEMP" />',
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: 22,
      piece_files: [],
      total_piece_files: 0,
      physical_time: null,
    };

    listTimestepsMock
      .mockResolvedValueOnce(phaseMetadata)
      .mockResolvedValueOnce(tempMetadata);
    getContentMock
      .mockReturnValueOnce(stalePhaseContent.promise)
      .mockResolvedValueOnce(tempContent);

    const { result, rerender } = renderHook(
      ({ fieldName }) => useVtkTimestepCache({
        resultId: 'result-1',
        fieldName,
        metadataPollMs: 60_000,
      }),
      { initialProps: { fieldName: 'phase' } },
    );

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledWith('result-1', 'phase', 12, expect.objectContaining({
        includePieces: true,
      }));
    });

    rerender({ fieldName: 'TEMP' });

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledWith('result-1', 'TEMP', 12, expect.objectContaining({
        includePieces: true,
      }));
    });

    await waitFor(() => {
      expect(result.current.currentContent?.field).toBe('TEMP');
    });

    await act(async () => {
      stalePhaseContent.resolve({
        ...tempContent,
        field: 'phase',
        filename: 'phase_12.pvtr',
        content: '<VTKFile field="phase" />',
      });
    });

    expect(result.current.currentContent?.field).toBe('TEMP');
  });
});
