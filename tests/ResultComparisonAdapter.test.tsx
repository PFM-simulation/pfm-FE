import { expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { compareExperimentResults, discoverComparisonFields, discoverComparisonTimesteps } from '@/lib/api/resultComparison';
vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
it('keeps selected output labels, policies and read-only POST on the confirmed comparison resource', () => {
  const before = { resultId: 'a', fieldName: 'SI', arrayAssociation: 'point' as const, component: 'scalar' as const, outputTimestep: 900 };
  const body = { before, after: { ...before, resultId: 'b', outputTimestep: 100 }, region: { scope: 'whole_domain' as const }, timePolicy: 'same_physical_time' as const };
  compareExperimentResults(body);
  expect(apiRequest).toHaveBeenCalledWith('/api/v1/result-comparisons', { timeoutMs: 240000, method: 'POST', body: JSON.stringify(body) });
});
it('encodes names and paginates discovery without downloading every output', () => {
  discoverComparisonFields('a/b', 50);
  expect(apiRequest).toHaveBeenCalledWith('/api/v1/results/a%2Fb/output-fields?offset=50&limit=50', expect.anything());
  discoverComparisonTimesteps('r', 'a/b', 100);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/results/r/fields/a%2Fb/timestep-labels?offset=100&limit=50', expect.anything());
});
