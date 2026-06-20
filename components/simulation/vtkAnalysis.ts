import type {
  VtkRectilinearPointCloud,
  VtkScalarArrayView,
} from './vtkRectilinearPointCloud';

export type ScalarRangeMode = 'auto-current' | 'cached-global' | 'manual';

export interface CachedVtkModel {
  timestep: number;
  model: VtkRectilinearPointCloud;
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
  distance: number;
  value: number | null;
  coordinate: [number, number, number];
  gridIndex: [number, number, number];
}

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

function projectPointDistanceOnSegment(
  start: [number, number, number],
  end: [number, number, number],
  point: [number, number, number],
  segmentLength: number,
): number {
  if (segmentLength <= 0) return 0;

  const directionX = end[0] - start[0];
  const directionY = end[1] - start[1];
  const directionZ = end[2] - start[2];
  const pointX = point[0] - start[0];
  const pointY = point[1] - start[1];
  const pointZ = point[2] - start[2];
  const projectedDistance = (
    pointX * directionX
    + pointY * directionY
    + pointZ * directionZ
  ) / segmentLength;

  return Math.min(segmentLength, Math.max(0, projectedDistance));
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
  sampleCount: number,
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

  const safeSampleCount = Math.min(500, Math.max(2, Math.floor(sampleCount)));
  const start = getPointCoordinate(model, startPointId);
  const end = getPointCoordinate(model, endPointId);
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz);

  return Array.from({ length: safeSampleCount }, (_, index) => {
    const t = safeSampleCount === 1 ? 0 : index / (safeSampleCount - 1);
    const world: [number, number, number] = [
      start[0] + dx * t,
      start[1] + dy * t,
      start[2] + dz * t,
    ];
    const nearest = findNearestPointId(model, world);
    const pointId = nearest?.pointId ?? startPointId;
    const coordinate = getPointCoordinate(model, pointId);

    return {
      sampleIndex: index,
      pointId,
      distance: projectPointDistanceOnSegment(start, end, coordinate, length),
      value: normalizeScalarValue(scalarArray.values[pointId]),
      coordinate,
      gridIndex: getPointGridIndex(model, pointId),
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
