import type { VtkRectilinearPointCloud } from '@/components/simulation/viewer/vtkRectilinearPointCloud';

export function analysisModel(axes = [[0, 1, 2], [0], [0, 2]], scalar = (x: number, y: number, z: number) => x + z): VtkRectilinearPointCloud {
  const points: number[] = [], indices: number[] = [], values: number[] = [];
  axes[2].forEach((z, k) => axes[1].forEach((y, j) => axes[0].forEach((x, i) => { points.push(x, y, z); indices.push(i, j, k); values.push(scalar(x, y, z)); })));
  const scalars = Float32Array.from(values), range: [number, number] = [Math.min(...values), Math.max(...values)];
  return { points: Float32Array.from(points), gridIndices: Int32Array.from(indices), scalars, scalarName: 'TEMP', scalarRange: range,
    scalarArrays: [{ name: 'TEMP', values: scalars, range }, { name: 'ip1', values: Float32Array.from(values, value => value / 4), range: [range[0] / 4, range[1] / 4] }],
    coordinateAxes: axes.map(axis => axis.map((coordinate, gridIndex) => ({ coordinate, gridIndex }))) as VtkRectilinearPointCloud['coordinateAxes'],
    bounds: axes.flatMap(axis => [Math.min(...axis), Math.max(...axis)]) as VtkRectilinearPointCloud['bounds'], surfaceCells: new Uint32Array(), surfaceCellCount: 0,
    pointCount: values.length, sourcePointCount: values.length, sampled: false, dataMode: 'point', physicalTime: null };
}
