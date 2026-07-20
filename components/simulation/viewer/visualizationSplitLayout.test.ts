import { describe, expect, it } from 'vitest';

import {
  clampSplitPercent,
  clampVisualizationColumnSplitPercent,
  clampVisualizationRowSplitPercent,
  clampVisualizationPaneIndex,
  getSupportedVisualizationSplitMode,
  getVisualizationSplitCapabilities,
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

  it('keeps both resized panes above their pixel minimums', () => {
    expect(clampVisualizationColumnSplitPercent(20, 714)).toBeCloseTo(33.61, 1);
    expect(clampVisualizationColumnSplitPercent(80, 714)).toBeCloseTo(64.99, 1);
    expect(clampVisualizationRowSplitPercent(20, 630)).toBeCloseTo(25.4, 1);
    expect(clampVisualizationRowSplitPercent(80, 630)).toBeCloseTo(73.02, 1);
    expect(clampVisualizationColumnSplitPercent(20, 346)).toBe(50);
  });

  it('only exposes split modes whose panes retain a usable viewport', () => {
    expect(getVisualizationSplitCapabilities(346, 408)).toEqual({
      single: true,
      'split-2': false,
      'split-4': false,
    });
    expect(getVisualizationSplitCapabilities(744, 160)).toEqual({
      single: true,
      'split-2': true,
      'split-4': false,
    });
    expect(getVisualizationSplitCapabilities(714, 630)).toEqual({
      single: true,
      'split-2': true,
      'split-4': true,
    });
  });

  it('falls back to the largest supported layout without leaving stale pane state', () => {
    expect(getSupportedVisualizationSplitMode('split-4', {
      single: true,
      'split-2': true,
      'split-4': false,
    })).toBe('split-2');
    expect(getSupportedVisualizationSplitMode('split-4', {
      single: true,
      'split-2': false,
      'split-4': false,
    })).toBe('single');
    expect(getSupportedVisualizationSplitMode('split-2', {
      single: true,
      'split-2': false,
      'split-4': false,
    })).toBe('single');
  });
});
