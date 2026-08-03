export const VISUALIZATION_COLORMAPS = ['coolwarm', 'viridis', 'jet', 'grayscale'] as const;

export type VisualizationColormap = (typeof VISUALIZATION_COLORMAPS)[number];

// 아래 값 집합은 백엔드 계약이 정하므로 API 계층(lib/api/visualizations)이 소유한다.
// UI 는 여기서 재노출한 것을 사용해 계약 값이 한 곳에서만 정의되게 유지한다.
export {
  VISUALIZATION_CAMERA_PRESETS,
  VISUALIZATION_REPRESENTATIONS,
  VISUALIZATION_SCALAR_RANGE_MODES,
  VISUALIZATION_VIEW_ANGLES,
  type VisualizationCameraPreset,
  type VisualizationRepresentation,
  type VisualizationScalarRangeMode,
  type VisualizationViewAngle,
} from '@/lib/api/visualizations';
