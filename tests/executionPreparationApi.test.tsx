import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { getSimulation, prepareSimulationExecution } from '@/lib/api/simulations';
import { submitSimulationJob } from '@/lib/api/jobs';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn(), ApiError: class extends Error {} }));
const request = vi.mocked(apiRequest);
const receipt = { snapshotFingerprint: 'a'.repeat(64), state: 'prepared', requiredReviewInputNames: [],
  preparationId: 'receipt', tdbFile: 'Al.TDB', mpiNodes: [] };
const detail = { simulationId: 'sim', parameters: {}, executionPreparation: receipt };
beforeEach(() => { vi.clearAllMocks(); request.mockResolvedValue(detail); });

describe('execution preparation API boundary', () => {
  it('sends the exact snapshot, reviewed names, options and cancellation signal', async () => {
    const signal = new AbortController().signal;
    const body = { expectedSnapshotFingerprint: 'a'.repeat(64), reviewedInputNames: ['COOLRATE'], tdbFile: 'Al.TDB', mpiNodes: ['i001:2'] };
    await prepareSimulationExecution('sim/one', body, { signal });
    expect(request).toHaveBeenCalledWith('/api/v1/simulations/sim%2Fone/execution-preparations', {
      method: 'POST', body: JSON.stringify(body), signal,
    });
  });

  it.each([undefined, null])('preserves the older optional metadata contract (%s)', async executionPreparation => {
    request.mockResolvedValue({ ...detail, executionPreparation });
    expect((await getSimulation('sim')).executionPreparation).toBe(executionPreparation);
  });

  it.each([
    { ...receipt, state: 'unknown' }, { ...receipt, preparationId: null },
    { ...receipt, snapshotFingerprint: 'wrong' }, { ...receipt, requiredReviewInputNames: ['COOLRATE', 'COOLRATE'] },
    { ...receipt, mpiNodes: [7] }, { ...receipt, tdbFile: null },
  ])('rejects malformed preparation metadata', async executionPreparation => {
    request.mockResolvedValue({ ...detail, executionPreparation });
    await expect(getSimulation('sim')).rejects.toThrow('Invalid simulation execution preparation');
  });

  it('rejects an absent fingerprint before transport', async () => {
    await expect(prepareSimulationExecution('sim', { expectedSnapshotFingerprint: '', reviewedInputNames: [], tdbFile: null, mpiNodes: [] })).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('adds a preparation receipt only to the explicit prepared Job request', async () => {
    await submitSimulationJob('sim', { executionPreparationId: 'receipt', tdbFile: 'Al.TDB' }, { autoSubmit: true });
    expect(JSON.parse(request.mock.calls[0][1]!.body as string)).toEqual({ executionPreparationId: 'receipt', tdbFile: 'Al.TDB' });
    await submitSimulationJob('sim', { title: 'Legacy', mpiNodes: [] });
    expect(JSON.parse(request.mock.calls[1][1]!.body as string)).toEqual({ title: 'Legacy', mpiNodes: [] });
  });
});
