import { useRef, useState } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDirectVisualizationPreparation } from '@/components/pages/simulation/simulation2/useDirectVisualizationPreparation';
import type { WorkflowState, VisualizationPreparationState } from '@/components/pages/simulation/simulation2/workflowTypes';
import { listResultFields, type ResultDetail } from '@/lib/api/results';
import { refreshVisualization } from '@/components/simulation/viewer/visualizationRefresh';

vi.mock('@/lib/api/results', () => ({ listResultFields: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const workflow: WorkflowState = {
  chatSessionId: 'chat', simulationId: 's', simulationTitle: null, simulationStatus: 'ready', jobId: 'job', jobStatus: 'failed', cancelRequested: false,
  visualizationResultId: 'r', visualizableResultId: 'r', visualizationAvailability: 'available', visualizationStatus: 'active', stage: 'ready', progress: 0,
  currentStep: '', error: null, errorDetails: null, events: [], fieldsAvailable: ['phase', 'SI'], inputFileContent: null, parameters: {}, isExecutable: false, missingFields: [], warnings: [],
};
const detail: ResultDetail = { resultId: 'r', jobId: 'job', simulationId: 's', status: 'failed', completedAt: null, summary: { fields: ['phase', 'SI'] }, files: [] };
const labels = { ready: 'ready', visualizing: 'loading' };
const translate = (key: string) => key;

function fixture(initialWorkflow = workflow, load = vi.fn(async () => detail)) {
  const clearDerived = vi.fn(), setTab = vi.fn();
  return renderHook(() => {
    const [state, setWorkflow] = useState(initialWorkflow);
    const [field, setField] = useState<string | null>(initialWorkflow.visualizationStatus ? 'SI' : null);
    const [fields, setFields] = useState<Array<string | null>>(['SI', 'phase', 'SI', 'phase']);
    const [timesteps, setTimesteps] = useState<Array<number | null>>([320, 160, 320, 160]);
    const [preparation, setPreparation] = useState<VisualizationPreparationState>({ phase: 'idle', resultId: null, startedAt: null, lastCheckedAt: null, lastError: null });
    const generation = useRef(0), identity = useRef({ chatSessionId: 'chat', simulationId: 's' }), steps = useRef(timesteps);
    const open = useDirectVisualizationPreparation({ workflow: state, selectedResultField: field,
      visualizationDetailRequestGenerationRef: generation, sidebarWorkflowIdentityRef: identity, visualizationPaneTimestepsRef: steps,
      setWorkflow, setVisualizationPreparationState: setPreparation, setVisualizationPaneTimesteps: setTimesteps,
      setSelectedResultField: setField, setVisualizationPaneFields: setFields, clearVisualizationPaneDerivedState: clearDerived,
      loadResultDetail: load, setWorkbenchTab: setTab, statusLabels: labels, t: translate });
    return { open, state, field, fields, timesteps, preparation, generation, clearDerived };
  });
}

it('preserves selected field, split panes and timesteps while fields refresh fails', async () => {
  let reject!: (error: Error) => void;
  vi.mocked(listResultFields).mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
  const hook = fixture();
  let pending!: Promise<ResultDetail | null>;
  await act(async () => { pending = hook.result.current.open('r'); });
  expect(hook.result.current.state.visualizationStatus).toBe('active');
  expect(hook.result.current.field).toBe('SI');
  await act(async () => { reject(new Error('fields unavailable')); await pending; });
  expect(hook.result.current.state.visualizationResultId).toBe('r');
  expect(hook.result.current.state.visualizationStatus).toBe('active');
  expect(hook.result.current.fields).toEqual(['SI', 'phase', 'SI', 'phase']);
  expect(hook.result.current.timesteps).toEqual([320, 160, 320, 160]);
  expect(hook.result.current.preparation.lastError).toBeTruthy();
  expect(hook.result.current.clearDerived).not.toHaveBeenCalled();
});

it('site refresh republishes live fields while retaining pane selections and timesteps', async () => {
  vi.mocked(listResultFields).mockResolvedValue({ resultId: 'r', fields: ['phase', 'SI', 'temperature'],
    items: [], totalFiles: 3, totalSizeBytes: null, catalogStatus: 'ready' });
  const load = vi.fn(async () => ({ ...detail, status: 'completed' as const }));
  const hook = fixture(workflow, load);
  await act(async () => { await refreshVisualization('r'); });
  expect(load).toHaveBeenCalledTimes(1);
  expect(listResultFields).toHaveBeenCalledWith('r');
  expect(hook.result.current.state.fieldsAvailable).toEqual(['phase', 'SI', 'temperature']);
  expect(hook.result.current.field).toBe('SI');
  expect(hook.result.current.timesteps).toEqual([320, 160, 320, 160]);
});

it('mounts a failed Result from known fields before the live fields request finishes', async () => {
  let reject!: (error: Error) => void;
  vi.mocked(listResultFields).mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
  const hook = fixture({ ...workflow, visualizationResultId: null, visualizationStatus: null });
  let pending!: Promise<ResultDetail | null>;
  await act(async () => { pending = hook.result.current.open('r', 'SI'); });
  expect(hook.result.current.state.visualizationStatus).toBe('active');
  expect(hook.result.current.field).toBe('SI');
  await act(async () => { reject(new Error('fields unavailable')); await pending; });
  expect(hook.result.current.state.visualizationStatus).toBe('active');
  expect(hook.result.current.state.jobStatus).toBe('failed');
});

it('keeps an already rendered selection when result detail refresh fails', async () => {
  const load = vi.fn(async (): Promise<ResultDetail> => { throw new Error('detail unavailable'); });
  const hook = fixture(workflow, load);
  await act(async () => { await hook.result.current.open('r'); });
  expect(hook.result.current.state.visualizationStatus).toBe('active');
  expect(hook.result.current.field).toBe('SI');
  expect(hook.result.current.timesteps[0]).toBe(320);
});

it('ignores a late failed fields response after the selection generation changes', async () => {
  let reject!: (error: Error) => void;
  vi.mocked(listResultFields).mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
  const hook = fixture();
  let pending!: Promise<ResultDetail | null>;
  await act(async () => { pending = hook.result.current.open('r'); });
  const previous = hook.result.current.preparation;
  await act(async () => { hook.result.current.generation.current += 1; reject(new Error('stale')); await pending; });
  expect(hook.result.current.preparation).toBe(previous);
  expect(hook.result.current.state.error).toBeNull();
});

it('opens an explicit evidence field and output even if the same result previously displayed another field', async () => {
  vi.mocked(listResultFields).mockResolvedValue({ resultId: 'r', fields: ['phase', 'SI'], items: [], totalFiles: 2, totalSizeBytes: null, catalogStatus: 'ready' });
  const hook = fixture();
  await act(async () => { await hook.result.current.open('r', 'phase', null, { initialOutputTimestep: 0 }); });
  expect(hook.result.current.field).toBe('phase');
  expect(hook.result.current.fields).toEqual(['phase', 'phase', 'phase', 'phase']);
  expect(hook.result.current.timesteps).toEqual([0, 0, 0, 0]);
});

it('does not start a superseded saved-view navigation', async () => {
  const load = vi.fn(async () => detail);
  const hook = fixture(workflow, load);
  const before = hook.result.current.state;
  await act(async () => { expect(await hook.result.current.open('r', 'phase', null, { isCurrent: () => false })).toBeNull(); });
  expect(load).not.toHaveBeenCalled();
  expect(hook.result.current.state).toBe(before);
});

it('discards a saved-view result response superseded within the same session', async () => {
  let finish!: (value: ResultDetail) => void;
  let current = true;
  const load = vi.fn(() => new Promise<ResultDetail>(resolve => { finish = resolve; }));
  const hook = fixture(workflow, load);
  let pending!: Promise<ResultDetail | null>;
  await act(async () => { pending = hook.result.current.open('r', null, null, { isCurrent: () => current }); });
  const before = hook.result.current.preparation;
  await act(async () => { current = false; finish(detail); expect(await pending).toBeNull(); });
  expect(listResultFields).not.toHaveBeenCalled();
  expect(hook.result.current.preparation).toBe(before);
  expect(hook.result.current.field).toBe('SI');
});
