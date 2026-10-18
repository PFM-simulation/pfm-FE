import { beforeEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { getResult, listSimulationResults } from '@/lib/api/results';
vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
it('sends sync=false in the query while preserving signal and timeout transport options', () => {
  const signal = new AbortController().signal;
  listSimulationResults('a/b', { sync: false, signal, timeoutMs: 5000 });
  expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/a%2Fb/results?sync=false', { signal, timeoutMs: 5000 });
  getResult('r', { sync: false });
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/results/r?sync=false', {});
});
it('preserves legacy synchronization defaults for other callers', () => {
  getResult('r');
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/results/r', {});
  listSimulationResults('s', { sync: true });
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/simulations/s/results?sync=true', {});
});
