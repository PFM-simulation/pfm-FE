import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RunQualityDialog } from '@/components/simulation/archive/RunQualityDialog';
import { RunQualityBadge } from '@/components/simulation/run-quality/RunQualityBadge';
import { getInterfaceThicknessState, requestInterfaceThickness, getInterfaceThicknessArtifact, InterfaceThicknessUnavailableError } from '@/lib/api/interfaceThickness';
import { getRunQualitySettings, saveRunQualitySettings } from '@/lib/api/runQuality';
import { getJob } from '@/lib/api/jobs';

vi.mock('@/lib/api/interfaceThickness', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/api/interfaceThickness')>(),
  getInterfaceThicknessState: vi.fn(), requestInterfaceThickness: vi.fn(),
  getInterfaceThicknessArtifact: vi.fn(), saveInterfaceThicknessArtifact: vi.fn(),
}));
vi.mock('@/lib/api/runQuality', () => ({getRunQualitySettings: vi.fn(), saveRunQualitySettings: vi.fn()}));
vi.mock('@/lib/api/jobs', () => ({getJob: vi.fn()}));
afterEach(() => {cleanup(); vi.restoreAllMocks(); vi.clearAllMocks();});
const criteria = {point_deviation_fraction: .25, abnormal_frame_fraction: .05, spatial_fraction: .5, spatial_consecutive_frames: 2, abnormal_time_fraction: .2};
const solid = {expected_phases: ['Si', 'Mg2Si'], detection_fraction: .001, target_temperature_k: 700, temperature_direction: 'cooling' as const, liquid_phase: 'LIQUID', complete_solidification: true, allowed_liquid_fraction: .01};
const report = {
  a1: {label: 'transient_abnormality' as const, spatial_triggered: false, time_triggered: false, abnormal_time: 0,
    evaluated_time: 10, abnormal_time_fraction: 0, time_unavailable_reason: null, maximum_abnormal_fraction: .6,
    maximum_abnormal_frame: 20, maximum_spatial_consecutive_frames: 1, first_abnormal_frame: 20, first_abnormal_time: 10,
    ending_status: 'abnormal' as const, criteria, time_estimate: 'saved_frames' as const, abnormal_intervals: [], reasons: [], evaluated_frames: 21, abnormal_frames: 1},
  solidification: {criteria: solid, reason: null, phases: [{phase: 'Mg2Si', expected: true,
    status: 'target_temperature_not_reached' as const, first_detection_time_seconds: null, first_detection_temperature_k: null,
    final_fraction: 0, present_at_end: false}], liquid: {status: 'target_temperature_not_reached' as const, final_fraction: .076,
    final_temperature_k: 750, history: [{physical_time_seconds: 10, fraction: .076}]}},
};
const state = {status: 'completed' as const, createdAt: '', updatedAt: '', done: 21, total: 21, frame: 20,
  frameStatus: 'ok', errorCode: null, errorMessage: null, summary: null, report};

it('opens the saved report with separate end state and A2/A5, without old assessments or automatic POST', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(state);
  vi.mocked(getRunQualitySettings).mockResolvedValue({a1: criteria, solidification: solid});
  vi.mocked(getInterfaceThicknessArtifact).mockResolvedValue(new Blob());
  vi.stubGlobal('URL', Object.assign(URL, {createObjectURL: vi.fn(() => 'blob:graph'), revokeObjectURL: vi.fn()}));
  render(<RunQualityDialog sessionId="session" resultId="result" />);
  fireEvent.click(screen.getByRole('button', {name: '실행 품질 평가'}));
  await screen.findByText('일시적 이상');
  expect(screen.getByText('종료 시 이상 유지')).toBeTruthy();
  expect(screen.getByText('60% · 프레임 20')).toBeTruthy();
  expect(screen.getByText(/최종 7.6%/)).toBeTruthy();
  expect(screen.getByRole('button', {name: '계면 두께 그래프 PNG'})).toBeTruthy();
  expect(screen.queryByText('기준 평가로 고정')).toBeNull();
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
  vi.mocked(requestInterfaceThickness).mockResolvedValue({...state, status: 'queued', report: null});
  fireEvent.click(screen.getByRole('button', {name: '다시 분석'}));
  await waitFor(() => expect(requestInterfaceThickness).toHaveBeenCalledTimes(1));
  await screen.findByText(/평가 중/);
});

it('resolves a completed job result and displays the server A1 label only', async () => {
  vi.mocked(getJob).mockResolvedValue({resultId: 'result'} as Awaited<ReturnType<typeof getJob>>);
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(state);
  render(<RunQualityBadge jobId="job" />);
  expect(screen.getByText('평가 확인 중')).toBeTruthy();
  await screen.findByText('일시적 이상');
  expect(getJob).toHaveBeenCalledWith('job', {sync: false}, expect.objectContaining({signal: expect.any(AbortSignal)}));
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
});

it('saves case settings without changing the saved evaluation or starting a run', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue({...state, status: 'failed', report: null});
  vi.mocked(getRunQualitySettings).mockResolvedValue({a1: criteria, solidification: solid});
  vi.mocked(saveRunQualitySettings).mockResolvedValue({a1: criteria, solidification: {...solid, expected_phases: ['Si']}});
  render(<RunQualityDialog sessionId="session" resultId="result" />);
  fireEvent.click(screen.getByRole('button', {name: '실행 품질 평가'}));
  const names = await screen.findByLabelText(/기대 상 이름/);
  fireEvent.click(screen.getByText('케이스별 판정 기준 설정'));
  fireEvent.change(names, {target: {value: 'Si'}});
  fireEvent.click(screen.getByRole('button', {name: '기준 저장'}));
  await waitFor(() => expect(saveRunQualitySettings).toHaveBeenCalledWith('result', {a1: criteria, solidification: {...solid, expected_phases: ['Si']}}, expect.any(AbortSignal)));
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
});

it('closes the report and aborts reads when the authenticated account changes', async () => {
  const {notifyAuthSessionChanged} = await import('@/lib/authSessionEvents');
  const {act} = await import('@testing-library/react');
  vi.mocked(getInterfaceThicknessState).mockImplementation(() => new Promise(() => {}));
  vi.mocked(getRunQualitySettings).mockImplementation(() => new Promise(() => {}));
  render(<RunQualityDialog sessionId="session" resultId="result" />);
  fireEvent.click(screen.getByRole('button', {name: '실행 품질 평가'}));
  const signal = vi.mocked(getInterfaceThicknessState).mock.calls[0][1];
  act(() => notifyAuthSessionChanged());
  expect(signal?.aborted).toBe(true);
  expect(screen.queryByRole('dialog')).toBeNull();
});


it('does not start from a list or a closed dialog; clicking starts a missing report once in StrictMode', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(null);
  vi.mocked(getRunQualitySettings).mockResolvedValue({a1: criteria, solidification: solid});
  vi.mocked(requestInterfaceThickness).mockResolvedValue({...state, status: 'queued', report: null});
  render(<StrictMode><RunQualityBadge resultId="result" /><RunQualityDialog sessionId="session" resultId="result" /></StrictMode>);
  await screen.findByText('미평가');
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name: '실행 품질 평가'}));
  await screen.findByText(/평가 중 ·/);
  expect(requestInterfaceThickness).toHaveBeenCalledTimes(1);
  expect(requestInterfaceThickness).toHaveBeenCalledWith('result', expect.any(AbortSignal));
  fireEvent.keyDown(document, {key: 'Escape'});
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(requestInterfaceThickness).toHaveBeenCalledTimes(1);
});

it('does not submit after a late missing response from a closed report', async () => {
  let resolve!: (value: null) => void;
  vi.mocked(getInterfaceThicknessState).mockImplementation(() => new Promise(done => {resolve = done;}));
  vi.mocked(getRunQualitySettings).mockResolvedValue({a1: criteria, solidification: solid});
  render(<RunQualityDialog sessionId="session" resultId="result" />);
  fireEvent.click(screen.getByRole('button', {name: '실행 품질 평가'}));
  await waitFor(() => expect(getInterfaceThicknessState).toHaveBeenCalled());
  fireEvent.keyDown(document, {key: 'Escape'});
  await act(async () => {resolve(null);});
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
});

it('does not submit on a failed status read or retry a rejected start automatically', async () => {
  vi.mocked(getInterfaceThicknessState).mockRejectedValueOnce(new InterfaceThicknessUnavailableError('분석 서버 응답 오류 (502)'));
  vi.mocked(getRunQualitySettings).mockResolvedValue({a1: criteria, solidification: solid});
  render(<RunQualityDialog sessionId="session" resultId="result" />);
  fireEvent.click(screen.getByRole('button', {name: '실행 품질 평가'}));
  await screen.findByRole('alertdialog');
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(null);
  fireEvent.click(screen.getByRole('button', {name: '상태 다시 확인'}));
  await waitFor(() => expect((screen.getByRole('button', {name: '평가 시작'}) as HTMLButtonElement).disabled).toBe(false));
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
  vi.mocked(requestInterfaceThickness).mockRejectedValue(new Error('출력 저장 중'));
  fireEvent.click(screen.getByRole('button', {name: '평가 시작'}));
  await screen.findByRole('alertdialog');
  expect(requestInterfaceThickness).toHaveBeenCalledTimes(1);
});
