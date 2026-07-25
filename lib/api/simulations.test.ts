import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  createSimulation,
  getSimulation,
  getSimulationInputPreview,
  listSimulationJobs,
  listSimulationResults,
  listSimulations,
  submitSimulationJob,
  updateSimulation,
} from './simulations';

vi.mock('../apiClient', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'http://pfm.test'),
}));

describe('simulations API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists simulations with query params', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [], page: 1, size: 20, total: 0 });

    await listSimulations({ status: 'ready', page: 1, size: 20 });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations?status=ready&page=1&size=20');
  });

  it('creates, gets, and updates simulations with encoded ids', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ simulationId: 'sim 1' });

    await createSimulation({ title: 'Manual', chatSessionId: 'session-1' });
    await getSimulation('sim/1');
    await updateSimulation('sim/1', { parameters: { nABT: 2, AB1: 'Al' } });

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulations', {
      method: 'POST',
      body: JSON.stringify({ title: 'Manual', chatSessionId: 'session-1' }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/simulations/sim%2F1');
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/simulations/sim%2F1', {
      method: 'PATCH',
      body: JSON.stringify({ parameters: { nABT: 2, AB1: 'Al' } }),
    });
  });

  it('removes legacy and unknown parameter fields at the PATCH adapter boundary', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ simulationId: 'sim-1' });

    await updateSimulation('sim-1', {
      parameters: {
        nABT: 2,
        Vm_AL: 1,
        VM_Al: 2,
        contract: { kind: 'typed' },
        inputTemplate: 'alsi_dendritic',
        coolingRate: 5,
        unknownParameter: 42,
      },
    } as unknown as Parameters<typeof updateSimulation>[1]);

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim-1', {
      method: 'PATCH',
      body: JSON.stringify({
        parameters: {
          nABT: 2,
          Vm_AL: 1,
          VM_Al: 2,
        },
      }),
    });
  });

  it('serializes null when no compatible dictionary parameters remain', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ simulationId: 'sim-1' });

    await updateSimulation('sim-1', {
      parameters: {
        contract: { kind: 'typed' },
        inputTemplate: 'alsi_dendritic',
        unknownParameter: 42,
      },
    } as unknown as Parameters<typeof updateSimulation>[1]);

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim-1', {
      method: 'PATCH',
      body: JSON.stringify({ parameters: null }),
    });
  });

  it('preserves an explicit null parameter reset', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ simulationId: 'sim-1' });

    await updateSimulation('sim-1', { parameters: null });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim-1', {
      method: 'PATCH',
      body: JSON.stringify({ parameters: null }),
    });
  });

  it('normalizes legacy detail parameters on read and discards unmapped values', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      simulationId: 'sim-1',
      title: 'Legacy',
      status: 'draft',
      chatSessionId: null,
      simulationType: 'solidification',
      alloySystem: 'Al-Si',
      composition: {
        solvent: 'Al',
        solutes: { Si: 0.07 },
      },
      parameters: {
        contract: { kind: 'typed' },
        coolingRate: 5,
        gridSize: [64, 32, 1],
        unknownParameter: 42,
      },
      isExecutable: false,
      missingFields: [],
      createdAt: '2026-07-25T00:00:00Z',
      updatedAt: '2026-07-25T00:00:00Z',
    });

    const detail = await getSimulation('sim-1');

    expect(detail.parameters).toEqual({
      nABT: 2,
      AB1: 'Al',
      AB2: 'Si',
      WFi: 0.07,
      COOLRATE: 5,
      IMORI: 64,
      JMORI: 32,
      KMORI: 1,
    });
    expect(detail.parameters).not.toHaveProperty('contract');
    expect(detail.parameters).not.toHaveProperty('unknownParameter');
  });

  it('fetches input preview and submits jobs', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await getSimulationInputPreview('sim 1');
    await submitSimulationJob('sim 1', { autoVisualization: false });

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulations/sim%201/input-preview');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/simulations/sim%201/jobs', {
      method: 'POST',
      body: JSON.stringify({ autoVisualization: false }),
    });
  });

  it('keeps job/result wrapper exports compatible', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] });

    await listSimulationJobs('sim 1', { sync: false });
    await listSimulationResults('sim 1');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulations/sim%201/jobs?sync=false');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/simulations/sim%201/results');
  });

});
