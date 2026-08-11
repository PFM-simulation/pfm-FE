import { describe, expect, it } from 'vitest';

import {
  ELECTRIC_POTENTIAL_VTK_COLOR_MAP_ID,
  buildCustomColorMap,
  formatScalarValue,
  getColorLegendTicks,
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

  it('does not create scalar-bar ticks for invalid or collapsed ranges', () => {
    expect(getColorLegendTicks(null)).toEqual([]);
    expect(getColorLegendTicks([1, 1])).toEqual([]);
  });

  it('formats small and large scalar values compactly', () => {
    expect(formatScalarValue(0.1234)).toBe('0.1234');
    expect(formatScalarValue(1250)).toBe('1.25e+3');
  });
});
