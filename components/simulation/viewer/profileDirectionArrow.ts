type Coordinate = [number, number, number];

/** 시작점에서 끝점으로 향하는 샘플링 방향을 표시한다. 농도 기울기는 추정하지 않는다. */
export function profileDirectionArrow(start: Coordinate, end: Coordinate, requestedHeadLength?: number): { points: number[]; polygons: number[] } {
  const direction = end.map((value, axis) => value - start[axis]);
  const length = Math.hypot(...direction);
  if (!Number.isFinite(length) || length <= Number.EPSILON) return { points: [], polygons: [] };
  const axis = direction.map(value => value / length);
  const reference = [0, 0, 0];
  reference[axis.reduce((best, value, index) => Math.abs(value) < Math.abs(axis[best]) ? index : best, 0)] = 1;
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const side = cross(axis, reference);
  const sideLength = Math.hypot(...side);
  const u = side.map(value => value / sideLength);
  const v = cross(axis, u);
  const headLength = requestedHeadLength !== undefined && Number.isFinite(requestedHeadLength) && requestedHeadLength > 0
    ? Math.min(length * 0.16, requestedHeadLength) : length * 0.16;
  const points = [...end];
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    points.push(...end.map((value, index) => value - axis[index] * headLength + (u[index] * x + v[index] * y) * headLength * 0.35));
  }
  return { points, polygons: [3, 0, 1, 2, 3, 0, 2, 3, 3, 0, 3, 4, 3, 0, 4, 1] };
}
