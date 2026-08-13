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
    coordinateAxes: [
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 1 }],
      [{ gridIndex: 0, coordinate: 0 }],
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 1 }],
    ],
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

function createThreeDimensionalModel(): VtkRectilinearPointCloud {
  const points: number[] = [];
  const gridIndices: number[] = [];
  const values: number[] = [];

  for (let k = 0; k <= 1; k += 1) {
    for (let j = 0; j <= 1; j += 1) {
      for (let i = 0; i <= 1; i += 1) {
        points.push(i * 2, j * 4, k * 8);
        gridIndices.push(i, j, k);
        values.push(i * 2 + j * 4 + k * 8);
      }
    }
  }

  const scalars = Float32Array.from(values);
  return {
    points: Float32Array.from(points),
    scalars,
    scalarName: 'SI',
    scalarRange: [0, 14],
    scalarArrays: [{ name: 'SI', values: scalars, range: [0, 14] }],
    gridIndices: Int32Array.from(gridIndices),
    coordinateAxes: [
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 2 }],
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 4 }],
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 8 }],
    ],
    surfaceCells: new Uint32Array(),
    bounds: [0, 2, 0, 4, 0, 8],
    pointCount: 8,
    surfaceCellCount: 0,
    sourcePointCount: 8,
    sampled: false,
    dataMode: 'point',
    physicalTime: null,
  };
}

function createOneDimensionalPointModel(): VtkRectilinearPointCloud {
  const scalars = Float32Array.from([0, 10, 20]);
  return {
    points: Float32Array.from([0, 0, 0, 1, 0, 0, 2, 0, 0]),
    scalars,
    scalarName: 'SI',
    scalarRange: [0, 20],
    scalarArrays: [{ name: 'SI', values: scalars, range: [0, 20] }],
    gridIndices: Int32Array.from([0, 0, 0, 1, 0, 0, 2, 0, 0]),
    coordinateAxes: [
      [
        { gridIndex: 0, coordinate: 0 },
        { gridIndex: 1, coordinate: 1 },
        { gridIndex: 2, coordinate: 2 },
      ],
      [{ gridIndex: 0, coordinate: 0 }],
      [{ gridIndex: 0, coordinate: 0 }],
    ],
    surfaceCells: new Uint32Array(),
    bounds: [0, 2, 0, 0, 0, 0],
    pointCount: 3,
    surfaceCellCount: 0,
    sourcePointCount: 3,
    sampled: false,
    dataMode: 'point',
    physicalTime: null,
  };
}

function createOneDimensionalCellModel(): VtkRectilinearPointCloud {
  const scalars = Float32Array.from([10, 20]);
  return {
    points: Float32Array.from([0.5, 0, 0, 1.5, 0, 0]),
    scalars,
    scalarName: 'SI',
    scalarRange: [10, 20],
    scalarArrays: [{ name: 'SI', values: scalars, range: [10, 20] }],
    gridIndices: Int32Array.from([0, 0, 0, 1, 0, 0]),
    coordinateAxes: [
      [
        { gridIndex: 0, coordinate: 0 },
        { gridIndex: 1, coordinate: 1 },
        { gridIndex: 2, coordinate: 2 },
      ],
      [{ gridIndex: 0, coordinate: 0 }],
      [{ gridIndex: 0, coordinate: 0 }],
    ],
    surfaceCells: new Uint32Array(),
    bounds: [0.5, 1.5, 0, 0, 0, 0],
    pointCount: 2,
    surfaceCellCount: 0,
    sourcePointCount: 2,
    sampled: false,
    dataMode: 'cell',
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

  it('uniformly samples point data with containing-cell interpolation', () => {
    const samples = sampleLineProfile(createModel(), 'SI', 0, 3, 2);

    expect(samples).toHaveLength(3);
    expect(samples[0].pointId).toBe(0);
    expect(samples[2].pointId).toBe(3);
    expect(samples[1].samplingMethod).toBe('cell-interpolated');
    expect(samples[1].supportPointIds).toEqual([0, 2, 1, 3]);
    expect(samples[1].value).toBeCloseTo(0.25);
    expect(samples[1].distance).toBeCloseTo(Math.SQRT2 / 2);
    expect(samples[1].coordinate).toEqual([0.5, 0, 0.5]);
  });

  it('uses coordinate-aware trilinear interpolation on a non-uniform 3D cell', () => {
    const samples = sampleLineProfile(createThreeDimensionalModel(), 'SI', 0, 7, 2);

    expect(samples[1].supportPointIds).toHaveLength(8);
    expect(samples[1].value).toBeCloseTo(7);
    expect(samples[1].coordinate).toEqual([1, 2, 4]);
  });

  it('duplicates crossed cell boundaries and preserves the support cell on each side', () => {
    const samples = sampleLineProfile(
      createOneDimensionalPointModel(),
      'SI',
      0,
      2,
      100,
      'sample-at-cell-boundaries',
    );

    expect(samples).toHaveLength(4);
    expect(samples.map(sample => sample.distance)).toEqual([0, 1, 1, 2]);
    expect(samples.map(sample => sample.value)).toEqual([0, 10, 10, 20]);
    expect(samples[1].supportPointIds).toEqual([0, 1]);
    expect(samples[2].supportPointIds).toEqual([1, 2]);
    expect(samples.map(sample => sample.cellSegmentIndex)).toEqual([0, 0, 1, 1]);
  });

  it('samples one point per crossed cell segment plus both endpoints', () => {
    const samples = sampleLineProfile(
      createOneDimensionalPointModel(),
      'SI',
      0,
      2,
      100,
      'sample-at-segment-centers',
    );

    expect(samples).toHaveLength(4);
    expect(samples.map(sample => sample.distance)).toEqual([0, 0.5, 1.5, 2]);
    expect(samples.map(sample => sample.value)).toEqual([0, 5, 15, 20]);
  });

  it('uses the containing cell on both sides of a boundary for cell data', () => {
    const samples = sampleLineProfile(
      createOneDimensionalCellModel(),
      'SI',
      0,
      1,
      100,
      'sample-at-cell-boundaries',
    );

    expect(samples).toHaveLength(4);
    expect(samples.map(sample => sample.distance)).toEqual([0, 0.5, 0.5, 1]);
    expect(samples.map(sample => sample.value)).toEqual([10, 10, 20, 20]);
    expect(samples.every(sample => sample.samplingMethod === 'containing-cell')).toBe(true);
  });

  it('uses uniform positions with nearest-point fallback for a reduced render model', () => {
    const model = createModel();
    model.sampled = true;
    model.sourcePointCount = 8;

    const samples = sampleLineProfile(model, 'SI', 0, 3, 2);

    expect(samples[1].samplingMethod).toBe('nearest-point');
    expect(samples[1].supportPointIds).toEqual([0]);
    expect(samples[1].value).toBeCloseTo(0.1);
    expect(samples[1].distance).toBeCloseTo(Math.SQRT2 / 2);
    expect(samples[1].coordinate).toEqual([0.5, 0, 0.5]);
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
