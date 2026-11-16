import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { applyResearchDraft, getResearchDraft, type ResearchDraftStatus } from '@/lib/api/researchDrafts';
import { getSimulation, type SimulationDetail } from '@/lib/api/simulations';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { useResearchDraftApplication } from '@/components/simulation/evidence/useResearchDraftApplication';

vi.mock('@/lib/api/researchDrafts', () => ({ applyResearchDraft: vi.fn(), getResearchDraft: vi.fn() }));
vi.mock('@/lib/api/simulations', () => ({ getSimulation: vi.fn() }));
const sourceHash = 'a'.repeat(64), stateHash = 'b'.repeat(64), savedHash = 'c'.repeat(64);
const available: ResearchDraftStatus = { status: 'available', parameterSnapshotSha256: sourceHash, expectedStateSha256: stateHash, runtimeReleaseId: 'release-1' };
const applied: ResearchDraftStatus = { ...available, status: 'applied', simulationId: 'simulation', appliedSnapshotFingerprint: savedHash };
const simulation = { simulationId: 'simulation', chatSessionId: 'session', isExecutable: false, status: 'draft', parameters: { parameters: [{ inputName: 'WF2', value: '0.016' }] },
  executionPreparation: { state: 'unprepared', snapshotFingerprint: savedHash, preparationId: null, tdbFile: 'AlFe.TDB', mpiNodes: [], requiredReviewInputNames: [] } } as unknown as SimulationDetail;
function deferred<T>() { let resolve!: (value: T) => void; return { promise: new Promise<T>(done => { resolve = done; }), resolve: (value: T) => resolve(value) }; }
beforeEach(() => { vi.mocked(getResearchDraft).mockResolvedValue(available); vi.mocked(applyResearchDraft).mockResolvedValue(simulation); vi.mocked(getSimulation).mockResolvedValue(simulation); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });
async function setup() {
  const onApplied = vi.fn(), release = vi.fn();
  const props = { sessionId: 'session', messageId: 'source-message', sourceSnapshotSha256: sourceHash, currentStateKey: 'saved-1', blocked: false,
    acquireLock: vi.fn(() => release as (() => void) | null), onApplied };
  const view = renderHook(options => useResearchDraftApplication(options), { initialProps: props });
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  await waitFor(() => expect(view.result.current.draft).toEqual(available));
  return { ...view, props, onApplied, release };
}

it('applies only two approved hashes, suppresses duplicate clicks and never submits a job', async () => {
  const view = await setup();
  vi.mocked(getResearchDraft).mockResolvedValue(applied);
  await act(async () => Promise.all([view.result.current.apply(), view.result.current.apply()]));
  expect(applyResearchDraft).toHaveBeenCalledTimes(1);
  expect(vi.mocked(applyResearchDraft).mock.calls[0].slice(0, 3)).toEqual(['session', 'source-message', { parameterSnapshotSha256: sourceHash, expectedStateSha256: stateHash }]);
  expect(view.onApplied).toHaveBeenCalledExactlyOnceWith(simulation, 'source-message');
  expect(view.release).toHaveBeenCalledTimes(1);
  expect(view.result.current.draft?.status).toBe('applied');
});

it.each(['blocked', 'lock'] as const)('does not apply when %s prevents mutation', async condition => {
  const view = await setup();
  if (condition === 'blocked') view.rerender({ ...view.props, blocked: true });
  else view.props.acquireLock.mockReturnValue(null);
  await act(async () => view.result.current.apply());
  expect(applyResearchDraft).not.toHaveBeenCalled();
});

it.each(['stale', 'not_available'] as const)('never converts %s into an overwrite', async status => {
  const view = await setup();
  vi.mocked(getResearchDraft).mockResolvedValue({ ...available, status });
  await act(async () => view.result.current.load());
  await act(async () => view.result.current.apply());
  expect(applyResearchDraft).not.toHaveBeenCalled();
});

it('rejects a draft with a different source-review hash', async () => {
  const view = await setup();
  vi.mocked(getResearchDraft).mockResolvedValue({ ...available, parameterSnapshotSha256: 'd'.repeat(64) });
  await act(async () => view.result.current.load());
  expect(view.result.current.error).toBe(true);
  await act(async () => view.result.current.apply());
  expect(applyResearchDraft).not.toHaveBeenCalled();
});

it.each(['session', 'account', 'state'] as const)('discards late successful application after %s changes and releases its lock once', async change => {
  const view = await setup(), pending = deferred<SimulationDetail>();
  vi.mocked(applyResearchDraft).mockReturnValue(pending.promise);
  let request!: Promise<void>;
  act(() => { request = view.result.current.apply(); });
  if (change === 'session') view.rerender({ ...view.props, sessionId: 'other' });
  else if (change === 'state') view.rerender({ ...view.props, currentStateKey: 'new-snapshot' });
  else act(() => notifyAuthSessionChanged());
  await act(async () => { pending.resolve(simulation); await request; });
  expect(view.onApplied).not.toHaveBeenCalled();
  expect(view.release).toHaveBeenCalledTimes(1);
});

it('reconciles a lost success response by reading the exact applied marker and simulation, without another POST', async () => {
  const view = await setup();
  vi.mocked(applyResearchDraft).mockRejectedValue(new Error('connection lost'));
  vi.mocked(getResearchDraft).mockResolvedValue(applied);
  await act(async () => view.result.current.apply());
  expect(applyResearchDraft).toHaveBeenCalledTimes(1);
  expect(getSimulation).toHaveBeenCalledWith('simulation', expect.objectContaining({ signal: expect.any(AbortSignal) }));
  expect(view.onApplied).toHaveBeenCalledExactlyOnceWith(simulation, 'source-message');
  expect(view.result.current.error).toBe(false);
});

it('keeps a changed saved input after an ambiguous response instead of adopting a mismatched fingerprint', async () => {
  const view = await setup();
  vi.mocked(applyResearchDraft).mockRejectedValue(new Error('connection lost'));
  vi.mocked(getResearchDraft).mockResolvedValue(applied);
  vi.mocked(getSimulation).mockResolvedValue({ ...simulation, executionPreparation: { ...simulation.executionPreparation!, snapshotFingerprint: 'f'.repeat(64) } });
  await act(async () => view.result.current.apply());
  expect(view.onApplied).not.toHaveBeenCalled();
  expect(view.result.current.error).toBe(true);
  expect(applyResearchDraft).toHaveBeenCalledTimes(1);
});

it('adopts the verified response once, then reloads after the parent changes its state key', async () => {
  const view = await setup();
  vi.mocked(getResearchDraft).mockResolvedValue(applied);
  view.onApplied.mockImplementation(() => view.rerender({ ...view.props, currentStateKey: 'applied-state' }));
  await act(async () => view.result.current.apply());
  await waitFor(() => expect(view.result.current.draft?.status).toBe('applied'));
  expect(view.onApplied).toHaveBeenCalledTimes(1);
  expect(view.release).toHaveBeenCalledTimes(1);
  expect(applyResearchDraft).toHaveBeenCalledTimes(1);
  expect(view.result.current.error).toBe(false);
});

it('does not adopt a response when the subsequent server application marker belongs to another snapshot', async () => {
  const view = await setup();
  vi.mocked(getResearchDraft).mockResolvedValue({ ...applied, parameterSnapshotSha256: 'f'.repeat(64) });
  await act(async () => view.result.current.apply());
  expect(view.onApplied).not.toHaveBeenCalled();
  expect(view.result.current.error).toBe(true);
  expect(applyResearchDraft).toHaveBeenCalledTimes(1);
});

it('reconciles an already applied draft when reopening after a lost connection, without another write', async () => {
  vi.mocked(getResearchDraft).mockResolvedValue(applied); const onApplied = vi.fn();
  const props = { sessionId: 'session', messageId: 'source-message', sourceSnapshotSha256: sourceHash, currentStateKey: 'old', currentSnapshotFingerprint: stateHash, blocked: true, acquireLock: vi.fn(), onApplied };
  const view = renderHook(options => useResearchDraftApplication(options), { initialProps: props });
  await waitFor(() => expect(view.result.current.draft?.status).toBe('applied'));
  expect(onApplied).not.toHaveBeenCalled();
  view.rerender({ ...props, blocked: false });
  await waitFor(() => expect(onApplied).toHaveBeenCalledExactlyOnceWith(simulation, 'source-message'));
  expect(applyResearchDraft).not.toHaveBeenCalled();
  expect(props.acquireLock).not.toHaveBeenCalled();
});

it('preserves a local edit that begins while reopened-panel simulation reconciliation is in flight', async () => {
  vi.mocked(getResearchDraft).mockResolvedValue(applied); const pending = deferred<SimulationDetail>();
  vi.mocked(getSimulation).mockReturnValue(pending.promise); const onApplied = vi.fn();
  const props = { sessionId: 'session', messageId: 'source-message', sourceSnapshotSha256: sourceHash, currentStateKey: 'old', currentSnapshotFingerprint: stateHash, blocked: false, acquireLock: vi.fn(), onApplied };
  const view = renderHook(options => useResearchDraftApplication(options), { initialProps: props });
  await waitFor(() => expect(getSimulation).toHaveBeenCalledTimes(1));
  view.rerender({ ...props, blocked: true });
  await act(async () => pending.resolve(simulation));
  expect(onApplied).not.toHaveBeenCalled();
  expect(applyResearchDraft).not.toHaveBeenCalled();
});
