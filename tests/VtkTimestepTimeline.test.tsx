import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VtkTimestepTimeline } from '@/components/simulation/viewer/VtkTimestepTimeline';

const moveTo = vi.fn();
const onTimestepChange = vi.fn();
const labels = {
  timestepLabel: 'Timestep', physicalTimeLabel: 'Physical time',
  physicalTimeProgressLabel: '0/1', physicalTimeUnavailableLabel: 'Unavailable', onTimestepChange,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 6));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    setTransform() {}, clearRect() {}, beginPath() {}, stroke() {}, lineTo() {}, moveTo,
  } as unknown as ReturnType<HTMLCanvasElement['getContext']>);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('desktop single-result timelines', () => {
  it.each([0, 1])('uses adjacent outputs and stops at endpoints on slider %s', sliderIndex => {
    const props = { ...labels, timesteps: [0, 200, 800], currentTimestep: 0,
      physicalTimeEntries: [{ timestep: 0, physicalTime: 0 }, { timestep: 200, physicalTime: 0.4 }, { timestep: 800, physicalTime: 2 }],
      physicalTimeStatus: 'ready' as const };
    const view = render(<VtkTimestepTimeline {...props} />);
    fireEvent.keyDown(screen.getAllByRole('slider')[sliderIndex], { key: 'ArrowLeft' });
    expect(onTimestepChange).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getAllByRole('slider')[sliderIndex], { key: 'ArrowRight' });
    expect(onTimestepChange).toHaveBeenCalledTimes(1);
    expect(onTimestepChange).toHaveBeenLastCalledWith(200);
    view.rerender(<VtkTimestepTimeline {...props} currentTimestep={800} />);
    fireEvent.keyDown(screen.getAllByRole('slider')[sliderIndex], { key: 'ArrowRight' });
    expect(onTimestepChange).toHaveBeenCalledTimes(1);
  });

  it('moves to an adjacent output with horizontal arrows on the physical-time slider', () => {
    const props = { ...labels, timesteps: [0, 200, 800], currentTimestep: 200,
      physicalTimeEntries: [{ timestep: 0, physicalTime: 0 }, { timestep: 200, physicalTime: 0.4 }, { timestep: 800, physicalTime: 2 }],
      physicalTimeStatus: 'ready' as const };
    const view = render(<VtkTimestepTimeline {...props} />);
    fireEvent.keyDown(screen.getAllByRole('slider')[1], { key: 'ArrowRight' });
    expect(onTimestepChange).toHaveBeenLastCalledWith(800);
    view.rerender(<VtkTimestepTimeline {...props} currentTimestep={800} />);
    fireEvent.keyDown(screen.getAllByRole('slider')[1], { key: 'ArrowLeft' });
    expect(onTimestepChange).toHaveBeenLastCalledWith(200);
  });

  it('retains the existing physical range and current value while revalidating', () => {
    render(<VtkTimestepTimeline {...labels} timesteps={[0, 160]} currentTimestep={160}
      physicalTimeEntries={[{ timestep: 0, physicalTime: 0 }, { timestep: 160, physicalTime: 2 }]}
      physicalTimeStatus="loading" />);
    const slider = screen.getAllByRole('slider')[1];
    expect(slider.getAttribute('aria-valuemax')).toBe('2');
    expect(slider.getAttribute('aria-valuenow')).toBe('2');
    expect(slider.hasAttribute('data-disabled')).toBe(false);
    expect(slider.getAttribute('aria-valuetext')).toContain('0/1');
  });
  it.each([[0, 0], [240, 3.5], [100000, 0.000002]])('pins both controls and their only marks right for timestep %s', (timestep, physicalTime) => {
    render(<VtkTimestepTimeline {...labels} timesteps={[timestep]} currentTimestep={timestep}
      physicalTimeEntries={[{ timestep, physicalTime }]} physicalTimeStatus="ready" />);
    const sliders = screen.getAllByRole('slider');
    expect(sliders).toHaveLength(2);
    for (const slider of sliders) {
      expect(slider.getAttribute('aria-valuemin')).toBe('0');
      expect(slider.getAttribute('aria-valuemax')).toBe('1');
      expect(slider.getAttribute('aria-valuenow')).toBe('1');
      expect(slider.hasAttribute('data-disabled')).toBe(true);
      fireEvent.keyDown(slider, { key: 'ArrowLeft' });
      fireEvent.keyDown(slider, { key: 'Home' });
      expect(slider.getAttribute('aria-valuenow')).toBe('1');
    }
    expect(sliders[0].getAttribute('aria-valuetext')).toBe(String(timestep));
    expect(sliders[1].getAttribute('aria-valuetext')).not.toBe('1');
    // The 16px thumb's final center is x=192 on a 200px track, not the left or midpoint.
    expect(moveTo.mock.calls).toEqual([[192, 0], [192, 0]]);
    expect(onTimestepChange).not.toHaveBeenCalled();
  });

  it('keeps a single result pinned while its physical-time metadata is loading', () => {
    render(<VtkTimestepTimeline {...labels} timesteps={[42]} currentTimestep={null}
      physicalTimeEntries={[]} physicalTimeStatus="loading" />);
    expect(screen.getAllByRole('slider').map(slider => slider.getAttribute('aria-valuenow'))).toEqual(['1', '1']);
    expect(moveTo.mock.calls).toEqual([[192, 0], [192, 0]]);
    expect(screen.getAllByRole('slider')[1].getAttribute('aria-valuetext')).toBe('0/1');
  });

  it('restores actual ranges, multiple ticks and navigation when a second result arrives', () => {
    const view = render(<VtkTimestepTimeline {...labels} timesteps={[0]} currentTimestep={0}
      physicalTimeEntries={[{ timestep: 0, physicalTime: 0 }]} physicalTimeStatus="ready" />);
    moveTo.mockClear();
    view.rerender(<VtkTimestepTimeline {...labels} timesteps={[0, 200]} currentTimestep={0}
      physicalTimeEntries={[{ timestep: 0, physicalTime: 0 }, { timestep: 200, physicalTime: 0.5 }]} physicalTimeStatus="ready" />);
    const sliders = screen.getAllByRole('slider');
    expect(sliders.map(slider => slider.getAttribute('aria-valuenow'))).toEqual(['0', '0']);
    expect(sliders[0].getAttribute('aria-valuemax')).toBe('200');
    expect(sliders[1].getAttribute('aria-valuemax')).toBe('0.5');
    expect(sliders.every(slider => !slider.hasAttribute('data-disabled'))).toBe(true);
    expect(moveTo.mock.calls).toEqual([[8, 0], [192, 0], [8, 0], [192, 0]]);
    fireEvent.keyDown(sliders[0], { key: 'End' });
    expect(onTimestepChange).toHaveBeenLastCalledWith(200);
    fireEvent.keyDown(sliders[1], { key: 'End' });
    expect(onTimestepChange).toHaveBeenLastCalledWith(200);
  });
});
