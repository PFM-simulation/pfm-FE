import type { ViewerCameraState } from '@/lib/api/workbenchState';

/** Narrow vtk camera port; the wire DTO never contains a renderer or result arrays. */
export interface ViewerCameraPort {
  getPosition: () => number[];
  getFocalPoint: () => number[];
  getViewUp: () => number[];
  getParallelProjection?: () => boolean;
  getParallelScale?: () => number;
  getViewAngle?: () => number;
  getClippingRange?: () => number[];
  setPosition: (x: number, y: number, z: number) => unknown;
  setFocalPoint: (x: number, y: number, z: number) => unknown;
  setViewUp: (x: number, y: number, z: number) => unknown;
  setParallelProjection?: (value: boolean) => unknown;
  setParallelScale?: (value: number) => unknown;
  setViewAngle?: (value: number) => unknown;
  setClippingRange?: (near: number, far: number) => unknown;
}

export function isValidViewerCamera(camera: ViewerCameraState): boolean {
  const vector = (value: unknown): value is [number, number, number] => Array.isArray(value)
    && value.length === 3 && value.every(Number.isFinite);
  if (!vector(camera.position) || !vector(camera.focalPoint) || !vector(camera.viewUp)
    || typeof camera.parallelProjection !== 'boolean'
    || !Number.isFinite(camera.parallelScale) || camera.parallelScale <= 0
    || !Number.isFinite(camera.viewAngle) || camera.viewAngle <= 0 || camera.viewAngle >= 180
    || (camera.lock2dView != null && typeof camera.lock2dView !== 'boolean')
    || (camera.viewPlane != null && !['xy', 'xz', 'yz'].includes(camera.viewPlane))) return false;
  const direction = camera.position.map((value, index) => value - camera.focalPoint[index]);
  const length = Math.hypot(...direction); const upLength = Math.hypot(...camera.viewUp);
  if (!(length > 0) || !(upLength > 0) || !Number.isFinite(length) || !Number.isFinite(upLength)) return false;
  const d = direction.map(value => value / length); const u = camera.viewUp.map(value => value / upLength);
  if (Math.hypot(d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]) < 1e-12) return false;
  const clip = camera.clippingRange;
  return clip == null || (Array.isArray(clip) && clip.length === 2 && clip.every(Number.isFinite) && clip[0] > 0 && clip[1] > clip[0]);
}

export function captureViewerCamera(camera: ViewerCameraPort | null | undefined, lock2dView: boolean, viewPlane?: NonNullable<ViewerCameraState['viewPlane']>): ViewerCameraState | null {
  if (!camera?.getParallelProjection || !camera.getParallelScale || !camera.getViewAngle) return null;
  const clip = camera.getClippingRange?.();
  const saved: ViewerCameraState = {
    position: [...camera.getPosition()] as ViewerCameraState['position'],
    focalPoint: [...camera.getFocalPoint()] as ViewerCameraState['focalPoint'],
    viewUp: [...camera.getViewUp()] as ViewerCameraState['viewUp'],
    parallelProjection: camera.getParallelProjection(), parallelScale: camera.getParallelScale(),
    viewAngle: camera.getViewAngle(), lock2dView, ...(viewPlane ? { viewPlane } : {}),
    ...(clip ? { clippingRange: [...clip] as [number, number] } : {}),
  };
  return isValidViewerCamera(saved) ? saved : null;
}

/** Old camera payloads may omit the plane; an axis-aligned locked camera identifies it geometrically. */
export function restoredViewerPlane(saved: ViewerCameraState): NonNullable<ViewerCameraState['viewPlane']> | null {
  if (!isValidViewerCamera(saved)) return null;
  if (saved.viewPlane) return saved.viewPlane;
  if (!saved.lock2dView) return null;
  const direction = saved.position.map((value, index) => value - saved.focalPoint[index]);
  const length = Math.hypot(...direction);
  const axis = direction.findIndex(value => Math.abs(value / length) >= 1 - 1e-12);
  return axis === 0 ? 'yz' : axis === 1 ? 'xz' : axis === 2 ? 'xy' : null;
}

export function resolveViewerPlane(savedPlane: ViewerCameraState['viewPlane'], defaultPlane: NonNullable<ViewerCameraState['viewPlane']>): NonNullable<ViewerCameraState['viewPlane']> {
  return savedPlane ?? defaultPlane;
}

/** Call only after the saved frame's content hash and coordinates have been verified. */
export function applyViewerCamera(camera: ViewerCameraPort, saved: ViewerCameraState): boolean {
  if (!isValidViewerCamera(saved) || !camera.setParallelProjection || !camera.setParallelScale || !camera.setViewAngle
    || (saved.clippingRange && !camera.setClippingRange)) return false;
  camera.setPosition(...saved.position); camera.setFocalPoint(...saved.focalPoint); camera.setViewUp(...saved.viewUp);
  camera.setParallelProjection(saved.parallelProjection); camera.setParallelScale(saved.parallelScale);
  camera.setViewAngle(saved.viewAngle);
  if (saved.clippingRange) camera.setClippingRange?.(...saved.clippingRange);
  return true;
}
