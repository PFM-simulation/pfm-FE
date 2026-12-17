import { expect, it, vi } from 'vitest';
import { ApiError, authFetch, apiRequest } from '@/lib/apiClient';
import { getInterfaceThicknessArtifact, getInterfaceThicknessState, normalizeInterfaceThicknessState, requestInterfaceThickness } from '@/lib/api/interfaceThickness';

vi.mock('@/lib/apiClient', async original => ({
  ...await original<typeof import('@/lib/apiClient')>(), authFetch: vi.fn(), apiRequest: vi.fn(),
}));

it('only treats upstream NOT_FOUND on GET as an empty analysis', async () => {
  const upstream = new ApiError(404, { error: {
    code: 'NOT_FOUND', message: '요청한 계면 두께 분석 또는 파일이 없습니다.', details: { upstreamStatus: 404 },
  } });
  const target = new ApiError(404, { error: { code: 'NOT_FOUND', message: '결과에 연결된 실행 정보를 찾을 수 없습니다.' } });
  vi.mocked(apiRequest).mockRejectedValueOnce(upstream).mockRejectedValueOnce(upstream).mockRejectedValueOnce(target);
  await expect(getInterfaceThicknessState('result')).resolves.toBeNull();
  await expect(requestInterfaceThickness('result')).rejects.toThrow(/Lab에서 해당 실행/);
  await expect(getInterfaceThicknessState('result')).rejects.toThrow(target.message);
});

it('reports an unregistered endpoint on both GET and POST', async () => {
  const missing = new ApiError(404, { error: { code: 'UNKNOWN_ERROR', message: 'Not Found' } });
  vi.mocked(apiRequest).mockRejectedValueOnce(missing).mockRejectedValueOnce(missing);
  await expect(getInterfaceThicknessState('result')).rejects.toThrow(/API 배포 상태/);
  await expect(requestInterfaceThickness('result')).rejects.toThrow(/API 배포 상태/);
});

it('blocks resubmission when the gateway replaces the Lab error body', async () => {
  const gateway = new ApiError(502, { error: { code: 'UNKNOWN_ERROR', message: 'Bad gateway' } });
  vi.mocked(apiRequest).mockRejectedValueOnce(gateway).mockRejectedValueOnce(gateway);
  await expect(getInterfaceThicknessState('result')).rejects.toThrow(/상태를 다시 확인.*502/);
  await expect(requestInterfaceThickness('result')).rejects.toThrow(/상태를 다시 확인.*502/);
});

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
