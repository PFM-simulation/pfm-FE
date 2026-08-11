import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_VTK_COLOR_LEGEND_LAYOUT } from './vtkColorMaps';
import { VtkScalarBarInteractionOverlay } from './VtkScalarBarInteractionOverlay';

const resizeLabels = {
  left: 'Resize left edge',
  right: 'Resize right edge',
  top: 'Resize top edge',
  bottom: 'Resize bottom edge',
};

function renderOverlay(
  onLayoutChange = vi.fn(),
  layout = DEFAULT_VTK_COLOR_LEGEND_LAYOUT,
) {
  const result = render(
    <VtkScalarBarInteractionOverlay
      descriptionId="legend-instructions"
      fieldName="phase"
      layout={layout}
      moveLabel="Move color legend"
      resizeLabels={resizeLabels}
      instructions="Drag the body, edges, or corners."
      onLayoutChange={onLayoutChange}
    />,
  );

  const bounds = result.container.firstElementChild as HTMLDivElement;
  vi.spyOn(bounds, 'getBoundingClientRect').mockReturnValue({
    bottom: 500,
    height: 500,
    left: 0,
    right: 1000,
    top: 0,
    width: 1000,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });

  return { ...result, onLayoutChange };
}

function expectLastLayoutToBeCloseTo(
  onLayoutChange: ReturnType<typeof vi.fn>,
  expected: Partial<typeof DEFAULT_VTK_COLOR_LEGEND_LAYOUT>,
) {
  const lastLayout = onLayoutChange.mock.lastCall?.[0];
  expect(lastLayout).toBeDefined();
  Object.entries(expected).forEach(([property, value]) => {
    expect(lastLayout[property]).toBeCloseTo(value);
  });
}

describe('VtkScalarBarInteractionOverlay', () => {
  it('uses the legend body and borders without icon buttons', () => {
    const { container } = renderOverlay();
    const frame = screen.getByRole('group', { name: 'phase: Move color legend' });

    expect(frame).toHaveAttribute('data-vtk-scalar-bar-field', 'phase');
    expect(frame).toHaveAttribute('data-vtk-scalar-bar-action', 'move');
    expect(frame).toHaveAttribute('tabindex', '0');
    expect(screen.getAllByRole('separator')).toHaveLength(4);
    expect(screen.getByRole('separator', { name: 'Resize left edge' })).toHaveAttribute(
      'aria-orientation',
      'vertical',
    );
    expect(screen.getByRole('separator', { name: 'Resize top edge' })).toHaveAttribute(
      'aria-orientation',
      'horizontal',
    );
    expect(container.querySelectorAll('[data-vtk-scalar-bar-action^="resize-"]')).toHaveLength(8);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(container.querySelector('svg')).toBeNull();
  });

  it('moves the body and resizes each axis from focused borders with keyboard arrows', () => {
    const { onLayoutChange } = renderOverlay();
    const frame = screen.getByRole('group', { name: 'phase: Move color legend' });
    const rightEdge = screen.getByRole('separator', { name: 'Resize right edge' });
    const topEdge = screen.getByRole('separator', { name: 'Resize top edge' });

    fireEvent.keyDown(frame, { key: 'ArrowLeft' });
    expectLastLayoutToBeCloseTo(onLayoutChange, { left: 0.85 });

    fireEvent.keyDown(rightEdge, { key: 'ArrowRight' });
    expectLastLayoutToBeCloseTo(onLayoutChange, { width: 0.11 });

    fireEvent.keyDown(topEdge, { key: 'ArrowUp', shiftKey: true });
    expectLastLayoutToBeCloseTo(onLayoutChange, {
      top: 0.06999999999999999,
      height: 0.77,
    });
  });

  it('moves the legend by dragging its body', () => {
    const { onLayoutChange } = renderOverlay();
    const frame = screen.getByRole('group', { name: 'phase: Move color legend' });

    fireEvent.pointerDown(frame, { button: 0, clientX: 900, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(frame, { clientX: 800, clientY: 150, pointerId: 1 });

    expectLastLayoutToBeCloseTo(onLayoutChange, {
      left: 0.76,
      top: 0.22,
    });
  });

  it('resizes width from a side border and height from a top border', () => {
    const { onLayoutChange } = renderOverlay(
      vi.fn(),
      { ...DEFAULT_VTK_COLOR_LEGEND_LAYOUT, left: 0.4 },
    );
    const frame = screen.getByRole('group', { name: 'phase: Move color legend' });
    const rightEdge = screen.getByRole('separator', { name: 'Resize right edge' });
    const topEdge = screen.getByRole('separator', { name: 'Resize top edge' });

    fireEvent.pointerDown(rightEdge, { button: 0, clientX: 950, clientY: 200, pointerId: 2 });
    fireEvent.pointerMove(frame, { clientX: 1050, clientY: 200, pointerId: 2 });
    expectLastLayoutToBeCloseTo(onLayoutChange, { left: 0.4, width: 0.2 });

    fireEvent.pointerDown(topEdge, { button: 0, clientX: 900, clientY: 100, pointerId: 3 });
    fireEvent.pointerMove(frame, { clientX: 900, clientY: 50, pointerId: 3 });
    expectLastLayoutToBeCloseTo(onLayoutChange, {
      top: 0.01999999999999999,
      height: 0.82,
    });
  });

  it.each([
    ['top-left', 400, 60, 350, 35, { left: 0.35, top: 0.07 }],
    ['top-right', 500, 60, 550, 35, { left: 0.4, top: 0.07 }],
    ['bottom-left', 400, 420, 350, 445, { left: 0.35, top: 0.12 }],
    ['bottom-right', 500, 420, 550, 445, { left: 0.4, top: 0.12 }],
  ])('resizes width and height together from the %s corner', (
    cornerName,
    startClientX,
    startClientY,
    endClientX,
    endClientY,
    expectedPosition,
  ) => {
    const { container, onLayoutChange } = renderOverlay(
      vi.fn(),
      { ...DEFAULT_VTK_COLOR_LEGEND_LAYOUT, left: 0.4 },
    );
    const frame = screen.getByRole('group', { name: 'phase: Move color legend' });
    const corner = container.querySelector(
      `[data-vtk-scalar-bar-action="resize-${cornerName}"]`,
    ) as HTMLDivElement;

    fireEvent.pointerDown(corner, {
      button: 0,
      clientX: startClientX,
      clientY: startClientY,
      pointerId: 4,
    });
    fireEvent.pointerMove(frame, {
      clientX: endClientX,
      clientY: endClientY,
      pointerId: 4,
    });

    expectLastLayoutToBeCloseTo(onLayoutChange, {
      ...expectedPosition,
      width: 0.15,
      height: 0.77,
    });
  });
});
