// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, authFetch } from '@/lib/apiClient';
import { downloadIntegratedData, getIntegratedDataTimesteps, validateIntegratedDataPage } from '@/lib/api/integratedData';
import { createIntegratedDataSource, loadIntegratedCatalog } from '@/components/simulation/viewer/downloads/integratedDataSource';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

vi.mock('@/lib/apiClient', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/apiClient')>(), authFetch: vi.fn() }));
const fetchMock = vi.mocked(authFetch);
const page = (extra = {}) => ({ jobId: 'job-1', filename: 'integrated_data.csv', snapshotId: 'snap+/?=&', snapshotExpiresAt: '2099-09-12T01:10:00Z', timestepColumn: { name: 'NNNN', valueType: 'integer', meaning: 'solver-step' }, vtkTimestepRelation: 'different-label', totalTimesteps: 3, minTimestep: 100, maxTimestep: 500, timesteps: [100, 200, 500], nextCursor: null, ...extra });
const response = (value: unknown) => Response.json(value);
const signal = () => new AbortController().signal;
function csv(bytes: Uint8Array, extra: Record<string, string> = {}) {
  return new Response(bytes as BodyInit, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Length': String(bytes.length), 'Content-Disposition': 'attachment; filename="integrated_data_100_500.csv"', 'X-Integrated-Data-Snapshot': 'snap+/?=&', ...extra } });
}
beforeEach(() => fetchMock.mockReset());
afterEach(() => vi.useRealTimers());

it('restarts a changed paged snapshot once without reusing cursor or token', async () => {
  fetchMock.mockResolvedValueOnce(response(page({ timesteps: [100], nextCursor: 'old' })))
    .mockResolvedValueOnce(Response.json({ error: { code: 'INTEGRATED_DATA_SNAPSHOT_CHANGED', message: 'changed' } }, { status: 409 }))
    .mockResolvedValueOnce(response(page({ snapshotId: 'new' })));
  expect((await loadIntegratedCatalog('job-1', signal())).snapshotId).toBe('new');
  const url = new URL(fetchMock.mock.calls[2][0], 'https://local.test');
  expect(url.searchParams.has('snapshotId')).toBe(false);
  expect(url.searchParams.has('cursor')).toBe(false);
});

it.each(['INTEGRATED_DATA_SNAPSHOT_EXPIRED', 'INTEGRATED_DATA_NOT_READY'])('bounds catalog recovery for %s', async code => {
  fetchMock.mockImplementation(async () => Response.json({ error: { code, message: 'unavailable' } }, { status: 409 }));
  await expect(loadIntegratedCatalog('job-1', signal())).rejects.toMatchObject({ code });
  expect(fetchMock).toHaveBeenCalledTimes(code === 'INTEGRATED_DATA_NOT_READY' ? 1 : 2);
});

describe('Integrated CSV contract and bytes', () => {
  it('encodes opaque tokens and uses public camelCase queries', async () => {
    fetchMock.mockResolvedValue(response(page()));
    await getIntegratedDataTimesteps('job-1', { snapshotId: 'snap+/?=&', limit: 1000 }, signal());
    const url = new URL(fetchMock.mock.calls[0][0], 'https://local.test');
    expect(url.searchParams.get('snapshotId')).toBe('snap+/?=&');
    expect(url.searchParams.has('snapshot_id')).toBe(false);
  });
  it('traverses non-contiguous labels with a single snapshot', async () => {
    fetchMock.mockResolvedValueOnce(response(page({ timesteps: [100, 200], nextCursor: 'cursor+?' })))
      .mockResolvedValueOnce(response(page({ timesteps: [500] })));
    expect((await loadIntegratedCatalog('job-1', signal())).timesteps).toEqual([100, 200, 500]);
    const url = new URL(fetchMock.mock.calls[1][0], 'https://local.test');
    expect(url.searchParams.get('snapshotId')).toBe('snap+/?=&');
    expect(url.searchParams.get('cursor')).toBe('cursor+?');
  });
  it('restarts an invalid cursor once on the same snapshot', async () => {
    fetchMock.mockResolvedValueOnce(response(page({ timesteps: [100], nextCursor: 'old' })))
      .mockResolvedValueOnce(Response.json({ error: { code: 'INTEGRATED_DATA_CURSOR_INVALID', message: 'cursor invalid' } }, { status: 422 }))
      .mockResolvedValueOnce(response(page()));
    expect((await loadIntegratedCatalog('job-1', signal())).timesteps).toHaveLength(3);
    const url = new URL(fetchMock.mock.calls[2][0], 'https://local.test');
    expect(url.searchParams.get('snapshotId')).toBe('snap+/?=&');
    expect(url.searchParams.has('cursor')).toBe(false);
  });
  it.each([
    { timesteps: [100, 100, 500] }, { timesteps: [100, 300, 200] }, { snapshotId: 'wrong' },
    { timestepColumn: { name: 'time', valueType: 'integer', meaning: 'solver-step' } },
    { snapshotExpiresAt: '2026-09-12T01:10:00' }, { minTimestep: null }, { timesteps: [100, -1, 500] },
  ])('rejects invalid page %j', extra => {
    expect(() => validateIntegratedDataPage(page(extra), 'job-1', { snapshotId: 'snap+/?=&' })).toThrow(ApiError);
  });
  it('detects catalog statistics changing between pages', async () => {
    fetchMock.mockResolvedValueOnce(response(page({ timesteps: [100], nextCursor: 'next' })))
      .mockResolvedValueOnce(response(page({ timesteps: [200, 500], totalTimesteps: 4 })));
    await expect(loadIntegratedCatalog('job-1', signal())).rejects.toMatchObject({ code: 'DOWNLOAD_CONTRACT_ERROR' });
  });
  it('accepts header-only empty catalog', async () => {
    fetchMock.mockResolvedValue(response(page({ totalTimesteps: 0, minTimestep: null, maxTimestep: null, timesteps: [] })));
    expect((await loadIntegratedCatalog('job-1', signal())).timesteps).toEqual([]);
  });
  it('preserves BOM, quoted newlines, duplicate records and scientific precision byte for byte', async () => {
    const bytes = new TextEncoder().encode('\ufeffNNNN,Time(s),phase\r\n200,1.20000000000000001E-9,"a\r\nb"\r\n100,1e-9,0.25\r\n200,1e-9,0.25\r\n500,1e-9,0.75\r\n');
    fetchMock.mockResolvedValue(csv(bytes));
    const result = await downloadIntegratedData('job-1', { fromTimestep: 100, toTimestep: 500, snapshotId: 'snap+/?=&' }, signal());
    expect(new Uint8Array(await result.blob.arrayBuffer())).toEqual(bytes);
    expect(result.filename).toBe('integrated_data_100_500.csv');
  });
  it('sends only the supported range query and never forwards a legacy interval value', async () => {
    const bytes = new TextEncoder().encode('NNNN\n100\n');
    fetchMock.mockResolvedValue(csv(bytes));
    const legacyQuery = { fromTimestep: 100, toTimestep: 500, snapshotId: 'snap+/?=&', timestepInterval: 1 };
    await downloadIntegratedData('job-1', legacyQuery, signal());
    const url = new URL(fetchMock.mock.calls[0][0], 'https://local.test');
    expect([...url.searchParams.keys()].sort()).toEqual(['fromTimestep', 'snapshotId', 'toTimestep']);
    expect(url.searchParams.has('timestepInterval')).toBe(false);
  });
  it('does not expose interval selection or interval filenames for Integrated CSV', () => {
    const source = createIntegratedDataSource('job-1');
    expect(source.supportsCsvInterval).toBeUndefined();
    expect(source.stream?.filename({ from: 100, to: 500, interval: 10 })).toBe('integrated_data_100_500.csv');
  });
  it.each([{ 'Content-Length': '999' }, { 'Content-Length': '1' }, { 'X-Integrated-Data-Snapshot': 'wrong' }, { 'Content-Type': 'application/json' }, { 'Content-Disposition': 'attachment; filename="integrated_data.csv"' }])('rejects incomplete or wrong attachment %j', headers => {
    fetchMock.mockResolvedValue(csv(new TextEncoder().encode('NNNN\n100\n'), headers));
    return expect(downloadIntegratedData('job-1', { fromTimestep: 100, toTimestep: 500, snapshotId: 'snap+/?=&' }, signal())).rejects.toMatchObject({ code: 'DOWNLOAD_CONTRACT_ERROR' });
  });
  it('preserves server error codes and never retries a range as full', async () => {
    fetchMock.mockResolvedValue(Response.json({ error: { code: 'INTEGRATED_DATA_RANGE_INVALID', message: 'bad range' } }, { status: 422 }));
    await expect(downloadIntegratedData('job-1', { fromTimestep: 100, toTimestep: 500, snapshotId: 'snap+/?=&' }, signal())).rejects.toMatchObject({ code: 'INTEGRATED_DATA_RANGE_INVALID' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('rejects invalid ranges before network I/O', async () => {
    await expect(downloadIntegratedData('job-1', { fromTimestep: 500, toTimestep: 100, snapshotId: 'snap' }, signal())).rejects.toMatchObject({ status: 422 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('cancels body on session replacement after headers', async () => {
    const cancelled = vi.fn();
    fetchMock.mockResolvedValue(new Response(new ReadableStream({ cancel: cancelled }), { headers: { 'Content-Type': 'text/csv', 'Content-Length': '10', 'Content-Disposition': 'attachment; filename="integrated_data_100_500.csv"', 'X-Integrated-Data-Snapshot': 'snap+/?=&' } }));
    const promise = downloadIntegratedData('job-1', { fromTimestep: 100, toTimestep: 500, snapshotId: 'snap+/?=&' }, signal());
    await Promise.resolve(); await Promise.resolve();
    notifyAuthSessionChanged();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancelled).toHaveBeenCalledOnce();
  });
});
