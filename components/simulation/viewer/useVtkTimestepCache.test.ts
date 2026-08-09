import { createElement, StrictMode, type ReactNode } from 'react';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getResultFieldTimestepContent,
  listResultFieldTimestepLabels,
  listResultFieldTimesteps,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';
import {
  VTR_PIECE_RESPONSE_TIMEOUT_MESSAGE,
  getSlidingTimestepWindow,
  useVtkTimestepCache,
} from './useVtkTimestepCache';
import { VtkRequestCacheProvider } from './VtkRequestCache';

vi.mock('@/lib/api/results', () => ({
  getResultFieldTimestepContent: vi.fn(),
  listResultFieldTimestepLabels: vi.fn(),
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

function buildContent(
  timestep: number,
  overrides: Partial<ResultFieldTimestepContentResponse> = {},
): ResultFieldTimestepContentResponse {
  return {
    field: 'phase',
    timestep,
    filename: `phase_${timestep}.pvtr`,
    content: `<VTKFile timestep="${timestep}" />`,
    content_encoding: 'utf-8',
    media_type: 'application/xml',
    size_bytes: 11,
    piece_files: [],
    total_piece_files: 0,
    physical_time: null,
    ...overrides,
  };
}

describe('getSlidingTimestepWindow', () => {
  it('keeps the configured symmetric multiplier range', () => {
    expect(getSlidingTimestepWindow(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      7,
      2,
    ))
      .toEqual([5, 6, 7, 8, 9]);
  });

  it('clamps the cache multiplier to the browser-safe bound', () => {
    expect(getSlidingTimestepWindow(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      7,
      99,
    ))
      .toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('supports the previous symmetric default window', () => {
    expect(getSlidingTimestepWindow([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 7))
      .toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('deduplicates and sorts timesteps before applying the window', () => {
    expect(getSlidingTimestepWindow([8, 3, 5, 5, 2, 20], 5, 3))
      .toEqual([2, 3, 5, 8, 20]);
  });

  it('keeps only timestep positions at the configured cache interval', () => {
    expect(getSlidingTimestepWindow(
      Array.from({ length: 31 }, (_, index) => index),
      10,
      3,
      5,
    )).toEqual([0, 5, 10, 15, 20, 25]);
  });

  it('applies cache steps by catalog position for non-contiguous Lab timestep labels', () => {
    expect(getSlidingTimestepWindow(
      [10000, 20000, 40000, 80000],
      20000,
      2,
    )).toEqual([10000, 20000, 40000, 80000]);
  });

  it('returns an empty window when there is no committed current timestep', () => {
    expect(getSlidingTimestepWindow([1, 2, 3], null, 5)).toEqual([]);
  });
});

describe('useVtkTimestepCache', () => {
  const listTimestepLabelsMock = vi.mocked(listResultFieldTimestepLabels);
  const listTimestepsMock = vi.mocked(listResultFieldTimesteps);
  const getContentMock = vi.mocked(getResultFieldTimestepContent);
  const metadataResponse = { total_timesteps: 1 };

  beforeEach(() => {
    vi.clearAllMocks();
    listTimestepsMock.mockResolvedValue(metadataResponse);
    listTimestepLabelsMock.mockImplementation(async (_resultId, _fieldName, total = 0) => (
      Array.from({ length: total }, (_, index) => index)
    ));
    getContentMock.mockImplementation(async (_resultId, _fieldName, timestep) => buildContent(timestep));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('requests the current timestep with pieces on the first request', async () => {
    // 계약상 total_piece_files == piece_files.length 이므로 두 값의 비교로는 "받지 못한
    // piece"를 알 수 없다. 필요한 piece 수는 root PVTR 본문의 <Piece Source> 선언뿐이다.
    const rootWithDeclaredPieces = [
      '<VTKFile type="PRectilinearGrid">',
      '<PRectilinearGrid WholeExtent="0 9 0 0 0 9">',
      '<Piece Extent="0 9 0 0 0 4" Source="SI_00000000_0000.vtr"></Piece>',
      '<Piece Extent="0 9 0 0 4 9" Source="SI_00000000_0001.vtr"></Piece>',
      '</PRectilinearGrid>',
      '</VTKFile>',
    ].join('');

    listTimestepsMock.mockResolvedValueOnce({ total_timesteps: 1 });
    getContentMock.mockImplementation(async (_resultId, _fieldName, timestep, params = {}) => {
      if (params.includePieces) {
        return buildContent(timestep, {
          content: rootWithDeclaredPieces,
          piece_files: [
            { file_role: 'vtr_piece', filename: 'SI_00000000_0000.vtr', content: '<VTKFile />', content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: 10 },
            { file_role: 'vtr_piece', filename: 'SI_00000000_0001.vtr', content: '<VTKFile />', content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: 10 },
          ],
          total_piece_files: 2,
        });
      }

      return buildContent(timestep, {
        content: rootWithDeclaredPieces,
        piece_files: [],
        total_piece_files: 0,
      });
    });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'SI',
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.currentContent?.piece_files).toHaveLength(2);
    });

    expect(getContentMock).toHaveBeenCalledWith('result-1', 'SI', 0, expect.objectContaining({
      includePieces: true,
    }));
    expect(getContentMock).toHaveBeenCalledTimes(1);
  });

  it('keeps current-only sources from prefetching adjacent timesteps', async () => {
    listTimestepsMock.mockResolvedValueOnce({ total_timesteps: 3 });
    listTimestepLabelsMock.mockResolvedValueOnce([0, 1, 2]);

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'current-only-source',
      metadataFieldName: 'phase',
      currentOnly: true,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(0);
    });

    act(() => result.current.prefetchBufferedTimesteps());
    await act(async () => Promise.resolve());

    expect(result.current.cacheWindow).toEqual([0]);
    expect(getContentMock).toHaveBeenCalledTimes(1);
    expect(getContentMock).toHaveBeenCalledWith(
      'result-1',
      'current-only-source',
      0,
      expect.objectContaining({ priority: 'high' }),
    );
  });

  it('starts initial content after the first metadata page instead of waiting for the full catalog', async () => {
    const remainingLabels = createDeferred<number[]>();
    listTimestepsMock.mockResolvedValueOnce({ total_timesteps: 150 });
    listTimestepLabelsMock.mockImplementationOnce(async (_resultId, _fieldName, _total, options) => {
      options?.onPage?.([10000, 20000]);
      return remainingLabels.promise;
    });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheMultiplier: 0,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledWith(
        'result-1',
        'phase',
        10000,
        expect.objectContaining({ includePieces: true }),
      );
    });
    expect(result.current.currentTimestep).toBe(10000);
    expect(result.current.metadataPending).toBe(true);

    await act(async () => remainingLabels.resolve([10000, 20000, 30000]));
  });

  it('rejects an incomplete full-piece response before exposing it to the viewer', async () => {
    const rootWithDeclaredPiece = [
      '<VTKFile type="PRectilinearGrid">',
      '<PRectilinearGrid WholeExtent="0 9 0 0 0 9">',
      '<Piece Extent="0 9 0 0 0 9" Source="SI_00000000_0000.vtr"></Piece>',
      '</PRectilinearGrid>',
      '</VTKFile>',
    ].join('');
    getContentMock.mockImplementation(async (_resultId, _fieldName, timestep) => buildContent(timestep, {
      content: rootWithDeclaredPiece,
      piece_files: [],
      total_piece_files: 0,
    }));

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'SI',
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledWith('result-1', 'SI', 0, expect.objectContaining({
        includePieces: true,
      }));
      expect(result.current.currentEntry?.status).toBe('error');
    });
    expect(result.current.pieceResponseError?.message)
      .toBe(VTR_PIECE_RESPONSE_TIMEOUT_MESSAGE);
    expect(result.current.requestCacheStats).toMatchObject({
      byteSize: 0,
      entryCount: 0,
    });
  });

  it('starts surrounding buffer requests as soon as the current content arrives', async () => {
    const currentContent = createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>();
    const bufferedMetadata = { total_timesteps: 5 };

    listTimestepsMock.mockResolvedValueOnce(bufferedMetadata);
    getContentMock.mockImplementation(async (_resultId, _fieldName, timestep) => {
      if (timestep === 0) {
        return currentContent.promise;
      }

      return buildContent(timestep, { size_bytes: 22 });
    });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheMultiplier: 4,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledTimes(1);
    });

    expect(getContentMock).toHaveBeenCalledWith('result-1', 'phase', 0, expect.objectContaining({
      includePieces: true,
    }));
    expect(result.current.loadingTimesteps).toEqual([0]);

    await act(async () => {
      currentContent.resolve(buildContent(0, { size_bytes: 20 }));
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(0);
      expect(getContentMock).toHaveBeenCalledTimes(5);
    });

    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 1, 2, 3, 4]);
  });

  it('keeps the local interval window while warming remaining shared-cache timesteps', async () => {
    listTimestepsMock.mockResolvedValueOnce({ total_timesteps: 7 });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheMultiplier: 2,
      cacheInterval: 2,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(0);
      expect(result.current.cacheWindow).toEqual([0, 2, 4]);
    });

    act(() => {
      result.current.prefetchBufferedTimesteps();
    });

    await waitFor(() => {
      expect(result.current.cachedTimesteps).toEqual([0, 2, 4]);
    });
    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 2, 4, 1, 3, 5, 6]);

    act(() => {
      result.current.setCurrentTimestep(2);
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(2);
    });
    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 2, 4, 1, 3, 5, 6]);
    expect(result.current.requestCacheStats.hits).toBeGreaterThan(0);
  });

  it('requests content with actual non-contiguous Lab timestep labels', async () => {
    listTimestepsMock.mockResolvedValueOnce({ total_timesteps: 3 });
    listTimestepLabelsMock.mockResolvedValueOnce([10000, 20000, 40000]);

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.timesteps).toEqual([10000, 20000, 40000]);
      expect(result.current.currentContent?.timestep).toBe(10000);
    });
    expect(getContentMock).toHaveBeenCalledWith(
      'result-1',
      'phase',
      10000,
      expect.objectContaining({ includePieces: true }),
    );

    act(() => {
      result.current.setCurrentTimestep(40000);
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(40000);
    });
    expect(getContentMock).toHaveBeenCalledWith(
      'result-1',
      'phase',
      40000,
      expect.objectContaining({ includePieces: true }),
    );
    expect(getContentMock.mock.calls.map(call => call[2])).not.toContain(0);
  });

  it('reuses a selected in-flight buffer request without aborting when capacity is available', async () => {
    const metadataWithBuffer = { total_timesteps: 5 };
    const abortedBufferSignals: Array<{ timestep: number; signal: AbortSignal }> = [];
    const requestCountByTimestep = new Map<number, number>();

    listTimestepsMock.mockResolvedValueOnce(metadataWithBuffer);
    getContentMock.mockImplementation((_resultId, _fieldName, timestep, params = {}) => {
      const nextRequestCount = (requestCountByTimestep.get(timestep) ?? 0) + 1;
      requestCountByTimestep.set(timestep, nextRequestCount);

      if (timestep === 0) {
        return Promise.resolve(buildContent(0, { size_bytes: 20 }));
      }

      if (params.signal) {
        abortedBufferSignals.push({ timestep, signal: params.signal });
      }

      return new Promise(() => {});
    });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheMultiplier: 4,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(0);
    });

    act(() => {
      result.current.prefetchBufferedTimesteps();
    });

    await waitFor(() => {
      expect(abortedBufferSignals.map(entry => entry.timestep)).toEqual([1, 2, 3, 4]);
    });

    const bufferSignalForSelectedTimestep = abortedBufferSignals.find(entry => entry.timestep === 4)?.signal;

    act(() => {
      result.current.setCurrentTimestep(4);
    });

    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 1, 2, 3, 4]);
    expect(bufferSignalForSelectedTimestep?.aborted).toBe(false);
    expect(abortedBufferSignals.every(entry => !entry.signal.aborted)).toBe(true);
  });

  it('demotes the previous current in-flight request so the selected current can take priority', async () => {
    const metadataWithNextTimestep = { total_timesteps: 2 };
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
      cacheMultiplier: 1,
      maxInFlightRequests: 1,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0]);
    });

    act(() => {
      result.current.setCurrentTimestep(1);
    });

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 1]);
    });

    expect(signalsByTimestep.get(0)?.aborted).toBe(true);
    expect(signalsByTimestep.get(1)?.aborted).toBe(false);

    await act(async () => {
      contentByTimestep.get(1)!.resolve(buildContent(1, { size_bytes: 20 }));
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(1);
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
      expect(result.current.loadingTimesteps).toEqual([0]);
    });

    rerender({ enabled: false });

    await waitFor(() => {
      expect(result.current.loadingTimesteps).toEqual([]);
    });

    await act(async () => {
      pendingContent.resolve(buildContent(0, { size_bytes: 20 }));
    });

    expect(result.current.currentContent).toBeNull();
    expect(result.current.cachedTimesteps).toEqual([]);
  });

  it('aborts buffer requests that leave the configured window before loading a new current timestep', async () => {
    const metadataWithDistantTimestep = { total_timesteps: 8 };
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
      cacheMultiplier: 4,
      maxInFlightRequests: 4,
      metadataPollMs: 60_000,
      retainedCacheExtra: 4,
    }));

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledWith('result-1', 'phase', 0, expect.any(Object));
    });

    await act(async () => {
      contentByTimestep.get(0)!.resolve(buildContent(0, { size_bytes: 20 }));
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(0);
    });

    act(() => {
      result.current.prefetchBufferedTimesteps();
    });

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 1, 2, 3, 4]);
    });

    act(() => {
      result.current.setCurrentTimestep(7);
    });

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 1, 2, 3, 4, 7]);
    });

    expect(bufferSignals.find(entry => entry.timestep === 1)?.signal.aborted).toBe(true);
    expect(bufferSignals.find(entry => entry.timestep === 2)?.signal.aborted).toBe(true);
    expect(bufferSignals.find(entry => entry.timestep === 3)?.signal.aborted).toBe(false);
    expect(bufferSignals.find(entry => entry.timestep === 4)?.signal.aborted).toBe(false);

    await act(async () => {
      contentByTimestep.get(3)!.resolve(buildContent(3, { size_bytes: 20 }));
      contentByTimestep.get(7)!.resolve(buildContent(7, { size_bytes: 22 }));
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(7);
    });

    act(() => {
      result.current.setCurrentTimestep(3);
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(3);
    });

    expect(result.current.cachedTimesteps).toEqual([0, 3, 7]);
    expect(result.current.cachedContents.map(entry => entry.timestep)).toEqual([0, 3, 7]);
    expect(getContentMock.mock.calls.map(call => call[2]).slice(0, 8))
      .toEqual([0, 1, 2, 3, 4, 7, 6, 5]);
    expect(getContentMock.mock.calls.filter(call => call[2] === 3)).toHaveLength(1);
  });

  it('stops automatic shared-cache warming at the 200 MiB target', async () => {
    const oneHundredMiB = 100 * 1024 * 1024;
    listTimestepsMock.mockResolvedValueOnce({ total_timesteps: 4 });
    getContentMock.mockImplementation(async (_resultId, _fieldName, timestep) => (
      buildContent(timestep, { size_bytes: oneHundredMiB })
    ));

    renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      cacheMultiplier: 0,
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 1]);
    });

    await new Promise(resolve => window.setTimeout(resolve, 20));
    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 1]);
  });

  it('cancels in-flight buffer requests when the user reduces the cache preference', async () => {
    const signalsByTimestep = new Map<number, AbortSignal>();
    listTimestepsMock.mockResolvedValueOnce({ total_timesteps: 6 });
    getContentMock.mockImplementation((_resultId, _fieldName, timestep, params = {}) => {
      if (timestep === 0) return Promise.resolve(buildContent(0));
      if (params.signal) signalsByTimestep.set(timestep, params.signal);
      return new Promise(() => {});
    });

    const { result, rerender } = renderHook(
      ({ multiplier }) => useVtkTimestepCache({
        resultId: 'result-1',
        fieldName: 'phase',
        cacheMultiplier: multiplier,
        metadataPollMs: 60_000,
      }),
      { initialProps: { multiplier: 5 } },
    );

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(0);
    });

    act(() => {
      result.current.prefetchBufferedTimesteps();
    });

    await waitFor(() => {
      expect(Array.from(signalsByTimestep.keys())).toEqual([1, 2, 3, 4, 5]);
    });

    rerender({ multiplier: 1 });

    await waitFor(() => {
      expect(signalsByTimestep.get(1)?.aborted).toBe(false);
      expect(signalsByTimestep.get(2)?.aborted).toBe(true);
      expect(signalsByTimestep.get(3)?.aborted).toBe(true);
      expect(signalsByTimestep.get(4)?.aborted).toBe(true);
      expect(signalsByTimestep.get(5)?.aborted).toBe(true);
    });
    expect(result.current.cacheWindow).toEqual([0, 1]);
  });

  it('does not rewrite the cache when the current sliding window is already represented', async () => {
    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-1',
      fieldName: 'phase',
      metadataPollMs: 60_000,
    }));

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(0);
    });

    expect(result.current.cacheWindow).toEqual([0]);
    expect(result.current.cachedTimesteps).toEqual([0]);
    expect(listTimestepsMock).toHaveBeenCalledTimes(1);
    expect(getContentMock).toHaveBeenCalledTimes(1);
  });

  it('shares identical pane requests while keeping each pane timestep independent', async () => {
    listTimestepsMock.mockResolvedValue({ total_timesteps: 2 });

    const { result } = renderHook(() => ({
      left: useVtkTimestepCache({
        resultId: 'result-shared',
        fieldName: 'phase',
        metadataPollMs: 60_000,
      }),
      right: useVtkTimestepCache({
        resultId: 'result-shared',
        fieldName: 'phase',
        metadataPollMs: 60_000,
      }),
    }), {
      wrapper: ({ children }: { children: ReactNode }) => createElement(
        VtkRequestCacheProvider,
        null,
        children,
      ),
    });

    await waitFor(() => {
      expect(result.current.left.currentContent?.timestep).toBe(0);
      expect(result.current.right.currentContent?.timestep).toBe(0);
    });

    expect(listTimestepsMock).toHaveBeenCalledTimes(1);
    expect(getContentMock).toHaveBeenCalledTimes(2);

    act(() => {
      result.current.left.setCurrentTimestep(1);
    });

    await waitFor(() => {
      expect(result.current.left.currentContent?.timestep).toBe(1);
    });

    expect(result.current.right.currentTimestep).toBe(0);
    expect(result.current.right.currentContent?.timestep).toBe(0);
    expect(getContentMock.mock.calls.map(call => call[2])).toEqual([0, 1]);
  });

  it('reuses resolved metadata when a viewer remounts inside the same provider', async () => {
    function Viewer() {
      useVtkTimestepCache({
        resultId: 'result-shared',
        fieldName: 'phase',
        metadataPollMs: 60_000,
      });
      return null;
    }

    const renderTree = (showViewer: boolean) => createElement(
      VtkRequestCacheProvider,
      null,
      showViewer ? createElement(Viewer) : null,
    );
    const view = render(renderTree(true));

    await waitFor(() => {
      expect(listTimestepsMock).toHaveBeenCalledTimes(1);
      expect(getContentMock).toHaveBeenCalledTimes(1);
    });

    view.rerender(renderTree(false));
    view.rerender(renderTree(true));

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledTimes(1);
    });
    expect(listTimestepsMock).toHaveBeenCalledTimes(1);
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
    const phaseMetadata = { total_timesteps: 3 };
    const tempMetadata = { total_timesteps: 3 };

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
      result.current.setCurrentTimestep(1);
    });

    await waitFor(() => {
      expect(result.current.currentTimestep).toBe(1);
    });

    rerender({ fieldName: 'TEMP' });

    await waitFor(() => {
      expect(result.current.currentTimestep).toBe(1);
    });

    expect(getContentMock).toHaveBeenCalledWith('result-1', 'TEMP', 1, expect.objectContaining({
      includePieces: true,
    }));
  });

  it('preserves in-flight metadata through the StrictMode effect probe', async () => {
    listTimestepsMock.mockResolvedValueOnce({ total_timesteps: 1 });

    const { result } = renderHook(() => useVtkTimestepCache({
      resultId: 'result-strict',
      fieldName: 'phase',
      metadataPollMs: 60_000,
    }), {
      wrapper: ({ children }: { children: ReactNode }) => createElement(
        StrictMode,
        null,
        createElement(VtkRequestCacheProvider, null, children),
      ),
    });

    await waitFor(() => {
      expect(result.current.currentContent?.timestep).toBe(0);
    });
    expect(listTimestepsMock).toHaveBeenCalledTimes(1);
    expect(listTimestepLabelsMock).toHaveBeenCalledTimes(1);
    expect(getContentMock).toHaveBeenCalledTimes(1);
  });

  it('requests the next field content before its full metadata catalog resolves', async () => {
    const pendingTempMetadata = createDeferred<{ total_timesteps: number }>();
    listTimestepsMock
      .mockResolvedValueOnce({ total_timesteps: 3 })
      .mockReturnValueOnce(pendingTempMetadata.promise);

    const { result, rerender } = renderHook(
      ({ fieldName }) => useVtkTimestepCache({
        resultId: 'result-1',
        fieldName,
        cacheMultiplier: 0,
        metadataPollMs: 60_000,
      }),
      { initialProps: { fieldName: 'phase' } },
    );

    await waitFor(() => {
      expect(result.current.currentTimestep).toBe(0);
    });
    act(() => result.current.setCurrentTimestep(1));
    await waitFor(() => expect(result.current.currentTimestep).toBe(1));

    rerender({ fieldName: 'TEMP' });

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledWith(
        'result-1',
        'TEMP',
        1,
        expect.objectContaining({ includePieces: true }),
      );
    });
    expect(result.current.metadataPending).toBe(true);

    await act(async () => pendingTempMetadata.resolve({ total_timesteps: 3 }));
  });

  it('ignores stale timestep content responses from the previous field', async () => {
    const phaseMetadata = { total_timesteps: 1 };
    const tempMetadata = { total_timesteps: 1 };
    const stalePhaseContent = createDeferred<Awaited<ReturnType<typeof getResultFieldTimestepContent>>>();
    const tempContent = buildContent(0, {
      field: 'TEMP',
      filename: 'TEMP_0.pvtr',
      content: '<VTKFile field="TEMP" />',
      size_bytes: 22,
    });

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
      expect(getContentMock).toHaveBeenCalledWith('result-1', 'phase', 0, expect.objectContaining({
        includePieces: true,
      }));
    });

    rerender({ fieldName: 'TEMP' });

    await waitFor(() => {
      expect(getContentMock).toHaveBeenCalledWith('result-1', 'TEMP', 0, expect.objectContaining({
        includePieces: true,
      }));
    });

    await waitFor(() => {
      expect(result.current.currentContent?.field).toBe('TEMP');
    });

    await act(async () => {
      stalePhaseContent.resolve(buildContent(0, {
        field: 'phase',
        filename: 'phase_0.pvtr',
        content: '<VTKFile field="phase" />',
        size_bytes: 22,
      }));
    });

    expect(result.current.currentContent?.field).toBe('TEMP');
  });
});
