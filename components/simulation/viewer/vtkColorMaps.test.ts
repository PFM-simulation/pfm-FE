import { describe, expect, it } from 'vitest';

import {
  ELECTRIC_POTENTIAL_VTK_COLOR_MAP_ID,
  buildColorMapGradient,
  buildCustomColorMap,
  formatScalarValue,
  getColorLegendRows,
  getColorMapTemplate,
  resolveElectricPotentialColorMapTransition,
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

  it('maps template color stops to scalar values', () => {
    const colorMap = getColorMapTemplate('gray');
    const rows = getColorLegendRows(colorMap, [0, 0.24]);

    expect(rows.map(row => row.valueLabel)).toEqual(['0', '0.12', '0.24']);
  });

  it('keeps custom stop meanings in legend rows', () => {
    const result = buildCustomColorMap([
      { position: 0, color: '#000000', label: 'safe baseline' },
      { position: 1, color: '#ffffff', label: 'critical peak' },
    ]);

    const rows = getColorLegendRows(result.colorMap!, [10, 20]);

    expect(rows.map(row => row.meaning)).toEqual(['safe baseline', 'critical peak']);
    expect(rows.map(row => row.valueLabel)).toEqual(['10', '20']);
  });

  it('builds a CSS gradient from color stops', () => {
    const colorMap = getColorMapTemplate('cool-warm');

    expect(buildColorMapGradient(colorMap)).toContain('#2c7bb6 0%');
    expect(buildColorMapGradient(colorMap)).toContain('#d7191c 100%');
  });

  it('formats small and large scalar values compactly', () => {
    expect(formatScalarValue(0.1234)).toBe('0.1234');
    expect(formatScalarValue(1250)).toBe('1.25e+3');
  });
});
