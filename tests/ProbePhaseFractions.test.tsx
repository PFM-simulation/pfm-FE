import { act, cleanup, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analysisModel } from './fixtures/analysisModel';
import { computeAnalysis } from '@/components/simulation/viewer/analysis/analysisCompute';
import { createDefaultAnalysisConfig } from '@/components/simulation/viewer/analysis/analysisRegistry';
import type { AnalysisInstance } from '@/components/simulation/viewer/analysis/analysisTypes';
import { computeProbePhaseFractions, type ProbePhaseSource } from '@/components/simulation/viewer/analysis/probePhaseFractions';
import { AnalysisResults } from '@/components/simulation/viewer/analysis/AnalysisResults';
import { serializeAnalysis } from '@/components/simulation/viewer/analysis/analysisExport';
import { useAnalysisWorkspace } from '@/components/simulation/viewer/analysis/useAnalysisWorkspace';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const model = analysisModel([[0, 1, 2], [0], [0]], x => 800 + x);
const instance: AnalysisInstance = {
  id: 'probe-1', type: 'probe', field: 'TEMP', enabled: true, visible: true, collapsed: false,
  source: { kind: 'original' },
  config: { ...createDefaultAnalysisConfig(model, 'TEMP'), coordinate: [1, 0, 0] },
};

/** Fixture-only phase contract, explicitly independent of production field naming. */
function phaseSource(phaseId: string, values: number[]): ProbePhaseSource {
  return {
    definition: { phaseId, phaseName: phaseId, fieldName: `source_${phaseId}`, arrayName: `fraction_${phaseId}` },
    status: 'ready',
    model: { ...model, scalarArrays: [{ name: `fraction_${phaseId}`, values: Float32Array.from(values), range: null }] },
  };
}

describe('local Probe phase fractions', () => {
  it('reads two and three phases at the chosen tuple independently of the selected scalar', () => {
    const sources = [phaseSource('LIQUID:L', [1, 0.25, 0]), phaseSource('FCC_A1', [0, 0.5, 1]), phaseSource('DIAMOND_A4', [0, 0.25, 0])];
    const result = computeAnalysis(model, instance, sources);
    expect(result.rows[0]).toMatchObject({ x: 1, i: 1, value: 801 });
    expect(result.phaseFractions?.map(phase => phase.value)).toEqual([0.25, 0.5, 0.25]);
    expect(computeProbePhaseFractions(model, 0, sources.slice(0, 2)).map(phase => phase.value)).toEqual([1, 0]);
    expect(computeProbePhaseFractions(model, 2, sources.slice(0, 2)).map(phase => phase.value)).toEqual([0, 1]);
  });

  it('does not classify composition, field names or 0..1 values as phase fractions', () => {
    const composition = { ...model, scalarArrays: [{ name: 'PH1', values: new Float32Array([0, 0.5, 1]), range: [0, 1] as [number, number] }] };
    expect(computeProbePhaseFractions(composition, 1, [])).toEqual([]);
  });

  it('matches reordered pieces and rejects shifted coordinates or Point/Cell mismatches', () => {
    const source = phaseSource('LIQUID', [0.75, 0.5, 0.25]);
    if (source.status !== 'ready') throw new Error('fixture');
    const reversed = { ...source.model, points: new Float32Array([2, 0, 0, 1, 0, 0, 0, 0, 0]), gridIndices: new Int32Array([2, 0, 0, 1, 0, 0, 0, 0, 0]) };
    expect(computeProbePhaseFractions(model, 0, [{ ...source, model: reversed }])[0].value).toBe(0.25);
    const shifted = { ...source.model, points: Float32Array.from(source.model.points, value => value + 10) };
    expect(computeProbePhaseFractions(model, 1, [{ ...source, model: shifted }])[0].status).toBe('incompatible-grid');
    expect(computeProbePhaseFractions(model, 1, [{ ...source, model: { ...source.model, dataMode: 'cell' } }])[0].status).toBe('incompatible-grid');
    expect(computeProbePhaseFractions({ ...model, dataMode: 'cell' }, 1, [{ ...source, model: { ...source.model, dataMode: 'cell' } }])[0].value).toBe(0.5);
  });

  it('keeps missing/loading/error states distinct from a physical zero and preserves overshoot', () => {
    const ready = phaseSource('LIQUID', [NaN, -0.01, 1.01]);
    const fraction = (point: number) => computeProbePhaseFractions(model, point, [ready])[0];
    expect(fraction(0)).toMatchObject({ value: null, status: 'invalid-value' });
    expect(fraction(1).value).toBeCloseTo(-0.01);
    expect(fraction(2).value).toBeCloseTo(1.01);
    expect(fraction(2).status).toBe('invalid-value');
    const waiting: ProbePhaseSource[] = ['loading', 'error', 'unavailable'].map(status => ({ definition: ready.definition, status: status as 'loading' | 'error' | 'unavailable' }));
    expect(computeProbePhaseFractions(model, 1, waiting).map(phase => [phase.status, phase.value])).toEqual([['loading', null], ['error', null], ['unavailable', null]]);
    if (ready.status !== 'ready') throw new Error('fixture');
    expect(computeProbePhaseFractions(model, 1, [{ ...ready, definition: { ...ready.definition, arrayName: 'absent' } }])[0].status).toBe('missing-array');
  });

  it('shows fractions without percentages and preserves the base Probe when one phase fails', () => {
    const liquid = phaseSource('LIQUID:L', [1, 0.25, 0]);
    const solid = phaseSource('FCC_A1', [0, 0.75, 1]);
    const result = computeAnalysis(model, instance, [liquid, { definition: solid.definition, status: 'error' }]);
    const rendered = render(<AnalysisResults instance={instance} result={result} />);
    const section = within(screen.getByRole('region', { name: '상별 분율' }));
    expect(section.getByText('LIQUID:L')).toBeTruthy();
    expect(section.getByText('0.25')).toBeTruthy();
    expect(section.getByText('조회 실패')).toBeTruthy();
    expect(screen.getByText('801')).toBeTruthy();
    expect(rendered.container.textContent).not.toContain('%');
    expect(rendered.container.textContent).not.toContain('백분율');
    const json = JSON.parse(serializeAnalysis(instance, result, 'json'));
    expect(json.phaseFractions[0].value).toBe(0.25);
    expect(json.phaseFractions[1].value).toBeNull();
    const csv = serializeAnalysis(instance, result, 'csv');
    expect(csv).toContain('phase.LIQUID:L.fraction');
    expect(csv).toContain('"0.25"');
    expect(csv).toContain('"error"');
  });

  it('invalidates phase replies without recreating the model Worker and clears removed sources', () => {
    vi.useFakeTimers();
    class WorkerMock {
      static instances: WorkerMock[] = [];
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      requests: Array<{ requestId: number; phaseSources?: readonly ProbePhaseSource[]; instances?: AnalysisInstance[] }> = [];
      constructor() { WorkerMock.instances.push(this); }
      postMessage(request: WorkerMock['requests'][number]) { this.requests.push(request); }
      terminate() { /* No external resource in this mock. */ }
    }
    vi.stubGlobal('Worker', WorkerMock);
    const source = phaseSource('LIQUID', [1, 0.25, 0]);
    const sources = [source];
    const hook = renderHook(({ phases }) => useAnalysisWorkspace(model, 'result', 10000, phases), {
      initialProps: { phases: sources as readonly ProbePhaseSource[] },
    });
    act(() => hook.result.current.add('probe'));
    act(() => hook.result.current.pick([1, 0, 0]));
    act(() => vi.advanceTimersByTime(130));
    const worker = WorkerMock.instances[0];
    const oldRequest = worker.requests.at(-1)!;
    const probe = oldRequest.instances![0];
    const result = computeAnalysis(model, probe, sources);
    act(() => worker.onmessage?.({ data: { requestId: oldRequest.requestId, outcomes: { [probe.id]: { result } } } } as MessageEvent));
    expect(hook.result.current.outcomes[probe.id].result?.phaseFractions?.[0].value).toBe(0.25);
    hook.rerender({ phases: [] });
    expect(worker.requests.at(-1)?.phaseSources).toEqual([]);
    act(() => worker.onmessage?.({ data: { requestId: oldRequest.requestId, outcomes: { [probe.id]: { result } } } } as MessageEvent));
    expect(hook.result.current.outcomes[probe.id]).toBeUndefined();
    act(() => vi.advanceTimersByTime(130));
    const currentRequest = worker.requests.at(-1)!;
    act(() => worker.onmessage?.({ data: { requestId: currentRequest.requestId, outcomes: { [probe.id]: { result: computeAnalysis(model, probe, []) } } } } as MessageEvent));
    expect(hook.result.current.outcomes[probe.id].result?.phaseFractions).toEqual([]);
    expect(WorkerMock.instances).toHaveLength(1);
  });
});
