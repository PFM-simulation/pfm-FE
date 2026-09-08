import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';

export interface AnalysisTopology {
  axes: number[][];
  dimensions: number[];
  pointIds: Int32Array;
  offsets: number[];
}
/** Compact rectangular lookup over loaded grid indices, not a guessed uniform physical spacing. */
export function buildAnalysisTopology(model: VtkRectilinearPointCloud): AnalysisTopology {
  const sets = [new Set<number>(), new Set<number>(), new Set<number>()];
  for (let point = 0; point < model.pointCount; point++) for (let axis = 0; axis < 3; axis++) sets[axis].add(model.gridIndices[point * 3 + axis]);
  const axes = sets.map(values => [...values].sort((a, b) => a - b));
  const dimensions = axes.map(values => values.length);
  const size = dimensions.reduce((a, b) => a * b, 1);
  if (size > Math.max(1, model.pointCount) * 4 || size > 16_000_000) throw new Error('불완전하거나 너무 큰 격자입니다. 현재 구조 분석에 사용할 수 없습니다.');
  const maps = axes.map(values => new Map(values.map((value, index) => [value, index])));
  const offsets = [1, dimensions[0], dimensions[0] * dimensions[1]];
  const pointIds = new Int32Array(size).fill(-1);
  for (let point = 0; point < model.pointCount; point++) {
    let address = 0;
    for (let axis = 0; axis < 3; axis++) address += maps[axis].get(model.gridIndices[point * 3 + axis])! * offsets[axis];
    pointIds[address] = point;
  }
  return { axes, dimensions, pointIds, offsets };
}

/** Cell values use actual boundary widths; point values use tensor-product trapezoidal weights. */
export function computeIntegral(model: VtkRectilinearPointCloud, values: Float32Array): number | null {
  if (model.sampled || model.pointCount !== model.sourcePointCount) return null;
  const weights = model.coordinateAxes.map(axis => new Map(axis.map((entry, index) => {
    const current = entry.coordinate;
    const previous = axis[Math.max(0, index - 1)].coordinate;
    const next = axis[Math.min(axis.length - 1, index + 1)].coordinate;
    return [entry.gridIndex, axis.length === 1 ? 1 : model.dataMode === 'cell' ? Math.abs(next - current) : Math.abs(next - previous) / 2];
  })));
  let integral = 0;
  for (let point = 0; point < model.pointCount; point++) {
    if (!Number.isFinite(values[point])) return null;
    let measure = 1;
    for (let axis = 0; axis < 3; axis++) measure *= weights[axis].get(model.gridIndices[point * 3 + axis]) ?? NaN;
    integral += values[point] * measure;
  }
  return Number.isFinite(integral) ? integral : null;
}
