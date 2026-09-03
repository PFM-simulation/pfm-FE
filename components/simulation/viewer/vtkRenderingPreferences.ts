export const VTK_RENDERING_BACKEND_PREFERENCES = ['auto', 'webgl', 'webgpu'] as const;
export const VTK_GEOMETRY_DETAIL_OPTIONS = ['performance', 'balanced', 'quality', 'original'] as const;
export const VTK_RENDER_RESOLUTION_SCALES = [0.5, 0.75, 1] as const;

export type VtkRenderingBackendPreference = (typeof VTK_RENDERING_BACKEND_PREFERENCES)[number];
export type VtkResolvedRenderingBackend = 'WebGL' | 'WebGPU';
export type VtkGeometryDetail = (typeof VTK_GEOMETRY_DETAIL_OPTIONS)[number];
export type VtkRenderResolutionScale = (typeof VTK_RENDER_RESOLUTION_SCALES)[number];

export interface VtkRenderingSupport {
  webgl: boolean;
  webgpu: boolean;
}

export const DEFAULT_VTK_RENDERING_BACKEND_PREFERENCE: VtkRenderingBackendPreference = 'auto';
export const DEFAULT_VTK_GEOMETRY_DETAIL: VtkGeometryDetail = 'balanced';
export const DEFAULT_VTK_RENDER_RESOLUTION_SCALE: VtkRenderResolutionScale = 1;

const VTK_GEOMETRY_POINT_BUDGETS: Record<VtkGeometryDetail, number> = {
  performance: 75_000,
  balanced: 200_000,
  quality: 500_000,
  original: Number.MAX_SAFE_INTEGER,
};

export function normalizeVtkRenderingBackendPreference(
  value: unknown,
): VtkRenderingBackendPreference {
  return VTK_RENDERING_BACKEND_PREFERENCES.some(option => option === value)
    ? value as VtkRenderingBackendPreference
    : DEFAULT_VTK_RENDERING_BACKEND_PREFERENCE;
}

export function normalizeVtkGeometryDetail(value: unknown): VtkGeometryDetail {
  return VTK_GEOMETRY_DETAIL_OPTIONS.some(option => option === value)
    ? value as VtkGeometryDetail
    : DEFAULT_VTK_GEOMETRY_DETAIL;
}

export function normalizeVtkRenderResolutionScale(value: unknown): VtkRenderResolutionScale {
  return VTK_RENDER_RESOLUTION_SCALES.some(option => option === value)
    ? value as VtkRenderResolutionScale
    : DEFAULT_VTK_RENDER_RESOLUTION_SCALE;
}

/** Resolves a usable renderer while honoring explicit choices whenever the browser supports them. */
export function resolveVtkRenderingBackend(
  preference: VtkRenderingBackendPreference,
  support: VtkRenderingSupport,
): VtkResolvedRenderingBackend {
  if (preference === 'webgpu' && support.webgpu) return 'WebGPU';
  if (preference === 'webgl' && support.webgl) return 'WebGL';
  if (preference === 'auto' && support.webgpu) return 'WebGPU';
  if (support.webgl) return 'WebGL';

  return support.webgpu ? 'WebGPU' : 'WebGL';
}

/** Returns the rendering-only structured sampling budget; analysis continues to label sampled data. */
export function getVtkGeometryPointBudget(detail: VtkGeometryDetail): number {
  return VTK_GEOMETRY_POINT_BUDGETS[detail];
}
