import { useEffect } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VtkPlaybackDialog } from '@/components/simulation/viewer/VtkPlaybackDialog';
import { getVtkPlaybackFrameDuration, isValidVtkPlaybackSpeed } from '@/components/simulation/viewer/vtkPlayback';

vi.mock('@/components/simulation/workbench/useMobileWorkbenchPresentation', () => ({ useMobileWorkbenchPresentation: () => false }));
vi.mock('@/components/simulation/viewer/useVtkPlaybackBuffer', () => ({ useVtkPlaybackBuffer: () => ({
  readyTimesteps: new Set([0, 10, 20]), failedTimesteps: new Set(), totalCount: 3, completedCount: 3, isComplete: true,
}) }));
vi.mock('@/components/simulation/viewer/VtkResultViewer', () => ({ VtkResultViewer: (props: {
  requestedTimestep: number; showAnalysisShortcuts: boolean; onCurrentTimestepRendered: (step: number) => void;
}) => {
  const { onCurrentTimestepRendered, requestedTimestep } = props;
  useEffect(() => { onCurrentTimestepRendered(requestedTimestep); }, [onCurrentTimestepRendered, requestedTimestep]);
  return <div data-testid="playback-viewer" data-shortcuts={String(props.showAnalysisShortcuts)}>{props.requestedTimestep}</div>;
} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('uses the previous default rate at 1x and supports decimal speeds up to 3x', () => {
  expect(getVtkPlaybackFrameDuration(1)).toBe(500);
  expect(getVtkPlaybackFrameDuration(0.5)).toBe(1000);
  expect(getVtkPlaybackFrameDuration(2.5)).toBe(200);
  expect(getVtkPlaybackFrameDuration(3)).toBeCloseTo(1000 / 6);
  expect(getVtkPlaybackFrameDuration(0.1)).toBe(5000);
  for (const value of [0, 0.09, -1, 3.01, 40, NaN, Infinity]) {
    expect(isValidVtkPlaybackSpeed(value)).toBe(false);
    expect(getVtkPlaybackFrameDuration(value)).toBe(500);
  }
});

it('shows zero in configuration and exposes numeric rate without player shortcuts', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  render(<VtkPlaybackDialog resultId="test" fieldName="Fe" timesteps={[0, 10, 20]} currentTimestep={0} fieldsAvailable={['Fe']} />);
  fireEvent.click(screen.getByRole('button', { name: '재생' }));
  expect(document.getElementById('vtk-playback-start')?.textContent).toBe('0');
  fireEvent.click(screen.getByRole('button', { name: '플레이어 열기' }));
  expect(screen.getByTestId('playback-viewer').getAttribute('data-shortcuts')).toBe('false');
  const rate = screen.getByRole('spinbutton', { name: '재생 배속 (×)' }) as HTMLInputElement;
  expect(rate.value).toBe('1');
  expect(rate.max).toBe('3');
  fireEvent.change(rate, { target: { value: '2.5' } });
  expect(rate.value).toBe('2.5');
  fireEvent.change(rate, { target: { value: '0' } });
  expect(rate.getAttribute('aria-invalid')).toBe('true');
  fireEvent.blur(rate);
  expect(rate.value).toBe('2.5');
});

it('rejects speeds above 3x and preserves the last valid speed on blur', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  render(<VtkPlaybackDialog resultId="test" fieldName="Fe" timesteps={[0, 10, 20]} currentTimestep={0} fieldsAvailable={['Fe']} />);
  fireEvent.click(screen.getByRole('button', { name: '재생' }));
  fireEvent.click(screen.getByRole('button', { name: '플레이어 열기' }));
  const rate = screen.getByRole('spinbutton', { name: '재생 배속 (×)' }) as HTMLInputElement;
  fireEvent.change(rate, { target: { value: '3' } });
  expect(rate.getAttribute('aria-invalid')).toBe('false');
  for (const value of ['3.01', '100', '', '-1', '0.01']) {
    fireEvent.change(rate, { target: { value } });
    expect(rate.getAttribute('aria-invalid')).toBe('true');
    fireEvent.blur(rate);
    expect(rate.value).toBe('3');
  }
});
