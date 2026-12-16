import { expect, it, vi } from 'vitest';
import { authFetch, apiRequest } from '@/lib/apiClient';
import { getInterfaceThicknessArtifact, normalizeInterfaceThicknessState, requestInterfaceThickness } from '@/lib/api/interfaceThickness';

vi.mock('@/lib/apiClient', () => ({ authFetch: vi.fn(), apiRequest: vi.fn(), createApiErrorFromResponse: vi.fn() }));

const queued = { status: 'queued', createdAt: 'now', updatedAt: 'now', done: 0, total: 0,
  frame: null, frameStatus: null, errorCode: null, errorMessage: null, summary: null };

it('rejects incomplete, non-finite, and inconsistent calculation states', () => {
  expect(normalizeInterfaceThicknessState(queued)).toEqual(queued);
  for (const payload of [{ ...queued, done: 1 }, { ...queued, total: NaN },
    { ...queued, status: 'completed' }, { ...queued, summary: {} }]) {
    expect(() => normalizeInterfaceThicknessState(payload)).toThrow();
  }
});

it('encodes result identity and uses the shared authenticated client for requests and files', async () => {
  vi.mocked(apiRequest).mockResolvedValue(queued);
  await requestInterfaceThickness('result/with space');
  expect(apiRequest).toHaveBeenCalledWith('/api/v1/results/result%2Fwith%20space/derived-outputs/interface-thickness',
    expect.objectContaining({ method: 'POST' }));
  vi.mocked(authFetch).mockResolvedValue(new Response('csv'));
  expect((await getInterfaceThicknessArtifact('result', 'points.csv')).size).toBe(3);
  expect(authFetch).toHaveBeenCalledWith('/api/v1/results/result/derived-outputs/interface-thickness/files/points.csv',
    expect.objectContaining({ timeoutMs: 120000 }));
});
