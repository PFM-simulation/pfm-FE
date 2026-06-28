import { describe, expect, it } from 'vitest';

import {
  buildPointProbeResult,
  computeHistogram,
  computeMassCheck,
  computePhaseFractions,
  computeRoiStatistics,
  findNearestPointId,
  intersectLineWithXzPlane,
  mergeScalarRanges,
  sampleLineProfile,
  summarizeValues,
} from './vtkAnalysis';
import type { VtkRectilinearPointCloud } from './vtkRectilinearPointCloud';

function createModel(values = [0.1, 0.2, 0.3, 0.4]): VtkRectilinearPointCloud {
  const siValues = Float32Array.from(values);
  const ph2Values = Float32Array.from([0, 0.25, 0.75, 1]);

  return {
    points: Float32Array.from([
      0, 0, 0,
      1, 0, 0,
      0, 0, 1,
      1, 0, 1,
    ]),
    scalars: siValues,
    scalarName: 'SI',
    scalarRange: [Math.min(...values), Math.max(...values)],
    scalarArrays: [
      { name: 'SI', values: siValues, range: [Math.min(...values), Math.max(...values)] },
      { name: 'PH2', values: ph2Values, range: [0, 1] },
    ],
    gridIndices: Int32Array.from([
      0, 0, 0,
      1, 0, 0,
      0, 0, 1,
      1, 0, 1,
    ]),
    surfaceCells: Uint32Array.from([4, 0, 1, 3, 2]),
    bounds: [0, 1, 0, 0, 0, 1],
    pointCount: 4,
    surfaceCellCount: 1,
    sourcePointCount: 4,
    sampled: false,
    dataMode: 'point',
    physicalTime: null,
  };
}

describe('vtkAnalysis', () => {
  it('summarizes finite values and counts invalid entries', () => {
    const summary = summarizeValues([1, 2, Number.NaN, 3]);

    expect(summary.count).toBe(3);
    expect(summary.invalidCount).toBe(1);
    expect(summary.mean).toBe(2);
    expect(summary.sum).toBe(6);
  });

  it('finds nearest point and builds point probe values', () => {
    const model = createModel();
    const nearest = findNearestPointId(model, [0.9, 0, 0.1]);

    expect(nearest?.pointId).toBe(1);
    expect(buildPointProbeResult(model, 1, 7, 'SI')?.scalarValue).toBeCloseTo(0.2);
  });

  it('projects a display ray onto the x-z plane', () => {
    const world = intersectLineWithXzPlane([0, 10, 0], [10, -10, 10], 0);

    expect(world).toEqual([5, 0, 5]);
  });

  it('does not project a display ray parallel to the x-z plane', () => {
    const world = intersectLineWithXzPlane([0, 1, 0], [10, 1, 10], 0);

    expect(world).toBeNull();
  });

  it('computes histogram and ROI statistics', () => {
    const model = createModel();
    const histogram = computeHistogram(model, 'SI', [0, 0.4], 4);
    const roiStats = computeRoiStatistics(model, 'SI', {
      iMin: 0,
      iMax: 0,
      jMin: 0,
      jMax: 0,
      kMin: 0,
      kMax: 1,
    });

    expect(histogram?.bins.map(bin => bin.count)).toEqual([0, 1, 1, 2]);
    expect(roiStats?.count).toBe(2);
    expect(roiStats?.mean).toBeCloseTo(0.2);
  });

  it('samples line profile with nearest point lookup', () => {
    const samples = sampleLineProfile(createModel(), 'SI', 0, 3, 3);

    expect(samples).toHaveLength(3);
    expect(samples[0].pointId).toBe(0);
    expect(samples[2].pointId).toBe(3);
    expect(samples[1].pointId).toBe(0);
    expect(samples[1].distance).toBe(0);
    expect(samples[1].coordinate).toEqual([0, 0, 0]);
  });

  it('uses cached models for global range, phase fraction, and mass check', () => {
    const models = [
      { timestep: 0, model: createModel([0.1, 0.2, 0.3, 0.4]) },
      { timestep: 1, model: createModel([0.2, 0.3, 0.4, 0.5]) },
    ];

    expect(mergeScalarRanges(models, 'SI')).toEqual([0.1, 0.5]);
    expect(computePhaseFractions(models, 'PH2').rows.map(row => row.fraction)).toEqual([0.5, 0.5]);
    expect(computeMassCheck(models, 'SI', 1, 1)?.relativeErrorPercent).toBeCloseTo(40);
  });
});
