import { afterEach, expect, it, vi } from 'vitest';
import { ApiError, authFetch, apiRequest } from '@/lib/apiClient';
import { getInterfaceThicknessArtifact, saveInterfaceThicknessArtifact, getInterfaceThicknessState, normalizeInterfaceThicknessState, requestInterfaceThickness } from '@/lib/api/interfaceThickness';

vi.mock('@/lib/apiClient', async original => ({
  ...await original<typeof import('@/lib/apiClient')>(), authFetch: vi.fn(), apiRequest: vi.fn(),
}));

it('rejects empty point data instead of saving a zero byte file', async () => {
  vi.mocked(authFetch).mockResolvedValueOnce(new Response(''));
  await expect(getInterfaceThicknessArtifact('result', 'points.csv')).rejects.toThrow();
});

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
    expect.objectContaining({ cache: 'no-store' }));
});

it.each([
  ['PERIODIC', true, true], ['ADIABATIC', false, false], ['ADIABATIC_X', false, true],
] as const)('preserves the x and z boundary flags for %s', (bctype, periodicX, periodicZ) => {
  const summary = {
    bctype, periodicX, periodicZ, version: '1.1.0', nFrames: 1, nFramesMeasured: 0, nPoints: 0,
    widthint: 3, dxlM: 3e-7, gridSpacingUm: 0.3, referenceThicknessGrid: 6, referenceThicknessUm: 1.8,
    framesNotMeasured: { '0': 'no_interface' }, meanThicknessGrid: null, meanThicknessUm: null,
    meanAbsDevGrid: null, meanAbsDevUm: null, meanAbsDevPct: null, minThicknessGrid: null, maxThicknessGrid: null,
  };
  const completed = { ...queued, status: 'completed', done: 1, total: 1, summary };
  expect(normalizeInterfaceThicknessState(completed).summary).toEqual(summary);
  for (const invalid of [{ periodicX: !periodicX, periodicZ: !periodicZ }, { bctype: 'ADIABATIC_XY' }]) {
    expect(() => normalizeInterfaceThicknessState({ ...completed, summary: { ...summary, ...invalid } })).toThrow();
  }
});

afterEach(() => vi.unstubAllGlobals());

it('streams past 256 MiB without buffering the file or limiting total transfer time', async () => {
  const chunk = new Uint8Array(1024 * 1024);
  let count = 0, size = 0;
  const sink = {
    write: async (bytes: Uint8Array) => { size += bytes.byteLength; },
    close: vi.fn(), abort: vi.fn(),
  };
  vi.stubGlobal('showSaveFilePicker', async () => ({ createWritable: async () => sink }));
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (count++ < 257) controller.enqueue(chunk);
      else controller.close();
    },
  });
  const response = new Response(stream, { headers: { 'Content-Length': String(257 * chunk.byteLength) } });
  const blob = vi.spyOn(response, 'blob');
  vi.mocked(authFetch).mockResolvedValueOnce(response);
  await saveInterfaceThicknessArtifact('result', 'points.csv', new AbortController().signal);
  expect(vi.mocked(authFetch).mock.lastCall?.[1]?.timeoutMs).toBeUndefined();
  expect(size).toBe(257 * chunk.byteLength);
  expect(blob).not.toHaveBeenCalled();
  expect(sink.close).toHaveBeenCalledOnce();
  expect(sink.abort).not.toHaveBeenCalled();
});

it('aborts a truncated download without committing a partial file', async () => {
  const sink = { write: vi.fn(), close: vi.fn(), abort: vi.fn().mockResolvedValue(undefined) };
  vi.stubGlobal('showSaveFilePicker', async () => ({ createWritable: async () => sink }));
  vi.mocked(authFetch).mockResolvedValueOnce(new Response('csv', { headers: { 'Content-Length': '9' } }));
  await expect(saveInterfaceThicknessArtifact('result', 'points.csv', new AbortController().signal)).rejects.toThrow();
  expect(sink.abort).toHaveBeenCalledOnce();
  expect(sink.close).not.toHaveBeenCalled();
});
