import type {
  VtkRectilinearAxisCoordinate,
  VtkRectilinearPointCloud,
  VtkScalarArrayView,
} from './vtkRectilinearPointCloud';
import {
  VTK_PROFILE_MAX_RESOLUTION,
  VTK_PROFILE_MIN_RESOLUTION,
  type VtkProfileSamplingMethod,
  type VtkProfileSamplingPattern,
} from './vtkProfileResolution';

export type ScalarRangeMode = 'auto-current' | 'cached-global' | 'manual';

export interface CachedVtkModel {
  timestep: number;
  model: VtkRectilinearPointCloud;
}

export interface VtkTimeAnalysisRange {
  startTimestep: number;
  endTimestep: number;
  stride: number;
}

export type VtkTimeAnalysisRangeError =
  | 'empty-catalog'
  | 'invalid-start'
  | 'invalid-end'
  | 'invalid-stride'
  | 'start-after-end';

export interface VtkTimeAnalysisTimestepSelection {
  timesteps: number[];
  error: VtkTimeAnalysisRangeError | null;
}

/**
 * Resolves an inclusive analysis range against the authoritative timestep catalog.
 * `stride` is the distance between samples in catalog order; stride 1 selects every
 * available timestep. The selected end is always included so the requested range
 * endpoint remains visible even when the stride does not land on it exactly.
 */
export function selectTimeAnalysisTimesteps(
  availableTimesteps: number[],
  range: VtkTimeAnalysisRange,
): VtkTimeAnalysisTimestepSelection {
  const catalog = Array.from(new Set(availableTimesteps))
    .filter(timestep => Number.isFinite(timestep))
    .sort((left, right) => left - right);

  if (catalog.length === 0) return { timesteps: [], error: 'empty-catalog' };
  if (!Number.isFinite(range.startTimestep) || !catalog.includes(range.startTimestep)) {
    return { timesteps: [], error: 'invalid-start' };
  }
  if (!Number.isFinite(range.endTimestep) || !catalog.includes(range.endTimestep)) {
    return { timesteps: [], error: 'invalid-end' };
  }
  if (!Number.isInteger(range.stride) || range.stride < 1) {
    return { timesteps: [], error: 'invalid-stride' };
  }
  if (range.startTimestep > range.endTimestep) {
    return { timesteps: [], error: 'start-after-end' };
  }

  const rangeTimesteps = catalog.filter(timestep => (
    timestep >= range.startTimestep && timestep <= range.endTimestep
  ));
  const timesteps = rangeTimesteps.filter((_, index) => index % range.stride === 0);
  const rangeEnd = rangeTimesteps[rangeTimesteps.length - 1];
  if (rangeEnd !== undefined && timesteps[timesteps.length - 1] !== rangeEnd) {
    timesteps.push(rangeEnd);
  }

  return { timesteps, error: null };
}

export interface VtkPointProbeResult {
  pointId: number;
  timestep: number | null;
  coordinate: [number, number, number];
  gridIndex: [number, number, number];
  scalarName: string | null;
  scalarValue: number | null;
  values: Array<{ name: string; value: number | null }>;
  distance: number;
}

export interface VtkSummaryStatistics {
  count: number;
  invalidCount: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  standardDeviation: number | null;
  sum: number;
}

export interface VtkHistogramBin {
  min: number;
  max: number;
  count: number;
}

export interface VtkHistogramResult {
  bins: VtkHistogramBin[];
  statistics: VtkSummaryStatistics;
  range: [number, number];
}

export interface VtkRoiRange {
  iMin: number;
  iMax: number;
  jMin: number;
  jMax: number;
  kMin: number;
  kMax: number;
}

export interface VtkLineProfileSample {
  sampleIndex: number;
  pointId: number;
  supportPointIds: number[];
  samplingPattern: VtkProfileSamplingPattern;
  samplingMethod: VtkProfileSamplingMethod;
  cellSegmentIndex: number | null;
  distance: number;
  value: number | null;
  coordinate: [number, number, number];
  gridIndex: [number, number, number];
}

interface VtkProfileAxisBracket {
  lower: VtkRectilinearAxisCoordinate;
  upper: VtkRectilinearAxisCoordinate;
  ratio: number;
}

interface VtkProfilePointTopology {
  valueAxes: [
    VtkRectilinearAxisCoordinate[],
    VtkRectilinearAxisCoordinate[],
    VtkRectilinearAxisCoordinate[],
  ];
  boundaryAxes: [
    VtkRectilinearAxisCoordinate[],
    VtkRectilinearAxisCoordinate[],
    VtkRectilinearAxisCoordinate[],
  ];
  pointByGridIndex: Map<string, number>;
}

interface VtkProfileInterpolation {
  value: number | null;
  pointId: number;
  supportPointIds: number[];
  gridIndex: [number, number, number];
}

interface VtkProfileCellSegment {
  startT: number;
  endT: number;
  index: number;
}

interface VtkProfileSamplingLocation {
  t: number;
  cellProbeT: number;
  cellSegmentIndex: number;
}

type VtkNearestPointAxis = 0 | 1 | 2;

interface VtkNearestPointAxisCoordinates {
  coordinates: Float32Array;
  direction: 1 | -1;
}

interface VtkNearestPointAxisIndex {
  axes: [
    VtkNearestPointAxisCoordinates,
    VtkNearestPointAxisCoordinates,
    VtkNearestPointAxisCoordinates,
  ];
  dimensions: [number, number, number];
  pointIds: Uint32Array;
}

interface VtkNearestPointSpatialIndex {
  pointIds: Uint32Array;
  splitAxes: VtkNearestPointAxis[];
}

interface VtkNearestPointModelScan {
  gridMins: [number, number, number];
  gridMaxs: [number, number, number];
  splitAxes: VtkNearestPointAxis[];
}

type VtkNearestPointLookup =
  | { kind: 'axis'; index: VtkNearestPointAxisIndex }
  | { kind: 'spatial'; index: VtkNearestPointSpatialIndex }
  | { kind: 'linear' };

const vtkProfileTopologyCache = new WeakMap<VtkRectilinearPointCloud, VtkProfilePointTopology>();
const vtkNearestPointLookupCache = new Map<VtkRectilinearPointCloud, VtkNearestPointLookup>();
const VTK_NEAREST_POINT_CACHE_LIMIT = 3;
const VTK_NEAREST_POINT_LINEAR_THRESHOLD = 64;

export interface VtkPhaseFractionRow {
  timestep: number;
  fieldName: string;
  fraction: number;
  pointCount: number;
}

export interface VtkMassCheckRow {
  timestep: number;
  mean: number | null;
  difference: number | null;
  relativeErrorPercent: number | null;
}

export interface VtkMassCheckResult {
  fieldName: string;
  thresholdPercent: number;
  initialTimestep: number | null;
  initialMean: number | null;
  currentTimestep: number | null;
  currentMean: number | null;
  difference: number | null;
  relativeErrorPercent: number | null;
  status: 'ok' | 'warning' | 'unavailable';
  rows: VtkMassCheckRow[];
}

export interface VtkTimeAnalysisScalarSummary {
  fieldName: string;
  mean: number | null;
  pointCount: number;
  phaseCandidate: boolean;
}

export interface VtkTimeAnalysisSample {
  timestep: number;
  scalars: Readonly<Record<string, VtkTimeAnalysisScalarSummary>>;
}

function createSummaryStatistics(
  count: number,
  invalidCount: number,
  min: number,
  max: number,
  sum: number,
  mean: number,
  varianceSum: number,
): VtkSummaryStatistics {
  const resolvedMean = count > 0 ? mean : null;
  const variance = count > 0 ? Math.max(0, varianceSum / count) : null;

  return {
    count,
    invalidCount,
    min: count > 0 ? min : null,
    max: count > 0 ? max : null,
    mean: resolvedMean,
    standardDeviation: variance === null ? null : Math.sqrt(variance),
    sum,
  };
}

export interface VtkPointerProjection {
  world: [number, number, number];
  normalizedX: number;
  normalizedY: number;
}

export function getScalarArray(
  model: VtkRectilinearPointCloud | null,
  scalarName: string | null | undefined,
): VtkScalarArrayView | null {
  if (!model) return null;
  if (scalarName) {
    return model.scalarArrays.find(array => array.name === scalarName) ?? null;
  }
  if (model.scalarName) {
    return model.scalarArrays.find(array => array.name === model.scalarName) ?? null;
  }
  return model.scalarArrays[0] ?? null;
}

export function mergeScalarRanges(
  models: CachedVtkModel[],
  scalarName: string | null | undefined,
): [number, number] | null {
  return models.reduce<[number, number] | null>((range, entry) => {
    const scalarArray = getScalarArray(entry.model, scalarName);
    if (!scalarArray?.range) return range;
    if (!range) return scalarArray.range;
    return [
      Math.min(range[0], scalarArray.range[0]),
      Math.max(range[1], scalarArray.range[1]),
    ];
  }, null);
}

export function createRenderableScalarRange(range: [number, number] | null): [number, number] | null {
  if (!range) return null;
  const [min, max] = range;
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  if (min < max) return range;
  const epsilon = Math.max(Math.abs(min) * 0.001, 0.000001);
  return [min - epsilon, max + epsilon];
}

export function getPointCoordinate(
  model: VtkRectilinearPointCloud,
  pointId: number,
): [number, number, number] {
  const offset = pointId * 3;
  return [
    model.points[offset] ?? 0,
    model.points[offset + 1] ?? 0,
    model.points[offset + 2] ?? 0,
  ];
}

export function getPointGridIndex(
  model: VtkRectilinearPointCloud,
  pointId: number,
): [number, number, number] {
  const offset = pointId * 3;
  return [
    model.gridIndices[offset] ?? 0,
    model.gridIndices[offset + 1] ?? 0,
    model.gridIndices[offset + 2] ?? 0,
  ];
}

function profileGridKey(i: number, j: number, k: number): string {
  return `${i}:${j}:${k}`;
}

function getVtkProfilePointTopology(
  model: VtkRectilinearPointCloud,
): VtkProfilePointTopology {
  const cached = vtkProfileTopologyCache.get(model);
  if (cached) return cached;

  const coordinateByGridIndex = [
    new Map<number, number>(),
    new Map<number, number>(),
    new Map<number, number>(),
  ] as const;
  const pointByGridIndex = new Map<string, number>();

  for (let pointId = 0; pointId < model.pointCount; pointId += 1) {
    const offset = pointId * 3;
    const gridIndex: [number, number, number] = [
      model.gridIndices[offset] ?? 0,
      model.gridIndices[offset + 1] ?? 0,
      model.gridIndices[offset + 2] ?? 0,
    ];
    const coordinate: [number, number, number] = [
      model.points[offset] ?? 0,
      model.points[offset + 1] ?? 0,
      model.points[offset + 2] ?? 0,
    ];

    pointByGridIndex.set(profileGridKey(...gridIndex), pointId);
    for (let axis = 0; axis < 3; axis += 1) {
      if (!coordinateByGridIndex[axis].has(gridIndex[axis])) {
        coordinateByGridIndex[axis].set(gridIndex[axis], coordinate[axis]);
      }
    }
  }

  const valueAxes = coordinateByGridIndex.map(axis => (
    Array.from(axis.entries())
      .map(([gridIndex, coordinate]) => ({ gridIndex, coordinate }))
      .sort((left, right) => left.coordinate - right.coordinate)
  )) as VtkProfilePointTopology['valueAxes'];
  const boundaryAxes = model.coordinateAxes ?? valueAxes;
  const topology = { valueAxes, boundaryAxes, pointByGridIndex };
  vtkProfileTopologyCache.set(model, topology);
  return topology;
}

function scanVtkNearestPointModel(
  model: VtkRectilinearPointCloud,
): VtkNearestPointModelScan | null {
  const coordinateMins = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  ];
  const coordinateMaxs = [
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  const gridMins: [number, number, number] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  ];
  const gridMaxs: [number, number, number] = [
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];

  for (let pointId = 0; pointId < model.pointCount; pointId += 1) {
    const offset = pointId * 3;
    for (let axis = 0; axis < 3; axis += 1) {
      const coordinate = model.points[offset + axis];
      if (!Number.isFinite(coordinate)) return null;
      coordinateMins[axis] = Math.min(coordinateMins[axis], coordinate);
      coordinateMaxs[axis] = Math.max(coordinateMaxs[axis], coordinate);
      const gridIndex = model.gridIndices[offset + axis] ?? 0;
      gridMins[axis] = Math.min(gridMins[axis], gridIndex);
      gridMaxs[axis] = Math.max(gridMaxs[axis], gridIndex);
    }
  }

  return {
    gridMins,
    gridMaxs,
    splitAxes: ([0, 1, 2] as const).filter(axis => (
      coordinateMaxs[axis] > coordinateMins[axis]
    )),
  };
}

function getVtkNearestAxisDirection(coordinates: Float32Array): 1 | -1 | null {
  if (coordinates.length <= 1) return 1;
  const direction = coordinates[1] > coordinates[0] ? 1 : -1;
  for (let index = 1; index < coordinates.length; index += 1) {
    if (
      (direction === 1 && coordinates[index] <= coordinates[index - 1])
      || (direction === -1 && coordinates[index] >= coordinates[index - 1])
    ) {
      return null;
    }
  }
  return direction;
}

function createVtkNearestPointAxisIndex(
  model: VtkRectilinearPointCloud,
  scan: VtkNearestPointModelScan,
): VtkNearestPointAxisIndex | null {
  const dimensions = scan.gridMins.map((min, axis) => (
    scan.gridMaxs[axis] - min + 1
  )) as [number, number, number];
  let expectedPointCount = 1;
  for (const dimension of dimensions) {
    if (
      !Number.isSafeInteger(dimension)
      || dimension <= 0
      || expectedPointCount > model.pointCount / dimension
    ) {
      return null;
    }
    expectedPointCount *= dimension;
  }

  const axisCoordinates = dimensions.map(dimension => {
    const coordinates = new Float32Array(dimension);
    coordinates.fill(Number.NaN);
    return coordinates;
  }) as [Float32Array, Float32Array, Float32Array];
  const pointIds = new Uint32Array(expectedPointCount);
  pointIds.fill(0xffff_ffff);
  let occupiedPointCount = 0;

  for (let pointId = 0; pointId < model.pointCount; pointId += 1) {
    const offset = pointId * 3;
    const gridOffsets: [number, number, number] = [0, 0, 0];
    for (let axis = 0; axis < 3; axis += 1) {
      const gridOffset = (model.gridIndices[offset + axis] ?? 0) - scan.gridMins[axis];
      const coordinate = model.points[offset + axis];
      const knownCoordinate = axisCoordinates[axis][gridOffset];
      if (Number.isNaN(knownCoordinate)) {
        axisCoordinates[axis][gridOffset] = coordinate;
      } else if (knownCoordinate !== coordinate) {
        return null;
      }
      gridOffsets[axis] = gridOffset;
    }

    const flatIndex = gridOffsets[0] + dimensions[0] * (
      gridOffsets[1] + dimensions[1] * gridOffsets[2]
    );
    if (pointIds[flatIndex] === 0xffff_ffff) {
      // Input IDs are traversed in ascending order, so this is also the stable
      // lowest-ID representative for coordinate-identical piece boundaries.
      pointIds[flatIndex] = pointId;
      occupiedPointCount += 1;
    }
  }
  if (occupiedPointCount !== expectedPointCount) return null;

  const axes = axisCoordinates.map(coordinates => {
    const direction = getVtkNearestAxisDirection(coordinates);
    return direction === null ? null : { coordinates, direction };
  });
  if (axes.some(axis => axis === null)) return null;

  return {
    axes: axes as VtkNearestPointAxisIndex['axes'],
    dimensions,
    pointIds,
  };
}

function findNearestVtkAxisOffsets(
  axis: VtkNearestPointAxisCoordinates,
  coordinate: number,
): number[] {
  const { coordinates, direction } = axis;
  if (coordinates.length <= 1) return [0];
  const projectedCoordinate = coordinate * direction;
  if (projectedCoordinate <= coordinates[0] * direction) return [0];
  if (projectedCoordinate >= coordinates[coordinates.length - 1] * direction) {
    return [coordinates.length - 1];
  }

  let low = 0;
  let high = coordinates.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (coordinates[middle] * direction < projectedCoordinate) low = middle;
    else high = middle;
  }

  const lowerDistance = Math.abs(coordinates[low] - coordinate);
  const upperDistance = Math.abs(coordinates[high] - coordinate);
  if (lowerDistance < upperDistance) return [low];
  if (upperDistance < lowerDistance) return [high];
  return [low, high];
}

function findNearestPointIdByAxis(
  model: VtkRectilinearPointCloud,
  world: [number, number, number],
  index: VtkNearestPointAxisIndex,
): { pointId: number; distance: number } {
  const axisCandidates = index.axes.map((axis, axisIndex) => (
    findNearestVtkAxisOffsets(axis, world[axisIndex])
  ));
  const pointIds = axisCandidates[0].flatMap(x => (
    axisCandidates[1].flatMap(y => (
      axisCandidates[2].map(z => index.pointIds[
        x + index.dimensions[0] * (y + index.dimensions[1] * z)
      ])
    ))
  ));

  pointIds.sort((left, right) => left - right);
  let nearestPointId = pointIds[0];
  let nearestDistanceSquared = Number.POSITIVE_INFINITY;
  for (const pointId of pointIds) {
    const offset = pointId * 3;
    const dx = (model.points[offset] ?? 0) - world[0];
    const dy = (model.points[offset + 1] ?? 0) - world[1];
    const dz = (model.points[offset + 2] ?? 0) - world[2];
    const distanceSquared = dx * dx + dy * dy + dz * dz;
    if (distanceSquared < nearestDistanceSquared) {
      nearestDistanceSquared = distanceSquared;
      nearestPointId = pointId;
    }
  }

  return {
    pointId: nearestPointId,
    distance: Math.sqrt(nearestDistanceSquared),
  };
}

function compareVtkPointIdsByAxis(
  model: VtkRectilinearPointCloud,
  axis: 0 | 1 | 2,
  leftPointId: number,
  rightPointId: number,
): number {
  const leftCoordinate = model.points[leftPointId * 3 + axis] ?? 0;
  const rightCoordinate = model.points[rightPointId * 3 + axis] ?? 0;
  if (leftCoordinate < rightCoordinate) return -1;
  if (leftCoordinate > rightCoordinate) return 1;
  return leftPointId - rightPointId;
}

function swapVtkPointIds(pointIds: Uint32Array, left: number, right: number): void {
  if (left === right) return;
  const pointId = pointIds[left];
  pointIds[left] = pointIds[right];
  pointIds[right] = pointId;
}

function getMedianVtkPointIdIndex(
  model: VtkRectilinearPointCloud,
  pointIds: Uint32Array,
  first: number,
  second: number,
  third: number,
  axis: 0 | 1 | 2,
): number {
  const compare = (left: number, right: number) => compareVtkPointIdsByAxis(
    model,
    axis,
    pointIds[left],
    pointIds[right],
  );
  if (compare(first, second) < 0) {
    if (compare(second, third) < 0) return second;
    return compare(first, third) < 0 ? third : first;
  }
  if (compare(first, third) < 0) return first;
  return compare(second, third) < 0 ? third : second;
}

function partitionVtkPointIds(
  model: VtkRectilinearPointCloud,
  pointIds: Uint32Array,
  low: number,
  high: number,
  pivotIndex: number,
  axis: 0 | 1 | 2,
): number {
  const pivotPointId = pointIds[pivotIndex];
  swapVtkPointIds(pointIds, pivotIndex, high);
  let storeIndex = low;
  for (let index = low; index < high; index += 1) {
    if (compareVtkPointIdsByAxis(model, axis, pointIds[index], pivotPointId) < 0) {
      swapVtkPointIds(pointIds, storeIndex, index);
      storeIndex += 1;
    }
  }
  swapVtkPointIds(pointIds, storeIndex, high);
  return storeIndex;
}

function selectVtkPointIdMedian(
  model: VtkRectilinearPointCloud,
  pointIds: Uint32Array,
  low: number,
  high: number,
  target: number,
  axis: 0 | 1 | 2,
): void {
  let rangeLow = low;
  let rangeHigh = high;
  while (rangeLow < rangeHigh) {
    const middle = Math.floor((rangeLow + rangeHigh) / 2);
    const pivotIndex = partitionVtkPointIds(
      model,
      pointIds,
      rangeLow,
      rangeHigh,
      getMedianVtkPointIdIndex(
        model,
        pointIds,
        rangeLow,
        middle,
        rangeHigh,
        axis,
      ),
      axis,
    );
    if (pivotIndex === target) return;
    if (target < pivotIndex) rangeHigh = pivotIndex - 1;
    else rangeLow = pivotIndex + 1;
  }
}

function createVtkNearestPointSpatialIndex(
  model: VtkRectilinearPointCloud,
  scan: VtkNearestPointModelScan,
): VtkNearestPointSpatialIndex {
  const pointIds = new Uint32Array(model.pointCount);
  for (let pointId = 0; pointId < model.pointCount; pointId += 1) {
    pointIds[pointId] = pointId;
  }

  if (scan.splitAxes.length > 0) {
    const ranges: Array<{ low: number; high: number; depth: number }> = [{
      low: 0,
      high: model.pointCount - 1,
      depth: 0,
    }];
    while (ranges.length > 0) {
      const range = ranges.pop();
      if (!range || range.low >= range.high) continue;
      const middle = Math.floor((range.low + range.high) / 2);
      const axis = scan.splitAxes[range.depth % scan.splitAxes.length];
      selectVtkPointIdMedian(
        model,
        pointIds,
        range.low,
        range.high,
        middle,
        axis,
      );
      ranges.push(
        { low: range.low, high: middle - 1, depth: range.depth + 1 },
        { low: middle + 1, high: range.high, depth: range.depth + 1 },
      );
    }
  }

  return { pointIds, splitAxes: scan.splitAxes };
}

function findNearestPointIdWithSpatialIndex(
  model: VtkRectilinearPointCloud,
  world: [number, number, number],
  index: VtkNearestPointSpatialIndex,
): { pointId: number; distance: number } {
  if (index.splitAxes.length === 0) {
    const dx = (model.points[0] ?? 0) - world[0];
    const dy = (model.points[1] ?? 0) - world[1];
    const dz = (model.points[2] ?? 0) - world[2];
    return { pointId: 0, distance: Math.hypot(dx, dy, dz) };
  }

  let nearestPointId = 0;
  let nearestDistanceSquared = Number.POSITIVE_INFINITY;
  const visit = (low: number, high: number, depth: number): void => {
    if (low > high) return;
    const middle = Math.floor((low + high) / 2);
    const pointId = index.pointIds[middle];
    const offset = pointId * 3;
    const dx = (model.points[offset] ?? 0) - world[0];
    const dy = (model.points[offset + 1] ?? 0) - world[1];
    const dz = (model.points[offset + 2] ?? 0) - world[2];
    const distanceSquared = dx * dx + dy * dy + dz * dz;
    if (
      distanceSquared < nearestDistanceSquared
      || (distanceSquared === nearestDistanceSquared && pointId < nearestPointId)
    ) {
      nearestDistanceSquared = distanceSquared;
      nearestPointId = pointId;
    }

    const axis = index.splitAxes[depth % index.splitAxes.length];
    const difference = world[axis] - (model.points[offset + axis] ?? 0);
    const nearLow = difference < 0 ? low : middle + 1;
    const nearHigh = difference < 0 ? middle - 1 : high;
    const farLow = difference < 0 ? middle + 1 : low;
    const farHigh = difference < 0 ? high : middle - 1;
    visit(nearLow, nearHigh, depth + 1);
    if (difference * difference <= nearestDistanceSquared) {
      visit(farLow, farHigh, depth + 1);
    }
  };

  visit(0, model.pointCount - 1, 0);
  return {
    pointId: nearestPointId,
    distance: Math.sqrt(nearestDistanceSquared),
  };
}

function findNearestPointIdLinear(
  model: VtkRectilinearPointCloud,
  world: [number, number, number],
): { pointId: number; distance: number } {
  let nearestPointId = 0;
  let nearestDistanceSquared = Number.POSITIVE_INFINITY;
  for (let pointId = 0; pointId < model.pointCount; pointId += 1) {
    const offset = pointId * 3;
    const dx = (model.points[offset] ?? 0) - world[0];
    const dy = (model.points[offset + 1] ?? 0) - world[1];
    const dz = (model.points[offset + 2] ?? 0) - world[2];
    const distanceSquared = dx * dx + dy * dy + dz * dz;
    if (distanceSquared < nearestDistanceSquared) {
      nearestDistanceSquared = distanceSquared;
      nearestPointId = pointId;
    }
  }

  return {
    pointId: nearestPointId,
    distance: Math.sqrt(nearestDistanceSquared),
  };
}

function cacheVtkNearestPointLookup(
  model: VtkRectilinearPointCloud,
  lookup: VtkNearestPointLookup,
): VtkNearestPointLookup {
  vtkNearestPointLookupCache.delete(model);
  vtkNearestPointLookupCache.set(model, lookup);
  while (vtkNearestPointLookupCache.size > VTK_NEAREST_POINT_CACHE_LIMIT) {
    const oldestModel = vtkNearestPointLookupCache.keys().next().value;
    if (!oldestModel) break;
    vtkNearestPointLookupCache.delete(oldestModel);
  }
  return lookup;
}

function getOrCreateVtkNearestPointLookup(
  model: VtkRectilinearPointCloud,
): VtkNearestPointLookup {
  const cached = vtkNearestPointLookupCache.get(model);
  if (cached) return cacheVtkNearestPointLookup(model, cached);

  const scan = scanVtkNearestPointModel(model);
  if (!scan) return cacheVtkNearestPointLookup(model, { kind: 'linear' });
  const axisIndex = createVtkNearestPointAxisIndex(model, scan);
  if (axisIndex) {
    return cacheVtkNearestPointLookup(model, { kind: 'axis', index: axisIndex });
  }
  return cacheVtkNearestPointLookup(model, {
    kind: 'spatial',
    index: createVtkNearestPointSpatialIndex(model, scan),
  });
}

function findVtkProfileAxisBracket(
  axis: VtkRectilinearAxisCoordinate[],
  coordinate: number,
): VtkProfileAxisBracket | null {
  if (axis.length === 0 || !Number.isFinite(coordinate)) return null;
  if (axis.length === 1) {
    return { lower: axis[0], upper: axis[0], ratio: 0 };
  }

  const span = Math.abs(axis[axis.length - 1].coordinate - axis[0].coordinate);
  const tolerance = Math.max(span * 1e-9, 1e-9);
  if (
    coordinate < axis[0].coordinate - tolerance
    || coordinate > axis[axis.length - 1].coordinate + tolerance
  ) {
    return null;
  }

  for (let index = 0; index < axis.length; index += 1) {
    if (Math.abs(axis[index].coordinate - coordinate) <= tolerance) {
      return { lower: axis[index], upper: axis[index], ratio: 0 };
    }
  }

  let low = 0;
  let high = axis.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (axis[middle].coordinate < coordinate) low = middle;
    else high = middle;
  }

  const lower = axis[low];
  const upper = axis[high];
  if (Math.abs(upper.gridIndex - lower.gridIndex) !== 1) return null;
  const denominator = upper.coordinate - lower.coordinate;
  if (Math.abs(denominator) <= Number.EPSILON) return null;

  return {
    lower,
    upper,
    ratio: Math.min(1, Math.max(0, (coordinate - lower.coordinate) / denominator)),
  };
}

function findVtkProfileAxisBracketInCell(
  axis: VtkRectilinearAxisCoordinate[],
  cellGridIndex: number,
  coordinate: number,
): VtkProfileAxisBracket | null {
  if (axis.length === 0) return null;
  if (axis.length === 1) {
    return { lower: axis[0], upper: axis[0], ratio: 0 };
  }

  const lower = axis.find(entry => entry.gridIndex === cellGridIndex);
  const upper = axis.find(entry => entry.gridIndex === cellGridIndex + 1);
  if (!lower || !upper) return null;
  const denominator = upper.coordinate - lower.coordinate;
  if (Math.abs(denominator) <= Number.EPSILON) return null;

  return {
    lower,
    upper,
    ratio: Math.min(1, Math.max(0, (coordinate - lower.coordinate) / denominator)),
  };
}

function resolveVtkProfileInterpolation(
  model: VtkRectilinearPointCloud,
  scalarArray: VtkScalarArrayView,
  world: [number, number, number],
  brackets: Array<VtkProfileAxisBracket | null>,
): VtkProfileInterpolation | null {
  if (brackets.some(bracket => bracket === null)) return null;

  const topology = getVtkProfilePointTopology(model);
  let supports: Array<{ gridIndex: [number, number, number]; weight: number }> = [
    { gridIndex: [0, 0, 0], weight: 1 },
  ];
  brackets.forEach((bracket, axis) => {
    if (!bracket) return;
    const axisSupports = bracket.lower.gridIndex === bracket.upper.gridIndex
      ? [{ gridIndex: bracket.lower.gridIndex, weight: 1 }]
      : [
        { gridIndex: bracket.lower.gridIndex, weight: 1 - bracket.ratio },
        { gridIndex: bracket.upper.gridIndex, weight: bracket.ratio },
      ];
    supports = supports.flatMap(support => axisSupports.map(axisSupport => {
      const gridIndex = [...support.gridIndex] as [number, number, number];
      gridIndex[axis] = axisSupport.gridIndex;
      return { gridIndex, weight: support.weight * axisSupport.weight };
    }));
  });

  const weightedPoints = supports.map(support => {
    const pointId = topology.pointByGridIndex.get(profileGridKey(...support.gridIndex));
    return pointId === undefined ? null : { ...support, pointId };
  });
  if (weightedPoints.some(point => point === null)) return null;

  const resolvedPoints = weightedPoints.filter((point): point is NonNullable<typeof point> => point !== null);
  const normalizedValues = resolvedPoints.map(point => normalizeScalarValue(scalarArray.values[point.pointId]));
  const value = normalizedValues.every(candidate => candidate !== null)
    ? normalizedValues.reduce((sum, candidate, index) => (
      sum + (candidate ?? 0) * resolvedPoints[index].weight
    ), 0)
    : null;
  const nearest = resolvedPoints.reduce((best, candidate) => {
    const coordinate = getPointCoordinate(model, candidate.pointId);
    const distance = Math.hypot(
      coordinate[0] - world[0],
      coordinate[1] - world[1],
      coordinate[2] - world[2],
    );
    return distance < best.distance ? { pointId: candidate.pointId, distance } : best;
  }, { pointId: resolvedPoints[0].pointId, distance: Number.POSITIVE_INFINITY });

  return {
    value,
    pointId: nearest.pointId,
    supportPointIds: resolvedPoints.map(point => point.pointId),
    gridIndex: getPointGridIndex(model, nearest.pointId),
  };
}

function interpolateVtkProfilePointData(
  model: VtkRectilinearPointCloud,
  scalarArray: VtkScalarArrayView,
  world: [number, number, number],
  cellGridIndex: [number, number, number] | null,
): VtkProfileInterpolation | null {
  if (model.dataMode !== 'point' || model.sampled) return null;

  const topology = getVtkProfilePointTopology(model);
  const brackets = topology.valueAxes.map((axis, index) => (
    cellGridIndex
      ? findVtkProfileAxisBracketInCell(axis, cellGridIndex[index], world[index])
      : findVtkProfileAxisBracket(axis, world[index])
  ));
  return resolveVtkProfileInterpolation(model, scalarArray, world, brackets);
}

function getVtkProfileWorldAtT(
  start: [number, number, number],
  end: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    start[0] + (end[0] - start[0]) * t,
    start[1] + (end[1] - start[1]) * t,
    start[2] + (end[2] - start[2]) * t,
  ];
}

function findVtkProfileCellAxisIndex(
  axis: VtkRectilinearAxisCoordinate[],
  coordinate: number,
): number | null {
  if (axis.length === 0) return null;
  if (axis.length === 1) return axis[0].gridIndex;

  const span = Math.abs(axis[axis.length - 1].coordinate - axis[0].coordinate);
  const tolerance = Math.max(span * 1e-9, 1e-9);
  for (let index = 0; index < axis.length - 1; index += 1) {
    const lower = axis[index];
    const upper = axis[index + 1];
    if (
      coordinate >= lower.coordinate - tolerance
      && coordinate <= upper.coordinate + tolerance
    ) {
      return Math.min(lower.gridIndex, upper.gridIndex);
    }
  }
  return null;
}

function findVtkProfileCellGridIndex(
  model: VtkRectilinearPointCloud,
  world: [number, number, number],
): [number, number, number] | null {
  const topology = getVtkProfilePointTopology(model);
  const indices = topology.boundaryAxes.map((axis, index) => (
    findVtkProfileCellAxisIndex(axis, world[index])
  ));
  if (indices.some(index => index === null)) return null;
  return indices as [number, number, number];
}

function createVtkProfileCellSegments(
  model: VtkRectilinearPointCloud,
  start: [number, number, number],
  end: [number, number, number],
): VtkProfileCellSegment[] {
  const topology = getVtkProfilePointTopology(model);
  const intersections = [0, 1];

  topology.boundaryAxes.forEach((axis, axisIndex) => {
    const delta = end[axisIndex] - start[axisIndex];
    if (Math.abs(delta) <= Number.EPSILON) return;
    axis.forEach(({ coordinate }) => {
      const t = (coordinate - start[axisIndex]) / delta;
      if (t > 1e-9 && t < 1 - 1e-9) intersections.push(t);
    });
  });

  const sorted = intersections
    .sort((left, right) => left - right)
    .filter((value, index, values) => index === 0 || Math.abs(value - values[index - 1]) > 1e-9);

  return sorted.slice(0, -1).map((startT, index) => ({
    startT,
    endT: sorted[index + 1],
    index,
  }));
}

function createVtkProfileSamplingLocations(
  model: VtkRectilinearPointCloud,
  start: [number, number, number],
  end: [number, number, number],
  resolution: number,
  samplingPattern: VtkProfileSamplingPattern,
): VtkProfileSamplingLocation[] {
  const segments = createVtkProfileCellSegments(model, start, end);
  const cellProbeT = (segment: VtkProfileCellSegment) => (segment.startT + segment.endT) / 2;

  if (samplingPattern === 'sample-at-cell-boundaries') {
    const locations: VtkProfileSamplingLocation[] = [{
      t: 0,
      cellProbeT: cellProbeT(segments[0]),
      cellSegmentIndex: segments[0].index,
    }];
    for (let index = 1; index < segments.length; index += 1) {
      locations.push(
        {
          t: segments[index].startT,
          cellProbeT: cellProbeT(segments[index - 1]),
          cellSegmentIndex: segments[index - 1].index,
        },
        {
          t: segments[index].startT,
          cellProbeT: cellProbeT(segments[index]),
          cellSegmentIndex: segments[index].index,
        },
      );
    }
    locations.push({
      t: 1,
      cellProbeT: cellProbeT(segments[segments.length - 1]),
      cellSegmentIndex: segments[segments.length - 1].index,
    });
    return locations;
  }

  if (samplingPattern === 'sample-at-segment-centers') {
    return [
      {
        t: 0,
        cellProbeT: cellProbeT(segments[0]),
        cellSegmentIndex: segments[0].index,
      },
      ...segments.map(segment => ({
        t: cellProbeT(segment),
        cellProbeT: cellProbeT(segment),
        cellSegmentIndex: segment.index,
      })),
      {
        t: 1,
        cellProbeT: cellProbeT(segments[segments.length - 1]),
        cellSegmentIndex: segments[segments.length - 1].index,
      },
    ];
  }

  const safeResolution = Math.min(
    VTK_PROFILE_MAX_RESOLUTION,
    Math.max(VTK_PROFILE_MIN_RESOLUTION, Math.floor(resolution)),
  );
  return Array.from({ length: safeResolution + 1 }, (_, index) => {
    const t = index / safeResolution;
    const segment = segments.find(candidate => (
      t >= candidate.startT - 1e-9
      && t < candidate.endT - 1e-9
    )) ?? segments[segments.length - 1];
    return {
      t,
      cellProbeT: cellProbeT(segment),
      cellSegmentIndex: segment.index,
    };
  });
}

function sampleVtkProfileContainingCellData(
  model: VtkRectilinearPointCloud,
  scalarArray: VtkScalarArrayView,
  cellGridIndex: [number, number, number] | null,
): VtkProfileInterpolation | null {
  if (model.dataMode !== 'cell' || model.sampled || !cellGridIndex) return null;
  const pointId = getVtkProfilePointTopology(model).pointByGridIndex.get(
    profileGridKey(...cellGridIndex),
  );
  if (pointId === undefined) return null;
  return {
    value: normalizeScalarValue(scalarArray.values[pointId]),
    pointId,
    supportPointIds: [pointId],
    gridIndex: getPointGridIndex(model, pointId),
  };
}

export function getVtkLineProfileSamplingMethod(
  model: VtkRectilinearPointCloud | null,
): VtkProfileSamplingMethod | null {
  if (!model) return null;
  if (model.sampled) return 'nearest-point';
  return model.dataMode === 'point' ? 'cell-interpolated' : 'containing-cell';
}

export function projectPointerToXzPlane(
  clientX: number,
  clientY: number,
  bounds: [number, number, number, number, number, number],
  rect: DOMRect,
): VtkPointerProjection | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const normalizedX = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  const normalizedY = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
  const worldX = bounds[0] + (bounds[1] - bounds[0]) * normalizedX;
  const worldY = (bounds[2] + bounds[3]) / 2;
  const worldZ = bounds[5] - (bounds[5] - bounds[4]) * normalizedY;

  return {
    world: [worldX, worldY, worldZ],
    normalizedX,
    normalizedY,
  };
}

export function intersectLineWithXzPlane(
  near: [number, number, number],
  far: [number, number, number],
  planeY: number,
): [number, number, number] | null {
  const directionY = far[1] - near[1];
  if (Math.abs(directionY) <= Number.EPSILON) return null;

  const ratio = (planeY - near[1]) / directionY;
  const world: [number, number, number] = [
    near[0] + ((far[0] - near[0]) * ratio),
    planeY,
    near[2] + ((far[2] - near[2]) * ratio),
  ];

  return world.every(value => Number.isFinite(value)) ? world : null;
}

export function findNearestPointId(
  model: VtkRectilinearPointCloud,
  world: [number, number, number],
): { pointId: number; distance: number } | null {
  if (model.pointCount === 0) return null;
  if (
    !world.every(Number.isFinite)
    || model.pointCount <= VTK_NEAREST_POINT_LINEAR_THRESHOLD
    || model.pointCount > 0xffff_ffff
  ) return findNearestPointIdLinear(model, world);

  const lookup = getOrCreateVtkNearestPointLookup(model);
  if (lookup.kind === 'axis') {
    return findNearestPointIdByAxis(model, world, lookup.index);
  }
  if (lookup.kind === 'spatial') {
    return findNearestPointIdWithSpatialIndex(model, world, lookup.index);
  }
  return findNearestPointIdLinear(model, world);
}

export function prepareNearestPointLookup(model: VtkRectilinearPointCloud): void {
  if (
    model.pointCount <= VTK_NEAREST_POINT_LINEAR_THRESHOLD
    || model.pointCount > 0xffff_ffff
  ) return;

  getOrCreateVtkNearestPointLookup(model);
}

export function clearNearestPointLookup(model?: VtkRectilinearPointCloud): void {
  if (model) {
    vtkNearestPointLookupCache.delete(model);
    return;
  }
  vtkNearestPointLookupCache.clear();
}

export function buildPointProbeResult(
  model: VtkRectilinearPointCloud,
  pointId: number,
  timestep: number | null,
  scalarName: string | null | undefined,
  distance = 0,
): VtkPointProbeResult | null {
  if (pointId < 0 || pointId >= model.pointCount) return null;
  const scalarArray = getScalarArray(model, scalarName);
  const scalarValue = scalarArray ? normalizeScalarValue(scalarArray.values[pointId]) : null;

  return {
    pointId,
    timestep,
    coordinate: getPointCoordinate(model, pointId),
    gridIndex: getPointGridIndex(model, pointId),
    scalarName: scalarArray?.name ?? null,
    scalarValue,
    values: model.scalarArrays.map(array => ({
      name: array.name,
      value: normalizeScalarValue(array.values[pointId]),
    })),
    distance,
  };
}

export function summarizeValues(values: ArrayLike<number>): VtkSummaryStatistics {
  let count = 0;
  let invalidCount = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  let mean = 0;
  let varianceSum = 0;

  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      invalidCount += 1;
      continue;
    }
    count += 1;
    sum += value;
    if (value < min) min = value;
    if (value > max) max = value;
    const delta = value - mean;
    mean += delta / count;
    varianceSum += delta * (value - mean);
  }

  return createSummaryStatistics(count, invalidCount, min, max, sum, mean, varianceSum);
}

export function computeHistogram(
  model: VtkRectilinearPointCloud | null,
  scalarName: string | null | undefined,
  range: [number, number] | null,
  binCount: number,
): VtkHistogramResult | null {
  const scalarArray = getScalarArray(model, scalarName);
  if (!scalarArray) return null;
  const safeBinCount = Math.min(128, Math.max(1, Math.floor(binCount)));
  const statistics = summarizeValues(scalarArray.values);
  const resolvedRange = range
    ?? (statistics.min !== null && statistics.max !== null
      ? [statistics.min, statistics.max] as [number, number]
      : null);
  if (!resolvedRange) return null;

  const renderableRange = createRenderableScalarRange(resolvedRange);
  if (!renderableRange) return null;
  const [min, max] = renderableRange;
  const span = max - min;
  const bins: VtkHistogramBin[] = Array.from({ length: safeBinCount }, (_, index) => ({
    min: min + (span * index) / safeBinCount,
    max: min + (span * (index + 1)) / safeBinCount,
    count: 0,
  }));

  for (let index = 0; index < scalarArray.values.length; index += 1) {
    const value = scalarArray.values[index];
    if (!Number.isFinite(value)) continue;
    const rawBin = Math.floor(((value - min) / span) * safeBinCount);
    const binIndex = Math.min(safeBinCount - 1, Math.max(0, rawBin));
    bins[binIndex].count += 1;
  }

  return {
    bins,
    statistics,
    range: renderableRange,
  };
}

export function getGridIndexBounds(
  model: VtkRectilinearPointCloud | null,
): VtkRoiRange | null {
  if (!model || model.pointCount === 0) return null;
  let iMin = Number.POSITIVE_INFINITY;
  let iMax = Number.NEGATIVE_INFINITY;
  let jMin = Number.POSITIVE_INFINITY;
  let jMax = Number.NEGATIVE_INFINITY;
  let kMin = Number.POSITIVE_INFINITY;
  let kMax = Number.NEGATIVE_INFINITY;

  for (let pointId = 0; pointId < model.pointCount; pointId += 1) {
    const offset = pointId * 3;
    const i = model.gridIndices[offset] ?? 0;
    const j = model.gridIndices[offset + 1] ?? 0;
    const k = model.gridIndices[offset + 2] ?? 0;
    if (i < iMin) iMin = i;
    if (i > iMax) iMax = i;
    if (j < jMin) jMin = j;
    if (j > jMax) jMax = j;
    if (k < kMin) kMin = k;
    if (k > kMax) kMax = k;
  }

  return { iMin, iMax, jMin, jMax, kMin, kMax };
}

export function computeRoiStatistics(
  model: VtkRectilinearPointCloud | null,
  scalarName: string | null | undefined,
  roi: VtkRoiRange | null,
): VtkSummaryStatistics | null {
  const scalarArray = getScalarArray(model, scalarName);
  if (!model || !scalarArray || !roi) return null;
  let count = 0;
  let invalidCount = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  let mean = 0;
  let varianceSum = 0;

  for (let pointId = 0; pointId < model.pointCount; pointId += 1) {
    const offset = pointId * 3;
    const i = model.gridIndices[offset] ?? 0;
    const j = model.gridIndices[offset + 1] ?? 0;
    const k = model.gridIndices[offset + 2] ?? 0;
    if (
      i >= roi.iMin && i <= roi.iMax
      && j >= roi.jMin && j <= roi.jMax
      && k >= roi.kMin && k <= roi.kMax
    ) {
      const value = scalarArray.values[pointId] ?? Number.NaN;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        invalidCount += 1;
        continue;
      }
      count += 1;
      sum += value;
      if (value < min) min = value;
      if (value > max) max = value;
      const delta = value - mean;
      mean += delta / count;
      varianceSum += delta * (value - mean);
    }
  }
  return createSummaryStatistics(count, invalidCount, min, max, sum, mean, varianceSum);
}

export function sampleLineProfile(
  model: VtkRectilinearPointCloud | null,
  scalarName: string | null | undefined,
  startPointId: number | null,
  endPointId: number | null,
  resolution: number,
  samplingPattern: VtkProfileSamplingPattern = 'sample-uniformly',
): VtkLineProfileSample[] {
  const scalarArray = getScalarArray(model, scalarName);
  if (!model || !scalarArray || startPointId === null || endPointId === null) return [];
  if (
    startPointId < 0
    || startPointId >= model.pointCount
    || endPointId < 0
    || endPointId >= model.pointCount
  ) {
    return [];
  }

  const start = getPointCoordinate(model, startPointId);
  const end = getPointCoordinate(model, endPointId);
  return sampleLineProfileAtCoordinates(model, scalarName, start, end, resolution, samplingPattern);
}

/** Range exports preserve physical endpoints across changed timestep tuple ordering. */
export function sampleLineProfileAtCoordinates(
  model: VtkRectilinearPointCloud,
  scalarName: string | null | undefined,
  start: [number, number, number],
  end: [number, number, number],
  resolution: number,
  samplingPattern: VtkProfileSamplingPattern = 'sample-uniformly',
): VtkLineProfileSample[] {
  const scalarArray = getScalarArray(model, scalarName);
  if (!scalarArray) return [];
  const startPointId = findNearestPointId(model, start)?.pointId ?? 0;
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const samplingLocations = createVtkProfileSamplingLocations(
    model,
    start,
    end,
    resolution,
    samplingPattern,
  );

  return samplingLocations.map((location, index) => {
    const world = getVtkProfileWorldAtT(start, end, location.t);
    const cellProbeWorld = getVtkProfileWorldAtT(start, end, location.cellProbeT);
    const cellGridIndex = findVtkProfileCellGridIndex(model, cellProbeWorld);
    const sampledValue = interpolateVtkProfilePointData(
      model,
      scalarArray,
      world,
      cellGridIndex,
    ) ?? sampleVtkProfileContainingCellData(model, scalarArray, cellGridIndex);
    const nearest = sampledValue ? null : findNearestPointId(model, world);
    const pointId = sampledValue?.pointId ?? nearest?.pointId ?? startPointId;
    const samplingMethod: VtkProfileSamplingMethod = sampledValue
      ? model.dataMode === 'point' ? 'cell-interpolated' : 'containing-cell'
      : 'nearest-point';

    return {
      sampleIndex: index,
      pointId: sampledValue?.pointId ?? pointId,
      supportPointIds: sampledValue?.supportPointIds ?? [pointId],
      samplingPattern,
      samplingMethod,
      cellSegmentIndex: location.cellSegmentIndex,
      distance: length * location.t,
      value: sampledValue
        ? sampledValue.value
        : normalizeScalarValue(scalarArray.values[pointId]),
      coordinate: world,
      gridIndex: sampledValue?.gridIndex ?? getPointGridIndex(model, pointId),
    };
  });
}

export function isPhaseFieldCandidate(
  scalarName: string | null | undefined,
  scalarArray: VtkScalarArrayView | null,
): boolean {
  if (!scalarArray) return false;
  const normalizedName = (scalarName ?? scalarArray.name).toUpperCase();
  const explicitNames = new Set([
    'LIQUID',
    'L',
    'FCC_A1',
    'DIAMOND_A4',
    'PH1',
    'PH2',
    'PH3',
  ]);
  if (explicitNames.has(normalizedName)) return true;
  if (/^PHASE/.test(normalizedName) || /^PH\d+$/.test(normalizedName)) return true;
  if (!scalarArray.range) return false;
  return scalarArray.range[0] >= -0.000001 && scalarArray.range[1] <= 1.000001;
}

export function computePhaseFractions(
  models: CachedVtkModel[],
  scalarName: string | null | undefined,
): { rows: VtkPhaseFractionRow[]; reason: string | null } {
  const rows = models
    .map(entry => {
      const scalarArray = getScalarArray(entry.model, scalarName);
      if (!isPhaseFieldCandidate(scalarName, scalarArray) || !scalarArray) return null;
      const statistics = summarizeValues(scalarArray.values);
      if (statistics.mean === null) return null;
      return {
        timestep: entry.timestep,
        fieldName: scalarArray.name,
        fraction: statistics.mean,
        pointCount: statistics.count,
      };
    })
    .filter((row): row is VtkPhaseFractionRow => row !== null)
    .sort((left, right) => left.timestep - right.timestep);

  if (rows.length === 0) {
    return {
      rows,
      reason: '현재 캐시의 선택 필드에서 0~1 범위 phase field 후보를 찾지 못했습니다.',
    };
  }

  return { rows, reason: null };
}

export function createTimeAnalysisSample(
  model: VtkRectilinearPointCloud,
  timestep: number,
  scalarNames: string[],
): VtkTimeAnalysisSample {
  const scalars = Object.create(null) as Record<string, VtkTimeAnalysisScalarSummary>;

  for (const scalarName of Array.from(new Set(scalarNames.filter(Boolean)))) {
    const scalarArray = getScalarArray(model, scalarName);
    if (!scalarArray) continue;
    const statistics = summarizeValues(scalarArray.values);
    scalars[scalarName] = {
      fieldName: scalarArray.name,
      mean: statistics.mean,
      pointCount: statistics.count,
      phaseCandidate: isPhaseFieldCandidate(scalarName, scalarArray),
    };
  }

  return { timestep, scalars };
}

export function computePhaseFractionsFromSamples(
  samples: VtkTimeAnalysisSample[],
  scalarName: string | null | undefined,
): { rows: VtkPhaseFractionRow[]; reason: string | null } {
  if (!scalarName) return { rows: [], reason: '선택한 field의 phase fraction을 계산할 수 없습니다.' };

  const rows = samples
    .map(sample => {
      const summary = sample.scalars[scalarName];
      if (!summary?.phaseCandidate || summary.mean === null) return null;
      return {
        timestep: sample.timestep,
        fieldName: summary.fieldName,
        fraction: summary.mean,
        pointCount: summary.pointCount,
      };
    })
    .filter((row): row is VtkPhaseFractionRow => row !== null)
    .sort((left, right) => left.timestep - right.timestep);

  return {
    rows,
    reason: rows.length > 0
      ? null
      : '선택한 범위의 field에서 0~1 범위 phase field 후보를 찾지 못했습니다.',
  };
}

export function computeMassCheck(
  models: CachedVtkModel[],
  scalarName: string | null | undefined,
  currentTimestep: number | null,
  thresholdPercent: number,
): VtkMassCheckResult | null {
  const sortedRows = models
    .map(entry => {
      const scalarArray = getScalarArray(entry.model, scalarName);
      if (!scalarArray) return null;
      const mean = summarizeValues(scalarArray.values).mean;
      return { timestep: entry.timestep, mean };
    })
    .filter((row): row is { timestep: number; mean: number | null } => row !== null)
    .sort((left, right) => left.timestep - right.timestep);

  if (sortedRows.length === 0) return null;

  const initial = sortedRows[0];
  const current = sortedRows.find(row => row.timestep === currentTimestep)
    ?? sortedRows[sortedRows.length - 1];
  const initialMean = initial.mean;
  const rows: VtkMassCheckRow[] = sortedRows.map(row => {
    const difference = initialMean === null || row.mean === null ? null : row.mean - initialMean;
    const relativeErrorPercent = difference === null || initialMean === 0 || initialMean === null
      ? null
      : Math.abs(difference / initialMean) * 100;
    return {
      timestep: row.timestep,
      mean: row.mean,
      difference,
      relativeErrorPercent,
    };
  });
  const currentRow = rows.find(row => row.timestep === current.timestep) ?? rows[rows.length - 1];
  const status = currentRow.relativeErrorPercent === null
    ? 'unavailable'
    : currentRow.relativeErrorPercent <= thresholdPercent ? 'ok' : 'warning';

  return {
    fieldName: getScalarArray(models[0]?.model ?? null, scalarName)?.name ?? scalarName ?? 'scalar',
    thresholdPercent,
    initialTimestep: initial.timestep,
    initialMean,
    currentTimestep: current.timestep,
    currentMean: current.mean,
    difference: currentRow.difference,
    relativeErrorPercent: currentRow.relativeErrorPercent,
    status,
    rows,
  };
}

export function computeMassCheckFromSamples(
  samples: VtkTimeAnalysisSample[],
  scalarName: string | null | undefined,
  currentTimestep: number | null,
  thresholdPercent: number,
): VtkMassCheckResult | null {
  if (!scalarName) return null;

  const sortedRows = samples
    .map(sample => {
      const summary = sample.scalars[scalarName];
      return summary ? { timestep: sample.timestep, mean: summary.mean } : null;
    })
    .filter((row): row is { timestep: number; mean: number | null } => row !== null)
    .sort((left, right) => left.timestep - right.timestep);
  if (sortedRows.length === 0) return null;

  const initial = sortedRows[0];
  const current = sortedRows.find(row => row.timestep === currentTimestep)
    ?? sortedRows[sortedRows.length - 1];
  const rows: VtkMassCheckRow[] = sortedRows.map(row => {
    const difference = initial.mean === null || row.mean === null ? null : row.mean - initial.mean;
    const relativeErrorPercent = difference === null || initial.mean === 0 || initial.mean === null
      ? null
      : Math.abs(difference / initial.mean) * 100;
    return {
      timestep: row.timestep,
      mean: row.mean,
      difference,
      relativeErrorPercent,
    };
  });
  const currentRow = rows.find(row => row.timestep === current.timestep) ?? rows[rows.length - 1];
  const status = currentRow.relativeErrorPercent === null
    ? 'unavailable'
    : currentRow.relativeErrorPercent <= thresholdPercent ? 'ok' : 'warning';

  return {
    fieldName: samples[0]?.scalars[scalarName]?.fieldName ?? scalarName,
    thresholdPercent,
    initialTimestep: initial.timestep,
    initialMean: initial.mean,
    currentTimestep: current.timestep,
    currentMean: current.mean,
    difference: currentRow.difference,
    relativeErrorPercent: currentRow.relativeErrorPercent,
    status,
    rows,
  };
}

export function buildCsv(rows: Array<Array<string | number | null | undefined>>): string {
  return rows
    .map(row => row.map(cell => {
      if (cell === null || cell === undefined) return '';
      const value = String(cell);
      return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
    }).join(','))
    .join('\n');
}

export function buildScalarPointCsv(
  model: VtkRectilinearPointCloud,
  scalarName: string | null | undefined,
): string {
  const scalarArray = getScalarArray(model, scalarName);
  const rows: Array<Array<string | number | null>> = [[
    'point_id',
    'i',
    'j',
    'k',
    'x',
    'y',
    'z',
    scalarArray?.name ?? 'value',
  ]];

  for (let pointId = 0; pointId < model.pointCount; pointId += 1) {
    const [x, y, z] = getPointCoordinate(model, pointId);
    const [i, j, k] = getPointGridIndex(model, pointId);
    rows.push([
      pointId,
      i,
      j,
      k,
      x,
      y,
      z,
      normalizeScalarValue(scalarArray?.values[pointId]),
    ]);
  }

  return buildCsv(rows);
}

export function normalizeScalarValue(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
