import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareResultArchive, downloadResultArchive, restoreResultArchive, type ResultArchiveExportRequest } from '@/lib/api/resultArchives';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { useResultArchiveRestore } from '@/components/simulation/archive/useResultArchiveRestore';
import { ResultArchiveDialog } from '@/components/simulation/archive/ResultArchiveDialog';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

const mocks = vi.hoisted(() => ({ catalog: vi.fn(), manifest: vi.fn(), api: vi.fn(), fetch: vi.fn(), createSession: vi.fn(), getSession: vi.fn(), createSimulation: vi.fn() }));
vi.mock('@/lib/api/resultComparison', () => ({ discoverComparisonTimesteps: mocks.catalog }));
vi.mock('@/lib/api/results', () => ({ getResultFieldTimestepContentManifest: mocks.manifest }));
vi.mock('@/lib/api/chatSessions', () => ({ createChatSession: mocks.createSession, getChatSession: mocks.getSession }));
vi.mock('@/lib/api/simulations', () => ({ createSimulation: mocks.createSimulation }));
vi.mock('@/lib/apiClient', () => ({
  apiRequest: mocks.api, authFetch: mocks.fetch,
  createApiErrorFromResponse: vi.fn(async () => new Error('Server rejected archive')),
  ApiError: class extends Error { constructor(public status: number, public body: unknown) { super('Download contract rejected'); } },
}));

const frame: ResultRenderedFrame = { resultId: 'source-result', fieldName: 'rP2:0', arrayAssociation: 'point', component: 'scalar', outputTimestep: 701, contentVersion: 'a'.repeat(64), physicalTime: null, sourceKind: 'original' };
const request: ResultArchiveExportRequest = { sessionId: 'source-session', fieldName: frame.fieldName, arrayAssociation: 'point', component: 'scalar', frames: [{ outputTimestep: 701, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: null }], selectionPolicy: 'explicit_output_labels' };
const session = { sessionId: 'restore-session', linkedSimulationId: null };
const signal = () => new AbortController().signal;
function restored(importId: string) {
  return { resultId: importId, simulationId: 'restored-simulation', jobId: 'imported-job', sourceType: 'uploaded', jobStatus: 'imported', fields: [frame.fieldName], outputTimesteps: [701], totalSizeBytes: 32, totalFiles: 1, archiveId: 'signed-archive', restoredFrames: 1 };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function zipBytes() { const bytes = new Uint8Array(22); bytes.set([0x50, 0x4b, 0x05, 0x06]); return bytes; }
function manifest(label: number) { return { timestep: label, contentVersion: frame.contentVersion, physicalTime: null, totalSizeBytes: 1024, files: [{ filename: 'field.vtr' }] }; }
function sentRestore(index = 0) { return JSON.parse((mocks.api.mock.calls[index][1].body as FormData).get('manifest') as string); }

beforeEach(() => {
  vi.resetAllMocks();
  mocks.catalog.mockResolvedValue({ offset: 0, nextOffset: null, items: [{ timestep: 701 }] });
  mocks.manifest.mockImplementation(async (_result, _field, label) => manifest(label));
  mocks.createSession.mockResolvedValue(session);
  mocks.getSession.mockResolvedValue({ ...session, linkedSimulationId: 'restored-simulation' });
  mocks.createSimulation.mockResolvedValue({ simulationId: 'restored-simulation' });
  mocks.api.mockImplementation(async (_path, options) => restored(JSON.parse(options.body.get('manifest')).importId));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('independent representative metadata selection', () => {
  it('samples positions in the complete saved catalogue, preserving endpoints and current sparse label', async () => {
    const labels = [2, 10, 29, 105, 401, 701, 2000, 2001, 3000, 8000, 90001];
    mocks.catalog.mockImplementation(async (_result, _field, offset) => offset === 0
      ? { offset: 0, nextOffset: 6, items: labels.slice(0, 6).map(timestep => ({ timestep })) }
      : { offset: 6, nextOffset: null, items: labels.slice(6).map(timestep => ({ timestep })) });
    const chosen = await prepareResultArchive('source-session', frame, 4, signal());
    // Endpoints plus index 5 are pinned; index 2 is the first most-distant remaining index.
    expect(chosen.frames.map(row => row.outputTimestep)).toEqual([2, 29, 701, 90001]);
    expect(chosen.frames.every(row => row.expectedPhysicalTime === null)).toBe(true);
    expect(mocks.catalog.mock.calls.map(call => call[2])).toEqual([0, 6]);
    expect(mocks.manifest.mock.calls.map(call => call[2])).toEqual([2, 29, 701, 90001]);
    expect(mocks.api).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('rejects a duplicate straddling pages before pinning any original fields', async () => {
    mocks.catalog.mockResolvedValueOnce({ offset: 0, nextOffset: 2, items: [{ timestep: 2 }, { timestep: 701 }] })
      .mockResolvedValueOnce({ offset: 2, nextOffset: null, items: [{ timestep: 701 }, { timestep: 90001 }] });
    await expect(prepareResultArchive('source-session', frame, 4, signal())).rejects.toThrow();
    expect(mocks.manifest).not.toHaveBeenCalled();
  });

  it('rejects a disappeared current frame without inventing a replacement or physical time', async () => {
    mocks.catalog.mockResolvedValue({ offset: 0, nextOffset: null, items: [{ timestep: 700 }, { timestep: 702 }] });
    await expect(prepareResultArchive('source-session', frame, 3, signal())).rejects.toThrow();
    expect(mocks.manifest).not.toHaveBeenCalled();
  });

  it('stops the bounded catalogue scan before original reads at 1025 entries', async () => {
    mocks.catalog.mockImplementation(async (_result, _field, offset) => ({ offset, nextOffset: offset + 50, items: Array.from({ length: 50 }, (_, i) => ({ timestep: offset + i })) }));
    await expect(prepareResultArchive('source-session', frame, 3, signal())).rejects.toThrow('1,024');
    expect(mocks.catalog).toHaveBeenCalledTimes(21); expect(mocks.manifest).not.toHaveBeenCalled();
  });

  it('rejects a change from unknown to declared physical time even with unchanged bytes', async () => {
    mocks.manifest.mockResolvedValue({ ...manifest(701), physicalTime: 0 });
    await expect(prepareResultArchive('source-session', frame, 3, signal())).rejects.toThrow('변경');
  });

  it('enforces the total archive budget independently of each legal 32 MiB frame', async () => {
    mocks.catalog.mockResolvedValue({ offset: 0, nextOffset: null, items: [1, 2, 3, 701].map(timestep => ({ timestep })) });
    mocks.manifest.mockImplementation(async (_result, _field, label) => ({ ...manifest(label), totalSizeBytes: 32 * 1024 * 1024 }));
    await expect(prepareResultArchive('source-session', frame, 4, signal())).rejects.toThrow('128 MiB');
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('does not continue pinning another frame after an account switch during a manifest read', async () => {
    mocks.catalog.mockResolvedValue({ offset: 0, nextOffset: null, items: [2, 701, 90001].map(timestep => ({ timestep })) });
    const pending = deferred<ReturnType<typeof manifest>>(); mocks.manifest.mockReturnValueOnce(pending.promise);
    const preparing = prepareResultArchive('source-session', frame, 3, signal());
    const rejection = expect(preparing).rejects.toMatchObject({ name: 'AbortError' });
    await waitFor(() => expect(mocks.manifest).toHaveBeenCalledOnce());
    act(() => notifyAuthSessionChanged()); pending.resolve(manifest(2));
    await rejection; expect(mocks.manifest).toHaveBeenCalledOnce();
  });
});

describe('independent archive transfer boundary', () => {
  it.each([0, 134217729])('rejects an archive with %s bytes before sending any request', async size => {
    const file = new File(['archive'], 'evidence.zip');
    // Test the file-metadata boundary without allocating an oversized upload.
    Object.defineProperty(file, 'size', { value: size });
    await expect(restoreResultArchive({ importId: 'import-id', sessionId: 'restore-session', title: 'restored' }, file, signal())).rejects.toThrow('128 MiB');
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('allows the 128 MiB archive metadata boundary through the adapter', async () => {
    const file = new File(['archive'], 'evidence.zip');
    Object.defineProperty(file, 'size', { value: 134217728 });
    mocks.api.mockResolvedValue(restored('import-id'));
    const result = await restoreResultArchive({ importId: 'import-id', sessionId: 'restore-session', title: 'restored' }, file, signal());
    expect(result.resultId).toBe('import-id');
    expect(mocks.api).toHaveBeenCalledOnce();
  });

  it('preserves a bounded complete ZIP and exact pinned metadata without creating any session', async () => {
    mocks.fetch.mockResolvedValue(new Response(zipBytes(), { headers: { 'content-type': 'application/zip', 'content-length': '22' } }));
    const download = await downloadResultArchive(frame.resultId, request, signal());
    expect(download.blob.size).toBe(22); expect(download.contentType).toBe('application/zip');
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toEqual(request);
    expect(mocks.fetch.mock.calls[0][1].signal.aborted).toBe(true);
    expect(mocks.createSession).not.toHaveBeenCalled(); expect(mocks.createSimulation).not.toHaveBeenCalled();
  });

  it.each(['21', '23', '134217729', 'NaN', '0'])('rejects mismatched or illegal Content-Length %s', async length => {
    mocks.fetch.mockResolvedValue(new Response(zipBytes(), { headers: { 'content-type': 'application/zip', 'content-length': length } }));
    await expect(downloadResultArchive(frame.resultId, request, signal())).rejects.toThrow();
  });

  it('cancels a body still streaming after account replacement, returning no downloadable object', async () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(zipBytes()); }, cancel });
    mocks.fetch.mockResolvedValue(new Response(body, { headers: { 'content-type': 'application/zip' } }));
    const downloading = downloadResultArchive(frame.resultId, request, signal());
    const rejection = expect(downloading).rejects.toMatchObject({ name: 'AbortError' });
    await waitFor(() => expect(body.locked).toBe(true));
    act(() => notifyAuthSessionChanged());
    await rejection; expect(cancel).toHaveBeenCalledOnce(); expect(body.locked).toBe(false);
  });

  it('does not send an already cancelled export', async () => {
    const cancelled = new AbortController(); cancelled.abort();
    await expect(downloadResultArchive(frame.resultId, request, cancelled.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it.each([
    { resultId: 'another-import' }, { jobStatus: 'completed' }, { sourceType: 'simulation' },
    { restoredFrames: true }, { restoredFrames: 17 }, { restoredFrames: 0 },
  ])('rejects a restore response that changes import identity/status/count: %j', async changed => {
    mocks.api.mockResolvedValue({ ...restored('import-id'), ...changed });
    await expect(restoreResultArchive({ importId: 'import-id', sessionId: 'restore-session', title: 'restored' }, new File(['archive'], 'archive.zip'), signal())).rejects.toThrow('연결');
  });
});

describe('independent explicit restore state and idempotency', () => {
  it('creates nothing on selection and reuses the same import/session after an ambiguous transport failure', async () => {
    const onImported = vi.fn(), hook = renderHook(() => useResultArchiveRestore(onImported));
    act(() => hook.result.current.select(new File(['archive'], 'evidence.zip')));
    expect(mocks.createSession).not.toHaveBeenCalled(); expect(mocks.api).not.toHaveBeenCalled();
    mocks.api.mockRejectedValueOnce(new Error('Connection lost after upload'));
    await act(async () => hook.result.current.restore());
    const first = sentRestore(); expect(hook.result.current.error).toMatch(/Connection lost/);
    await act(async () => hook.result.current.restore());
    expect(sentRestore(1)).toEqual(first);
    expect(mocks.createSession).toHaveBeenCalledOnce(); expect(mocks.createSimulation).toHaveBeenCalledOnce();
    expect(mocks.getSession).toHaveBeenCalledWith('restore-session');
    expect(onImported).toHaveBeenCalledOnce();
    expect(onImported.mock.calls[0][0]).toMatchObject({ sessionId: 'restore-session', resultId: first.importId, jobStatus: 'imported' });
    await act(async () => hook.result.current.restore());
    expect(onImported).toHaveBeenCalledTimes(2); expect(mocks.api).toHaveBeenCalledTimes(2);
  });

  it('ignores a second restore click while the initial session request is pending', async () => {
    const pending = deferred<typeof session>(); mocks.createSession.mockReturnValue(pending.promise);
    const hook = renderHook(() => useResultArchiveRestore());
    act(() => hook.result.current.select(new File(['archive'], 'evidence.zip')));
    let saving!: Promise<void>; act(() => { saving = hook.result.current.restore(); void hook.result.current.restore(); });
    expect(mocks.createSession).toHaveBeenCalledOnce(); expect(mocks.api).not.toHaveBeenCalled();
    await act(async () => { pending.resolve(session); await saving; });
    expect(mocks.api).toHaveBeenCalledOnce();
  });

  it('prevents downstream simulation/import writes after an account change during session creation', async () => {
    const pending = deferred<typeof session>(); mocks.createSession.mockReturnValue(pending.promise);
    const onImported = vi.fn(), hook = renderHook(() => useResultArchiveRestore(onImported));
    act(() => hook.result.current.select(new File(['archive'], 'evidence.zip')));
    let saving!: Promise<void>; act(() => { saving = hook.result.current.restore(); });
    act(() => notifyAuthSessionChanged());
    await act(async () => { pending.resolve(session); await saving; });
    expect(mocks.createSimulation).not.toHaveBeenCalled(); expect(mocks.api).not.toHaveBeenCalled();
    expect(hook.result.current.file).toBeNull(); expect(hook.result.current.saved).toBeNull(); expect(onImported).not.toHaveBeenCalled();
  });

  it('aborts an old upload when another file is selected and ignores its late success', async () => {
    const pending = deferred<ReturnType<typeof restored>>(); mocks.api.mockReturnValueOnce(pending.promise);
    const onImported = vi.fn(), hook = renderHook(() => useResultArchiveRestore(onImported));
    act(() => hook.result.current.select(new File(['first'], 'first.zip')));
    let saving!: Promise<void>; act(() => { saving = hook.result.current.restore(); });
    await waitFor(() => expect(mocks.api).toHaveBeenCalledOnce());
    const first = sentRestore(), oldSignal = mocks.api.mock.calls[0][1].signal as AbortSignal;
    act(() => hook.result.current.select(new File(['second'], 'second.zip')));
    expect(oldSignal.aborted).toBe(true);
    await act(async () => { pending.resolve(restored(first.importId)); await saving; });
    expect(onImported).not.toHaveBeenCalled(); expect(hook.result.current.saved).toBeNull();
    await act(async () => hook.result.current.restore());
    expect(sentRestore(1).importId).not.toBe(first.importId); expect(onImported).toHaveBeenCalledOnce();
  });

  it('aborts a restore on unmount without publishing a late imported result', async () => {
    const pending = deferred<ReturnType<typeof restored>>(); mocks.api.mockReturnValueOnce(pending.promise);
    const onImported = vi.fn(), hook = renderHook(() => useResultArchiveRestore(onImported));
    act(() => hook.result.current.select(new File(['archive'], 'evidence.zip')));
    let saving!: Promise<void>; act(() => { saving = hook.result.current.restore(); });
    await waitFor(() => expect(mocks.api).toHaveBeenCalledOnce());
    const first = sentRestore(), oldSignal = mocks.api.mock.calls[0][1].signal as AbortSignal;
    hook.unmount(); expect(oldSignal.aborted).toBe(true);
    await act(async () => { pending.resolve(restored(first.importId)); await saving; });
    expect(onImported).not.toHaveBeenCalled();
  });

  it('does not create a session for an empty selected archive', async () => {
    const hook = renderHook(() => useResultArchiveRestore());
    act(() => hook.result.current.select(new File([], 'empty.zip')));
    await act(async () => hook.result.current.restore());
    expect(hook.result.current.error).toBeTruthy(); expect(mocks.createSession).not.toHaveBeenCalled();
  });
});

describe('archive dialog selection lifetime', () => {
  it('refuses an export when the displayed frame changes after metadata review', async () => {
    let selected = frame;
    render(<ResultArchiveDialog sessionId="source-session" scopeKey="source-result:rP2" getFrame={() => selected} />);
    fireEvent.click(screen.getByRole('button', { name: '대표 결과 보관' }));
    fireEvent.click(screen.getByRole('button', { name: '대표 프레임 확인' }));
    await screen.findByText('출력 번호: 701');
    selected = { ...frame, outputTimestep: 90001 };
    fireEvent.click(screen.getByRole('button', { name: 'ZIP 다운로드' }));
    expect(await screen.findByRole('alert')).toBeTruthy(); expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('aborts metadata review when the workspace result changes and discards its late selection', async () => {
    const pending = deferred<{ offset: number; nextOffset: null; items: { timestep: number }[] }>();
    mocks.catalog.mockReturnValueOnce(pending.promise);
    const view = render(<ResultArchiveDialog sessionId="source-session" scopeKey="source-result" getFrame={() => frame} />);
    fireEvent.click(screen.getByRole('button', { name: '대표 결과 보관' }));
    fireEvent.click(screen.getByRole('button', { name: '대표 프레임 확인' }));
    const oldSignal = mocks.catalog.mock.calls[0][3] as AbortSignal;
    view.rerender(<ResultArchiveDialog sessionId="other-session" scopeKey="other-result" getFrame={() => ({ ...frame, resultId: 'other-result' })} />);
    expect(oldSignal.aborted).toBe(true);
    await act(async () => pending.resolve({ offset: 0, nextOffset: null, items: [{ timestep: 701 }] }));
    expect(screen.queryByText('출력 번호: 701')).toBeNull(); expect(mocks.manifest).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '대표 결과 보관' }));
    expect((screen.getByRole('button', { name: 'ZIP 다운로드' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
