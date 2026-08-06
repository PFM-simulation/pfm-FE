import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getResultFieldTimestepContent,
  listResultFieldTimestepLabels,
  listResultFieldTimesteps,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';
import { loadElectricPotentialContent } from './electricPotentialSource';
import { VtkRequestCache } from './VtkRequestCache';

vi.mock('@/lib/api/results', () => ({
  getResultFieldTimestepContent: vi.fn(),
  listResultFieldTimestepLabels: vi.fn(),
  listResultFieldTimesteps: vi.fn(),
}));

vi.mock('./electricPotentialSource', () => ({
  ELECTRIC_POTENTIAL_FIELD: 'ElectricPotential',
  isElectricPotentialField: (fieldName: string | null | undefined) => fieldName === 'ElectricPotential',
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

function buildContent(timestep: number): ResultFieldTimestepContentResponse {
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

    cache.clear();
  });

  it('routes ElectricPotential through one shared Dohyen request', async () => {
    const electricContent = {
      ...buildContent(10000),
      field: 'ElectricPotential_V',
      filename: 'ElectricPotential_V_00010000.pvtr',
    };
    getElectricPotentialContentMock.mockResolvedValue(electricContent);
    const cache = new VtkRequestCache();

    const metadataRequest = cache.getContent('result-1', 'ElectricPotential', 10000, {
      includePieces: false,
    });
    const pieceRequest = cache.getContent('result-1', 'ElectricPotential', 10000, {
      includePieces: true,
    });

    await expect(metadataRequest).resolves.toBe(electricContent);
    await expect(pieceRequest).resolves.toBe(electricContent);
    expect(getElectricPotentialContentMock).toHaveBeenCalledTimes(1);
    expect(getResultFieldTimestepContent).not.toHaveBeenCalled();

    cache.clear();
  });

  it('evicts resolved content immediately when the configured limit shrinks', async () => {
    getContentMock.mockImplementation((_resultId, _fieldName, timestep) => (
      Promise.resolve(buildContent(timestep))
    ));
    const cache = new VtkRequestCache(2);

    await cache.getContent('result-1', 'phase', 0, { includePieces: true });
    await cache.getContent('result-1', 'phase', 1, { includePieces: true });
    cache.setMaxContentEntries(1);

    await cache.getContent('result-1', 'phase', 1, { includePieces: true });
    expect(getContentMock).toHaveBeenCalledTimes(2);

    await cache.getContent('result-1', 'phase', 0, { includePieces: true });
    expect(getContentMock).toHaveBeenCalledTimes(3);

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
});
