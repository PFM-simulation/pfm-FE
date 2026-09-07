import { useEffect } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VtkPlaybackDialog } from '@/components/simulation/viewer/VtkPlaybackDialog';
import { getVtkPlaybackFrameDuration } from '@/components/simulation/viewer/vtkPlayback';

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

it('interprets arbitrary positive rates as timesteps per second', () => {
  expect(getVtkPlaybackFrameDuration(10)).toBe(100);
  expect(getVtkPlaybackFrameDuration(0.5)).toBe(2000);
  expect(getVtkPlaybackFrameDuration(40)).toBe(25);
  for (const value of [0, -1, NaN, Infinity]) expect(getVtkPlaybackFrameDuration(value)).toBe(500);
});

it('shows zero in configuration and exposes numeric rate without player shortcuts', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  render(<VtkPlaybackDialog resultId="test" fieldName="Fe" timesteps={[0, 10, 20]} currentTimestep={0} fieldsAvailable={['Fe']} />);
  fireEvent.click(screen.getByRole('button', { name: '재생' }));
  expect(document.getElementById('vtk-playback-start')?.textContent).toBe('0');
  fireEvent.click(screen.getByRole('button', { name: '플레이어 열기' }));
  expect(screen.getByTestId('playback-viewer').getAttribute('data-shortcuts')).toBe('false');
  const rate = screen.getByRole('spinbutton', { name: '초당 타임스텝 수' }) as HTMLInputElement;
  fireEvent.change(rate, { target: { value: '7.5' } });
  expect(rate.value).toBe('7.5');
  fireEvent.change(rate, { target: { value: '0' } });
  expect(rate.getAttribute('aria-invalid')).toBe('true');
  fireEvent.blur(rate);
  expect(rate.value).toBe('7.5');
});
