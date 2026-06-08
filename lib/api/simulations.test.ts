import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  createSimulation,
  getSimulation,
  getSimulationInputPreview,
  listSimulationJobs,
  listSimulationResults,
  listSimulations,
  normalizeSimulationCompositionDto,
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
    await updateSimulation('sim/1', { parameters: { alloySystem: 'Al-Si' } });

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulations', {
      method: 'POST',
      body: JSON.stringify({ title: 'Manual', chatSessionId: 'session-1' }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/simulations/sim%2F1');
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/simulations/sim%2F1', {
      method: 'PATCH',
      body: JSON.stringify({ parameters: { alloySystem: 'Al-Si' } }),
    });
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

  it('normalizes canonical and flat composition DTO shapes', () => {
    expect(normalizeSimulationCompositionDto({
      solvent: 'al',
      solutes: { si: 0.07 },
    })).toEqual({
      solvent: 'Al',
      solutes: { Si: 0.07 },
    });

    expect(normalizeSimulationCompositionDto({ Si: 7 }, 'Al-Si')).toEqual({
      solvent: 'Al',
      solutes: { Si: 7 },
    });

    expect(normalizeSimulationCompositionDto({ Al: 93, Si: 7 }, 'Al-Si')).toEqual({
      solvent: 'Al',
      solutes: { Si: 7 },
    });
  });
});
