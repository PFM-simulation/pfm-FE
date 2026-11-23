import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LineProfileShortcut } from '@/components/simulation/viewer/analysis/AnalysisWorkspace';
import { useAnalysisWorkspace } from '@/components/simulation/viewer/analysis/useAnalysisWorkspace';
import { profileDirectionArrow } from '@/components/simulation/viewer/profileDirectionArrow';
import { createScalarBarAutoLayout } from '@/components/simulation/viewer/vtkScalarBarLayout';
import { paintResultScaleBar } from '@/lib/resultScaleBar';

afterEach(cleanup);

it('toggles the same profile off and on without losing its configuration', () => {
  function Surface() {
    const controller = useAnalysisWorkspace(null, 'feedback', 0);
    const profile = controller.instances.find(instance => instance.type === 'profile')!;
    return <><LineProfileShortcut controller={controller} /><output>{JSON.stringify({ count: controller.instances.filter(instance => instance.type === 'profile').length, config: profile.config })}</output></>;
  }
  const view = render(<Surface />);
  const button = view.getByRole('button');
  const original = view.container.querySelector('output')!.textContent;
  fireEvent.click(button); expect(button.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(button); expect(button.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(button); expect(button.getAttribute('aria-pressed')).toBe('true');
  expect(view.container.querySelector('output')!.textContent).toBe(original);
});

it.each([[0, 0, 10], [10, 0, 0], [0, -10, 0], [3, 4, 5]])('points the profile arrow toward the selected end in 3D: %j', (...end) => {
  const arrow = profileDirectionArrow([0, 0, 0], end as [number, number, number]);
  expect(arrow.points.slice(0, 3)).toEqual(end);
  expect(arrow.points.every(Number.isFinite)).toBe(true);
  expect(arrow.polygons).toHaveLength(16);
  const length = Math.hypot(...end);
  for (let i = 3; i < arrow.points.length; i += 3) {
    const projection = end.reduce((sum, value, axis) => sum + arrow.points[i + axis] * value / length, 0);
    expect(projection).toBeCloseTo(length * 0.84);
  }
  expect(profileDirectionArrow([1, 2, 3], [1, 2, 3]).points).toEqual([]);
});

it('moves right-side scalar labels outside the strip and restores left labels after moving back', () => {
  let left = 0.5;
  const actor = { getAxisTextStyle: () => ({}), getTickTextStyle: () => ({}), getAxisTitlePixelOffset: () => 6,
    getTickLabelPixelOffset: () => 6, getBoxPosition: () => [left, -0.7], getBoxSize: () => [0.3, 1.2] };
  const helper = Object.freeze({ getLastSize: () => [800, 600], getAxisTextStyle: () => ({}), getTickTextStyle: () => ({}), getBoxSizeByReference: () => [0, 0],
    setTopTitle: vi.fn(), setAxisTitlePixelOffset: vi.fn(), setTickLabelPixelOffset: vi.fn(), setBoxPosition: vi.fn(),
    updateTextureAtlas: () => ({ titleHeight: 16, tickWidth: 40 }), recomputeBarSegments: vi.fn() });
  const layout = createScalarBarAutoLayout(actor);
  layout(helper);
  expect(helper.setBoxPosition.mock.calls[0][0][0]).toBeCloseTo(0.5 - 92 / 800);
  expect(helper.setTickLabelPixelOffset).toHaveBeenLastCalledWith(-120);
  left = -0.9; layout(helper);
  expect(helper.setTickLabelPixelOffset).toHaveBeenLastCalledWith(6);
  expect(helper.setBoxPosition.mock.lastCall![0][0]).toBe(-0.9);
});

it('exports the physical scale at the moved position without changing its length', () => {
  const context = { canvas: { height: 800 }, save: vi.fn(), restore: vi.fn(), measureText: () => ({ width: 30 }), fillRect: vi.fn(), fillText: vi.fn(),
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() };
  paintResultScaleBar(context as unknown as CanvasRenderingContext2D, { pixels: 100, label: '50 µm', coordinateLength: 50 }, 2, { left: 120, top: 80, width: 126, height: 48 });
  expect(context.fillRect).toHaveBeenCalledWith(240, 160, 252, 96);
  expect(context.moveTo).toHaveBeenCalledWith(264, 228);
  expect(context.lineTo).toHaveBeenCalledWith(464, 228);
});
