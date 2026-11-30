import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '@/lib/api/experiments';
import { ExperimentBoardPage } from '@/components/pages/experiment-board/ExperimentBoardPage';
import { useExperimentBoard } from '@/components/pages/experiment-board/useExperimentBoard';
import { useExperimentSave } from '@/components/simulation/workbench/state/useExperimentSave';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

vi.mock('@/lib/api/experiments', () => ({ listExperiments: vi.fn(), getExperiment: vi.fn(), getExperimentScreenshot: vi.fn(),
  retryExperiment: vi.fn(), prepareExperimentDownload: vi.fn(), saveExperiment: vi.fn() }));
const completed: api.SavedExperiment = { saveId: 'save-a', title: 'SI 실험', authorName: '연구자', status: 'completed',
  resultId: 'result-a', jobId: 'job-a', simulationId: 'simulation-a', createdAt: '2026-11-30T00:00:00Z', updatedAt: '2026-11-30T00:00:00Z',
  completedFrames: 200, totalFrames: 200, savedBytes: 1024, canRetry: false, errorMessage: null,
  source: { execution: { inputSnapshot: { source: 'final_parameter_snapshot', parameters: { DT: '1e-7' }, metadata: { alloyType: 'Al-Si' }, ambiguousInputNames: [] } } },
  files: [{ name: 'experiment.zip', size: 100000000000, sha256: 'a'.repeat(64) }] };
const list = { items: [completed], page: 1, size: 20, total: 1 };
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
beforeEach(() => {
  vi.mocked(api.listExperiments).mockResolvedValue(list);
  vi.mocked(api.getExperiment).mockResolvedValue(completed);
  vi.mocked(api.getExperimentScreenshot).mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:fixture'), revokeObjectURL: vi.fn() }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

it('shows the shared experiment, original parameters and screenshot without original private-result calls', async () => {
  render(<ExperimentBoardPage />);
  fireEvent.click(await screen.findByRole('button', { name: /SI 실험/ }));
  expect(await screen.findByText('1e-7')).toBeTruthy();
  expect(await screen.findByAltText('SI 실험의 저장된 시각화 화면')).toBeTruthy();
  expect(screen.getByText(/로그인한 모든 사용자/)).toBeTruthy();
  expect(api.getExperimentScreenshot).toHaveBeenCalledWith('save-a', expect.any(AbortSignal));
});

it('uses a short-lived POST ticket for a very large archive instead of fetching its bytes into a Blob', async () => {
  vi.mocked(api.prepareExperimentDownload).mockResolvedValue({ action: '/api/v1/experiment-saves/save-a/download', token: 'temporary' });
  render(<ExperimentBoardPage />);
  fireEvent.click(await screen.findByRole('button', { name: /SI 실험/ }));
  fireEvent.click(await screen.findByRole('button', { name: '전체 파일 다운로드 준비' }));
  const button = await screen.findByRole('button', { name: 'ZIP 다운로드 시작' });
  const form = button.closest('form')!;
  expect(form.method).toBe('post');
  expect(form.action).not.toContain('temporary');
  expect(form.querySelector('input[name="token"]')?.getAttribute('value')).toBe('temporary');
  expect(api.prepareExperimentDownload).toHaveBeenCalledOnce();
});

it('displays failure and retries only when the API grants ownership', async () => {
  vi.mocked(api.getExperiment).mockResolvedValue({ ...completed, status: 'failed', canRetry: true, errorMessage: 'NAS unavailable' });
  vi.mocked(api.retryExperiment).mockResolvedValue({ ...completed, status: 'queued' });
  render(<ExperimentBoardPage />);
  fireEvent.click(await screen.findByRole('button', { name: /SI 실험/ }));
  fireEvent.click(await screen.findByRole('button', { name: '저장 다시 시도' }));
  await waitFor(() => expect(api.retryExperiment).toHaveBeenCalledWith('save-a', expect.any(AbortSignal)));
  expect(api.getExperimentScreenshot).not.toHaveBeenCalled();
});

it('discards late prior-account responses and revokes screenshot URLs', async () => {
  const hook = renderHook(() => useExperimentBoard());
  await waitFor(() => expect(hook.result.current.list?.total).toBe(1));
  act(() => hook.result.current.select('save-a'));
  await waitFor(() => expect(hook.result.current.screenshot).toBe('blob:fixture'));
  const late = deferred<api.ExperimentPage>();
  vi.mocked(api.listExperiments).mockReturnValueOnce(late.promise).mockResolvedValue({ ...list, items: [], total: 0 });
  act(() => { void hook.result.current.reload(); });
  act(() => notifyAuthSessionChanged());
  expect(hook.result.current.screenshot).toBeNull();
  await act(async () => late.resolve(list));
  await waitFor(() => expect(hook.result.current.list?.total).toBe(0));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fixture');
});

it('reuses the exact id and captured view on network retry and ignores an old authentication epoch', async () => {
  vi.stubGlobal('Image', class { src = ''; naturalWidth = 1; naturalHeight = 1; decode() { return Promise.resolve(); } });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,YQ==');
  const frame = { resultId: 'result-a', fieldName: 'SI', outputTimestep: 7, arrayAssociation: 'point' as const, component: 0,
    contentVersion: 'a'.repeat(64), physicalTime: null, sourceKind: 'original' as const };
  const selection = { sessionId: 's', simulationId: 'sim', jobId: 'job', frame: { ...frame, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: null }, tools: [], indexRegion: null };
  const capture = async () => ({ workspace: { jobId: 'job', frame, tools: [], indexRegion: null }, png: 'data:image/png;base64,YQ==', presentation: { renderMode: 'surface' } });
  const hook = renderHook(() => useExperimentSave(() => selection, capture));
  await act(async () => hook.result.current.prepare());
  vi.mocked(api.saveExperiment).mockRejectedValueOnce(new Error('timeout'));
  await act(async () => hook.result.current.submit('실험 A'));
  const first = vi.mocked(api.saveExperiment).mock.calls[0][0];
  const late = deferred<api.SavedExperiment>();
  vi.mocked(api.saveExperiment).mockReturnValueOnce(late.promise);
  act(() => { void hook.result.current.submit('실험 A'); });
  expect(vi.mocked(api.saveExperiment).mock.calls[1][0]).toEqual(first);
  expect(first.presentation.renderMode).toBe('surface');
  act(() => notifyAuthSessionChanged());
  await act(async () => late.resolve(completed));
  expect(hook.result.current.saved).toBeNull();
  expect(hook.result.current.request).toBeNull();
});
