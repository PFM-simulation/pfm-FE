import { describe, expect, it } from 'vitest';

import {
  DEFAULT_VTK_COLOR_LEGEND_LAYOUT,
  ELECTRIC_POTENTIAL_VTK_COLOR_MAP_ID,
  buildCustomColorMap,
  clampColorLegendLayout,
  formatScalarValue,
  getColorLegendTicks,
  getColorMapTemplate,
  moveColorLegendLayout,
  resizeColorLegendLayout,
  resizeColorLegendLayoutFromEdges,
  resolveElectricPotentialColorMapTransition,
  toVtkScalarBarBox,
} from './vtkColorMaps';

describe('vtkColorMaps', () => {
  it('provides a diverging palette for the electric potential field', () => {
    expect(ELECTRIC_POTENTIAL_VTK_COLOR_MAP_ID).toBe('cool-warm');
    expect(getColorMapTemplate(ELECTRIC_POTENTIAL_VTK_COLOR_MAP_ID).id).toBe('cool-warm');
  });

  it('applies the electric potential palette and restores the previous user palette', () => {
    const entering = resolveElectricPotentialColorMapTransition(
      false,
      true,
      'viridis',
      'dark-linear',
    );
    expect(entering).toEqual({
      nextColorMapId: 'cool-warm',
      colorMapBeforeElectricPotential: 'viridis',
    });

    expect(resolveElectricPotentialColorMapTransition(
      true,
      false,
      'cool-warm',
      entering.colorMapBeforeElectricPotential,
    )).toEqual({
      nextColorMapId: 'viridis',
      colorMapBeforeElectricPotential: 'viridis',
    });
  });

  it('builds a custom palette and inserts missing endpoint stops', () => {
    const result = buildCustomColorMap([
      { position: 0.25, color: '#111111' },
      { position: 0.75, color: '#eeeeee' },
    ]);

    expect(result.error).toBeNull();
    expect(result.colorMap?.stops.map(stop => [stop.position, stop.color])).toEqual([
      [0, '#111111'],
      [0.25, '#111111'],
      [0.75, '#eeeeee'],
      [1, '#eeeeee'],
    ]);
  });

  it('rejects invalid custom palette positions', () => {
    const result = buildCustomColorMap([
      { position: 0, color: '#000000' },
      { position: 1.2, color: '#ffffff' },
    ]);

    expect(result.colorMap).toBeNull();
    expect(result.error).toContain('0과 100% 사이');
  });

  it('rejects duplicated custom palette positions', () => {
    const result = buildCustomColorMap([
      { position: 0, color: '#000000' },
      { position: 0, color: '#ffffff' },
    ]);

    expect(result.colorMap).toBeNull();
    expect(result.error).toContain('중복');
  });

  it('preserves custom stop meanings for the palette editor', () => {
    const result = buildCustomColorMap([
      { position: 0, color: '#000000', label: 'safe baseline' },
      { position: 1, color: '#ffffff', label: 'critical peak' },
    ]);

    expect(result.colorMap?.stops.map(stop => stop.label)).toEqual([
      'safe baseline',
      'critical peak',
    ]);
  });

  it('builds eleven scalar-bar ticks at normalized 0.1 intervals', () => {
    const ticks = getColorLegendTicks([10, 20]);

    expect(ticks).toHaveLength(11);
    expect(ticks.map(tick => tick.position)).toEqual([
      0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1,
    ]);
    expect(ticks.map(tick => tick.valueLabel)).toEqual([
      '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
    ]);
  });

  it('maps normalized scalar-bar ticks across negative ranges', () => {
    const ticks = getColorLegendTicks([-0.5, 0.5]);

    expect(ticks[0]).toMatchObject({ position: 0, valueLabel: '-0.5' });
    expect(ticks[5]).toMatchObject({ position: 0.5, valueLabel: '0' });
    expect(ticks[10]).toMatchObject({ position: 1, valueLabel: '0.5' });
  });

  it('rounds ten equal scalar-bar intervals to at most two decimal places', () => {
    expect(getColorLegendTicks([0, 0.5]).map(tick => tick.valueLabel)).toEqual([
      '0', '0.05', '0.1', '0.15', '0.2', '0.25', '0.3', '0.35', '0.4', '0.45', '0.5',
    ]);
    expect(getColorLegendTicks([0, 1]).map(tick => tick.valueLabel)).toEqual([
      '0', '0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9', '1',
    ]);
  });

  it('does not create scalar-bar ticks for invalid or collapsed ranges', () => {
    expect(getColorLegendTicks(null)).toEqual([]);
    expect(getColorLegendTicks([1, 1])).toEqual([]);
  });

  it('formats small and large scalar values compactly', () => {
    expect(formatScalarValue(0.1234)).toBe('0.12');
    expect(formatScalarValue(1.005)).toBe('1.01');
    expect(formatScalarValue(-1.005)).toBe('-1.01');
    expect(formatScalarValue(1250)).toBe('1250');
    expect(formatScalarValue(0.000125)).toBe('1.25e-4');
  });

  it('moves and resizes the scalar bar within the viewer bounds', () => {
    expect(DEFAULT_VTK_COLOR_LEGEND_LAYOUT).toMatchObject({
      left: 0.86,
      width: 0.1,
    });
    expect(
      DEFAULT_VTK_COLOR_LEGEND_LAYOUT.left + DEFAULT_VTK_COLOR_LEGEND_LAYOUT.width,
    ).toBe(0.96);
    expect(moveColorLegendLayout(DEFAULT_VTK_COLOR_LEGEND_LAYOUT, -1, 1)).toMatchObject({
      left: 0.02,
      top: 0.26,
    });
    const minimumLayout = resizeColorLegendLayout(DEFAULT_VTK_COLOR_LEGEND_LAYOUT, -1, -1);
    expect(minimumLayout.width).toBeCloseTo(0.06);
    expect(minimumLayout.height).toBeCloseTo(0.36);
    expect(clampColorLegendLayout({ left: 2, top: -2, width: 0.2, height: 0.4 })).toEqual({
      left: 0.78,
      top: 0.02,
      width: 0.2,
      height: 0.4,
    });

    const wideLayout = resizeColorLegendLayout(
      { ...DEFAULT_VTK_COLOR_LEGEND_LAYOUT, left: 0.2 },
      1,
      -1,
    );
    expect(wideLayout).toMatchObject({ width: 0.35, height: 0.36 });
    expect(wideLayout.width).toBeLessThan(wideLayout.height);
  });

  it('anchors the opposite side while resizing each scalar-bar border', () => {
    const layout = { ...DEFAULT_VTK_COLOR_LEGEND_LAYOUT, left: 0.4 };

    const fromLeft = resizeColorLegendLayoutFromEdges(layout, { left: true }, -0.05, 0);
    expect(fromLeft.left).toBeCloseTo(0.35);
    expect(fromLeft.left + fromLeft.width).toBeCloseTo(0.5);

    const fromRight = resizeColorLegendLayoutFromEdges(layout, { right: true }, 0.05, 0);
    expect(fromRight.left).toBeCloseTo(0.4);
    expect(fromRight.width).toBeCloseTo(0.15);

    const fromTop = resizeColorLegendLayoutFromEdges(layout, { top: true }, 0, -0.05);
    expect(fromTop.top).toBeCloseTo(0.07);
    expect(fromTop.top + fromTop.height).toBeCloseTo(0.84);

    const fromBottom = resizeColorLegendLayoutFromEdges(layout, { bottom: true }, 0, 0.05);
    expect(fromBottom.top).toBeCloseTo(0.12);
    expect(fromBottom.height).toBeCloseTo(0.77);
  });

  it('resizes both axes from a corner while preserving vertical orientation', () => {
    const layout = { ...DEFAULT_VTK_COLOR_LEGEND_LAYOUT, left: 0.4 };
    const resized = resizeColorLegendLayoutFromEdges(
      layout,
      { left: true, bottom: true },
      -0.05,
      0.05,
    );

    expect(resized.left).toBeCloseTo(0.35);
    expect(resized.top).toBeCloseTo(0.12);
    expect(resized.width).toBeCloseTo(0.15);
    expect(resized.height).toBeCloseTo(0.77);
    expect(resized.width).toBeLessThan(resized.height);
  });

  it('converts top-left viewer layout to the VTK scalar-bar coordinate box', () => {
    expect(toVtkScalarBarBox(DEFAULT_VTK_COLOR_LEGEND_LAYOUT)).toEqual({
      position: [0.72, -0.6799999999999999],
      size: [0.2, 1.44],
    });
  });
});
