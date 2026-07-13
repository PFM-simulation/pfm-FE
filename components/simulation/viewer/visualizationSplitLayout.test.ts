import { describe, expect, it } from 'vitest';

import {
  clampSplitPercent,
  clampVisualizationPaneIndex,
  getVisualizationPaneCount,
  getVisualizationPaneLabels,
} from './visualizationSplitLayout';

describe('visualization split layout helpers', () => {
  it('returns pane counts for each split mode', () => {
    expect(getVisualizationPaneCount('single')).toBe(1);
    expect(getVisualizationPaneCount('split-2')).toBe(2);
    expect(getVisualizationPaneCount('split-4')).toBe(4);
  });

  it('returns user-facing pane labels in visual order', () => {
    expect(getVisualizationPaneLabels('split-2')).toEqual(['Left', 'Right']);
    expect(getVisualizationPaneLabels('split-4')).toEqual(['Top left', 'Top right', 'Bottom left', 'Bottom right']);
  });

  it('translates pane labels when a translation function is provided', () => {
    const translate = (key: string) => `translated:${key}`;

    expect(getVisualizationPaneLabels('single', translate)).toEqual([
      'translated:simulation2.visualization.pane.all',
    ]);
  });

  it('clamps selected pane indexes to the active split mode', () => {
    expect(clampVisualizationPaneIndex('single', 3)).toBe(0);
    expect(clampVisualizationPaneIndex('split-2', -1)).toBe(0);
    expect(clampVisualizationPaneIndex('split-2', 4)).toBe(1);
    expect(clampVisualizationPaneIndex('split-4', 2.8)).toBe(2);
  });

  it('keeps draggable split percentages inside usable bounds', () => {
    expect(clampSplitPercent(5)).toBe(20);
    expect(clampSplitPercent(50.4)).toBe(50);
    expect(clampSplitPercent(94)).toBe(80);
    expect(clampSplitPercent(Number.NaN)).toBe(50);
  });
});
