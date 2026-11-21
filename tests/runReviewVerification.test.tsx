import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getChatSession } from '@/lib/api/chatSessions';
import { getSimulation, type SimulationDetail } from '@/lib/api/simulations';
import { parseSimulationEvent } from '@/lib/api/resourceEvents';
import {
  createRunReviewSnapshot,
  readStableRunReviewDetails,
} from '@/components/pages/simulation/simulation2/runReviewVerification';

vi.mock('@/lib/api/chatSessions', () => ({ getChatSession: vi.fn() }));
vi.mock('@/lib/api/simulations', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/api/simulations')>(),
  getSimulation: vi.fn(),
}));

const stamp = '2026-11-21T00:00:00Z';
const detail = (): SimulationDetail => ({
  simulationId: 'sim', chatSessionId: 'session', title: 'Simulation', status: 'ready',
  simulationType: null, alloySystem: null, composition: null,
  parameters: { contract: 'lab_parameter_dictionary_v2', alloyType: 'aluminum',
    inputTemplate: 'case', inputTemplateVersion: null, parameterDictionaryVersion: 'dictionary',
    parameters: [{ inputName: 'COOLRATE', actualInputName: 'COOLRATE',
      parameterLabel: 'Cooling rate', value: '-200', generationStatus: 'USER_CREATED' }] },
  isExecutable: true, missingFields: [], createdAt: stamp, updatedAt: stamp,
  executionPreparation: { state: 'prepared', snapshotFingerprint: 'a'.repeat(64),
    preparationId: 'receipt', requiredReviewInputNames: [], tdbFile: 'Al.TDB', mpiNodes: [] },
});

beforeEach(() => vi.clearAllMocks());

describe('run review verification', () => {
  it('ignores display diagnostics but detects saved input and preparation changes', () => {
    const original = detail();
    const displayChange = detail();
    (displayChange.parameters.parameters as Array<Record<string, unknown>>)[0].generationStatus = 'UNCHANGED';
    (displayChange.parameters.parameters as Array<Record<string, unknown>>)[0].diagnostic = { message: 'Updated' };
    expect(createRunReviewSnapshot(displayChange)).toBe(createRunReviewSnapshot(original));

    const inputChange = detail();
    (inputChange.parameters.parameters as Array<Record<string, unknown>>)[0].value = '-100';
    expect(createRunReviewSnapshot(inputChange)).not.toBe(createRunReviewSnapshot(original));

    const preparationChange = detail();
    preparationChange.executionPreparation = { ...preparationChange.executionPreparation!, preparationId: 'other' };
    expect(createRunReviewSnapshot(preparationChange)).not.toBe(createRunReviewSnapshot(original));

    const legacy = { ...detail(), executionPreparation: undefined };
    const notRequired = { ...detail(), executionPreparation: {
      ...detail().executionPreparation!, state: 'not_required' as const, preparationId: null,
    } };
    expect(createRunReviewSnapshot(legacy)).toBe(createRunReviewSnapshot(notRequired));
  });

  it('retries an overlapping event and uses the latest stable server detail', async () => {
    let revision = 0;
    vi.mocked(getSimulation).mockImplementation(async () => {
      if (revision === 0) revision = 1;
      return detail();
    });
    vi.mocked(getChatSession).mockResolvedValue({ sessionId: 'session', linkedSimulationId: 'sim' } as Awaited<ReturnType<typeof getChatSession>>);
    const result = await readStableRunReviewDetails('sim', 'session', () => revision);
    expect(result?.simulationDetail.simulationId).toBe('sim');
    expect(getSimulation).toHaveBeenCalledTimes(2);
  });

  it('does not accept a read while the simulation keeps changing', async () => {
    let revision = 0;
    vi.mocked(getSimulation).mockImplementation(async () => { revision += 1; return detail(); });
    vi.mocked(getChatSession).mockResolvedValue({ sessionId: 'session', linkedSimulationId: 'sim' } as Awaited<ReturnType<typeof getChatSession>>);
    expect(await readStableRunReviewDetails('sim', 'session', () => revision)).toBeNull();
    expect(getSimulation).toHaveBeenCalledTimes(3);
  });

  it('preserves validated execution preparation in a Simulation event', () => {
    const event = parseSimulationEvent({ type: 'snapshot', channel: 'jobs', resourceId: 'sim',
      sequence: 1, occurredAt: stamp, data: { simulation: detail(), jobs: [], outputCounts: {}, resultReadyJobIds: [] } }, 'sim');
    if (event.type !== 'snapshot') throw new Error('Expected a snapshot');
    expect(event.data.simulation.executionPreparation).toEqual(detail().executionPreparation);
  });
});
