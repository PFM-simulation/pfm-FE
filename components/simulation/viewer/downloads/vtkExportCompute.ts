import { computeAnalysis } from '../analysis/analysisCompute';
import type { AnalysisResult } from '../analysis/analysisTypes';
import { computeHistogram, computeRoiStatistics, sampleLineProfileAtCoordinates, summarizeValues, isPhaseFieldCandidate } from '../vtkAnalysis';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { VtkExportFrame, VtkExportRequest } from './vtkDownloadTypes';

/** Converts every typed geometry/derived array explicitly; null values stay distinct from zero. */
export function analysisExportValue(result: AnalysisResult): Record<string, unknown> {
  return {
    columns: result.columns, rows: result.rows, summary: result.summary ?? null, note: result.note ?? null,
    phaseFractions: result.phaseFractions ?? null,
    derived: result.derived ? { ...result.derived, values: Array.from(result.derived.values) } : null,
    geometry: result.geometry ? Object.fromEntries(Object.entries(result.geometry).map(([key, values]) => [key, Array.from(values)])) : null,
  };
}

/** Isolated range analysis; no changes to live card outcomes or visited-timestep history. */
export function computeVtkExportFrame(model: VtkRectilinearPointCloud, request: VtkExportRequest, timestep: number, baseline: Record<string, number | null> | null): { frame: VtkExportFrame; baseline: Record<string, number | null> } {
  const { settings, kind } = request;
  const results: Record<string, unknown> = {};
  const nextBaseline: Record<string, number | null> = { ...baseline };
  if (kind === 'analysis') {
    const target = settings.instances.find(instance => instance.id === request.instanceId);
    if (!target) throw new Error('다운로드할 분석을 찾을 수 없습니다.');
    let input = model;
    if (!model.scalarArrays.some(array => array.name === target.field)) {
      const producer = settings.instances.find(instance => ['calculator', 'gradient'].includes(instance.type) && instance.config.outputName === target.field);
      if (!producer) throw new Error('분석 입력 field가 없습니다.');
      const derived = computeAnalysis(model, producer).derived;
      if (!derived) throw new Error('파생 field를 계산할 수 없습니다.');
      input = { ...model, scalarArrays: [...model.scalarArrays, derived] };
    }
    const computed = computeAnalysis(input, target);
    if (target.type === 'timePlot') {
      const metric = target.config.metric === 'mean' ? 'mean' : target.config.metric;
      results[target.id] = { columns: ['timestep', 'value'], rows: [{ timestep, value: computed.rows[0]?.[metric] ?? null }], metric, note: computed.note };
    } else results[target.id] = analysisExportValue(computed);
  } else {
    const names = [...new Set([settings.field, ...(settings.customField?.referencedFields ?? [])])];
    for (const name of names) {
      const field = model.scalarArrays.find(array => array.name === name);
      if (!field) throw new Error(`선택한 field를 읽을 수 없습니다: ${name}`);
      if (kind === 'scalar') {
        results[name] = { points: Array.from(model.points), gridIndices: Array.from(model.gridIndices), values: Array.from(field.values) };
      } else if (kind === 'profile') {
        if (!settings.profile.start || !settings.profile.end) throw new Error('프로파일의 시작·종료 위치를 먼저 지정해 주세요.');
        results[name] = sampleLineProfileAtCoordinates(model, name, settings.profile.start, settings.profile.end, settings.profile.resolution, settings.profile.pattern);
      } else if (kind === 'roi') {
        if (!settings.roi) throw new Error('ROI 범위를 먼저 지정해 주세요.');
        results[name] = computeRoiStatistics(model, name, settings.roi);
      } else if (kind === 'histogram') {
        results[name] = computeHistogram(model, name, names.length === 1 ? settings.histogram.range : null, settings.histogram.bins);
      } else if (kind === 'display') {
        results[name] = { range: field.range, statistics: summarizeValues(field.values) };
      } else {
        const summary = summarizeValues(field.values);
        const mean = summary.count > 0 ? summary.mean : null;
        if (baseline === null) nextBaseline[name] = mean;
        if (kind === 'phase') {
          const supported = isPhaseFieldCandidate(name, field);
          results[name] = { fraction: supported ? mean : null, status: supported ? 'ready' : 'not-phase-field', count: summary.count };
        } else {
          const initial = nextBaseline[name];
          const relativeErrorPercent = initial !== null && initial !== undefined && initial !== 0 && mean !== null ? Math.abs((mean - initial) / initial) * 100 : null;
          results[name] = { mean, baseline: initial ?? null, difference: mean !== null && initial !== null && initial !== undefined ? mean - initial : null, relativeErrorPercent, thresholdPercent: settings.massThreshold,
            status: relativeErrorPercent === null ? 'unavailable' : relativeErrorPercent <= settings.massThreshold ? 'ok' : 'warning' };
        }
      }
    }
  }
  return { frame: { timestep, physicalTime: model.physicalTime, sampled: model.sampled, pointCount: model.pointCount, sourcePointCount: model.sourcePointCount, dataMode: model.dataMode, results }, baseline: nextBaseline };
}
