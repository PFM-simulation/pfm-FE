import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { InterfaceThicknessPanel } from '@/components/simulation/interface-thickness/InterfaceThicknessPanel';
import { InterfaceThicknessShortcut } from '@/components/simulation/interface-thickness/InterfaceThicknessShortcut';
import { saveInterfaceThicknessArtifact, getInterfaceThicknessArtifact, getInterfaceThicknessState, requestInterfaceThickness,
  InterfaceThicknessUnavailableError, type InterfaceThicknessState } from '@/lib/api/interfaceThickness';

vi.mock('@/lib/api/interfaceThickness', async original => ({
  ...await original<typeof import('@/lib/api/interfaceThickness')>(),
  saveInterfaceThicknessArtifact: vi.fn(), getInterfaceThicknessState: vi.fn(), requestInterfaceThickness: vi.fn(), getInterfaceThicknessArtifact: vi.fn(),
}));

function state(status: InterfaceThicknessState['status'] = 'completed'): InterfaceThicknessState {
  return { status, createdAt: '2026-12-16T01:00:00Z', updatedAt: '2026-12-16T01:00:00Z',
    done: status === 'completed' ? 2 : 1, total: 2, frame: 10, frameStatus: 'ok', errorCode: null, errorMessage: null,
    summary: status !== 'completed' ? null : {
      version: '1.1.0', nFrames: 2, nFramesMeasured: 1, nPoints: 100, widthint: 4, dxlM: .2e-6,
      bctype: 'ADIABATIC', periodicX: false, periodicZ: false, gridSpacingUm: .2,
      referenceThicknessGrid: 8, referenceThicknessUm: 1.6, framesNotMeasured: { '20': 'no_interface' },
      meanThicknessGrid: 8.1, meanThicknessUm: 1.62, meanAbsDevGrid: .1, meanAbsDevUm: .02, meanAbsDevPct: 1.25,
      minThicknessGrid: 7.9, maxThicknessGrid: 8.2,
    } };
}

beforeEach(() => {
  vi.mocked(getInterfaceThicknessState).mockReset();
  vi.mocked(requestInterfaceThickness).mockReset();
  vi.mocked(getInterfaceThicknessArtifact).mockReset().mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:thickness-test');
    static revokeObjectURL = vi.fn();
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('opens the selected result on demand and releases the graph on close without submitting', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(state());
  render(<InterfaceThicknessShortcut resultId="selected" />);
  const shortcut = screen.getByRole('button', { name: '계면 두께 분석' });
  expect(shortcut.title).toBe('계면 두께 분석');
  expect(getInterfaceThicknessState).not.toHaveBeenCalled();
  fireEvent.click(shortcut);
  expect(screen.getByRole('dialog', { name: '계면 두께 분석' })).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('img')).toBeTruthy());
  expect(getInterfaceThicknessState).toHaveBeenCalledWith('selected', expect.any(AbortSignal));
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:thickness-test');
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
});

it('reads existing analysis without creating work and shows server units and skipped reasons', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(state());
  render(<InterfaceThicknessPanel resultId="result" />);
  await waitFor(() => expect(screen.getByText(/8.1 grid \/ 1.62 μm/)).toBeTruthy());
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
  expect(screen.getByText(/8 grid \/ 1.6 μm/)).toBeTruthy();
  expect(screen.getByText('프레임 20: 계면 없음')).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('img').getAttribute('src')).toBe('blob:thickness-test'));
  expect(screen.getAllByRole('button', { name: /CSV|JSON|PNG/ })).toHaveLength(3);
  expect(screen.queryByRole('button', {name: '프레임 CSV'})).toBeNull();
});

it('does not repeat a missing POST and requires a successful manual status check before retry', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(null);
  vi.mocked(requestInterfaceThickness).mockRejectedValueOnce(new InterfaceThicknessUnavailableError('분석 경로 없음 (404)'));
  render(<InterfaceThicknessPanel resultId="result" />);
  const start = screen.getByRole('button', { name: '분석 시작' }) as HTMLButtonElement;
  await waitFor(() => expect(start.disabled).toBe(false));
  fireEvent.click(start);
  expect((await screen.findByRole('alert')).textContent).toContain('404');
  expect(start.disabled).toBe(true);
  fireEvent.click(start);
  fireEvent.click(screen.getByRole('button', { name: '상태 다시 확인' }));
  expect(start.disabled).toBe(true);
  await waitFor(() => expect(start.disabled).toBe(false));
  expect(requestInterfaceThickness).toHaveBeenCalledOnce();
});

it('starts only on a click, polls active work and stops when completed', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValueOnce(null)
    .mockResolvedValueOnce(state('running')).mockResolvedValueOnce(state());
  vi.mocked(requestInterfaceThickness).mockResolvedValue(state('queued'));
  render(<InterfaceThicknessPanel resultId="result" />);
  await waitFor(() => expect((screen.getByRole('button', { name: '분석 시작' }) as HTMLButtonElement).disabled).toBe(false));
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
  vi.useFakeTimers();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '분석 시작' })); });
  expect(requestInterfaceThickness).toHaveBeenCalledOnce();
  expect(screen.getByText(/분석 대기/)).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(screen.getByText(/분석 중 · 1 \/ 2/)).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(screen.getByText(/분석 완료/)).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
  expect(getInterfaceThicknessState).toHaveBeenCalledTimes(3);
  expect(requestInterfaceThickness).toHaveBeenCalledOnce();
});

it('preserves no-measurement nulls and presents a failed run without automatic retry', async () => {
  const empty = state();
  Object.assign(empty.summary!, { nPoints: 0, nFramesMeasured: 0, meanThicknessGrid: null, meanThicknessUm: null,
    meanAbsDevGrid: null, meanAbsDevUm: null, meanAbsDevPct: null, minThicknessGrid: null, maxThicknessGrid: null });
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(empty);
  const view = render(<InterfaceThicknessPanel resultId="result" />);
  await waitFor(() => expect(screen.getAllByText('측정값 없음')).toHaveLength(3));
  view.unmount();
  vi.mocked(getInterfaceThicknessState).mockResolvedValue({ ...state('failed'), errorCode: 'UNSUPPORTED_INPUT',
    errorMessage: 'Only ASCII DataArrays are supported.' });
  render(<InterfaceThicknessPanel resultId="result" />);
  await waitFor(() => expect(screen.getByText('Only ASCII DataArrays are supported.')).toBeTruthy());
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
});

it('aborts the old result read and releases its graph URL on selection changes', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(state());
  const view = render(<InterfaceThicknessPanel key="one" resultId="one" />);
  await waitFor(() => expect(screen.getByRole('img')).toBeTruthy());
  const oldSignal = vi.mocked(getInterfaceThicknessState).mock.calls[0][1]!;
  view.rerender(<InterfaceThicknessPanel key="two" resultId="two" />);
  expect(oldSignal.aborted).toBe(true);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:thickness-test');
  await waitFor(() => expect(getInterfaceThicknessState).toHaveBeenCalledTimes(2));
});

it('downloads the chosen protected artifact only after its button is clicked', async () => {
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(state());
  render(<InterfaceThicknessPanel resultId="result" />);
  await waitFor(() => expect(screen.getByRole('img')).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: '측정점별 계면 두께 CSV' }));
  await waitFor(() => expect(getInterfaceThicknessArtifact).toHaveBeenCalledWith('result', 'points.csv', expect.any(AbortSignal)));
  expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledOnce();
});

it('uses direct saving when supported and keeps the preview separate', async () => {
  vi.stubGlobal('showSaveFilePicker', vi.fn());
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(state());
  render(<InterfaceThicknessPanel resultId="result" />);
  await waitFor(() => expect(screen.getByRole('img')).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: '측정점별 계면 두께 CSV' }));
  await waitFor(() => expect(saveInterfaceThicknessArtifact).toHaveBeenCalledWith('result', 'points.csv', expect.any(AbortSignal), 'interface_thickness_by_point.csv'));
  expect(getInterfaceThicknessArtifact).toHaveBeenCalledTimes(1);
});

it('shows the last analyzed timestep separately from the number of frames', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue({ ...state(), frame: 80 });
  render(<InterfaceThicknessPanel resultId="running" />);
  expect(await screen.findByText('마지막 분석 타임스탭 80')).toBeTruthy();
  expect(screen.getByText(/요청 시점까지/)).toBeTruthy();
  expect(screen.getByText(/2 \/ 2 프레임/)).toBeTruthy();
});

it('offers a retry when the running solver has no complete output pair', async () => {
  vi.mocked(getInterfaceThicknessState).mockResolvedValue({
    ...state('failed'), errorCode: 'NO_COMPLETE_FRAMES', done: 0, total: 0, frame: null,
  });
  render(<InterfaceThicknessPanel resultId="running" />);
  expect(await screen.findByText(/아직 rP2와 iPH1/)).toBeTruthy();
  expect((screen.getByRole('button', { name: '다시 분석' }) as HTMLButtonElement).disabled).toBe(false);
});

it('describes multigrain measurements and identifies skipped frames without submitting', async () => {
  const result = state();
  result.summary = { ...result.summary!, version: '1.2.0', nFrames: 4, framesNotMeasured: {
    '0': 'no_bulk_pair', '1': 'no_bulk_grain_257', '2': 'no_isolated_pair',
  } };
  result.done = result.total = 4;
  vi.mocked(getInterfaceThicknessState).mockResolvedValue(result);
  render(<InterfaceThicknessPanel resultId="multigrain" />);
  expect(screen.getByText(/세 결정립 이상이 만나는 지점은 제외합니다/)).toBeTruthy();
  expect(await screen.findByText('프레임 0: 두 결정립의 내부 영역이 확인되지 않음')).toBeTruthy();
  expect(screen.getByText('프레임 1: 결정립 257의 내부 영역 없음')).toBeTruthy();
  expect(screen.getByText('프레임 2: 두 결정립만 맞닿은 계면을 구분할 수 없음')).toBeTruthy();
  expect(requestInterfaceThickness).not.toHaveBeenCalled();
});
