import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVtkDataSources } from '@/components/simulation/viewer/downloads/vtkDataSources';
import { VtkRequestCache } from '@/components/simulation/viewer/VtkRequestCache';
import { createDefaultAnalysisConfig } from '@/components/simulation/viewer/analysis/analysisRegistry';
import { downloadSelection } from '@/components/simulation/viewer/downloads/downloadSelection';
import { useSidebarDownload } from '@/components/simulation/viewer/downloads/useSidebarDownload';
import type { DownloadSource } from '@/components/simulation/viewer/downloads/downloadTypes';
import type { VtkDownloadSettings } from '@/components/simulation/viewer/downloads/vtkDownloadTypes';
import { computeVtkExportFrame } from '@/components/simulation/viewer/downloads/vtkExportCompute';
import { analysisModel } from './fixtures/analysisModel';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function settings(field = ''): VtkDownloadSettings {
  return {
    resultId: 'result', jobId: 'job', field: 'TEMP', primaryField: 'TEMP', availableFields: ['TEMP'],
    customField: null, supplementalFields: [], maxPoints: 200000,
    instances: [{ id: 'statistics', type: 'statistics', field, source: { kind: 'original' },
      enabled: false, visible: false, collapsed: true, config: createDefaultAnalysisConfig(null, field) }],
    probeCoordinate: null, profile: { start: null, end: null, resolution: 10, pattern: 'sample-uniformly' },
    roi: null, histogram: { bins: 4, range: null }, massThreshold: 1, display: {},
  };
}
const catalog = { timesteps: [0], label: 'VTK' };
const range = { from: 0, to: 0 };
function readySource(): DownloadSource {
  return { id: 'integrated', label: 'Integrated CSV', description: '',
    loadCatalog: vi.fn(async () => catalog), download: vi.fn() };
}

describe('CSV input preflight', () => {
  it.each(['', 'missing'])('rejects %j analysis input before reading files or allocating a Worker', async field => {
    const cache = new VtkRequestCache();
    const read = vi.spyOn(cache, 'getContent');
    const source = createVtkDataSources(cache, settings(field)).find(item => item.id === 'statistics:csv')!;
    expect(source.unavailableReason).toContain('입력 field');
    // Worker is unavailable in this environment: the domain rejection must happen first.
    await expect(source.download(catalog, range, new AbortController().signal, vi.fn())).rejects.toThrow('입력 field');
    expect(read).not.toHaveBeenCalled();
  });

  it('preflights every selection before downloading an earlier valid file', async () => {
    const first = readySource(), blocked = { ...readySource(), id: 'statistics', unavailableReason: '분석 입력 field가 없습니다.' };
    await expect(downloadSelection([first, blocked].map(source => ({ source, catalog, range })), new AbortController().signal, vi.fn()))
      .rejects.toMatchObject({ source: blocked, failure: expect.any(Error) });
    expect(first.download).not.toHaveBeenCalled();
    expect(blocked.download).not.toHaveBeenCalled();
  });

  it('skips blocked sources in select-all and prevents catalog reads through direct toggles', async () => {
    const ready = readySource(), blocked = { ...readySource(), id: 'statistics', unavailableReason: '입력 field를 선택하세요.' };
    const hook = renderHook(() => useSidebarDownload('job', () => [ready, blocked]));
    act(() => hook.result.current.show());
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    act(() => hook.result.current.toggleSource('statistics'));
    expect(hook.result.current.selectedIds).toEqual(['integrated']);
    expect(hook.result.current.allSelected).toBe(true);
    act(() => hook.result.current.toggleAll());
    expect(hook.result.current.canDownload).toBe(false);
    act(() => hook.result.current.toggleAll());
    await waitFor(() => expect(hook.result.current.canDownload).toBe(true));
    expect(hook.result.current.selectedIds).toEqual(['integrated']);
    expect(blocked.loadCatalog).not.toHaveBeenCalled();
  });

  it('keeps an open snapshot unchanged and enables configured Statistics on reopening', async () => {
    const cache = new VtkRequestCache();
    vi.spyOn(cache, 'getTimesteps').mockResolvedValue({ timesteps: [0], total_timesteps: 1 });
    const config = settings();
    const hook = renderHook(() => useSidebarDownload('job', () => createVtkDataSources(cache, config)));
    act(() => hook.result.current.show('statistics:csv'));
    expect(hook.result.current.canDownload).toBe(false);
    expect(hook.result.current.error).toContain('입력 field');
    expect(cache.getTimesteps).not.toHaveBeenCalled();
    config.instances[0].field = 'TEMP';
    expect(hook.result.current.sources.find(source => source.id === 'statistics:csv')?.unavailableReason).toBeTruthy();
    act(() => hook.result.current.close());
    act(() => hook.result.current.show('statistics:csv'));
    await waitFor(() => expect(hook.result.current.canDownload).toBe(true));
    expect(hook.result.current.sources.find(source => source.id === 'statistics:csv')?.unavailableReason).toBeUndefined();
    // Visibility/enabled state does not prohibit an explicitly requested, valid export.
    const frame = computeVtkExportFrame(analysisModel(), { settings: config, kind: 'analysis', instanceId: 'statistics' }, 0, null).frame;
    expect(frame.results.statistics).toMatchObject({ rows: [expect.objectContaining({ count: 6 })] });
  });

  it('marks unset profile and ROI inputs unavailable without blocking Scalar export', () => {
    const config = settings('TEMP');
    config.instances.push({ ...config.instances[0], id: 'profile', type: 'profile' },
      { ...config.instances[0], id: 'roi', type: 'stats' });
    const sources = createVtkDataSources(new VtkRequestCache(), config);
    expect(sources.find(source => source.id === 'profile:csv')?.unavailableReason).toContain('시작·종료');
    expect(sources.find(source => source.id === 'roi:csv')?.unavailableReason).toContain('ROI');
    expect(sources.find(source => source.id === 'scalar:csv')?.unavailableReason).toBeUndefined();
  });

  it('supports one valid derived producer and rejects an unconfigured one', () => {
    const config = settings('twice');
    config.instances.push({ ...config.instances[0], id: 'calculator', type: 'calculator', field: 'TEMP',
      config: { ...createDefaultAnalysisConfig(null, 'TEMP'), outputName: 'twice', expression: 'TEMP * 2' } });
    const cache = new VtkRequestCache();
    expect(createVtkDataSources(cache, config).find(source => source.id === 'statistics:csv')?.unavailableReason).toBeUndefined();
    config.instances[1].config.expression = '';
    expect(createVtkDataSources(cache, config).find(source => source.id === 'statistics:csv')?.unavailableReason).toContain('계산식');
  });
});
