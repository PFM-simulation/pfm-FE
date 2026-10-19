'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import { analysisToolRegistry, analysisTools } from './analysisRegistry';
import type { AnalysisInstance, AnalysisOutcomes, AnalysisType } from './analysisTypes';
import type { ProbePhaseSource } from './probePhaseFractions';

const EMPTY_PHASE_SOURCES: readonly ProbePhaseSource[] = [];

function defaultInstances(model: VtkRectilinearPointCloud | null): AnalysisInstance[] {
  const field = model?.scalarName ?? model?.scalarArrays[0]?.name ?? '';
  return analysisTools.map(tool => ({
    id: `analysis-default-${tool.type}`, type: tool.type, field, source: { kind: 'original' },
    enabled: tool.type === 'colorMap' || tool.type === 'range', visible: true, collapsed: true,
    config: { ...tool.createDefaultConfig(model, field), outputName: `derived_default_${tool.type}` },
  }));
}

export function useAnalysisWorkspace(model: VtkRectilinearPointCloud | null, owner: string, timestep: number | null, phaseSources: readonly ProbePhaseSource[] = EMPTY_PHASE_SOURCES) {
  const [instances, setInstances] = useState<AnalysisInstance[]>(() => defaultInstances(model));
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [recent, setRecent] = useState<AnalysisType[]>([]);
  const [response, setResponse] = useState<{ model: VtkRectilinearPointCloud; signature: string; phaseSources: readonly ProbePhaseSource[]; outcomes: AnalysisOutcomes } | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const serialRef = useRef(0);
  const historyRef = useRef(new Map<string, Map<number, Record<string, number | string | null>>>());
  const modelRef = useRef(model); modelRef.current = model;
  const instancesRef = useRef(instances); instancesRef.current = instances;
  /** A tool type is unique within this viewer; shortcuts reopen its existing card. */
  const add = useCallback((type: AnalysisType) => {
    const tool = analysisToolRegistry[type];
    const existing = instancesRef.current.find(instance => instance.type === type);
    if (existing) {
      setInstances(current => current.map(instance => instance.id === existing.id ? { ...instance, collapsed: false, enabled: true } : instance));
      setFocusedId(existing.id);
    } else {
      const field = modelRef.current?.scalarName ?? modelRef.current?.scalarArrays[0]?.name ?? '';
      const id = `analysis-${++serialRef.current}`;
      setInstances(current => current.some(instance => instance.type === type)
        ? current.map(instance => instance.type === type ? { ...instance, enabled: true, collapsed: false } : instance)
        : [...current, { id, type, field, source: { kind: 'original' }, enabled: true, visible: true, collapsed: false,
          config: { ...tool.createDefaultConfig(modelRef.current, field), outputName: `derived_${id.replace(/\W/g, '_')}` } }]);
      setFocusedId(id);
    }
    setRecent(current => [type, ...current.filter(value => value !== type)].slice(0, 5));
  }, []);
  const update = useCallback((id: string, patch: Partial<AnalysisInstance>) => setInstances(current => current.map(instance => instance.id === id ? { ...instance, ...patch } : instance)), []);
  const updateDisplay = useCallback((patch: Partial<Pick<AnalysisInstance, 'collapsed' | 'visible'>>) => {
    setInstances(current => current.map(instance => ({ ...instance, ...patch })));
  }, []);
  const clearHistory = useCallback((id: string) => { for (const key of historyRef.current.keys()) if (key.startsWith(`${id}:`)) historyRef.current.delete(key); }, []);
  const remove = useCallback((id: string) => { setInstances(current => current.filter(instance => instance.id !== id)); clearHistory(id); setFocusedId(current => current === id ? null : current); }, [clearHistory]);
  const reset = useCallback((id: string) => {
    setInstances(current => current.map(instance => instance.id === id ? { ...instance, config: { ...analysisToolRegistry[instance.type].createDefaultConfig(modelRef.current, instance.field), outputName: `derived_${instance.id.replace(/\W/g, '_')}` } } : instance));
    clearHistory(id);
  }, [clearHistory]);
  /** Restore inputs only. Outcomes/history are recomputed from the newly authorized model. */
  const restore = useCallback((saved: AnalysisInstance[]) => {
    setInstances(saved);
    serialRef.current = Math.max(0, ...saved.map(instance => Number(instance.id.match(/^analysis-(\d+)$/)?.[1] ?? 0)));
    setFocusedId(null); setResponse(null); historyRef.current.clear();
  }, []);
  useEffect(() => { setInstances(defaultInstances(modelRef.current)); setFocusedId(null); setResponse(null); historyRef.current.clear(); }, [owner]);
  useEffect(() => {
    if (focusedId && !instances.some(instance => instance.id === focusedId)) {
      const existing = instances.find(instance => instance.type === recent[0]);
      if (existing) setFocusedId(existing.id);
    }
  }, [focusedId, instances, recent]);
  useEffect(() => {
    if (!model?.scalarName) return;
    setInstances(current => current.some(instance => !instance.field) ? current.map(instance => instance.field ? instance : {
      ...instance, field: model.scalarName!, config: { ...analysisToolRegistry[instance.type].createDefaultConfig(model, model.scalarName!), outputName: instance.config.outputName },
    }) : current);
  }, [model]);
  const hasWorkerAnalysis = instances.some(instance => instance.enabled && !analysisToolRegistry[instance.type].legacy);
  useEffect(() => {
    if (!model || !hasWorkerAnalysis || typeof Worker === 'undefined') return;
    let worker: Worker;
    try { worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' }); }
    catch { return; }
    workerRef.current = worker;
    worker.postMessage({ model, requestId: 0 });
    return () => { workerRef.current = null; worker.terminate(); };
  }, [hasWorkerAnalysis, model]);
  useEffect(() => {
    workerRef.current?.postMessage({ requestId: 0, phaseSources });
  }, [hasWorkerAnalysis, model, phaseSources]);
  const signature = JSON.stringify(instances.filter(instance => instance.enabled && !analysisToolRegistry[instance.type].legacy).map(({ id, type, field, source, config }) => ({ id, type, field, source, config })));
  useEffect(() => {
    if (!model) return;
    const requestCounter = requestRef;
    const requestId = ++requestCounter.current;
    const worker = workerRef.current;
    const jobs = JSON.parse(signature) as AnalysisInstance[];
    const unavailable = () => setResponse({ model, signature, phaseSources, outcomes: Object.fromEntries(jobs.map(job => [job.id, { error: '브라우저에서 분석 Worker를 사용할 수 없습니다.' }])) });
    if (!worker) { unavailable(); return; }
    worker.onerror = unavailable;
    worker.onmessage = (event: MessageEvent<{ requestId: number; outcomes: AnalysisOutcomes }>) => {
      if (event.data.requestId !== requestRef.current) return;
      const outcomes = event.data.outcomes;
      Object.values(outcomes).forEach(outcome => { if (outcome.result) outcome.result.timestep = timestep; });
      for (const instance of jobs) {
        if (instance.type !== 'timePlot' || timestep === null || !outcomes[instance.id]?.result) continue;
        const key = `${instance.id}:${instance.field}:${instance.config.metric}`;
        const history = historyRef.current.get(key) ?? new Map();
        const summary = outcomes[instance.id].result!.rows[0];
        history.set(timestep, { timestep, physicalTime: model.physicalTime?.value ?? null, value: summary[instance.config.metric] });
        while (history.size > 100) history.delete(history.keys().next().value!);
        historyRef.current.set(key, history);
        outcomes[instance.id] = { result: { columns: ['timestep', 'physicalTime', 'value'], rows: [...history.values()].sort((a, b) => Number(a.timestep) - Number(b.timestep)), note: '이 카드가 활성인 동안 방문한 최근 100개 timestep만 기록합니다. 추가 파일 요청 없음.' } };
      }
      setResponse({ model, signature, phaseSources, outcomes });
    };
    const timer = window.setTimeout(() => worker.postMessage({ requestId, instances: jobs }), 120);
    return () => { window.clearTimeout(timer); requestCounter.current++; };
  }, [model, signature, timestep, phaseSources]);
  const outcomes = useMemo<AnalysisOutcomes>(() => response?.model === model && response.signature === signature && response.phaseSources === phaseSources ? response.outcomes : {}, [model, response, signature, phaseSources]);
  const focused = instances.find(instance => instance.id === focusedId) ?? null;
  const pick = useCallback((coordinate: [number, number, number]) => {
    setInstances(current => current.map(instance => instance.id === focusedId && instance.type === 'probe' ? { ...instance, config: { ...instance.config, coordinate } } : instance));
  }, [focusedId]);
  return { instances, focused, focusedId, focus: setFocusedId, recent, add, update, updateDisplay, remove, reset, restore, outcomes, pick };
}
export type AnalysisWorkspaceController = ReturnType<typeof useAnalysisWorkspace>;
