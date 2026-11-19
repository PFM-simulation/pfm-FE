import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareResultArchive, restoreResultArchive, downloadResultArchive } from '@/lib/api/resultArchives';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
const mocks = vi.hoisted(() => ({ catalog: vi.fn(), manifest: vi.fn(), api: vi.fn(), fetch: vi.fn(), epoch: vi.fn(() => 0), unsubscribe: vi.fn() }));
vi.mock('@/lib/api/resultComparison', () => ({ discoverComparisonTimesteps: mocks.catalog }));
vi.mock('@/lib/api/results', () => ({ getResultFieldTimestepContentManifest: mocks.manifest }));
vi.mock('@/lib/apiClient', () => ({ apiRequest: mocks.api, authFetch: mocks.fetch, createApiErrorFromResponse: vi.fn() }));
vi.mock('@/lib/authSessionEvents', () => ({ getAuthSessionEpoch: mocks.epoch, subscribeAuthSessionChanged: () => mocks.unsubscribe }));
const frame: ResultRenderedFrame = { resultId: 'result', fieldName: 'phi', arrayAssociation: 'point', component: 'scalar', outputTimestep: 9, contentVersion: 'a'.repeat(64), physicalTime: .3, sourceKind: 'original' };
const signal = () => new AbortController().signal;

beforeEach(() => {
  vi.clearAllMocks(); mocks.epoch.mockReturnValue(0);
  mocks.catalog.mockResolvedValue({ offset: 0, limit: 50, nextOffset: null, items: [{ timestep: 2 }, { timestep: 9 }, { timestep: 50 }] });
  mocks.manifest.mockImplementation(async (_result, _field, label) => ({ timestep: label, contentVersion: 'a'.repeat(64), physicalTime: label === 9 ? .3 : label / 100, totalSizeBytes: 100, files: [{}] }));
});

describe('signed archive client', () => {
  it('pins actual saved labels and current byte version without reading any raw chunks', async () => {
    const request = await prepareResultArchive('session', frame, 8, signal());
    expect(request.frames.map(item => item.outputTimestep)).toEqual([2, 9, 50]);
    expect(request.frames[1]).toEqual({ outputTimestep: 9, expectedContentVersion: 'a'.repeat(64), expectedPhysicalTime: .3 });
    expect(request.selectionPolicy).toBe('output_label_coverage_sample');
    expect(mocks.api).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it('rejects changed displayed content instead of exporting another version silently', async () => {
    await expect(prepareResultArchive('session', { ...frame, contentVersion: 'b'.repeat(64) }, 8, signal())).rejects.toThrow('변경');
  });
  it('rejects repeated pagination and duplicates rather than silently changing coverage', async () => {
    mocks.catalog.mockResolvedValue({ offset: 0, items: [{ timestep: 9 }], nextOffset: 0 });
    await expect(prepareResultArchive('session', frame, 8, signal())).rejects.toThrow();
    mocks.catalog.mockResolvedValue({ offset: 0, items: [{ timestep: 9 }, { timestep: 9 }], nextOffset: null });
    await expect(prepareResultArchive('session', frame, 8, signal())).rejects.toThrow();
  });
  it('stops before export when a frame exceeds the original-analysis budget', async () => {
    mocks.manifest.mockResolvedValue({ totalSizeBytes: 33 * 1024 * 1024, files: [{}] });
    await expect(prepareResultArchive('session', frame, 8, signal())).rejects.toThrow('32 MiB');
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it('checks account epoch after in-flight metadata before using it', async () => {
    mocks.catalog.mockImplementation(async () => { mocks.epoch.mockReturnValue(1); return { offset: 0, nextOffset: null, items: [{ timestep: 9 }] }; });
    await expect(prepareResultArchive('session', frame, 8, signal())).rejects.toThrow('Session changed');
    expect(mocks.manifest).not.toHaveBeenCalled();
  });
  it('preserves explicit restore identity and requires imported status', async () => {
    const body = { importId: 'import-id', sessionId: 'session', title: 'archive' };
    const file = new File(['ZIP'], 'archive.zip');
    mocks.api.mockResolvedValue({ resultId: 'import-id', sourceType: 'uploaded', jobStatus: 'imported', restoredFrames: 3 });
    await restoreResultArchive(body, file, signal());
    const sent = mocks.api.mock.calls[0][1].body as FormData;
    expect(JSON.parse(sent.get('manifest') as string)).toEqual(body);
    expect(sent.get('archive')).toBeInstanceOf(File);
    mocks.api.mockResolvedValue({ resultId: 'original-job', sourceType: 'uploaded', jobStatus: 'completed', restoredFrames: 3 });
    await expect(restoreResultArchive(body, file, signal())).rejects.toThrow('연결');
  });
  it('rejects wrong media type and releases auth cancellation registration', async () => {
    mocks.fetch.mockResolvedValue(new Response('{}', { headers: { 'content-type': 'application/json' } }));
    const request = await prepareResultArchive('session', frame, 8, signal());
    await expect(downloadResultArchive('result', request, signal())).rejects.toThrow('형식');
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  });
});
