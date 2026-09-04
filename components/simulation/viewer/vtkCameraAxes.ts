export type VtkCameraAxisName = 'X' | 'Y' | 'Z';

export interface VtkCameraAxesInput {
  position: [number, number, number];
  focalPoint: [number, number, number];
  viewUp: [number, number, number];
}

export interface VtkCameraAxisOverlayVector {
  axis: VtkCameraAxisName;
  color: string;
  screenX: number;
  screenY: number;
  depth: number;
  projectionLength: number;
}

const AXIS_COLORS: Record<VtkCameraAxisName, string> = {
  X: '#ef4444',
  Y: '#22c55e',
  Z: '#3b82f6',
};

const WORLD_AXIS_VECTORS: Record<VtkCameraAxisName, [number, number, number]> = {
  X: [1, 0, 0],
  Y: [0, 1, 0],
  Z: [0, 0, 1],
};

function subtractVector(
  left: [number, number, number],
  right: [number, number, number],
): [number, number, number] {
  return [left[0] - right[0], left[1] - right[1], left[2] - right[2]];
}

function dotVector(
  left: [number, number, number],
  right: [number, number, number],
): number {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

function crossVector(
  left: [number, number, number],
  right: [number, number, number],
): [number, number, number] {
  return [
    left[1] * right[2] - left[2] * right[1],
    left[2] * right[0] - left[0] * right[2],
    left[0] * right[1] - left[1] * right[0],
  ];
}

function scaleVector(
  vector: [number, number, number],
  scale: number,
): [number, number, number] {
  return [vector[0] * scale, vector[1] * scale, vector[2] * scale];
}

function normalizeVector(
  vector: [number, number, number],
  fallback: [number, number, number],
): [number, number, number] {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  if (!Number.isFinite(length) || length <= Number.EPSILON) return fallback;

  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function getCameraBasis({
  position,
  focalPoint,
  viewUp,
}: VtkCameraAxesInput): {
  viewDirection: [number, number, number];
  screenRight: [number, number, number];
  screenUp: [number, number, number];
} {
  const viewDirection = normalizeVector(
    subtractVector(focalPoint, position),
    [0, -1, 0],
  );
  const rawScreenUp = normalizeVector(viewUp, [0, 0, 1]);
  const upOnViewPlane = normalizeVector(
    subtractVector(rawScreenUp, scaleVector(viewDirection, dotVector(rawScreenUp, viewDirection))),
    [0, 0, 1],
  );
  // Match vtkCamera's lookAt projection so the overlay follows the same signed
  // world-coordinate directions as the rendered geometry.
  const screenRight = normalizeVector(crossVector(viewDirection, upOnViewPlane), [1, 0, 0]);
  const screenUp = normalizeVector(crossVector(screenRight, viewDirection), upOnViewPlane);

  return {
    viewDirection,
    screenRight,
    screenUp,
  };
}

export function buildCameraAxisOverlayVectors(
  camera: VtkCameraAxesInput,
): VtkCameraAxisOverlayVector[] {
  const { viewDirection, screenRight, screenUp } = getCameraBasis(camera);

  return (['X', 'Y', 'Z'] as const).map(axis => {
    const worldAxis = WORLD_AXIS_VECTORS[axis];
    const screenX = dotVector(worldAxis, screenRight);
    const screenY = dotVector(worldAxis, screenUp);

    return {
      axis,
      color: AXIS_COLORS[axis],
      screenX,
      screenY,
      // Positive depth points from the focal point toward the camera. The
      // camera's view direction points the other way, into the screen.
      depth: -dotVector(worldAxis, viewDirection),
      projectionLength: Math.hypot(screenX, screenY),
    };
  });
}
