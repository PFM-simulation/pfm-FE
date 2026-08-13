import { describe, expect, it } from 'vitest';

import {
  getVtkProfileResolutionMetrics,
  validateVtkProfileResolution,
} from './vtkProfileResolution';

describe('vtkProfileResolution', () => {
  it('validates whole uniform resolutions from 1 through 500', () => {
    expect(validateVtkProfileResolution('')).toEqual({ value: null, error: 'required' });
    expect(validateVtkProfileResolution('2.5')).toEqual({ value: null, error: 'integer' });
    expect(validateVtkProfileResolution('0')).toEqual({ value: null, error: 'range' });
    expect(validateVtkProfileResolution('501')).toEqual({ value: null, error: 'range' });
    expect(validateVtkProfileResolution('250')).toEqual({ value: 250, error: null });
  });

  it('reports ParaView-style Resolution segments and Resolution plus one points', () => {
    const metrics = getVtkProfileResolutionMetrics({
      resolution: 4,
      samplingPattern: 'sample-uniformly',
      start: [0, 0, 0],
      end: [4, 0, 0],
      samples: [
        { supportPointIds: [0, 1], samplingMethod: 'cell-interpolated', cellSegmentIndex: 0 },
        { supportPointIds: [1, 2], samplingMethod: 'cell-interpolated', cellSegmentIndex: 1 },
      ],
    });

    expect(metrics.sampleCount).toBe(5);
    expect(metrics.intervalCount).toBe(4);
    expect(metrics.segmentLength).toBe(4);
    expect(metrics.targetSpacing).toBe(1);
    expect(metrics.uniqueSupportPointCount).toBe(3);
    expect(metrics.samplingMethod).toBe('cell-interpolated');
  });

  it('uses actual grid-derived samples and cell segments for adaptive patterns', () => {
    const metrics = getVtkProfileResolutionMetrics({
      resolution: 100,
      samplingPattern: 'sample-at-cell-boundaries',
      start: [0, 0, 0],
      end: [2, 0, 0],
      samples: [
        { supportPointIds: [0], samplingMethod: 'containing-cell', cellSegmentIndex: 0 },
        { supportPointIds: [0], samplingMethod: 'containing-cell', cellSegmentIndex: 0 },
        { supportPointIds: [1], samplingMethod: 'containing-cell', cellSegmentIndex: 1 },
        { supportPointIds: [1], samplingMethod: 'containing-cell', cellSegmentIndex: 1 },
      ],
    });

    expect(metrics.sampleCount).toBe(4);
    expect(metrics.intervalCount).toBe(2);
    expect(metrics.targetSpacing).toBeNull();
    expect(metrics.samplingMethod).toBe('containing-cell');
  });

  it('marks a mixed probe result as nearest fallback', () => {
    const metrics = getVtkProfileResolutionMetrics({
      resolution: 2,
      samplingPattern: 'sample-uniformly',
      start: [0, 0, 0],
      end: [1, 0, 0],
      samples: [
        { supportPointIds: [0, 1], samplingMethod: 'cell-interpolated', cellSegmentIndex: 0 },
        { supportPointIds: [1], samplingMethod: 'nearest-point', cellSegmentIndex: 0 },
      ],
    });

    expect(metrics.samplingMethod).toBe('nearest-point');
  });
});
