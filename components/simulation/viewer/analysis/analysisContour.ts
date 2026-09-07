import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { AnalysisGeometry } from './analysisTypes';
import { buildAnalysisTopology } from './analysisTopology';

/** Marching triangles/tetrahedra on loaded rectilinear samples. No surface-only 3D shortcut. */
export function computeContour(model: VtkRectilinearPointCloud, values: Float32Array, levels: number[]): AnalysisGeometry {
  const { dimensions, pointIds, offsets } = buildAnalysisTopology(model);
  const active = dimensions.flatMap((length, axis) => length > 1 ? [axis] : []);
  if (active.length < 2) throw new Error('등치선에는 2D 이상의 격자가 필요합니다.');
  const points: number[] = [], lines: number[] = [], polygons: number[] = [];
  const appendSimplex = (ids: number[], level: number) => {
    if (ids.some(id => id < 0 || !Number.isFinite(values[id]))) return;
    const crossings: number[][] = [];
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
      const left = ids[a], right = ids[b];
      if ((values[left] < level) === (values[right] < level)) continue;
      const ratio = (level - values[left]) / (values[right] - values[left]);
      const position = [0, 1, 2].map(axis => model.points[left * 3 + axis] + ratio * (model.points[right * 3 + axis] - model.points[left * 3 + axis]));
      if (!crossings.some(existing => existing.every((v, axis) => v === position[axis]))) crossings.push(position);
    }
    if (ids.length === 3 && crossings.length === 2) {
      lines.push(2, points.length / 3, points.length / 3 + 1);
      points.push(...crossings[0], ...crossings[1]);
    } else if (ids.length === 4 && crossings.length >= 3) {
      // Four edge intersections form a convex quad. Sort in its plane before triangulation.
      if (crossings.length === 4) {
        const center = [0, 1, 2].map(axis => crossings.reduce((sum, p) => sum + p[axis], 0) / 4);
        const u = crossings[0].map((v, axis) => v - center[axis]);
        const w = crossings[1].map((v, axis) => v - center[axis]);
        let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        if (Math.hypot(...n) < 1e-20) {
          const q = crossings[2].map((v, axis) => v - center[axis]);
          n = [u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]];
        }
        const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
        const angle = (p: number[]) => Math.atan2(p.reduce((s, x, a) => s + (x - center[a]) * v[a], 0) / (Math.hypot(...v) || 1), p.reduce((s, x, a) => s + (x - center[a]) * u[a], 0) / (Math.hypot(...u) || 1));
        crossings.sort((a, b) => angle(a) - angle(b));
      }
      const start = points.length / 3;
      crossings.forEach(point => points.push(...point));
      for (let index = 1; index < crossings.length - 1; index++) polygons.push(3, start, start + index, start + index + 1);
    }
    if (points.length > 9_000_000) throw new Error('등치면이 너무 큽니다. 등치값 수 또는 데이터 해상도를 줄이세요.');
  };
  const tetrahedra = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]];
  for (let z = 0; z < Math.max(1, dimensions[2] - 1); z++) for (let y = 0; y < Math.max(1, dimensions[1] - 1); y++) for (let x = 0; x < Math.max(1, dimensions[0] - 1); x++) {
    const base = x + y * offsets[1] + z * offsets[2];
    if (active.length === 2) {
      const [a, b] = active.map(axis => offsets[axis]);
      const ids = [base, base + a, base + a + b, base + b].map(address => pointIds[address]);
      for (const level of levels) { appendSimplex([ids[0], ids[1], ids[2]], level); appendSimplex([ids[0], ids[2], ids[3]], level); }
    } else {
      const ids = Array.from({ length: 8 }, (_, index) => pointIds[base + (index & 1) + ((index >> 1) & 1) * offsets[1] + ((index >> 2) & 1) * offsets[2]]);
      for (const level of levels) for (const tetrahedron of tetrahedra) appendSimplex(tetrahedron.map(index => ids[index]), level);
    }
  }
  return { points: Float32Array.from(points), lines: Uint32Array.from(lines), polygons: Uint32Array.from(polygons) };
}
