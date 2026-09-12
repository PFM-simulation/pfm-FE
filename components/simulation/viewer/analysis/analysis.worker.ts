import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { AnalysisInstance, AnalysisOutcomes, AnalysisResult } from './analysisTypes';
import { computeAnalysis } from './analysisCompute';
import type { ProbePhaseSource } from './probePhaseFractions';

let model: VtkRectilinearPointCloud | null = null;
let phaseSources: readonly ProbePhaseSource[] = [];
let phaseRevision = 0;
const cache = new Map<string, AnalysisResult>();
/** A worker owns one immutable timestep snapshot and a bounded config-result cache. */
self.onmessage = (event: MessageEvent<{ model?: VtkRectilinearPointCloud; phaseSources?: readonly ProbePhaseSource[]; requestId: number; instances?: AnalysisInstance[] }>) => {
  if (event.data.model) { model = event.data.model; phaseSources = []; phaseRevision = 0; cache.clear(); return; }
  if (event.data.phaseSources) { phaseSources = event.data.phaseSources; phaseRevision += 1; return; }
  if (!model) return;
  const base = model;
  const outcomes: AnalysisOutcomes = {};
  const fields = [...base.scalarArrays];
  const derivedKeys = new Map<string, string>();
  const instances = [...(event.data.instances ?? [])].sort((a, b) => Number(['calculator', 'gradient'].includes(b.type)) - Number(['calculator', 'gradient'].includes(a.type)));
  for (const instance of instances) {
    try {
      // Derived producers only consume original arrays in this version, preventing cycles.
      const producer = instance.type === 'calculator' || instance.type === 'gradient';
      const key = JSON.stringify([instance.type, instance.field, instance.config, instance.source, producer ? null : derivedKeys.get(instance.field), instance.type === 'probe' ? phaseRevision : null]);
      let result = cache.get(key);
      if (!result) { result = computeAnalysis(producer ? base : { ...base, scalarArrays: fields }, instance, phaseSources); cache.set(key, result); }
      if (result.derived) {
        if (fields.some(field => field.name === result!.derived!.name)) throw new Error('다른 field와 출력 이름이 겹칩니다. 고유한 이름을 입력하세요.');
        fields.push(result.derived); derivedKeys.set(result.derived.name, key);
      }
      outcomes[instance.id] = { result };
    } catch (error) { outcomes[instance.id] = { error: error instanceof Error ? error.message : '분석 계산에 실패했습니다.' }; }
  }
  while (cache.size > Math.max(4, instances.length * 2)) cache.delete(cache.keys().next().value!);
  self.postMessage({ requestId: event.data.requestId, outcomes });
};
