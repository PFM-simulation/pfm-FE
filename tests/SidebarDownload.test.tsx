import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSidebarDownload } from '@/components/simulation/viewer/downloads/useSidebarDownload';
import * as downloadFiles from '@/components/simulation/viewer/downloads/downloadTypes';
import type { DownloadSource } from '@/components/simulation/viewer/downloads/downloadTypes';
import { ApiError } from '@/lib/apiClient';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { computeVtkExportFrame } from '@/components/simulation/viewer/downloads/vtkExportCompute';
import { RP2_VALUES_CSV_HEADER, isRp2ValuesCsv, rp2ValuesCsvChunks, serializeVtkExportFrame } from '@/components/simulation/viewer/downloads/vtkExportSerialize';
import { DOWNLOAD_MAX_BYTES } from '@/lib/downloadLimits';
import { createDefaultAnalysisConfig } from '@/components/simulation/viewer/analysis/analysisRegistry';
import type { VtkDownloadSettings } from '@/components/simulation/viewer/downloads/vtkDownloadTypes';
import { analysisModel } from './fixtures/analysisModel';
import { appendOriginalVtk, createOriginalVtkSource } from '@/components/simulation/viewer/downloads/vtkOriginalSource';
import { createVtkDataSources } from '@/components/simulation/viewer/downloads/vtkDataSources';
import { parseCustomFieldExpression } from '@/components/simulation/viewer/vtkCustomField';
import type { VtkRequestCache } from '@/components/simulation/viewer/VtkRequestCache';
import { ZipStore } from '@/components/simulation/viewer/downloads/zipStore';
import { IntegratedDataDownloadButton } from '@/components/simulation/viewer/downloads/IntegratedDataDownloadButton';
import { AnalysisChartFrame } from '@/components/simulation/viewer/AnalysisChartFrame';
import { VisualizationDownloadAvailabilityProvider } from '@/components/simulation/viewer/downloads/VisualizationDownloadAvailability';
import { Blob as NodeBlob } from 'node:buffer';
import { captureResultRenderedFrame } from '@/components/simulation/viewer/resultRenderedFrame';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('binds chat context to exact original render and refuses legacy or derived metadata', () => {
  const model = analysisModel();
  const content = { field: 'TEMP', timestep: 120, physical_time: 288.7554, content_version: 'a'.repeat(64),
    filename: 'root.vtr', content: '', content_encoding: 'utf-8', media_type: 'application/xml',
    size_bytes: 0, piece_files: [], total_piece_files: 0 };
  const frame = captureResultRenderedFrame('result-1', 'TEMP', content, model);
  expect(frame).toMatchObject({ outputTimestep: 120, physicalTime: 288.7554, component: 0,
    arrayAssociation: 'point', contentVersion: 'a'.repeat(64), sourceKind: 'original' });
  expect(captureResultRenderedFrame('result-1', 'TEMP', { ...content, content_version: undefined }, model)).toBeNull();
  expect(captureResultRenderedFrame('result-1', 'TEMP', content, { ...model, scalarName: 'custom' })).toBeNull();
  expect(captureResultRenderedFrame('result-1', 'ZN', content, model)).toBeNull();
  expect(captureResultRenderedFrame('result-1', 'TEMP', { ...content, physical_time: NaN }, model)).toBeNull();
  expect(captureResultRenderedFrame('result-1', 'TEMP', { ...content, timestep: 1.5 }, model)).toBeNull();
});
const source = (): DownloadSource => ({ id: 'integrated', label: 'CSV', description: '', loadCatalog: vi.fn(async () => ({ timesteps: [100, 200, 500], label: 'NNNN' })), download: vi.fn(async () => ({ blob: new Blob(['complete']), filename: 'data.csv', contentType: 'text/csv' })) });

describe('download workflow', () => {
  it('labels the Job-only desktop entry as the integrated CSV download', () => {
    render(<IntegratedDataDownloadButton jobId="job-1" jobLabel="Job 1" />);
    expect(screen.getByRole('button', { name: 'Integrated CSV 다운로드' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '데이터 다운로드' })).toBeNull();
  });

  it('hides optional chart exports when desktop download availability is disabled', () => {
    render(
      <VisualizationDownloadAvailabilityProvider enabled={false}>
        <AnalysisChartFrame xAxisLabel="x" yAxisLabel="y"><svg role="img" aria-label="chart" /></AnalysisChartFrame>
      </VisualizationDownloadAvailabilityProvider>,
    );
    expect(screen.getByRole('img', { name: 'chart' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /PNG/ })).toBeNull();
  });

  it('selects both endpoints inclusively using labels', () => {
    expect(downloadFiles.selectDownloadTimesteps([100, 200, 500], { from: 200, to: 500 })).toEqual([200, 500]);
    expect(downloadFiles.selectDownloadTimesteps([100, 200, 500], { from: 200, to: 200 })).toEqual([200]);
    expect(() => downloadFiles.selectDownloadTimesteps([100, 200], { from: 2, to: 100 })).toThrow();
  });
  it('saves only after the complete selected range finishes', async () => {
    const adapter = source(); const save = vi.spyOn(downloadFiles, 'saveDownload').mockImplementation(() => {});
    const hook = renderHook(() => useSidebarDownload('job-1', () => [adapter]));
    act(() => hook.result.current.show()); await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    act(() => hook.result.current.setFrom('integrated', 200));
    await act(() => hook.result.current.download());
    expect(adapter.download).toHaveBeenCalledWith(expect.anything(), { from: 200, to: 500 }, expect.anything(), expect.any(Function));
    expect(save).toHaveBeenCalledOnce();
  });
  it('discards expired catalog and requires confirmation of the refreshed range', async () => {
    const adapter = source(); const save = vi.spyOn(downloadFiles, 'saveDownload').mockImplementation(() => {});
    vi.mocked(adapter.download).mockRejectedValueOnce(new ApiError(409, { error: { code: 'INTEGRATED_DATA_SNAPSHOT_EXPIRED', message: 'expired' } }));
    const hook = renderHook(() => useSidebarDownload('job', () => [adapter]));
    act(() => hook.result.current.show()); await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    await act(() => hook.result.current.download());
    expect(adapter.loadCatalog).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled(); expect(adapter.download).toHaveBeenCalledOnce();
    expect(hook.result.current.message).toContain('범위를 확인');
    await act(() => hook.result.current.download()); expect(save).toHaveBeenCalledOnce();
  });
  it.each(['cancel', 'owner', 'session'])('does not save late results after %s', async reason => {
    const adapter = source(); const save = vi.spyOn(downloadFiles, 'saveDownload').mockImplementation(() => {});
    let resolve!: (file: { blob: Blob; filename: string; contentType: string }) => void;
    vi.mocked(adapter.download).mockImplementation(() => new Promise(done => { resolve = done; }));
    const hook = renderHook(({ owner }) => useSidebarDownload(owner, () => [adapter]), { initialProps: { owner: 'job-1' } });
    act(() => hook.result.current.show()); await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    let pending!: Promise<void>;
    act(() => { pending = hook.result.current.download(); });
    if (reason === 'cancel') act(() => hook.result.current.cancel());
    else if (reason === 'owner') hook.rerender({ owner: 'job-2' });
    else act(() => notifyAuthSessionChanged());
    await act(async () => { resolve({ blob: new Blob(['partial']), filename: 'bad.csv', contentType: 'text/csv' }); await pending; });
    expect(save).not.toHaveBeenCalled();
  });
  it('selects distinct catalogs without confusing CSV solver labels and VTK labels', async () => {
    const integrated = source(), vtk = { ...source(), id: 'vtk', loadCatalog: vi.fn(async () => ({ timesteps: [1, 3], label: 'VTK output' })) };
    const hook = renderHook(() => useSidebarDownload('job', () => [integrated, vtk]));
    act(() => hook.result.current.show()); await waitFor(() => expect(hook.result.current.rangeGroups[0]?.to).toBe(500));
    act(() => hook.result.current.setFrom('integrated', 200));
    act(() => hook.result.current.toggleSource('vtk')); await waitFor(() => expect(hook.result.current.rangeGroups).toHaveLength(2));
    expect(hook.result.current.rangeGroups.map(group => [group.from, group.to])).toEqual([[200, 500], [1, 3]]);
    act(() => hook.result.current.toggleSource('integrated')); await waitFor(() => expect(hook.result.current.rangeGroups).toHaveLength(1));
    act(() => hook.result.current.toggleSource('integrated')); await waitFor(() => expect(hook.result.current.rangeGroups).toHaveLength(2));
    expect(hook.result.current.rangeGroups[0].from).toBe(200);
    expect(integrated.loadCatalog).toHaveBeenCalledOnce();
  });
  it('selects all, shares only matching catalogs, and saves one complete archive', async () => {
    vi.stubGlobal('Blob', NodeBlob);
    const integrated = source();
    const vtk = { ...source(), id: 'probe:csv', rangeKey: 'vtk', loadCatalog: vi.fn(async () => ({ timesteps: [1, 3], label: 'VTK output' })) };
    const other = { ...source(), id: 'probe:json', rangeKey: 'vtk', loadCatalog: vi.fn(async () => ({ timesteps: [1, 3], label: 'VTK output' })) };
    const save = vi.spyOn(downloadFiles, 'saveDownload').mockImplementation(() => {});
    const hook = renderHook(() => useSidebarDownload('job', () => [integrated, vtk, other]));
    act(() => hook.result.current.show()); await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    act(() => hook.result.current.toggleAll()); await waitFor(() => expect(hook.result.current.rangeGroups).toHaveLength(2));
    expect(hook.result.current.allSelected).toBe(true);
    expect(other.loadCatalog).not.toHaveBeenCalled();
    act(() => { hook.result.current.setFrom('integrated', 200); hook.result.current.setFrom('vtk', 3); });
    await act(() => hook.result.current.download());
    expect(save).toHaveBeenCalledOnce();
    const file = save.mock.calls[0][0];
    expect(file.filename).toBe('visualization_data.zip');
    const zip = new TextDecoder().decode(await file.blob.arrayBuffer());
    expect(zip).toContain('01/data.csv'); expect(zip).toContain('02/data.csv'); expect(zip).toContain('03/data.csv');
    expect(integrated.download).toHaveBeenCalledWith(expect.anything(), { from: 200, to: 500 }, expect.anything(), expect.any(Function));
    for (const adapter of [vtk, other]) expect(adapter.download).toHaveBeenCalledWith(expect.anything(), { from: 3, to: 3 }, expect.anything(), expect.any(Function));
    act(() => hook.result.current.toggleAll());
    expect(hook.result.current.selectedIds).toEqual([]); expect(hook.result.current.canDownload).toBe(false);
    await act(() => hook.result.current.download()); expect(save).toHaveBeenCalledOnce();
  });
  it.each(['failure', 'cancel'])('never saves partial batches after a later file %s', async reason => {
    vi.stubGlobal('Blob', NodeBlob);
    const first = source(), second = { ...source(), id: 'second' }, last = { ...source(), id: 'last' };
    const save = vi.spyOn(downloadFiles, 'saveDownload').mockImplementation(() => {});
    let resolve!: (file: { blob: Blob; filename: string; contentType: string }) => void;
    if (reason === 'failure') vi.mocked(second.download).mockRejectedValue(new Error('second failed'));
    else vi.mocked(second.download).mockImplementation(() => new Promise(done => { resolve = done; }));
    const hook = renderHook(() => useSidebarDownload('job', () => [first, second, last]));
    act(() => hook.result.current.show()); await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    act(() => hook.result.current.toggleAll()); await waitFor(() => expect(hook.result.current.rangeGroups).toHaveLength(3));
    let pending!: Promise<void>;
    act(() => { pending = hook.result.current.download(); });
    await waitFor(() => expect(second.download).toHaveBeenCalledOnce());
    if (reason === 'cancel') {
      act(() => hook.result.current.cancel());
      resolve({ blob: new Blob(['late']), filename: 'late.csv', contentType: 'text/csv' });
    }
    await act(() => pending);
    expect(save).not.toHaveBeenCalled(); expect(last.download).not.toHaveBeenCalled();
  });
  it('refreshes only an expired batch catalog and retains every file selection and range', async () => {
    vi.stubGlobal('Blob', NodeBlob);
    const integrated = source(), vtk = { ...source(), id: 'vtk', loadCatalog: vi.fn(async () => ({ timesteps: [1, 3], label: 'VTK output' })) };
    vi.mocked(integrated.download).mockRejectedValueOnce(new ApiError(409, { error: { code: 'INTEGRATED_DATA_SNAPSHOT_CHANGED', message: 'changed' } }));
    const save = vi.spyOn(downloadFiles, 'saveDownload').mockImplementation(() => {});
    const hook = renderHook(() => useSidebarDownload('job', () => [integrated, vtk]));
    act(() => hook.result.current.show()); await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    act(() => hook.result.current.toggleAll()); await waitFor(() => expect(hook.result.current.rangeGroups).toHaveLength(2));
    act(() => hook.result.current.setFrom('vtk', 3));
    await act(() => hook.result.current.download());
    expect(save).not.toHaveBeenCalled(); expect(vtk.download).not.toHaveBeenCalled();
    expect(integrated.loadCatalog).toHaveBeenCalledTimes(2); expect(vtk.loadCatalog).toHaveBeenCalledOnce();
    expect(hook.result.current.selectedIds).toEqual(['integrated', 'vtk']);
    expect(hook.result.current.rangeGroups[1].from).toBe(3);
    expect(hook.result.current.message).toContain('범위를 확인');
    await act(() => hook.result.current.download()); expect(save).toHaveBeenCalledOnce();
  });
});

const settings = (): VtkDownloadSettings => ({ jobId: 'job', resultId: 'result', field: 'TEMP', primaryField: 'TEMP', availableFields: ['TEMP'], customField: null, supplementalFields: [], maxPoints: 200000, instances: [], probeCoordinate: null,
  profile: { start: [0, 0, 0], end: [2, 0, 2], resolution: 4, pattern: 'sample-uniformly' }, roi: { iMin: 0, iMax: 2, jMin: 0, jMax: 0, kMin: 0, kMax: 1 }, histogram: { bins: 4, range: [0, 4] }, massThreshold: 1, display: {} });
describe('range computation and file completeness', () => {
  it('writes one numeric rP2 row per sampled point while preserving coordinates and provenance', () => {
    const config = settings();
    config.field = 'rP2'; config.primaryField = 'rP2';
    expect(isRp2ValuesCsv({ kind: 'scalar', settings: config }, 'csv')).toBe(true);
    expect(isRp2ValuesCsv({ kind: 'scalar', settings: config }, 'json')).toBe(false);
    const model = analysisModel();
    const values = Float32Array.from([0, 0.1, 0.2, 0.3, 0.4, 0.5]);
    model.scalarName = 'rP2'; model.scalars = values;
    model.scalarArrays = [{ name: 'rP2', values, range: [0, 0.5] }];
    model.sampled = true; model.sourcePointCount = 100;
    const rows = [...rp2ValuesCsvChunks(model, 6)].join('').trim().split('\r\n');
    expect(RP2_VALUES_CSV_HEADER).toContain('pointIndex,x,y,z,i,j,k,rP2');
    expect(rows).toHaveLength(6);
    expect(rows[5]).toBe('"6","","","true","6","100","point","5","2","0","2","2","0","1","0.5"');
    expect(() => [...rp2ValuesCsvChunks({ ...model, gridIndices: new Int32Array(0) }, 6)]).toThrow();
  });

  it('keeps three 150,300-point rP2 frames below the browser file budget', () => {
    const pointCount = 150_300;
    const model = analysisModel();
    const values = new Float32Array(pointCount).fill(0.123456789);
    const points = new Float32Array(pointCount * 3);
    const gridIndices = new Int32Array(pointCount * 3);
    for (let index = 0; index < pointCount; index++) {
      points[index * 3] = index * 0.1;
      gridIndices[index * 3] = index;
    }
    model.points = points; model.gridIndices = gridIndices;
    model.pointCount = pointCount; model.sourcePointCount = 549_000; model.sampled = true;
    model.scalarArrays = [{ name: 'rP2', values, range: [0, 0.5] }];
    const encoder = new TextEncoder();
    let frameBytes = 0;
    for (const chunk of rp2ValuesCsvChunks(model, 217)) frameBytes += encoder.encode(chunk).byteLength;
    expect(RP2_VALUES_CSV_HEADER.length + frameBytes * 3).toBeLessThan(DOWNLOAD_MAX_BYTES);
  }, 30_000);

  it('preselects the selected rP2 numerical CSV on desktop', async () => {
    const cache = { getTimesteps: vi.fn(async () => ({ timesteps: [6, 7] })) } as unknown as VtkRequestCache;
    const config = settings();
    config.field = 'rP2'; config.primaryField = 'rP2'; config.availableFields = ['rP2'];
    const scalarSource = createVtkDataSources(cache, config).find(source => source.id === 'scalar:csv');
    expect(scalarSource).toBeDefined();
    expect(scalarSource?.label).toContain('rP2 값');
    expect(scalarSource?.singleTimestep).toBe(true);
    expect(scalarSource?.supportsCsvInterval).toBe(false);
    expect(downloadFiles.rangeForSource(scalarSource!, { from: 6, to: 7, interval: 2 })).toEqual({ from: 6, to: 6 });
    const hook = renderHook(() => useSidebarDownload('job', () => [scalarSource!]));
    act(() => hook.result.current.show('scalar:csv'));
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    expect(hook.result.current.selectedIds).toEqual(['scalar:csv']);
    expect(hook.result.current.rangeGroups[0].catalog.timesteps).toEqual([6, 7]);
    expect(hook.result.current.rangeGroups[0]).toMatchObject({ singleTimestep: true, selectedCount: 1 });
    act(() => hook.result.current.setFrom(hook.result.current.rangeGroups[0].key, 7));
    expect(hook.result.current.rangeGroups[0]).toMatchObject({ from: 7, to: 7, selectedCount: 1 });
  });

  it('exports rP2 scalar values with sample metadata', () => {
    const config = settings();
    config.field = 'rP2'; config.primaryField = 'rP2'; config.availableFields = ['rP2'];
    const model = analysisModel();
    const values = Float32Array.from([0, 0.1, 0.2, 0.3, 0.4, 0.5]);
    model.scalarName = 'rP2'; model.scalars = values;
    model.scalarArrays = [{ name: 'rP2', values, range: [0, 0.5] }];
    model.sampled = true; model.sourcePointCount = 100;
    const frame = computeVtkExportFrame(model, { kind: 'scalar', settings: config }, 6, null).frame;
    const csv = serializeVtkExportFrame(frame, 'csv');
    expect(csv).toContain('"6","","","true","6","100"');
    expect(csv).toContain('"rP2","values.5","0.5"');
  });

  it('keeps numerical rP2 values in the interface profile CSV', () => {
    const parsed = parseCustomFieldExpression('interface(iPH1,rP2,0.1)', ['iPH1', 'rP2']);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const config = settings();
    config.field = 'iPH1'; config.primaryField = 'iPH1';
    config.customField = parsed.spec; config.supplementalFields = ['rP2'];
    const model = analysisModel();
    const ids = Float32Array.from([1, 2, 3, 1, 2, 3]);
    const values = Float32Array.from([0, 0.1, 0.2, 0.3, 0.4, 0.5]);
    model.scalarName = 'iPH1'; model.scalars = ids;
    model.scalarArrays = [{ name: 'iPH1', values: ids, range: [1, 3] }, { name: 'rP2', values, range: [0, 0.5] }];
    const frame = computeVtkExportFrame(model, { kind: 'profile', settings: config }, 6, null).frame;
    const samples = frame.results.rP2 as Array<{ value: number | null }>;
    expect(samples.some(sample => sample.value !== null && sample.value > 0 && sample.value < 0.5)).toBe(true);
    expect(serializeVtkExportFrame(frame, 'csv')).toContain('"rP2"');
  });

  it('includes both original source fields when downloading an rP2 interface ZIP', async () => {
    vi.stubGlobal('Blob', NodeBlob);
    const getContent = vi.fn(async (_resultId: string, field: string, timestep: number) => {
      const content = `<VTKFile field="${field}">${field === 'rP2' ? '0.25' : '2'}</VTKFile>`;
      return { field, timestep, content, filename: 'data.vtr', content_encoding: 'utf-8', size_bytes: new TextEncoder().encode(content).length,
        piece_files: [], total_piece_files: 0 };
    });
    const cache = { getContent, getTimesteps: vi.fn(async () => ({ timesteps: [6] })) } as unknown as VtkRequestCache;
    const source = createOriginalVtkSource(cache, 'result', 'iPH1', ['rP2']);
    const file = await source.download({ timesteps: [6], label: 'VTK output label' }, { from: 6, to: 6 }, new AbortController().signal, vi.fn());
    const bytes = new Uint8Array(await file.blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const entries = new Map<string, string>();
    let offset = 0;
    while (view.getUint32(offset, true) === 0x04034b50) {
      const size = view.getUint32(offset + 18, true);
      const nameLength = view.getUint16(offset + 26, true);
      const name = new TextDecoder().decode(bytes.slice(offset + 30, offset + 30 + nameLength));
      const contentStart = offset + 30 + nameLength;
      entries.set(name, new TextDecoder().decode(bytes.slice(contentStart, contentStart + size)));
      offset = contentStart + size;
    }
    expect(getContent.mock.calls.map(call => call[1])).toEqual(['iPH1', 'rP2']);
    expect(entries.get('timestep_6/rP2/data.vtr')).toContain('0.25');
    expect(entries.get('timestep_6/iPH1/data.vtr')).toContain('field="iPH1"');
  });

  it('preselects the RP2 original ZIP from the desktop download action', async () => {
    vi.stubGlobal('Blob', NodeBlob);
    const getContent = vi.fn(async (_resultId: string, field: string, timestep: number) => {
      const content = `<VTKFile field="${field}">0.25</VTKFile>`;
      return { field, timestep, content, filename: 'data.vtr', content_encoding: 'utf-8', size_bytes: new TextEncoder().encode(content).length,
        piece_files: [], total_piece_files: 0 };
    });
    const cache = { getContent, getTimesteps: vi.fn(async () => ({ timesteps: [6, 7] })) } as unknown as VtkRequestCache;
    const original = createOriginalVtkSource(cache, 'result', 'iPH1', ['rP2']);
    const save = vi.spyOn(downloadFiles, 'saveDownload').mockImplementation(() => {});
    const hook = renderHook(() => useSidebarDownload('job', () => [original]));

    act(() => hook.result.current.show('vtk:zip'));
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    expect(hook.result.current.selectionLabel).toContain('iPH1 + rP2');
    act(() => { hook.result.current.setFrom(original.rangeKey!, 6); hook.result.current.setTo(original.rangeKey!, 6); });
    await act(() => hook.result.current.download());
    expect(save).toHaveBeenCalledOnce();
    expect(getContent.mock.calls.map(call => call[1])).toEqual(['iPH1', 'rP2']);
  });

  it('uses physical Probe coordinates for every timestep, retaining sampled metadata', () => {
    const config = settings(); config.instances = [{ id: 'probe', type: 'probe', field: 'TEMP', enabled: true, visible: true, collapsed: false, source: { kind: 'original' }, config: { ...createDefaultAnalysisConfig(null, 'TEMP'), coordinate: [1, 0, 2] } }];
    const request = { kind: 'analysis' as const, settings: config, instanceId: 'probe' };
    const original = analysisModel(); const changed = analysisModel(undefined, (x, _y, z) => x + z + 10);
    const first = computeVtkExportFrame(original, request, 100, null).frame;
    const second = computeVtkExportFrame({ ...changed, sampled: true, sourcePointCount: 1000 }, request, 500, null).frame;
    expect(JSON.parse(serializeVtkExportFrame(first, 'json')).results.probe.rows[0].value).toBe(3);
    expect(JSON.parse(serializeVtkExportFrame(second, 'json')).results.probe.rows[0].value).toBe(13);
    expect(second.sourcePointCount).toBe(1000); expect(original.scalars?.[4]).toBe(3);
  });
  it('exports actual threshold geometry and derived values, rather than summary alone', () => {
    const config = settings(); config.instances = [{ id: 'calc', type: 'calculator', field: 'TEMP', enabled: true, visible: true, collapsed: false, source: { kind: 'original' }, config: { ...createDefaultAnalysisConfig(null, 'TEMP'), expression: 'TEMP * 2', outputName: 'twice' } }];
    const frame = computeVtkExportFrame(analysisModel(), { kind: 'analysis', settings: config, instanceId: 'calc' }, 500, null).frame;
    const exported = JSON.parse(serializeVtkExportFrame(frame, 'json'));
    expect(exported.results.calc.derived.values).toEqual([0, 2, 4, 4, 6, 8]);
    expect(exported.results.calc.geometry.points).toHaveLength(18);
    expect(serializeVtkExportFrame(frame, 'csv')).toContain('derived.values.5');
  });
  it('holds line coordinates fixed and does not substitute a later mass baseline', () => {
    const config = settings(); const model = analysisModel();
    const profile = computeVtkExportFrame(model, { kind: 'profile', settings: config }, 100, null).frame.results.TEMP as { coordinate: number[] }[];
    expect(profile[0].coordinate).toEqual([0, 0, 0]); expect(profile.at(-1)?.coordinate).toEqual([2, 0, 2]);
    const invalid = analysisModel(undefined, () => NaN);
    const first = computeVtkExportFrame(invalid, { kind: 'mass', settings: config }, 100, null);
    const second = computeVtkExportFrame(model, { kind: 'mass', settings: config }, 200, first.baseline);
    expect(second.frame.results.TEMP).toMatchObject({ baseline: null, relativeErrorPercent: null, status: 'unavailable' });
  });
  it('rejects missing PVTR pieces and traversal instead of publishing partial archives', () => {
    const content = '<VTKFile><PRectilinearGrid><Piece Source="parts/one.vtr"/></PRectilinearGrid></VTKFile>';
    const input = { field: 'TEMP', timestep: 100, physical_time: null, filename: 'root.pvtr', content, content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: content.length, total_piece_files: 1, piece_files: [] };
    expect(() => appendOriginalVtk(new ZipStore(), input)).toThrow();
    const zip = new ZipStore(); expect(() => zip.add('../other', new Uint8Array())).toThrow();
    appendOriginalVtk(zip, { ...input, piece_files: [{ file_role: 'piece', filename: 'one.vtr', content: 'piece', content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: 5 }] });
    expect(zip.finish().size).toBeGreaterThan(content.length + 5);
  });
});
