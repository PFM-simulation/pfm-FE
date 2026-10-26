import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SimulationDetail } from '@/lib/api/simulations';
import { getSimulation, prepareSimulationExecution } from '@/lib/api/simulations';
import { executionInputSnapshot, executionPreparationIdForRun, executionReviewValues, resolveExecutionTdbFile } from '@/components/pages/simulation/simulation2/executionPreparation';
import { useExecutionPreparation } from '@/components/pages/simulation/simulation2/useExecutionPreparation';
import { ExecutionPreparationDialog } from '@/components/pages/simulation/simulation2/ExecutionPreparationDialog';

vi.mock('@/lib/api/simulations', () => ({ getSimulation: vi.fn(), prepareSimulationExecution: vi.fn() }));
const get = vi.mocked(getSimulation);
const prepare = vi.mocked(prepareSimulationExecution);
const fingerprint = 'a'.repeat(64);
const detail = (): SimulationDetail => ({ simulationId: 'sim', chatSessionId: 'session', title: 'Test', status: 'draft',
  simulationType: null, alloySystem: 'Al-Fe', composition: null, isExecutable: false, missingFields: ['llmValidation'], createdAt: '', updatedAt: '',
  parameters: { contract: 'lab_parameter_dictionary_v2', inputTemplate: 'case', inputTemplateVersion: 'one',
    parameterDictionaryVersion: 'dictionary', parameters: [{ inputName: 'COOLRATE', actualInputName: 'coolrate', parameterLabel: '냉각 속도', value: '-200', generationStatus: 'REVIEW_REQUIRED' }] },
  executionPreparation: { state: 'unprepared', snapshotFingerprint: fingerprint, preparationId: null,
    requiredReviewInputNames: ['COOLRATE'], tdbFile: null, mpiNodes: [] },
});
const prepared = (): SimulationDetail => ({ ...detail(), status: 'ready', isExecutable: true, missingFields: [],
  executionPreparation: { ...detail().executionPreparation!, state: 'prepared', preparationId: 'receipt', requiredReviewInputNames: [], tdbFile: 'Al.TDB' } });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }

beforeEach(() => { vi.clearAllMocks(); get.mockImplementation(async () => detail()); prepare.mockImplementation(async () => prepared()); });
afterEach(cleanup);

function setup() {
  const onPrepared = vi.fn(); const release = vi.fn();
  const props = { simulationId: 'sim', chatSessionId: 'session', parameters: detail().parameters,
    tdbFile: 'Al.TDB', blocked: false, onPrepared, acquireLock: () => release };
  return { ...renderHook(value => useExecutionPreparation(value), { initialProps: props }), props, onPrepared, release };
}

describe('execution preparation lifecycle', () => {
  it('approves only displayed saved values and returns preparation without submitting a job', async () => {
    const view = setup(); const original = JSON.stringify(view.props.parameters);
    await act(async () => view.result.current.open());
    expect(view.result.current.review?.values).toEqual([{ inputName: 'COOLRATE', label: '냉각 속도', value: '-200' }]);
    expect(prepare).not.toHaveBeenCalled();
    await act(async () => view.result.current.prepare());
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(prepare.mock.calls[0].slice(0, 2)).toEqual(['sim', { expectedSnapshotFingerprint: fingerprint,
      reviewedInputNames: ['COOLRATE'], tdbFile: 'Al.TDB', mpiNodes: [] }]);
    expect(view.onPrepared).toHaveBeenCalledWith(prepared());
    expect(view.release).toHaveBeenCalledOnce();
    expect(JSON.stringify(view.props.parameters)).toBe(original);
  });

  it.each(['blocked', 'snapshot', 'session', 'tdb'] as const)('invalidates pending review when %s changes', async change => {
    const view = setup(); await act(async () => view.result.current.open());
    const props = { ...view.props };
    if (change === 'blocked') props.blocked = true;
    if (change === 'snapshot') props.parameters = { ...props.parameters, inputTemplateVersion: 'two' };
    if (change === 'session') props.chatSessionId = 'different';
    if (change === 'tdb') props.tdbFile = 'Other.TDB';
    view.rerender(props);
    await act(async () => view.result.current.prepare());
    expect(prepare).not.toHaveBeenCalled(); expect(view.result.current.review).toBeNull();
  });

  it('ignores a previous session response even if transport ignores abort', async () => {
    const pending = deferred<SimulationDetail>(); get.mockReturnValue(pending.promise);
    const view = setup(); let request!: Promise<void>;
    act(() => { request = view.result.current.open(); });
    view.rerender({ ...view.props, simulationId: 'other' });
    await act(async () => { pending.resolve(detail()); await request; });
    expect(view.result.current.review).toBeNull(); expect(view.onPrepared).not.toHaveBeenCalled();
  });

  it('cancels an in-flight preparation without applying its later response', async () => {
    const pending = deferred<SimulationDetail>(); prepare.mockReturnValue(pending.promise);
    const view = setup(); await act(async () => view.result.current.open());
    let request!: Promise<void>;
    await act(async () => { request = view.result.current.prepare(); await Promise.resolve(); });
    act(() => view.result.current.cancel());
    await act(async () => { pending.resolve(prepared()); await request; });
    expect(view.onPrepared).not.toHaveBeenCalled(); expect(view.release).toHaveBeenCalledOnce();
    expect(view.result.current.busy).toBe(false);
  });

  it.each(['fingerprint', 'review-list', 'value'] as const)('refuses changed %s before POST', async field => {
    const view = setup(); await act(async () => view.result.current.open());
    const changed = detail();
    if (field === 'fingerprint') changed.executionPreparation!.snapshotFingerprint = 'b'.repeat(64);
    if (field === 'review-list') changed.executionPreparation!.requiredReviewInputNames = [];
    if (field === 'value') (changed.parameters.parameters as Array<{ value: string }>)[0].value = '-50';
    get.mockResolvedValue(changed);
    await act(async () => view.result.current.prepare());
    expect(prepare).not.toHaveBeenCalled(); expect(view.result.current.error).toBeTruthy();
  });

  it('keeps the draft when API rejects preparation', async () => {
    prepare.mockRejectedValue(new Error('The saved input changed.'));
    const view = setup(); await act(async () => view.result.current.open());
    await act(async () => view.result.current.prepare());
    expect(view.result.current.error).toBe('The saved input changed.');
    expect(view.onPrepared).not.toHaveBeenCalled(); expect(view.result.current.review).not.toBeNull();
  });

  it('does not accept a success response with a different option receipt', async () => {
    const wrong = prepared(); wrong.executionPreparation!.mpiNodes = ['i001:4']; prepare.mockResolvedValue(wrong);
    const view = setup(); await act(async () => view.result.current.open()); await act(async () => view.result.current.prepare());
    expect(view.onPrepared).not.toHaveBeenCalled(); expect(view.result.current.error).toBeTruthy();
  });
});

describe('receipt and displayed review guards', () => {
  it('resolves the same restored TDB for preview, approval and run while respecting an explicit default choice', () => {
    const receipt = { ...prepared().executionPreparation!, tdbFile: 'Alternate.TDB' };
    expect(resolveExecutionTdbFile(undefined, receipt, 'Saved.TDB', 'Default.TDB')).toBe('Alternate.TDB');
    expect(resolveExecutionTdbFile(null, receipt, 'Saved.TDB', 'Default.TDB')).toBe('Default.TDB');
    expect(resolveExecutionTdbFile(null, receipt, 'Saved.TDB', null)).toBeUndefined();
    expect(resolveExecutionTdbFile('Chosen.TDB', receipt, 'Saved.TDB', 'Default.TDB')).toBe('Chosen.TDB');
    expect(resolveExecutionTdbFile(undefined, { ...receipt, state: 'stale' }, 'Saved.TDB', 'Default.TDB')).toBe('Saved.TDB');
  });
  it('requires the current option receipt while preserving legacy and manual-ready inputs', () => {
    expect(executionPreparationIdForRun(prepared(), { tdbFile: 'Al.TDB', mpiNodes: [] })).toBe('receipt');
    expect(() => executionPreparationIdForRun(prepared(), { tdbFile: 'Other.TDB', mpiNodes: [] })).toThrow();
    expect(() => executionPreparationIdForRun(prepared(), { tdbFile: 'Al.TDB', mpiNodes: ['i001:2'] })).toThrow();
    expect(executionPreparationIdForRun({ ...detail(), isExecutable: true }, { tdbFile: null, mpiNodes: [] })).toBeUndefined();
    expect(executionPreparationIdForRun({ ...detail(), executionPreparation: undefined }, { tdbFile: null, mpiNodes: [] })).toBeUndefined();
    expect(() => executionPreparationIdForRun(detail(), { tdbFile: null, mpiNodes: [] })).toThrow();
  });

  it('refuses unknown or duplicate review inputs and ignores status-only changes in input equality', () => {
    const value = detail(); value.executionPreparation!.requiredReviewInputNames = ['MISSING'];
    expect(executionReviewValues(value)).toBeNull();
    const duplicate = detail(); (duplicate.parameters.parameters as unknown[]).push((duplicate.parameters.parameters as unknown[])[0]);
    expect(executionReviewValues(duplicate)).toBeNull();
    const changed = detail(); (changed.parameters.parameters as Array<{ generationStatus: string }>)[0].generationStatus = 'USER_CONFIRMED';
    expect(executionInputSnapshot(changed.parameters)).toBe(executionInputSnapshot(detail().parameters));
  });

  it('shows exact values and requires explicit consent before preparation', () => {
    const onConfirm = vi.fn();
    render(<ExecutionPreparationDialog open busy={false} error={null} fingerprint={fingerprint}
      values={executionReviewValues(detail())!} options={{ tdbFile: 'Al.TDB', mpiNodes: [] }} onConfirm={onConfirm}
      onCancel={vi.fn()} onManualMpi={vi.fn()} onAutomaticMpi={vi.fn()} />);
    expect(screen.getByText('-200')).toBeTruthy();
    const button = screen.getByRole('button', { name: /승인하고 실행 준비|Approve and prepare/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
