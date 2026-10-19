// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, authFetch, createApiErrorFromResponse } from '@/lib/apiClient';
import { loadChunkedVisualizationContent } from '@/lib/api/visualizationContentChunks';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { requestVisualizationManifest } from '@/lib/api/visualizationManifestRequests';
import { withVisualizationContentRetry } from '@/lib/api/visualizationContentRetry';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn(), authFetch: vi.fn() }));
const request = vi.mocked(apiRequest);
const flush = async () => { for (let index = 0; index < 12; index++) await Promise.resolve(); };
it.each([1, 3, 100])('loads %s chunks with at most eight concurrent requests and ordered assembly', async totalChunks => {
  const fetch = vi.mocked(authFetch);
  fetch.mockReset();
  const pendingChunks = new Map<number, () => void>();
  let peak = 0;
  const version = 'a'.repeat(64);
  fetch.mockImplementation(path => new Promise<Response>(resolve => {
    const number = Number(String(path).split('/').pop());
    pendingChunks.set(number, () => {
      pendingChunks.delete(number);
      resolve(new Response(String.fromCharCode(65 + (number - 1) % 26), { headers: {
        'Content-Type': 'application/octet-stream', 'X-Content-Version': version,
        'X-Chunk-Number': String(number), 'X-Total-Chunks': String(totalChunks),
        'Content-Range': `bytes ${number - 1}-${number - 1}/${totalChunks}`,
      } }));
    });
    peak = Math.max(peak, pendingChunks.size);
  }));
  const pending = loadChunkedVisualizationContent({
    loadManifest: async () => ({ contentVersion: version, totalSizeBytes: totalChunks,
      totalChunks, chunkSizeBytes: 65536, files: [{ fileRole: 'pvtr' as const,
        filename: 'root.pvtr', offsetBytes: 0, sizeBytes: totalChunks,
        contentEncoding: 'utf-8' as const, mediaType: 'application/xml' as const }] }),
    buildChunkPath: (_, number) => `/chunk/${number}`,
  });
  await vi.waitFor(() => expect(pendingChunks.size).toBe(Math.min(8, totalChunks)));
  for (let completed = 0; completed < totalChunks; completed++) {
    await vi.waitFor(() => expect(pendingChunks.size).toBeGreaterThan(0));
    // Complete newest first: reconstruction must not depend on response order.
    pendingChunks.get(Math.max(...pendingChunks.keys()))!();
  }
  expect((await pending).rootFile.content).toBe(Array.from({ length: totalChunks }, (_, i) => String.fromCharCode(65 + i % 26)).join(''));
  expect(peak).toBe(Math.min(8, totalChunks));
  expect(fetch).toHaveBeenCalledTimes(totalChunks);
});
beforeEach(() => { notifyAuthSessionChanged(); request.mockReset(); });
afterEach(() => { notifyAuthSessionChanged(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('shares identical requests and isolates subscriber cancellation', async () => {
  let finish!: (value: unknown) => void;
  request.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const controller = new AbortController();
  const first = requestVisualizationManifest('/same', { signal: controller.signal }).catch(error => error);
  const second = requestVisualizationManifest('/same');
  controller.abort();
  expect(await first).toMatchObject({ name: 'AbortError' });
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(false);
  finish({ value: 1 });
  expect(await second).toEqual({ value: 1 });
  expect(request).toHaveBeenCalledTimes(1);
  await flush();
});

it.each(['high', 'auto'] as const)('admits renewed %s demand after the last consumer cancels', async priority => {
  const finishes: Array<(value: unknown) => void> = [];
  request.mockImplementation(() => new Promise(resolve => { finishes.push(resolve); }));
  const controller = new AbortController();
  const previous = requestVisualizationManifest('/selected-field', { signal: controller.signal }).catch(error => error);
  controller.abort();
  expect(await previous).toMatchObject({ name: 'AbortError' });
  await expect(requestVisualizationManifest('/selected-field', { priority: 'low' })).rejects.toMatchObject({ code: 'VISUALIZATION_QUEUE_FULL' });
  // Changing field can reopen the same manifest before the aborted transport settles.
  const renewed = requestVisualizationManifest('/selected-field', { priority }).catch(error => error);
  const shared = requestVisualizationManifest('/selected-field', { priority }).catch(error => error);
  finishes.forEach((finish, index) => finish(index === 0 ? 'obsolete' : 'current'));
  const values = await Promise.all([renewed, shared]);
  await flush();
  expect(request).toHaveBeenCalledTimes(2);
  expect(values).toEqual(['current', 'current']);
});

it('bounds active manifests, prefetch and the pending queue with demand first', async () => {
  const finishes: Array<(value: unknown) => void> = [];
  request.mockImplementation(() => new Promise(resolve => { finishes.push(resolve); }));
  const pending = Array.from({ length: 7 }, (_, index) => requestVisualizationManifest(`/frame/${index}`,
    { priority: index === 0 ? 'high' : 'low' }).catch(error => error));
  expect(request).toHaveBeenCalledTimes(2);
  const demand = requestVisualizationManifest('/current').catch(error => error);
  finishes.shift()!({});
  await flush();
  expect(request.mock.calls[2][0]).toBe('/current');
  notifyAuthSessionChanged();
  while (finishes.length) finishes.shift()!({});
  await Promise.all([...pending, demand]);
  await flush();
});

it('stops prefetch and reduces active admission after manifest capacity errors', async () => {
  request.mockRejectedValue(new ApiError(503, { error: { code: 'MANIFEST_CAPACITY_EXCEEDED', message: 'busy' } }));
  await expect(requestVisualizationManifest('/busy')).rejects.toMatchObject({ status: 503 });
  await flush();
  await expect(requestVisualizationManifest('/prefetch', { priority: 'low' })).rejects.toMatchObject({ code: 'VISUALIZATION_QUEUE_FULL' });
  expect(request).toHaveBeenCalledTimes(1);
});

it('does not share requests or results across authentication epochs', async () => {
  const finishes: Array<(value: unknown) => void> = [];
  request.mockImplementation(() => new Promise(resolve => { finishes.push(resolve); }));
  const old = requestVisualizationManifest('/private').catch(error => error);
  notifyAuthSessionChanged();
  const next = requestVisualizationManifest('/private');
  finishes[0]('old'); finishes[1]('new');
  expect(await old).toMatchObject({ name: 'AbortError' });
  expect(await next).toBe('new');
  await flush();
});

it('shares two additional attempts across manifest and chunk retry sites', async () => {
  vi.useFakeTimers(); vi.spyOn(Math, 'random').mockReturnValue(0);
  const budget = { used: 0 };
  const error = new ApiError(503, { error: { code: 'MANIFEST_DEADLINE_EXCEEDED', message: 'busy' } });
  const operation = vi.fn().mockRejectedValueOnce(error).mockResolvedValue('manifest');
  const manifest = withVisualizationContentRetry(operation, undefined, budget);
  await vi.advanceTimersByTimeAsync(2000);
  expect(await manifest).toBe('manifest');
  const chunk = vi.fn().mockRejectedValue(error);
  const failed = withVisualizationContentRetry(chunk, undefined, budget).catch(value => value);
  await vi.advanceTimersByTimeAsync(4000);
  expect(await failed).toBe(error);
  expect(chunk).toHaveBeenCalledTimes(2);
  expect(budget.used).toBe(2);
});

it.each([401, 403, 404, 409, 416, 422])('never retries status %s even with a misleading retryable flag', async status => {
  const operation = vi.fn().mockRejectedValue(new ApiError(status, { error: { code: 'failure', message: 'failure', details: { retryable: true } } }));
  await expect(withVisualizationContentRetry(operation)).rejects.toMatchObject({ status });
  expect(operation).toHaveBeenCalledTimes(1);
});

it('cancels retry timers and reads Retry-After only when present', async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const operation = vi.fn().mockRejectedValue(new ApiError(502, { error: { code: 'failure', message: 'failure' } }));
  const pending = withVisualizationContentRetry(operation, controller.signal).catch(error => error);
  await flush(); controller.abort();
  expect(await pending).toMatchObject({ name: 'AbortError' });
  await vi.advanceTimersByTimeAsync(10000);
  expect(operation).toHaveBeenCalledTimes(1);
  const error = await createApiErrorFromResponse(Response.json({ error: { code: 'busy', message: 'busy' } }, { status: 503, headers: { 'Retry-After': '7' } }));
  expect(error.retryAfterMs).toBe(7000);
});

it.each([409, 416, 422])('handles chunk %s without mixing snapshots or repeating invalid requests', async status => {
  const manifest = (version: string) => ({ contentVersion: version, totalSizeBytes: 2, totalChunks: 1, chunkSizeBytes: 65536,
    files: [{ fileRole: 'pvtr' as const, filename: 'root.pvtr', offsetBytes: 0, sizeBytes: 2,
      contentEncoding: 'utf-8' as const, mediaType: 'application/xml' as const }] });
  const loadManifest = vi.fn().mockResolvedValueOnce(manifest('a'.repeat(64))).mockResolvedValue(manifest('b'.repeat(64)));
  const fetch = vi.mocked(authFetch);
  fetch.mockReset();
  fetch.mockResolvedValueOnce(Response.json({ error: { code: 'CHUNK_ERROR', message: 'chunk error' } }, { status }));
  fetch.mockResolvedValueOnce(new Response('ok', { headers: { 'Content-Type': 'application/octet-stream',
    'X-Content-Version': 'b'.repeat(64), 'X-Chunk-Number': '1', 'X-Total-Chunks': '1', 'Content-Range': 'bytes 0-1/2' } }));
  const pending = loadChunkedVisualizationContent({ loadManifest,
    buildChunkPath: value => `/chunk?content_version=${value.contentVersion}` });
  if (status === 409) {
    expect((await pending).rootFile.content).toBe('ok');
    expect(loadManifest).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][0]).toContain('b'.repeat(64));
  } else {
    await expect(pending).rejects.toMatchObject({ status });
    expect(loadManifest).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  }
});
