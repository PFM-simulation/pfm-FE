import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getResultFieldTimestepContent,
  listResultFieldTimestepLabels,
  listResultFieldTimesteps,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';
import { loadElectricPotentialContent } from './electricPotentialSource';
import { getVtkContentByteSize, VtkRequestCache } from './VtkRequestCache';

vi.mock('@/lib/api/results', () => ({
  getResultFieldTimestepContent: vi.fn(),
  listResultFieldTimestepLabels: vi.fn(),
  listResultFieldTimesteps: vi.fn(),
}));

vi.mock('./electricPotentialSource', () => ({
  ELECTRIC_POTENTIAL_FIELD: 'ElectricPotential_V',
  isElectricPotentialField: (fieldName: string | null | undefined) => fieldName === 'ElectricPotential_V',
  loadElectricPotentialContent: vi.fn(),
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

describe('VtkRequestCache', () => {
  const listTimestepLabelsMock = vi.mocked(listResultFieldTimestepLabels);
  const listTimestepsMock = vi.mocked(listResultFieldTimesteps);
  const getContentMock = vi.mocked(getResultFieldTimestepContent);
  const getElectricPotentialContentMock = vi.mocked(loadElectricPotentialContent);

  beforeEach(() => {
    vi.clearAllMocks();
    listTimestepLabelsMock.mockImplementation(async (_resultId, _fieldName, total = 0) => (
      Array.from({ length: total }, (_, index) => index)
    ));
  });

  it('deduplicates concurrent content requests and reuses the resolved response', async () => {
    const content = buildContent(3);
    const pendingContent = createDeferred<ResultFieldTimestepContentResponse>();
    getContentMock.mockReturnValue(pendingContent.promise);
    const cache = new VtkRequestCache();

    const leftRequest = cache.getContent('result-1', 'phase', 3, { includePieces: true });
    const rightRequest = cache.getContent('result-1', 'phase', 3, { includePieces: true });

    expect(getContentMock).toHaveBeenCalledTimes(1);
    pendingContent.resolve(content);

    await expect(leftRequest).resolves.toBe(content);
    await expect(rightRequest).resolves.toBe(content);
    await expect(cache.getContent('result-1', 'phase', 3, { includePieces: true }))
      .resolves.toBe(content);
    expect(getContentMock).toHaveBeenCalledTimes(1);
    expect(cache.getStats()).toMatchObject({
      hits: 1,
      misses: 1,
      inFlightHits: 1,
      entryCount: 1,
      byteSize: getVtkContentByteSize(content),
    });

    cache.clear();
  });

  it('uses a cached full-piece response for a later root-only request', async () => {
    const content = buildContent(3, {
      piece_files: [{
        file_role: 'vtr_piece',
        filename: 'phase_3_0.vtr',
        content: '<VTKFile />',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        size_bytes: 13,
      }],
      total_piece_files: 1,
    });
    getContentMock.mockResolvedValue(content);
    const cache = new VtkRequestCache();

    await expect(cache.getContent('result-1', 'phase', 3, { includePieces: true }))
      .resolves.toBe(content);
    await expect(cache.getContent('result-1', 'phase', 3, { includePieces: false }))
      .resolves.toBe(content);

    expect(getContentMock).toHaveBeenCalledTimes(1);
    expect(cache.getStats()).toMatchObject({ hits: 1, misses: 1 });

    cache.clear();
  });

  it('routes ElectricPotential content through the existing viewer cache', async () => {
    const electricContent = {
      ...buildContent(10000),
      field: 'ElectricPotential_V',
      filename: 'ElectricPotential_V_00010000.pvtr',
    };
    getElectricPotentialContentMock.mockResolvedValue(electricContent);
    const cache = new VtkRequestCache();

    const rootRequest = cache.getContent('result-1', 'ElectricPotential_V', 10000, {
      includePieces: false,
    });
    const pieceRequest = cache.getContent('result-1', 'ElectricPotential_V', 10000, {
      includePieces: true,
    });

    await expect(rootRequest).resolves.toBe(electricContent);
    await expect(pieceRequest).resolves.toBe(electricContent);
    expect(getElectricPotentialContentMock).toHaveBeenCalledTimes(1);
    expect(getResultFieldTimestepContent).not.toHaveBeenCalled();

    cache.clear();
  });

  it('keeps the original and ElectricPotential versions of one timestep independently reusable', async () => {
    const originalContent = buildContent(10000, {
      field: 'iP1',
      filename: 'iP1_00010000.pvtr',
    });
    const electricContent = buildContent(10000, {
      field: 'ElectricPotential_V',
      filename: 'ElectricPotential_V_00010000.pvtr',
    });
    getContentMock.mockResolvedValue(originalContent);
    getElectricPotentialContentMock.mockResolvedValue(electricContent);
    const cache = new VtkRequestCache();

    await expect(cache.getContent('result-1', 'iP1', 10000, { includePieces: true }))
      .resolves.toBe(originalContent);
    await expect(cache.getContent('result-1', 'ElectricPotential_V', 10000, {
      includePieces: true,
    })).resolves.toBe(electricContent);

    expect(cache.hasContent('result-1', 'iP1', 10000, true)).toBe(true);
    expect(cache.hasContent('result-1', 'ElectricPotential_V', 10000, true)).toBe(true);
    expect(cache.getStats()).toMatchObject({ entryCount: 2 });

    await expect(cache.getContent('result-1', 'iP1', 10000, { includePieces: true }))
      .resolves.toBe(originalContent);
    await expect(cache.getContent('result-1', 'ElectricPotential_V', 10000, {
      includePieces: true,
    })).resolves.toBe(electricContent);

    expect(getContentMock).toHaveBeenCalledTimes(1);
    expect(getElectricPotentialContentMock).toHaveBeenCalledTimes(1);
    expect(cache.getStats()).toMatchObject({ hits: 2, misses: 2, entryCount: 2 });

    cache.clear();
  });

  it('evicts least-recently-used content when the byte budget shrinks', async () => {
    getContentMock.mockImplementation((_resultId, _fieldName, timestep) => (
      Promise.resolve(buildContent(timestep))
    ));
    const entryByteSize = getVtkContentByteSize(buildContent(0));
    const cache = new VtkRequestCache(entryByteSize * 2);

    await cache.getContent('result-1', 'phase', 0, { includePieces: true });
    await cache.getContent('result-1', 'phase', 1, { includePieces: true });
    cache.setMaxContentBytes(entryByteSize);

    await cache.getContent('result-1', 'phase', 1, { includePieces: true });
    expect(getContentMock).toHaveBeenCalledTimes(2);

    await cache.getContent('result-1', 'phase', 0, { includePieces: true });
    expect(getContentMock).toHaveBeenCalledTimes(3);
    expect(cache.getStats()).toMatchObject({
      maxByteSize: entryByteSize,
      byteSize: entryByteSize,
      entryCount: 1,
      evictions: 2,
    });

    cache.clear();
  });

  it('keeps entries through 250 bytes and trims to 200 bytes only after crossing the limit', async () => {
    getContentMock.mockImplementation((_resultId, _fieldName, timestep) => (
      Promise.resolve(buildContent(timestep, {
        size_bytes: timestep < 2 ? 100 : timestep === 2 ? 50 : 1,
      }))
    ));
    const cache = new VtkRequestCache(250, 200);

    await cache.getContent('result-1', 'phase', 0, { includePieces: true });
    await cache.getContent('result-1', 'phase', 1, { includePieces: true });
    await cache.getContent('result-1', 'phase', 2, { includePieces: true });

    expect(cache.getStats()).toMatchObject({
      byteSize: 250,
      maxByteSize: 250,
      cleanupTargetByteSize: 200,
      entryCount: 3,
      evictions: 0,
    });

    await cache.getContent('result-1', 'phase', 3, { includePieces: true });

    expect(cache.getStats()).toMatchObject({
      byteSize: 151,
      entryCount: 3,
      evictions: 1,
    });
    expect(cache.hasContent('result-1', 'phase', 0, true)).toBe(false);
    expect(cache.hasContent('result-1', 'phase', 3, true)).toBe(true);

    cache.clear();
  });

  it('separates demand metrics from background prefetch metrics', async () => {
    getContentMock.mockResolvedValue(buildContent(0));
    const cache = new VtkRequestCache();

    await cache.getContent('result-1', 'phase', 0, {
      includePieces: true,
      priority: 'low',
    });
    await cache.getContent('result-1', 'phase', 0, {
      includePieces: true,
      priority: 'low',
    });
    cache.recordDemandHit();

    expect(cache.getStats()).toMatchObject({
      hits: 1,
      misses: 0,
      prefetchHits: 1,
      prefetchMisses: 1,
    });

    cache.clear();
  });

  it('keeps the shared request alive while another pane still consumes it', async () => {
    const content = buildContent(0);
    const pendingContent = createDeferred<ResultFieldTimestepContentResponse>();
    let requestSignal: AbortSignal | undefined;
    getContentMock.mockImplementation((_resultId, _fieldName, _timestep, params) => {
      requestSignal = params?.signal;
      return pendingContent.promise;
    });
    const cache = new VtkRequestCache();
    const leftController = new AbortController();
    const rightController = new AbortController();

    const leftRequest = cache.getContent('result-1', 'phase', 0, {
      includePieces: true,
      signal: leftController.signal,
    });
    const rightRequest = cache.getContent('result-1', 'phase', 0, {
      includePieces: true,
      signal: rightController.signal,
    });

    leftController.abort();

    await expect(leftRequest).rejects.toMatchObject({ name: 'AbortError' });
    expect(requestSignal?.aborted).toBe(false);

    pendingContent.resolve(content);
    await expect(rightRequest).resolves.toBe(content);
    expect(getContentMock).toHaveBeenCalledTimes(1);

    cache.clear();
  });

  it('aborts the network request after every consumer releases it', async () => {
    let requestSignal: AbortSignal | undefined;
    getContentMock.mockImplementation((_resultId, _fieldName, _timestep, params) => (
      new Promise((_resolve, reject) => {
        requestSignal = params?.signal;
        requestSignal?.addEventListener('abort', () => reject(requestSignal?.reason), { once: true });
      })
    ));
    const cache = new VtkRequestCache();
    const leftController = new AbortController();
    const rightController = new AbortController();

    const leftRequest = cache.getContent('result-1', 'phase', 0, {
      includePieces: true,
      signal: leftController.signal,
    });
    const rightRequest = cache.getContent('result-1', 'phase', 0, {
      includePieces: true,
      signal: rightController.signal,
    });

    leftController.abort();
    rightController.abort();

    await expect(leftRequest).rejects.toMatchObject({ name: 'AbortError' });
    await expect(rightRequest).rejects.toMatchObject({ name: 'AbortError' });
    expect(requestSignal?.aborted).toBe(true);

    cache.clear();
  });

  it('does not cache failures and allows the next request to retry', async () => {
    const failure = new Error('content unavailable');
    getContentMock
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(buildContent(0));
    const cache = new VtkRequestCache();

    await expect(cache.getContent('result-1', 'phase', 0, { includePieces: true }))
      .rejects.toBe(failure);
    await expect(cache.getContent('result-1', 'phase', 0, { includePieces: true }))
      .resolves.toMatchObject({ timestep: 0 });
    expect(getContentMock).toHaveBeenCalledTimes(2);

    cache.clear();
  });

  it('deduplicates metadata requests and reuses the resolved response', async () => {
    const pendingMetadata = createDeferred<{ total_timesteps: number }>();
    listTimestepsMock
      .mockReturnValueOnce(pendingMetadata.promise)
      .mockResolvedValueOnce({ total_timesteps: 4 });
    const cache = new VtkRequestCache();

    const leftRequest = cache.getTimesteps('result-1', 'phase');
    const rightRequest = cache.getTimesteps('result-1', 'phase');

    expect(leftRequest).toBe(rightRequest);
    expect(listTimestepsMock).toHaveBeenCalledTimes(1);

    pendingMetadata.resolve({ total_timesteps: 3 });
    await expect(leftRequest).resolves.toEqual({
      total_timesteps: 3,
      timesteps: [0, 1, 2],
    });
    await expect(cache.getTimesteps('result-1', 'phase'))
      .resolves.toEqual({
        total_timesteps: 3,
        timesteps: [0, 1, 2],
      });
    expect(listTimestepsMock).toHaveBeenCalledTimes(1);
    expect(listTimestepLabelsMock).toHaveBeenCalledTimes(1);

    await expect(cache.getTimesteps('result-1', 'phase', { refresh: true }))
      .resolves.toEqual({
        total_timesteps: 4,
        timesteps: [0, 1, 2, 3],
      });
    expect(listTimestepsMock).toHaveBeenCalledTimes(2);
    expect(listTimestepLabelsMock).toHaveBeenCalledTimes(2);
    expect(listTimestepLabelsMock).toHaveBeenNthCalledWith(
      2,
      'result-1',
      'phase',
      4,
      expect.objectContaining({ existingLabels: [0, 1, 2] }),
    );

    cache.clear();
  });

  it('does not cache metadata failures and allows the next request to retry', async () => {
    const failure = new Error('metadata unavailable');
    listTimestepsMock
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce({ total_timesteps: 2 });
    const cache = new VtkRequestCache();

    await expect(cache.getTimesteps('result-1', 'phase')).rejects.toBe(failure);
    await expect(cache.getTimesteps('result-1', 'phase'))
      .resolves.toEqual({
        total_timesteps: 2,
        timesteps: [0, 1],
      });
    expect(listTimestepsMock).toHaveBeenCalledTimes(2);

    cache.clear();
  });

  it('publishes partial metadata and resumes after a later page failure', async () => {
    const failure = new Error('page 2 unavailable');
    const onProgress = vi.fn();
    listTimestepsMock.mockResolvedValue({ total_timesteps: 150 });
    listTimestepLabelsMock
      .mockImplementationOnce(async (_resultId, _fieldName, _total, options) => {
        options?.onPage?.(Array.from({ length: 100 }, (_, index) => index));
        throw failure;
      })
      .mockImplementationOnce(async (_resultId, _fieldName, _total, options) => [
        ...(options?.existingLabels ?? []),
        ...Array.from({ length: 50 }, (_, index) => index + 100),
      ]);
    const cache = new VtkRequestCache();

    await expect(cache.getTimesteps('result-1', 'phase', { onProgress }))
      .rejects.toBe(failure);
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({
      total_timesteps: 150,
      timesteps: Array.from({ length: 100 }, (_, index) => index),
    }));

    await expect(cache.getTimesteps('result-1', 'phase', { refresh: true }))
      .resolves.toMatchObject({
        total_timesteps: 150,
        timesteps: Array.from({ length: 150 }, (_, index) => index),
      });
    expect(listTimestepLabelsMock).toHaveBeenNthCalledWith(
      2,
      'result-1',
      'phase',
      150,
      expect.objectContaining({
        existingLabels: Array.from({ length: 100 }, (_, index) => index),
      }),
    );

    cache.clear();
  });
});
