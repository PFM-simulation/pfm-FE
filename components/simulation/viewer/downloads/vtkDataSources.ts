import type { VtkRequestCache } from '../VtkRequestCache';
import { buildRectilinearPointCloud, type VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import { buildCustomFieldPointCloud } from '../vtkCustomField';
import { analysisToolRegistry, createDefaultAnalysisConfig } from '../analysis/analysisRegistry';
import { DOWNLOAD_MAX_BYTES, downloadSizeError } from '@/lib/api/downloadTransport';
import { csvIntervalSuffix, rangeForSource, selectDownloadTimesteps, type DownloadRange, type DownloadSource } from './downloadTypes';
import { getVtkExportUnavailableReason } from './vtkExportReadiness';
import type { VtkDownloadSettings, VtkExportRequest, VtkDataExportKind } from './vtkDownloadTypes';
import { RP2_VALUES_CSV_HEADER, VTK_RANGE_CSV_HEADER, isRp2ValuesCsv } from './vtkExportSerialize';
import { ZipStore } from './zipStore';
import { captureVtkFieldPng } from './vtkPngCapture';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import { VtkExportWorkerClient } from './vtkExportWorkerClient';

/** Retries only shared-cache preemption. A cancelled download does not cancel the active viewer. */
export async function loadExportContent(cache: VtkRequestCache, resultId: string, field: string, timestep: number, signal: AbortSignal): Promise<ResultFieldTimestepContentResponse> {
  for (;;) {
    signal.throwIfAborted();
    try { return await cache.getContent(resultId, field, timestep, { includePieces: true, cachePriority: 'demand', priority: 'high', signal }); }
    catch (error) { if (!signal.aborted && error instanceof Error && error.name === 'AbortError') continue; throw error; }
  }
}

async function loadExportModel(cache: VtkRequestCache, settings: VtkDownloadSettings, timestep: number, signal: AbortSignal): Promise<VtkRectilinearPointCloud> {
  const primary = await loadExportContent(cache, settings.resultId, settings.primaryField, timestep, signal);
  let model = buildRectilinearPointCloud(primary, settings.maxPoints);
  if (settings.customField) {
    const supplemental: VtkRectilinearPointCloud[] = [];
    for (const field of settings.supplementalFields) supplemental.push(buildRectilinearPointCloud(await loadExportContent(cache, settings.resultId, field, timestep, signal), settings.maxPoints));
    model = buildCustomFieldPointCloud(model, supplemental, settings.customField);
  }
  return model;
}

function createExportWorker(signal: AbortSignal): VtkExportWorkerClient {
  return new VtkExportWorkerClient(new Worker(new URL('./vtkExport.worker.ts', import.meta.url), { type: 'module' }), signal);
}

function exportFilename(id: string, settings: VtkDownloadSettings, range: DownloadRange, format: string): string {
  const safe = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${safe(id)}_${safe(settings.field)}_${safe(settings.resultId)}_${range.from}_${range.to}${format === 'csv' ? csvIntervalSuffix(range) : ''}.${format}`;
}

function exportRange(request: VtkExportRequest, format: 'csv' | 'json', range: DownloadRange): DownloadRange {
  return rangeForSource({ singleTimestep: isRp2ValuesCsv(request, format), supportsCsvInterval: format === 'csv' }, range);
}

export function createVtkDataSources(cache: VtkRequestCache, settings: VtkDownloadSettings): DownloadSource[] {
  // Capture a reproducible selection. Live settings and source arrays never mutate this snapshot.
  const frozen = structuredClone(settings);
  if (frozen.probeCoordinate) frozen.instances.push({ id: 'probe_point', type: 'probe', field: frozen.field, enabled: true, visible: true, collapsed: false, source: { kind: 'original' }, config: { ...createDefaultAnalysisConfig(null, frozen.field), coordinate: frozen.probeCoordinate } });
  const entries: Array<{ id: string; label: string; kind: VtkDataExportKind; instanceId?: string }> = [
    { id: 'scalar', label: 'Scalar / point data', kind: 'scalar' },
    { id: 'display', label: '컬러맵 / 범위 / 표시 정보', kind: 'display' },
  ];
  for (const instance of frozen.instances) {
    const tool = analysisToolRegistry[instance.type];
    if (!tool.legacy) entries.push({ id: instance.id, label: `${tool.name} · ${instance.field} · ${instance.id}`, kind: 'analysis', instanceId: instance.id });
    else if (instance.type === 'profile') entries.push({ id: 'profile', label: 'Profile / Line', kind: 'profile' });
    else if (instance.type === 'stats') entries.push({ id: 'roi', label: 'ROI / 다중 계열', kind: 'roi' }, { id: 'histogram', label: 'Histogram / 다중 계열', kind: 'histogram' });
    else if (instance.type === 'time') entries.push({ id: 'phase', label: '시간별 상분율', kind: 'phase' }, { id: 'mass', label: '질량 검사', kind: 'mass' });
  }
  const sources: DownloadSource[] = entries.flatMap(entry => (entry.kind === 'display' ? ['json'] as const : ['csv', 'json'] as const).map(format => ({
    rangeKey: `vtk:${frozen.resultId}:${frozen.primaryField}`,
    id: `${entry.id}:${format}`, label: isRp2ValuesCsv({ settings: frozen, kind: entry.kind }, format)
      ? 'rP2 값 / 포인트 · CSV' : `${entry.label} · ${format.toUpperCase()}`,
    singleTimestep: isRp2ValuesCsv({ settings: frozen, kind: entry.kind }, format),
    supportsCsvInterval: format === 'csv' && !isRp2ValuesCsv({ settings: frozen, kind: entry.kind }, format),
    unavailableReason: getVtkExportUnavailableReason({ settings: frozen, kind: entry.kind, instanceId: entry.instanceId }),
    description: isRp2ValuesCsv({ settings: frozen, kind: entry.kind }, format)
      ? '선택한 timestep 한 개의 rP2 표시 샘플을 포인트마다 한 행으로 저장합니다. 값·좌표·격자 인덱스와 샘플/원본 개수를 기록합니다.'
      : format === 'csv'
      ? '선택 범위를 다시 계산합니다. 표와 형상 배열을 series·path·value 열로 보존하며, 표시용 샘플과 원본 개수를 함께 기록합니다.'
      : '선택 범위를 다시 계산하여 설정·값·좌표·형상·정확도 정보를 저장합니다. 화면의 timestep과 분석 설정은 유지됩니다.',
    async loadCatalog(signal: AbortSignal) {
      const catalog = await cache.getTimesteps(frozen.resultId, frozen.primaryField, { forceLabelRefresh: true, refresh: true });
      signal.throwIfAborted();
      return { timesteps: [...catalog.timesteps], label: 'VTK output label' };
    },
    stream: format === 'csv' ? {
      filename: range => exportFilename(entry.id, frozen,
        exportRange({ settings: frozen, kind: entry.kind }, format, range), format),
      async write(catalog, range, signal, progress, write) {
        const request: VtkExportRequest = { settings: frozen, kind: entry.kind, instanceId: entry.instanceId };
        const reason = getVtkExportUnavailableReason(request);
        if (reason) throw new Error(reason);
        const timesteps = selectDownloadTimesteps(catalog.timesteps, exportRange(request, format, range));
        let size = 0;
        const emit = async (chunk: Uint8Array<ArrayBuffer>) => {
          signal.throwIfAborted(); size += chunk.byteLength;
          if (size > DOWNLOAD_MAX_BYTES) throw downloadSizeError();
          await write(chunk);
          signal.throwIfAborted();
        };
        await emit(new TextEncoder().encode(isRp2ValuesCsv(request, format) ? RP2_VALUES_CSV_HEADER : VTK_RANGE_CSV_HEADER));
        const worker = createExportWorker(signal);
        let baseline: Record<string, number | null> | null = null;
        try {
          for (const [index, timestep] of timesteps.entries()) {
            signal.throwIfAborted(); progress(`${index + 1} / ${timesteps.length} timestep · ${timestep} 읽는 중`);
            const model = await loadExportModel(cache, frozen, timestep, signal);
            progress(`${index + 1} / ${timesteps.length} timestep · ${timestep} 계산·저장 중`);
            baseline = (await worker.stream({ model, request, timestep, baseline, format }, emit)).baseline;
          }
        } finally { worker.dispose(); }
      },
    } : undefined,
    async download(catalog, range, signal, progress) {
      const request: VtkExportRequest = { settings: frozen, kind: entry.kind, instanceId: entry.instanceId };
      const unavailableReason = getVtkExportUnavailableReason(request);
      if (unavailableReason) throw new Error(unavailableReason);
      const timesteps = selectDownloadTimesteps(catalog.timesteps, exportRange(request, format, range));
      const metadata = { resultId: frozen.resultId, jobId: frozen.jobId, kind: entry.kind, instanceId: entry.instanceId ?? null, field: frozen.field, timesteps, settings: frozen };
      const prefix = format === 'json' ? `${JSON.stringify(metadata).slice(0, -1)},"frames":[`
        : isRp2ValuesCsv(request, format) ? RP2_VALUES_CSV_HEADER : VTK_RANGE_CSV_HEADER;
      const parts: Blob[] = [new Blob([prefix])];
      let byteSize = parts[0].size;
      const worker = createExportWorker(signal);
      let baseline: Record<string, number | null> | null = null;
      try {
        for (const [index, timestep] of timesteps.entries()) {
          signal.throwIfAborted();
          progress(`${index + 1} / ${timesteps.length} timestep · ${timestep} 읽는 중`);
          const model = await loadExportModel(cache, frozen, timestep, signal);
          progress(`${index + 1} / ${timesteps.length} timestep · ${timestep} 계산 중`);
          const result = await worker.calculate({ model, request, timestep, baseline, format });
          baseline = result.baseline;
          const blob = new Blob([format === 'json' && index ? ',' : '', result.blob]);
          byteSize += blob.size;
          if (byteSize + 2 > DOWNLOAD_MAX_BYTES) throw downloadSizeError();
          parts.push(blob);
        }
        signal.throwIfAborted();
        if (format === 'json') parts.push(new Blob([']}']));
        const contentType = format === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
        return { blob: new Blob(parts, { type: contentType }), contentType,
          filename: exportFilename(entry.id, frozen, exportRange(request, format, range), format) };
      } finally { worker.dispose(); }
    },
  })));
  if (frozen.capture) sources.push({
    rangeKey: `vtk:${frozen.resultId}:${frozen.primaryField}`,
    id: 'field:png', label: `${frozen.field} · PNG / ZIP`, description: '선택한 field를 같은 카메라·컬러맵으로 렌더링합니다. 여러 timestep은 PNG ZIP으로 저장합니다. 분석 오버레이는 각 분석 데이터 파일에 포함됩니다.',
    loadCatalog: sources[0].loadCatalog,
    async download(catalog, range, signal, progress) {
      const timesteps = selectDownloadTimesteps(catalog.timesteps, { from: range.from, to: range.to }), zip = new ZipStore();
      const name = `${frozen.field.replace(/[^a-zA-Z0-9_-]/g, '_')}_${frozen.resultId}`;
      for (const [index, timestep] of timesteps.entries()) {
        signal.throwIfAborted(); progress(`${index + 1} / ${timesteps.length} timestep · PNG 생성 중`);
        const model = await loadExportModel(cache, frozen, timestep, signal);
        const blob = await captureVtkFieldPng(model, frozen.capture!, timestep, signal);
        if (timesteps.length === 1) return { blob, contentType: 'image/png', filename: `${name}_${timestep}.png` };
        zip.add(`timestep_${timestep}/${name}.png`, new Uint8Array(await blob.arrayBuffer()));
      }
      signal.throwIfAborted();
      return { blob: zip.finish(), contentType: 'application/zip', filename: `${name}_${range.from}_${range.to}_png.zip` };
    },
  });
  return sources;
}
