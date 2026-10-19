import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { importResult } from '@/lib/api/resultImports';
import { createChatSession, getChatSession } from '@/lib/api/chatSessions';
import { createSimulation } from '@/lib/api/simulations';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { useResultImport } from '@/components/simulation/workbench/useResultImport';
import { prepareVtkResultImport } from '@/components/simulation/viewer/localVtkImport';
import type { LocalVtkSeries } from '@/components/simulation/viewer/localVtkSeries';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
vi.mock('@/lib/api/chatSessions', () => ({ createChatSession: vi.fn(), getChatSession: vi.fn() }));
vi.mock('@/lib/api/simulations', () => ({ createSimulation: vi.fn() }));
const file = new File(['<VTKFile/>'], 'frame.vtr');
const series: LocalVtkSeries = { frames: [{ name: 'frame.vtr', files: [file] }], canCombineFiles: false };
const result = { resultId: 'r', simulationId: 's', jobId: 'j', sourceType: 'uploaded', fields: ['SI'], outputTimesteps: [0], totalFiles: 1, totalSizeBytes: 10 };
const session = { sessionId: 'session', title: 'upload', status: 'active' as const, linkedSimulationId: 's', createdAt: '', updatedAt: '' };
beforeEach(() => { vi.mocked(getChatSession).mockResolvedValue(session); vi.mocked(createChatSession).mockResolvedValue(session); vi.mocked(apiRequest).mockResolvedValue(result); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe('original result persistence', () => {
  it('preserves nested reference bytes with a flat file picker', async () => {
    const xml = '<VTKFile type="PRectilinearGrid"><PRectilinearGrid WholeExtent="0 1 0 0 0 1"><Piece Source="parts/frame.vtr" Extent="0 1 0 0 0 1"/></PRectilinearGrid></VTKFile>';
    const root = new File([xml], 'root.pvtr');
    // jsdom File.text is polyfilled by production browser environments.
    Object.defineProperty(root, 'text', { value: async () => xml });
    const prepared = await prepareVtkResultImport({ frames: [{ name: 'root.pvtr', files: [root, file] }], canCombineFiles: false });
    expect(prepared.frames).toEqual([{ outputTimestep: 0, rootFile: 'root.pvtr' }]);
    expect(prepared.files).toEqual([{ path: 'root.pvtr', file: root }, { path: 'parts/frame.vtr', file }]);
    await importResult({ importId: 'id', sessionId: 'session', title: 'root', frames: prepared.frames }, prepared.files);
    const body = vi.mocked(apiRequest).mock.calls[0][1]?.body as FormData;
    expect(body.getAll('files').map(item => (item as File).name)).toEqual(['root.pvtr', 'parts/frame.vtr']);
    expect(JSON.parse(String(body.get('manifest'))).frames[0].outputTimestep).toBe(0);
  });

  it.each(['../frame.vtr', '/frame.vtr', 'https://host/frame.vtr', 'parts/../frame.vtr', 'a\u0000.vtr'])('rejects ambiguous or unsafe durable filename %s', async name => {
    await expect(prepareVtkResultImport({ ...series, frames: [{ name, files: [file] }] })).rejects.toThrow();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('requires explicit save; retries use the same import identity without changing input', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new Error('connection lost')).mockResolvedValueOnce(result);
    const onImported = vi.fn();
    const hook = renderHook(() => useResultImport({ series, sessionId: 'session', onImported }));
    expect(apiRequest).not.toHaveBeenCalled();
    await act(async () => { await hook.result.current.save(); });
    expect(hook.result.current.error).toBe('connection lost');
    await act(async () => { await hook.result.current.save(); });
    const manifests = vi.mocked(apiRequest).mock.calls.map(([, options]) => JSON.parse(String((options?.body as FormData).get('manifest'))));
    expect(manifests[0].importId).toBe(manifests[1].importId);
    expect(createSimulation).not.toHaveBeenCalled();
    expect(createChatSession).not.toHaveBeenCalled();
    expect(onImported).toHaveBeenCalledWith({ ...result, sessionId: 'session' });
    await act(async () => { await hook.result.current.save(); });
    expect(apiRequest).toHaveBeenCalledTimes(2);
  });

  it('creates only a draft container when the selected session has no simulation', async () => {
    vi.mocked(getChatSession).mockResolvedValue({ ...session, linkedSimulationId: null });
    const hook = renderHook(() => useResultImport({ series, sessionId: 'session' }));
    await act(async () => { await hook.result.current.save(); });
    expect(createSimulation).toHaveBeenCalledWith({ title: 'VTK · frame.vtr', chatSessionId: 'session' });
    expect(vi.mocked(apiRequest).mock.calls.every(([path]) => path === '/api/v1/result-imports')).toBe(true);
  });

  it('discards late completion after an account change', async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(apiRequest).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const onImported = vi.fn();
    const hook = renderHook(() => useResultImport({ series, sessionId: 'session', onImported }));
    let saving!: Promise<void>;
    act(() => { saving = hook.result.current.save(); });
    await waitFor(() => expect(apiRequest).toHaveBeenCalledOnce());
    const signal = vi.mocked(apiRequest).mock.calls[0][1]?.signal;
    act(() => notifyAuthSessionChanged());
    expect(signal?.aborted).toBe(true);
    await act(async () => { finish(result); await saving; });
    expect(onImported).not.toHaveBeenCalled();
    expect(hook.result.current.saved).toBeNull();
  });
});
