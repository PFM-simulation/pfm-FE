'use client';

import { EvidenceFrameNotice } from '@/components/simulation/evidence/EvidenceFrameNotice';
import { useAnalysisEvidenceContext } from '@/components/simulation/evidence/AnalysisEvidenceContext';
import { useEvidenceFrameSelection } from '@/components/simulation/evidence/useEvidenceFrameSelection';

import { useViewerWorkspaceContext } from '../workbench/state/ViewerWorkspaceContext';
import { matchesSavedViewerFrame, restoreAnalysisTools } from '../workbench/state/viewerWorkspaceRestoration';
import { applyViewerCamera, captureViewerCamera, restoredViewerPlane, resolveViewerPlane } from '../workbench/state/viewerCameraState';
import { ViewerSnapshotsDialog } from '../workbench/state/ViewerSnapshotsDialog';
import { LiteratureComparisonDialog, type SimulationAppearanceCapture } from '../comparison/LiteratureComparisonDialog';
import { comparisonFrameCapture } from '../comparison/comparisonFrameCapture';
import { boundSimulationCapture } from '../comparison/comparisonImageCapture';

import { refreshVisualization } from './visualizationRefresh';

import { createScalarBarAutoLayout, type VtkScalarBarLayoutHelper } from './vtkScalarBarLayout';

import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  LineChart,
  Loader2,
  Lock,
  Maximize,
  Move,
  Orbit,
  Palette,
  Plus,
  RefreshCcw,
  Save,
  RotateCcw,
  RotateCw,
  Sigma,
  SkipBack,
  SkipForward,
  Trash2,
  Unlock,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { CustomFieldSelector } from '@/components/simulation/viewer/CustomFieldSelector';
import { InterfaceOverlayLegend } from './InterfaceOverlayLegend';
import { getAuthSessionEpoch } from '@/lib/authSessionEvents';
import { ResultScaleBar } from './ResultScaleBar';
import { profileDirectionArrow } from './profileDirectionArrow';
import { useResultCoordinateUnit } from './useResultCoordinateUnit';
import { resultScaleBar, paintResultScaleBar, type ScaleProjection } from '@/lib/resultScaleBar';
import { captureResultRenderedFrame } from './resultRenderedFrame';
import { useViewedVisualizationPreview } from './useViewedVisualizationPreview';
import { isViewedPreviewVisible } from './viewedPreviewCapture';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { AnalysisWorkspace, AnalysisLegacyContent, AnalysisShortcuts, LineProfileShortcut } from './analysis/AnalysisWorkspace';
import { useAnalysisWorkspace } from './analysis/useAnalysisWorkspace';
import { useVtkRequestCache } from './VtkRequestCache';
import { useSidebarDownload } from './downloads/useSidebarDownload';
import { createIntegratedDataSource } from './downloads/integratedDataSource';
import { createVtkDataSources } from './downloads/vtkDataSources';
import { SidebarDownloadDialog } from './downloads/SidebarDownloadDialog';
import { IntegratedDataDownloadButton } from './downloads/IntegratedDataDownloadButton';
import { VisualizationDownloadAvailabilityProvider } from './downloads/VisualizationDownloadAvailability';
import { IntegratedChartsButton } from './integrated/IntegratedChartsButton';
import { createOriginalVtkSource } from './downloads/vtkOriginalSource';
import { useAnalysisActors } from './analysis/useAnalysisActors';
import type { AnalysisType, LegacyAnalysisType } from './analysis/analysisTypes';
import { useToast } from '@/hooks/use-toast';
import { isActiveJobStatus, type JobStatus } from '@/lib/api/jobs';
import { cn } from '@/lib/utils';

import { useMobileWorkbenchPresentation } from '../workbench/useMobileWorkbenchPresentation';
import { AnalysisChartFrame } from './AnalysisChartFrame';
import { useWorkbenchKeyboardShortcuts } from '../workbench/useWorkbenchKeyboardShortcuts';
import { usePersistentWorkbenchDisclosure } from '../workbench/usePersistentWorkbenchDisclosure';
import { WORKBENCH_DISCLOSURE_KEYS } from '../workbench/workbenchPreferencesStorage';
import { MobileViewerChoice } from './MobileViewerChoice';
import { Box } from 'lucide-react';
import { VtkViewerToolbar } from './VtkViewerToolbar';
import { ProfileResolutionControl } from './ProfileResolutionControl';
import { VtkProbeCursorPreview } from './VtkProbeCursorPreview';
import {
  VtkProfileCursorGuide,
  type VtkProfileCursorGuideStage,
} from './VtkProfileCursorGuide';
import { VtkScalarBarInteractionOverlay } from './VtkScalarBarInteractionOverlay';
import { VtkScalarBarSettingsPanel } from './VtkScalarBarSettingsPanel';
import { VtkTimestepTimeline } from './VtkTimestepTimeline';
import { VtkToolHelpPreview } from './VtkToolHelpPreview';
import { updateVtkLookupTable, updateVtkPhaseIdLookupTable, type VtkColorTransferFunctionInstance } from './vtkLookupTable';
import {
  VtkTimestepLoadingOverlay,
  shouldShowVtkTimestepLoadingOverlay,
} from './VtkTimestepLoadingOverlay';
import {
  useVtkTimestepCache,
} from './useVtkTimestepCache';
import { useVtkPhysicalTimeCatalog } from './useVtkPhysicalTimeCatalog';
import {
  useVtkSupplementalFieldCache,
} from './useVtkSupplementalFieldCache';
import {
  useVtkAnalysisTimestepContents,
  type VtkAnalysisTimestepContent,
} from './useVtkAnalysisTimestepContent';
import { useVtkTimestepLoadFailureNotification } from './useVtkTimestepLoadFailureNotification';
import {
  buildPointProbeResult,
  computeHistogram,
  computeMassCheckFromSamples,
  computePhaseFractionsFromSamples,
  computeRoiStatistics,
  createTimeAnalysisSample,
  createRenderableScalarRange,
  findNearestPointId,
  getPointCoordinate,
  getGridIndexBounds,
  getVtkLineProfileSamplingMethod,
  getScalarArray,
  mergeScalarRanges,
  prepareNearestPointLookup,
  sampleLineProfile,
  selectTimeAnalysisTimesteps,
  type CachedVtkModel,
  type ScalarRangeMode,
  type VtkHistogramResult,
  type VtkLineProfileSample,
  type VtkRoiRange,
  type VtkSummaryStatistics,
  type VtkTimeAnalysisRange,
  type VtkTimeAnalysisRangeError,
} from './vtkAnalysis';
import {
  VTK_PROFILE_DEFAULT_RESOLUTION,
  getVtkProfileResolutionMetrics,
  type VtkProfileSamplingPattern,
} from './vtkProfileResolution';
import {
  CUSTOM_VTK_COLOR_MAP_ID,
  DEFAULT_CUSTOM_COLOR_STOPS,
  DEFAULT_VTK_COLOR_LEGEND_LAYOUT,
  DEFAULT_VTK_COLOR_MAP_ID,
  DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS,
  VTK_COLOR_MAP_TEMPLATES,
  buildCustomColorMap,
  getResponsiveColorLegendLayout,
  getMobileColorLegendLayout,
  getResponsiveScalarBarTextMetrics,
  getColorLegendTicks,
  getVtkPhaseIdDisplayRange,
  getVtkPhaseIdLegendTicks,
  getColorMapTemplate,
  isVtkPhaseIdField,
  resolveElectricPotentialColorMapTransition,
  toVtkScalarBarBox,
  type VtkColorMapDefinition,
  type VtkColorLegendLayout,
  type VtkColorLegendViewport,
  type VtkColorStopInput,
  type VtkScalarBarTextSettings,
} from './vtkColorMaps';
import {
  buildRectilinearPointCloud,
  type VtkPhysicalTimeMetadata,
  type VtkRectilinearPointCloud,
} from './vtkRectilinearPointCloud';
import {
  buildCustomFieldPointCloud,
  isCustomFieldSelection,
  parseCustomFieldSelection,
} from './vtkCustomField';
import {
  getElectricPotentialMetadataField,
  isElectricPotentialField,
} from './electricPotentialSource';
import {
  buildCameraAxisOverlayVectors,
  type VtkCameraAxisOverlayVector,
} from './vtkCameraAxes';
import {
  getDirectTimestepInputHint,
  getDirectTimestepMax,
  parseDirectTimestepInput,
} from './vtkTimestepInput';
import { detachStaleFieldActors } from './vtkFieldTransition';
import {
  installVtkViewerInteractionController,
  type VtkMouseInteractionMode,
  type VtkTouchGestureInteractor,
  type VtkViewerInteractionController,
} from './vtkMobileGestureController';
import {
  buildVtkGroundPlaneDefinition,
  getVtkGridCameraPosition,
  getVtkGridViewAxes,
  resolveVtkGridViewPlane,
  type VtkGridConfiguration,
  type VtkGridViewPlane,
} from './vtkGridPlaceholder';
import type { VtkCacheStrategy } from './vtkCachePreferences';
import {
  getVtkGeometryPointBudget,
  type VtkGeometryDetail,
  type VtkResolvedRenderingBackend,
  type VtkRenderResolutionScale,
} from './vtkRenderingPreferences';

const DEFAULT_VIEWER_BACKGROUND_COLOR = '#f3f4f6';
const DEFAULT_VIEWER_BACKGROUND_RGB: [number, number, number] = [
  243 / 255,
  244 / 255,
  246 / 255,
];
const VTK_VIEWER_MODEL_CACHE_LIMIT = 32;
const VTK_VIEWPORT_FIT_PADDING = 1.02;
const DEFAULT_PROFILE_LINE_COLOR = '#f97316';
const FALLBACK_PROFILE_LINE_RGB: [number, number, number] = [0.976, 0.451, 0.086];
const INITIAL_GROUND_PLANE_COLOR_RGB: [number, number, number] = [0.12, 0.2, 0.3];
const DEFAULT_ANALYSIS_SERIES_COLORS = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#9333ea',
  '#f97316',
  '#0891b2',
  '#be123c',
];

type VtkRenderMode = 'points' | 'surface' | 'wireframe';
type VtkProfileLineStyle = 'solid' | 'dashed' | 'dotted';
type VtkToolHelpId = 'colorMap' | 'range' | 'probe' | 'profile' | 'stats' | 'time' | 'export';


const VTK_TIME_ANALYSIS_RANGE_ERROR_KEYS: Record<VtkTimeAnalysisRangeError, string> = {
  'empty-catalog': 'simulation2.vtk.timeRangeEmptyCatalog',
  'invalid-start': 'simulation2.vtk.timeRangeInvalidStart',
  'invalid-end': 'simulation2.vtk.timeRangeInvalidEnd',
  'invalid-stride': 'simulation2.vtk.timeRangeInvalidStride',
  'start-after-end': 'simulation2.vtk.timeRangeStartAfterEnd',
};

const DEFAULT_VTK_RENDER_MODE: VtkRenderMode = 'surface';
const VTK_RENDER_MODE_OPTIONS: Array<{ value: VtkRenderMode; label: string; labelKey: string }> = [
  { value: 'points', label: 'Points', labelKey: 'simulation2.vtk.renderMode.points' },
  { value: 'surface', label: 'Surface', labelKey: 'simulation2.vtk.renderMode.surface' },
  { value: 'wireframe', label: 'Wireframe', labelKey: 'simulation2.vtk.renderMode.wireframe' },
];

const VTK_PROFILE_LINE_STYLE_OPTIONS: Array<{ value: VtkProfileLineStyle; label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
];

const VTK_TOOL_HELP_CONTENT: Record<VtkToolHelpId, {
  title: string;
  description: string;
  steps: string[];
  note?: string;
}> = {
  colorMap: {
    title: '컬러맵 사용법',
    description: '현재 scalar 값을 화면 색상으로 매핑하는 도구입니다.',
    steps: [
      '템플릿을 선택하면 현재 적용 scalar range에 맞춰 색상이 즉시 바뀝니다.',
      '사용자 지정을 선택하면 색상 스톱의 의미 이름, 색상, scalar 위치를 함께 조절할 수 있습니다.',
      '각 색상 스톱은 적용된 scalar 값과 낮은 값/중간 값/높은 값 같은 위치 의미를 함께 보여줍니다.',
      '하단 범례는 적용된 scalar range에서 각 색상 위치가 뜻하는 의미와 수치를 보여줍니다.',
    ],
  },
  range: {
    title: 'Range 사용법',
    description: '색상 매핑과 범례에 사용할 scalar 범위를 정합니다.',
    steps: [
      'Auto Current는 현재 timestep의 scalar 최솟값과 최댓값을 사용합니다.',
      'Cached Global은 현재 캐시된 timestep window의 scalar 범위를 합쳐 사용합니다.',
      'Manual은 Min과 Max를 직접 입력한 뒤 Apply를 눌러 적용합니다.',
    ],
    note: 'Manual range는 Min이 Max보다 작아야 적용됩니다.',
  },
  probe: {
    title: 'Probe 사용법',
    description: '포인터 위치의 값을 미리 보고 클릭한 좌표를 확정합니다.',
    steps: [
      '뷰어 canvas에 포인터를 올리면 crosshair와 함께 현재 view plane에서 가장 가까운 point의 좌표와 선택 scalar 값을 미리 보여줍니다.',
      '원하는 point를 클릭하면 우측 panel에 x/y/z 좌표와 i/j/k grid 좌표를 확정해 표시합니다.',
      '같은 point에 포함된 다른 scalar 배열 값도 함께 표시됩니다.',
      'Probe CSV 버튼으로 마지막 probe 결과를 내려받을 수 있습니다.',
    ],
  },
  profile: {
    title: 'Profile 사용법',
    description: '두 지점 사이의 scalar 변화를 선 형태로 샘플링합니다.',
    steps: [
      '데스크톱에서는 Profile 탭을 연 뒤 뷰어 위에서 1번 키로 시작점, 2번 키로 끝점을 지정합니다. 모바일에서는 뷰어를 차례로 탭합니다.',
      '시작점을 지정하면 포인터까지 이어지는 선분 미리보기가 표시되며, 2번 키를 누르면 현재 위치를 끝점으로 확정합니다.',
      'line 색상과 모양을 선택하면 뷰어에서 두 지점을 잇는 선분 표시가 즉시 바뀝니다.',
      'Sampling pattern은 ParaView Plot Over Line처럼 Uniform, Cell Boundaries, Segment Centers 중에서 선택합니다.',
      'Uniform의 Resolution은 선분 구간 수이며 sample points는 Resolution + 1입니다. 나머지 pattern은 격자 교차점에서 sample 수를 자동 결정합니다.',
      'Point data는 포함 cell에서 보간하고 cell data는 포함 cell 값을 사용합니다. 축소된 render sample은 nearest-point fallback을 표시합니다.',
      '그래프 위에 마우스를 올리면 가까운 샘플의 x/y 값을 확인하고, 아래 표에서 전체 값을 비교합니다.',
      'Clear는 선택한 시작점과 끝점을 초기화하고, Profile CSV는 결과를 내려받습니다.',
    ],
  },
  stats: {
    title: 'Stats 사용법',
    description: '현재 timestep scalar의 분포와 ROI 통계를 계산합니다.',
    steps: [
      'Histogram bins는 histogram 구간 수를 정합니다.',
      '왼쪽 영역은 현재 scalar 전체의 hover 가능한 histogram과 요약 통계를 보여줍니다.',
      '오른쪽 ROI 입력은 i/j/k 최소값과 최대값으로 분석 범위를 제한합니다.',
      'I, J, K 버튼은 해당 축의 전체 grid 범위를 빠르게 채웁니다.',
      'Histogram CSV와 ROI CSV로 계산 결과를 내려받을 수 있습니다.',
    ],
    note: 'NaN 또는 Infinity 값은 통계에서 invalid count로 분리됩니다.',
  },
  time: {
    title: 'Time 사용법',
    description: '사용자가 지정한 timestep 범위와 그래프 간격으로 시간 방향 지표를 계산합니다.',
    steps: [
      '시작 timestep과 종료 timestep을 선택하고 그래프 간격을 적용합니다. 간격 1은 모든 timestep을 사용합니다.',
      'Phase fraction은 현재 field가 0~1 범위 phase 값으로 판단될 때 평균 fraction을 표시합니다.',
      'Mass check는 선택 범위의 첫 timestep을 기준으로 point-average 변화를 비교합니다.',
      '뷰어 상단에는 결과에 기록된 물리 시간을 표시합니다.',
      'threshold % 값은 Mass check 상태 판단에 사용하는 허용 오차입니다.',
      'Phase CSV와 Mass CSV로 각 시계열 계산 결과를 내려받을 수 있습니다.',
    ],
    note: '분석에 필요한 timestep만 공용 캐시에서 우선 읽으며, 일반 뷰어의 timestep 이동 간격에는 영향을 주지 않습니다.',
  },
  export: {
    title: 'Export 사용법',
    description: '현재 화면과 분석 결과를 파일로 저장합니다.',
    steps: [
      'PNG는 현재 카메라 각도, zoom, 컬러맵, range, 배경색이 반영된 화면을 저장합니다.',
      'Scalar CSV는 현재 timestep point별 scalar 값을 저장합니다.',
      'Probe CSV는 마지막 probe 결과가 있을 때 활성화됩니다.',
      'Line CSV는 line profile 시작점과 끝점이 선택된 뒤 활성화됩니다.',
    ],
  },
};

const VTK_TOOL_HELP_CONTENT_EN: typeof VTK_TOOL_HELP_CONTENT = {
  colorMap: {
    title: 'How to use Color Map',
    description: 'Maps the current scalar values to colors in the viewer.',
    steps: [
      'Choose a template to immediately update colors for the active scalar range.',
      'Choose Custom to edit color stops, meaning labels, colors, and scalar positions together.',
      'Each color stop shows both the applied scalar value and a position meaning such as low, middle, or high range.',
      'The legend shows what each color position means within the applied scalar range.',
    ],
  },
  range: {
    title: 'How to use Range',
    description: 'Sets the scalar range used by color mapping and the legend.',
    steps: [
      'Auto Current uses the scalar minimum and maximum from the current timestep.',
      'Cached Global combines scalar ranges from the currently cached timestep window.',
      'Manual applies the range after you enter Min and Max and press Apply.',
    ],
    note: 'Manual range is applied only when Min is less than Max.',
  },
  probe: {
    title: 'How to use Probe',
    description: 'Preview values under the pointer and confirm a coordinate with a click.',
    steps: [
      'Hover the viewer canvas to preview the nearest point coordinates and selected scalar value beside the crosshair.',
      'Click the desired point to keep its x/y/z and i/j/k grid coordinates in the right panel.',
      'Values from other scalar arrays at the same point are shown together.',
      'Use Probe CSV to download the latest probe result.',
    ],
  },
  profile: {
    title: 'How to use Profile',
    description: 'Samples scalar changes between two points as a line profile.',
    steps: [
      'On desktop, open Profile and point at the viewer: press 1 for the start and 2 for the end. On mobile, tap the viewer twice.',
      'After setting the start, a live segment follows the pointer. Press 2 to commit the current location as the end.',
      'Changing the line color or style immediately updates the segment shown in the viewer.',
      'Choose Uniform, Cell Boundaries, or Segment Centers, matching the sampling patterns in ParaView Plot Over Line.',
      'For Uniform, Resolution is the segment count and sample points equal Resolution plus one. The other patterns derive their sample count from grid intersections.',
      'Point data is interpolated in the containing cell, while cell data uses the containing-cell value. Reduced render samples show a nearest-point fallback.',
      'Hover the chart to inspect nearby x/y values, and compare all values in the table below.',
      'Clear resets the selected start and end points, and Profile CSV downloads the result.',
    ],
  },
  stats: {
    title: 'How to use Stats',
    description: 'Calculates distribution and ROI statistics for the current timestep scalar.',
    steps: [
      'Histogram bins controls the number of histogram buckets.',
      'The left area shows an interactive histogram and summary statistics for the current scalar.',
      'The right ROI inputs limit the analysis range by i/j/k minimum and maximum values.',
      'The I, J, and K buttons quickly fill the full grid range for that axis.',
      'Use Histogram CSV and ROI CSV to download calculated results.',
    ],
    note: 'NaN or Infinity values are separated as invalid counts in statistics.',
  },
  time: {
    title: 'How to use Time',
    description: 'Calculates time-direction metrics for a user-selected timestep range and graph interval.',
    steps: [
      'Choose the start and end timesteps, then apply a graph interval. Interval 1 uses every timestep.',
      'Phase fraction is shown when the current field appears to be a phase value in the 0 to 1 range.',
      'Mass check compares point-average changes against the first timestep in the selected range.',
      'The viewer header shows the physical time recorded with the result.',
      'The threshold % value is the tolerance used for Mass check status.',
      'Use Phase CSV and Mass CSV to download each time-series result.',
    ],
    note: 'Only the selected analysis samples are demand-loaded through the shared cache. This does not restore a general viewer timestep interval control.',
  },
  export: {
    title: 'How to use Export',
    description: 'Saves the current view and analysis results to files.',
    steps: [
      'PNG saves the current camera angle, zoom, color map, range, and background color.',
      'Scalar CSV saves scalar values for each point in the current timestep.',
      'Probe CSV is enabled when the latest probe result exists.',
      'Line CSV is enabled after line profile start and end points are selected.',
    ],
  },
};

export interface VtkResultViewerProps {
  sessionId?: string | null;
  resultId: string;
  jobId?: string | null;
  jobStatus: JobStatus | null;
  fieldName: string;
  initialGrid?: VtkGridConfiguration | null;
  initialTimestep?: number | null;
  requestedTimestep?: number | null;
  cacheStrategy?: VtkCacheStrategy;
  /** Hover previews load only their selected frame instead of prefetching adjacent frames. */
  prefetchTimesteps?: boolean;
  geometryDetail?: VtkGeometryDetail;
  renderingBackend?: VtkResolvedRenderingBackend;
  renderResolutionScale?: VtkRenderResolutionScale;
  fieldsAvailable: string[];
  externalLoadingLabel?: string | null;
  onFieldChange: (fieldName: string) => void;
  onFirstTimestepLoaded?: () => void;
  onCurrentTimestepChange?: (timestep: number | null) => void;
  onCurrentTimestepRendered?: (timestep: number) => void;
  onRenderedFrameChange?: (frame: ResultRenderedFrame | null) => void;
  onCurrentTimestepLoadError?: (timestep: number) => void;
  onTimestepCatalogChange?: (timesteps: number[]) => void;
  onExternalLoadingError?: () => void;
  preferExternalTools?: boolean;
  toolsPortalElement?: HTMLElement | null;
  statusPortalElement?: HTMLElement | null;
  viewerChromePortalElement?: HTMLElement | null;
  toolbarStartContent?: React.ReactNode;
  showViewerChrome?: boolean;
  keyboardShortcutsEnabled?: boolean;
  /** Hide canvas controls without changing the VTK scene, toolbar or external tools. Defaults to visible. */
  isViewerUiVisible?: boolean;
  showAnalysisShortcuts?: boolean;
  fillContainer?: boolean;
}

interface EditableVtkColorStop extends VtkColorStopInput {
  id: string;
}

interface VtkPointerPosition {
  clientX: number;
  clientY: number;
}

interface VtkViewerPointerCandidate {
  model: VtkRectilinearPointCloud;
  pointId: number;
  coordinate: [number, number, number];
}

export interface VtkScene {
  genericRenderWindow: VtkGenericRenderWindowInstance;
  interactionController: VtkViewerInteractionController;
  mapper: VtkMapperInstance;
  actor: VtkActorInstance;
  initialGridMapper: VtkMapperInstance;
  initialGridActor: VtkActorInstance;
  profileLineMapper: VtkMapperInstance;
  profileLineActor: VtkActorInstance;
  profileStartMapper: VtkMapperInstance;
  profileStartActor: VtkActorInstance;
  scalarBarActor: VtkScalarBarActorInstance;
  runtime: VtkRuntime;
  actorAdded: boolean;
  initialGridActorAdded: boolean;
  profileLineActorAdded: boolean;
  profileStartActorAdded: boolean;
  scalarBarActorAdded: boolean;
  renderingBackend: VtkResolvedRenderingBackend;
  pipelineSettleFrameId: number | null;
  ready: boolean;
  disposed: boolean;
}

interface VtkViewerModelCacheEntry {
  source: Parameters<typeof buildRectilinearPointCloud>[0];
  model: VtkRectilinearPointCloud;
}

interface VtkDeletable {
  delete?: () => void;
  isDeleted?: () => boolean;
}

interface VtkRenderWindowInstance extends VtkDeletable {
  captureImages?: (format?: string, opts?: { resetCamera?: boolean }) => Array<Promise<string>>;
  render: () => void;
}

interface VtkApiSpecificRenderWindowInstance {
  displayToWorld?: (
    x: number,
    y: number,
    z: number,
    renderer: VtkRendererInstance,
  ) => number[];
  getCanvas?: () => HTMLCanvasElement | null;
  getInitialized?: () => boolean;
  getSize?: () => [number, number];
  initialize?: () => void;
  onInitialized?: (callback: () => void) => { unsubscribe: () => void };
  setSize?: (width: number, height: number) => void;
}

type VtkPropInstance = VtkDeletable;

interface VtkRendererInstance {
  addActor: (actor: VtkPropInstance) => void;
  computeVisiblePropBounds: () => [number, number, number, number, number, number];
  getActiveCamera: () => VtkCameraInstance;
  removeActor: (actor: VtkPropInstance) => void;
  resetCamera: (bounds?: [number, number, number, number, number, number]) => void;
  resetCameraClippingRange: (bounds?: [number, number, number, number, number, number]) => void;
  setBackground: (red: number, green: number, blue: number, alpha?: number) => boolean | void;
  setUseShadows?: (useShadows: boolean) => boolean | void;
}

interface VtkCameraInstance {
  getParallelProjection?: () => boolean;
  getParallelScale?: () => number;
  getViewAngle?: () => number;
  getClippingRange?: () => number[];
  getFocalPoint: () => [number, number, number];
  getPosition: () => [number, number, number];
  getViewUp: () => [number, number, number];
  orthogonalizeViewUp: () => void;
  setFocalPoint: (x: number, y: number, z: number) => boolean;
  setParallelProjection?: (parallelProjection: boolean) => boolean;
  setParallelScale?: (parallelScale: number) => boolean;
  setViewAngle?: (angle: number) => boolean;
  setClippingRange?: (near: number, far: number) => boolean;
  setPosition: (x: number, y: number, z: number) => boolean;
  setViewUp: (x: number, y: number, z: number) => boolean;
}

interface VtkGenericRenderWindowInstance extends VtkDeletable {
  setContainer: (container: HTMLElement) => void;
  resize: () => void;
  getApiSpecificRenderWindow?: () => VtkApiSpecificRenderWindowInstance;
  getInteractor: () => VtkTouchGestureInteractor;
  getRenderer: () => VtkRendererInstance;
  getRenderWindow: () => VtkRenderWindowInstance;
}

interface VtkMapperInstance extends VtkDeletable {
  setInputConnection: (connection: unknown) => void;
  setInputData: (polyData: VtkPolyDataInstance) => void;
  setColorByArrayName?: (name: string) => void;
  setColorModeToMapScalars: () => void;
  setColorModeToDirectScalars: () => void;
  setLookupTable: (lookupTable: VtkColorTransferFunctionInstance) => void;
  setScalarVisibility: (visible: boolean) => void;
  setScalarModeToUsePointData: () => void;
  setScalarRange: (min: number, max: number) => void;
  setUseLookupTableScalarRange: (useLookupTableScalarRange: boolean) => void;
}

interface VtkActorProperty {
  setColor?: (red: number, green: number, blue: number) => boolean | void;
  setEdgeVisibility?: (visible: boolean) => boolean | void;
  setLineWidth?: (width: number) => boolean | void;
  setLighting?: (enabled: boolean) => boolean | void;
  setOpacity?: (opacity: number) => boolean | void;
  setPointSize?: (size: number) => void;
  setRepresentationToPoints?: () => void;
  setRepresentationToSurface?: () => void;
  setRepresentationToWireframe?: () => void;
}

interface VtkActorInstance extends VtkPropInstance {
  setVisibility?: (visible: boolean) => void;
  setMapper: (mapper: VtkMapperInstance) => void;
  getProperty: () => VtkActorProperty;
}

interface VtkScalarBarTickHelper {
  getLastTickBounds: () => [number, number];
  setTicks: (ticks: number[]) => void;
  setTickStrings: (tickStrings: string[]) => void;
}


interface VtkScalarBarActorInstance extends VtkPropInstance {
  getAxisTextStyle: () => Record<string, unknown>;
  getAxisTitlePixelOffset: () => number;
  getBoxPosition: () => [number, number];
  getBoxSize: () => [number, number];
  getTickLabelPixelOffset: () => number;
  getTickTextStyle: () => Record<string, unknown>;
  setAutoLayout: (autoLayout: (helper: VtkScalarBarLayoutHelper) => void) => boolean | void;
  setAxisLabel: (axisLabel: string) => boolean | void;
  setAxisTitlePixelOffset: (offset: number) => boolean | void;
  setAxisTextStyle: (style: Record<string, unknown>) => boolean | void;
  setBoxPosition: (position: [number, number]) => boolean | void;
  setBoxSize: (size: [number, number]) => boolean | void;
  setDrawAboveRangeSwatch: (visible: boolean) => boolean | void;
  setDrawBelowRangeSwatch: (visible: boolean) => boolean | void;
  setDrawNanAnnotation: (visible: boolean) => boolean | void;
  setGenerateTicks: (
    generateTicks: (helper: VtkScalarBarTickHelper) => void,
  ) => boolean | void;
  setOrientationToVertical: () => boolean | void;
  setOrientationToHorizontal: () => boolean | void;
  setScalarsToColors: (lookupTable: VtkColorTransferFunctionInstance) => boolean | void;
  setTickLabelPixelOffset: (offset: number) => boolean | void;
  setTickTextStyle: (style: Record<string, unknown>) => boolean | void;
  setVisibility: (visible: boolean) => boolean | void;
}

interface VtkPointsInstance extends VtkDeletable {
  setData: (values: Float32Array, numberOfComponents: number) => void;
}

interface VtkCellArrayInstance {
  setData: (values: Uint32Array) => void;
}

interface VtkPointDataInstance {
  setScalars: (scalars: unknown) => void;
}

interface VtkPolyDataInstance extends VtkDeletable {
  setPoints: (points: VtkPointsInstance) => void;
  getVerts: () => VtkCellArrayInstance;
  getLines: () => VtkCellArrayInstance;
  getPolys: () => VtkCellArrayInstance;
  getPointData: () => VtkPointDataInstance;
  modified?: () => void;
}

interface VtkPlaneSourceInstance extends VtkDeletable {
  getOutputPort: () => unknown;
}

interface VtkFactory<TInstance> {
  newInstance: (options?: unknown) => TInstance;
}

interface VtkRuntime {
  vtkActor: VtkFactory<VtkActorInstance>;
  vtkColorTransferFunction: VtkFactory<VtkColorTransferFunctionInstance>;
  vtkDataArray: VtkFactory<unknown>;
  vtkGenericRenderWindow: VtkFactory<VtkGenericRenderWindowInstance>;
  vtkMapper: VtkFactory<VtkMapperInstance>;
  vtkPlaneSource: VtkFactory<VtkPlaneSourceInstance>;
  vtkPoints: VtkFactory<VtkPointsInstance>;
  vtkPolyData: VtkFactory<VtkPolyDataInstance>;
  vtkScalarBarActor: VtkFactory<VtkScalarBarActorInstance>;
}

let vtkRuntimePromise: Promise<VtkRuntime> | null = null;

function getDefaultExport<T>(module: { default: T }): T {
  return module.default;
}

function loadVtkRuntime(): Promise<VtkRuntime> {
  if (!vtkRuntimePromise) {
    vtkRuntimePromise = Promise.all([
      import('@kitware/vtk.js/Rendering/Profiles/Geometry'),
      import('@kitware/vtk.js/Rendering/Core/Actor'),
      import('@kitware/vtk.js/Rendering/Core/ColorTransferFunction'),
      import('@kitware/vtk.js/Rendering/Core/ScalarBarActor'),
      import('@kitware/vtk.js/Common/Core/DataArray'),
      import('@kitware/vtk.js/Rendering/Misc/GenericRenderWindow'),
      import('@kitware/vtk.js/Rendering/Core/Mapper'),
      import('@kitware/vtk.js/Filters/Sources/PlaneSource'),
      import('@kitware/vtk.js/Common/Core/Points'),
      import('@kitware/vtk.js/Common/DataModel/PolyData'),
    ]).then(async ([
      ,
      actorModule,
      colorTransferFunctionModule,
      scalarBarActorModule,
      dataArrayModule,
      genericRenderWindowModule,
      mapperModule,
      planeSourceModule,
      pointsModule,
      polyDataModule,
    ]) => {
      await import('./vtkWebGpuUnlitMapper');

      return {
        vtkActor: getDefaultExport(actorModule) as unknown as VtkFactory<VtkActorInstance>,
        vtkColorTransferFunction: getDefaultExport(colorTransferFunctionModule) as unknown as VtkFactory<VtkColorTransferFunctionInstance>,
        vtkScalarBarActor: getDefaultExport(scalarBarActorModule) as unknown as VtkFactory<VtkScalarBarActorInstance>,
        vtkDataArray: getDefaultExport(dataArrayModule) as unknown as VtkFactory<unknown>,
        vtkGenericRenderWindow: getDefaultExport(genericRenderWindowModule) as unknown as VtkFactory<VtkGenericRenderWindowInstance>,
        vtkMapper: getDefaultExport(mapperModule) as unknown as VtkFactory<VtkMapperInstance>,
        vtkPlaneSource: getDefaultExport(planeSourceModule) as unknown as VtkFactory<VtkPlaneSourceInstance>,
        vtkPoints: getDefaultExport(pointsModule) as unknown as VtkFactory<VtkPointsInstance>,
        vtkPolyData: getDefaultExport(polyDataModule) as unknown as VtkFactory<VtkPolyDataInstance>,
      };
    });
  }

  return vtkRuntimePromise;
}

function createVertexCells(pointCount: number): Uint32Array {
  const values = new Uint32Array(pointCount * 2);
  for (let index = 0; index < pointCount; index += 1) {
    values[index * 2] = 1;
    values[index * 2 + 1] = index;
  }
  return values;
}

function findNearestTimestep(timesteps: number[], value: number | null): number | null {
  if (value === null || timesteps.length === 0) return null;
  return timesteps.reduce((nearest, timestep) => (
    Math.abs(timestep - value) < Math.abs(nearest - value) ? timestep : nearest
  ), timesteps[0]);
}

function moveTimestepByIndex(timesteps: number[], current: number | null, delta: number): number | null {
  if (timesteps.length === 0) return null;
  const currentIndex = Math.max(0, timesteps.indexOf(current ?? timesteps[0]));
  const nextIndex = Math.min(timesteps.length - 1, Math.max(0, currentIndex + delta));
  return timesteps[nextIndex];
}

function createPolyData(
  model: VtkRectilinearPointCloud,
  runtime: VtkRuntime,
  renderMode: VtkRenderMode,
) {
  const polyData = runtime.vtkPolyData.newInstance();
  const points = runtime.vtkPoints.newInstance();
  points.setData(model.points, 3);
  polyData.setPoints(points);
  applyRenderModeToPolyData(polyData, renderMode, model);

  if (model.scalars && model.scalarName) {
    const scalars = runtime.vtkDataArray.newInstance({
      name: model.displayColors ? 'interfaceDisplayRGBA' : model.scalarName,
      values: model.displayColors ?? model.scalars,
      numberOfComponents: model.displayColors ? 4 : 1,
    });
    polyData.getPointData().setScalars(scalars);
  }

  return polyData;
}

function createInitialGroundPlaneSource(
  runtime: VtkRuntime,
): VtkPlaneSourceInstance {
  return runtime.vtkPlaneSource.newInstance(buildVtkGroundPlaneDefinition());
}

function applyInitialGroundPlaneStyle(actor: VtkActorInstance) {
  const property = actor.getProperty();
  property.setRepresentationToSurface?.();
  property.setColor?.(...INITIAL_GROUND_PLANE_COLOR_RGB);
  property.setEdgeVisibility?.(false);
  property.setOpacity?.(0.72);
  property.setLighting?.(false);
}

function interpolateCoordinate(
  start: [number, number, number],
  end: [number, number, number],
  ratio: number,
): [number, number, number] {
  return [
    start[0] + (end[0] - start[0]) * ratio,
    start[1] + (end[1] - start[1]) * ratio,
    start[2] + (end[2] - start[2]) * ratio,
  ];
}

function appendLineSegment(
  pointValues: number[],
  lineCellValues: number[],
  start: [number, number, number],
  end: [number, number, number],
) {
  const pointIndex = pointValues.length / 3;
  pointValues.push(start[0], start[1], start[2], end[0], end[1], end[2]);
  lineCellValues.push(2, pointIndex, pointIndex + 1);
}

function createProfileLineSegments(style: VtkProfileLineStyle): Array<[number, number]> {
  if (style === 'solid') return [[0, 1]];

  const segmentCount = style === 'dashed' ? 12 : 28;
  const visibleRatio = style === 'dashed' ? 0.58 : 0.18;

  return Array.from({ length: segmentCount }, (_, segmentIndex) => {
    const segmentStart = segmentIndex / segmentCount;
    const segmentEnd = Math.min(1, segmentStart + visibleRatio / segmentCount);
    return [segmentStart, segmentEnd] as [number, number];
  });
}

function hasDistinctProfileCoordinates(
  start: [number, number, number] | null,
  end: [number, number, number] | null,
): boolean {
  if (!start || !end) return false;
  return Math.hypot(
    end[0] - start[0],
    end[1] - start[1],
    end[2] - start[2],
  ) > Number.EPSILON;
}

function createProfileLinePolyData(
  start: [number, number, number],
  end: [number, number, number],
  style: VtkProfileLineStyle,
  runtime: VtkRuntime,
  arrowLength?: number,
): VtkPolyDataInstance | null {
  if (!hasDistinctProfileCoordinates(start, end)) return null;

  const pointValues: number[] = [];
  const lineCellValues: number[] = [];
  createProfileLineSegments(style).forEach(([segmentStart, segmentEnd]) => {
    appendLineSegment(
      pointValues,
      lineCellValues,
      interpolateCoordinate(start, end, segmentStart),
      interpolateCoordinate(start, end, segmentEnd),
    );
  });

  const arrow = profileDirectionArrow(start, end, arrowLength);
  const arrowOffset = pointValues.length / 3;
  pointValues.push(...arrow.points);
  const polyData = runtime.vtkPolyData.newInstance();
  const points = runtime.vtkPoints.newInstance();
  points.setData(new Float32Array(pointValues), 3);
  polyData.setPoints(points);
  polyData.getLines().setData(new Uint32Array(lineCellValues));
  polyData.getPolys().setData(new Uint32Array(arrow.polygons.map((value, index) => index % 4 === 0 ? value : value + arrowOffset)));

  return polyData;
}

function createProfileStartPolyData(
  start: [number, number, number],
  bounds: [number, number, number, number, number, number],
  runtime: VtkRuntime,
): VtkPolyDataInstance {
  const extent = Math.max(
    bounds[1] - bounds[0],
    bounds[3] - bounds[2],
    bounds[5] - bounds[4],
  );
  const radius = Number.isFinite(extent) && extent > 0 ? extent * 0.018 : 0.018;
  const polyData = runtime.vtkPolyData.newInstance();
  const points = runtime.vtkPoints.newInstance();
  points.setData(new Float32Array([
    start[0] + radius, start[1], start[2],
    start[0] - radius, start[1], start[2],
    start[0], start[1] + radius, start[2],
    start[0], start[1] - radius, start[2],
    start[0], start[1], start[2] + radius,
    start[0], start[1], start[2] - radius,
  ]), 3);
  polyData.setPoints(points);
  polyData.getPolys().setData(new Uint32Array([
    3, 0, 2, 4, 3, 2, 1, 4, 3, 1, 3, 4, 3, 3, 0, 4,
    3, 2, 0, 5, 3, 1, 2, 5, 3, 3, 1, 5, 3, 0, 3, 5,
  ]));
  return polyData;
}

function toFiniteVector3(values: number[] | null | undefined): [number, number, number] | null {
  if (!values || values.length < 3) return null;
  const vector: [number, number, number] = [values[0], values[1], values[2]];

  return vector.every(value => Number.isFinite(value)) ? vector : null;
}

function getCanvasDisplayPosition(
  event: VtkPointerPosition,
  apiSpecificRenderWindow: VtkApiSpecificRenderWindowInstance,
  container: HTMLDivElement,
): { x: number; y: number } | null {
  const canvas = apiSpecificRenderWindow.getCanvas?.() ?? container.querySelector('canvas');
  if (!canvas) return null;

  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const renderWindowSize = apiSpecificRenderWindow.getSize?.();
  const framebufferWidth = renderWindowSize?.[0] ?? canvas.width;
  const framebufferHeight = renderWindowSize?.[1] ?? canvas.height;
  if (framebufferWidth <= 0 || framebufferHeight <= 0) return null;

  return {
    x: ((event.clientX - rect.left) / rect.width) * framebufferWidth,
    y: ((rect.bottom - event.clientY) / rect.height) * framebufferHeight,
  };
}

function projectPointerToViewPlaneBounds(
  event: VtkPointerPosition,
  bounds: [number, number, number, number, number, number],
  container: HTMLDivElement,
  viewPlane: VtkGridViewPlane,
): [number, number, number] | null {
  const rect = container.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const normalizedX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  const normalizedY = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
  const { horizontalAxis, verticalAxis, normalAxis } = getVtkGridViewAxes(viewPlane);
  const horizontalBounds = [bounds[horizontalAxis * 2], bounds[(horizontalAxis * 2) + 1]];
  const verticalBounds = [bounds[verticalAxis * 2], bounds[(verticalAxis * 2) + 1]];
  const normalBounds = [bounds[normalAxis * 2], bounds[(normalAxis * 2) + 1]];
  const world: [number, number, number] = [0, 0, 0];
  world[horizontalAxis] = horizontalBounds[0]
    + ((horizontalBounds[1] - horizontalBounds[0]) * normalizedX);
  world[verticalAxis] = verticalBounds[1]
    - ((verticalBounds[1] - verticalBounds[0]) * normalizedY);
  world[normalAxis] = (normalBounds[0] + normalBounds[1]) / 2;

  return world;
}

function intersectLineWithViewPlane(
  near: [number, number, number],
  far: [number, number, number],
  bounds: [number, number, number, number, number, number],
  viewPlane: VtkGridViewPlane,
): [number, number, number] | null {
  const { normalAxis } = getVtkGridViewAxes(viewPlane);
  const planeCoordinate = (
    bounds[normalAxis * 2] + bounds[(normalAxis * 2) + 1]
  ) / 2;
  const normalDirection = far[normalAxis] - near[normalAxis];
  if (Math.abs(normalDirection) <= Number.EPSILON) return null;

  const ratio = (planeCoordinate - near[normalAxis]) / normalDirection;
  const world: [number, number, number] = [
    near[0] + ((far[0] - near[0]) * ratio),
    near[1] + ((far[1] - near[1]) * ratio),
    near[2] + ((far[2] - near[2]) * ratio),
  ];
  world[normalAxis] = planeCoordinate;

  return world.every(value => Number.isFinite(value)) ? world : null;
}

function projectPointerToCurrentViewPlane(
  event: VtkPointerPosition,
  scene: VtkScene,
  model: VtkRectilinearPointCloud,
  container: HTMLDivElement,
  viewPlane: VtkGridViewPlane,
): [number, number, number] | null {
  const apiSpecificRenderWindow = scene.genericRenderWindow.getApiSpecificRenderWindow?.();
  if (!apiSpecificRenderWindow?.displayToWorld) {
    return projectPointerToViewPlaneBounds(
      event,
      model.bounds,
      container,
      viewPlane,
    );
  }

  const displayPosition = getCanvasDisplayPosition(event, apiSpecificRenderWindow, container);
  if (!displayPosition) return null;

  const renderer = scene.genericRenderWindow.getRenderer();
  const near = toFiniteVector3(
    apiSpecificRenderWindow.displayToWorld(displayPosition.x, displayPosition.y, 0, renderer),
  );
  const far = toFiniteVector3(
    apiSpecificRenderWindow.displayToWorld(displayPosition.x, displayPosition.y, 1, renderer),
  );
  if (!near || !far) return null;

  return intersectLineWithViewPlane(near, far, model.bounds, viewPlane);
}

function removeProfileLineFromScene(scene: VtkScene) {
  if (!scene.profileLineActorAdded) return;
  scene.genericRenderWindow.getRenderer().removeActor(scene.profileLineActor);
  scene.profileLineActorAdded = false;
}

function removeProfileStartFromScene(scene: VtkScene) {
  if (!scene.profileStartActorAdded) return;
  scene.genericRenderWindow.getRenderer().removeActor(scene.profileStartActor);
  scene.profileStartActorAdded = false;
}

function getEffectiveRenderMode(
  renderMode: VtkRenderMode,
  model: VtkRectilinearPointCloud | null,
): VtkRenderMode {
  if (renderMode === 'points') return 'points';
  return model && model.surfaceCellCount > 0 ? renderMode : 'points';
}

function applyRenderModeToPolyData(
  polyData: VtkPolyDataInstance,
  renderMode: VtkRenderMode,
  model: VtkRectilinearPointCloud,
) {
  const effectiveRenderMode = getEffectiveRenderMode(renderMode, model);

  if (effectiveRenderMode === 'points') {
    polyData.getPolys().setData(new Uint32Array());
    polyData.getVerts().setData(createVertexCells(model.pointCount));
  } else {
    polyData.getVerts().setData(new Uint32Array());
    polyData.getPolys().setData(model.surfaceCells);
  }
  polyData.modified?.();
}

function applyRenderModeToActor(
  actor: VtkActorInstance,
  renderMode: VtkRenderMode,
  model: VtkRectilinearPointCloud | null,
) {
  const property = actor.getProperty();
  const effectiveRenderMode = getEffectiveRenderMode(renderMode, model);
  property.setLighting?.(false);

  if (effectiveRenderMode === 'surface') {
    if (property.setRepresentationToSurface) {
      property.setRepresentationToSurface();
    } else {
      property.setRepresentationToPoints?.();
    }
    property.setPointSize?.(1);
    return;
  }

  if (effectiveRenderMode === 'wireframe') {
    if (property.setRepresentationToWireframe) {
      property.setRepresentationToWireframe();
    } else {
      property.setRepresentationToPoints?.();
    }
    property.setPointSize?.(1);
    return;
  }

  property.setRepresentationToPoints?.();
  property.setPointSize?.(model?.sampled ? 2 : 3);
}

function applyProfileLineStyleToActor(actor: VtkActorInstance, color: string) {
  const property = actor.getProperty();
  const [red, green, blue] = parseHexColorToNormalizedRgb(color, FALLBACK_PROFILE_LINE_RGB);
  property.setColor?.(red, green, blue);
  property.setLineWidth?.(4);
  property.setPointSize?.(1);
  property.setLighting?.(false);
}

function applyProfileStartStyleToActor(actor: VtkActorInstance) {
  const property = actor.getProperty();
  property.setColor?.(1, 1, 1);
  property.setRepresentationToSurface?.();
  property.setLighting?.(false);
}

function generateScalarBarTicks(helper: VtkScalarBarTickHelper) {
  const ticks = getColorLegendTicks(helper.getLastTickBounds());
  helper.setTicks(ticks.map(tick => tick.value));
  helper.setTickStrings(ticks.map(tick => tick.valueLabel));
}

function generatePhaseIdScalarBarTicks(helper: VtkScalarBarTickHelper) {
  const ticks = getVtkPhaseIdLegendTicks(helper.getLastTickBounds());
  helper.setTicks(ticks.map(tick => tick.value));
  helper.setTickStrings(ticks.map(tick => tick.valueLabel));
}

function generateMobileScalarBarTicks(helper: VtkScalarBarTickHelper) {
  const ticks = getColorLegendTicks(helper.getLastTickBounds(), 3);
  helper.setTicks(ticks.map(tick => tick.value));
  helper.setTickStrings(ticks.map(tick => tick.valueLabel));
}

function getScalarBarFontColor(backgroundColor: string): '#000000' | '#ffffff' {
  const [red, green, blue] = parseHexColorToNormalizedRgb(
    backgroundColor,
    DEFAULT_VIEWER_BACKGROUND_RGB,
  );
  const luminance = (0.2126 * red) + (0.7152 * green) + (0.0722 * blue);
  return luminance >= 0.58 ? '#000000' : '#ffffff';
}

function syncProfileLineActor(
  scene: VtkScene,
  polyDataReference: { current: VtkPolyDataInstance | null },
  start: [number, number, number] | null,
  end: [number, number, number] | null,
  style: VtkProfileLineStyle,
  color: string,
): boolean {
  const camera = scene.genericRenderWindow.getRenderer().getActiveCamera();
  const height = scene.genericRenderWindow.getApiSpecificRenderWindow?.().getCanvas?.()?.clientHeight ?? 0;
  const parallelScale = camera.getParallelScale?.() ?? 0;
  const arrowLength = camera.getParallelProjection?.() && height > 0 && parallelScale > 0
    ? 28 * parallelScale / height : undefined;
  const nextPolyData = start && end
    ? createProfileLinePolyData(start, end, style, scene.runtime, arrowLength)
    : null;

  polyDataReference.current?.delete?.();
  polyDataReference.current = nextPolyData;

  if (!nextPolyData) {
    removeProfileLineFromScene(scene);
    return false;
  }

  scene.profileLineMapper.setInputData(nextPolyData);
  scene.profileLineMapper.setScalarVisibility(false);
  applyProfileLineStyleToActor(scene.profileLineActor, color);

  if (!scene.profileLineActorAdded) {
    scene.genericRenderWindow.getRenderer().addActor(scene.profileLineActor);
    scene.profileLineActorAdded = true;
  }

  return true;
}

function syncProfileStartActor(
  scene: VtkScene,
  polyDataReference: { current: VtkPolyDataInstance | null },
  start: [number, number, number] | null,
  bounds: [number, number, number, number, number, number] | null,
) {
  const nextPolyData = start && bounds
    ? createProfileStartPolyData(start, bounds, scene.runtime)
    : null;
  polyDataReference.current?.delete?.();
  polyDataReference.current = nextPolyData;

  if (!nextPolyData) {
    removeProfileStartFromScene(scene);
    return;
  }

  scene.profileStartMapper.setInputData(nextPolyData);
  if (!scene.profileStartActorAdded) {
    scene.genericRenderWindow.getRenderer().addActor(scene.profileStartActor);
    scene.profileStartActorAdded = true;
  }
}

function isProfileShortcutBlockedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.matches(
    'input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"])',
  ) || target.closest([
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[role="button"]',
    '[role="link"]',
    '[role="combobox"]',
    '[role="menuitem"]',
    '[role="option"]',
    '[role="slider"]',
    '[role="spinbutton"]',
  ].join(', ')) !== null;
}

function applyScalarBarTextStyle(
  scalarBarActor: VtkScalarBarActorInstance,
  backgroundColor: string,
  viewport: VtkColorLegendViewport | null,
  settings: VtkScalarBarTextSettings,
) {
  const automaticFontColor = getScalarBarFontColor(backgroundColor);
  const textMetrics = getResponsiveScalarBarTextMetrics(viewport, settings);
  scalarBarActor.setAxisTextStyle({
    fontColor: settings.fieldNameFontColor ?? automaticFontColor,
    fontFamily: 'sans-serif',
    fontSize: textMetrics.axisFontSize,
    fontStyle: 'normal',
  });
  scalarBarActor.setTickTextStyle({
    fontColor: settings.valueFontColor ?? automaticFontColor,
    fontFamily: 'monospace',
    fontSize: textMetrics.tickFontSize,
    fontStyle: 'normal',
  });
}

function applyScalarBarLayout(
  scalarBarActor: VtkScalarBarActorInstance,
  layout: VtkColorLegendLayout,
  horizontal = false,
) {
  const scalarBarBox = horizontal ? { position: [(layout.left * 2) - 1, 1 - ((layout.top + layout.height) * 2)] as [number, number], size: [layout.width * 2, layout.height * 2] as [number, number] } : toVtkScalarBarBox(layout);
  scalarBarActor.setBoxPosition(scalarBarBox.position);
  scalarBarActor.setBoxSize(scalarBarBox.size);
}


function configureScalarBarActor(
  scalarBarActor: VtkScalarBarActorInstance,
  backgroundColor: string,
  layout: VtkColorLegendLayout,
  viewport: VtkColorLegendViewport | null,
  textSettings: VtkScalarBarTextSettings,
) {
  scalarBarActor.setOrientationToVertical();
  scalarBarActor.setAxisTitlePixelOffset(6);
  scalarBarActor.setTickLabelPixelOffset(6);
  scalarBarActor.setAutoLayout(createScalarBarAutoLayout(scalarBarActor));
  scalarBarActor.setGenerateTicks(generateScalarBarTicks);
  scalarBarActor.setDrawNanAnnotation(false);
  scalarBarActor.setDrawBelowRangeSwatch(false);
  scalarBarActor.setDrawAboveRangeSwatch(false);
  applyScalarBarLayout(scalarBarActor, layout);
  applyScalarBarTextStyle(scalarBarActor, backgroundColor, viewport, textSettings);
  scalarBarActor.setVisibility(false);
}

export function applyColorMapToScene(
  scene: VtkScene,
  model: VtkRectilinearPointCloud,
  colorMap: VtkColorMapDefinition,
  activeLookupTableRef: React.MutableRefObject<VtkColorTransferFunctionInstance | null>,
  scalarRangeOverride?: [number, number] | null,
  mobileLegend = false,
) {
  if (model.displayColors) {
    scene.mapper.setColorModeToDirectScalars();
    scene.mapper.setScalarModeToUsePointData();
    scene.mapper.setColorByArrayName?.('interfaceDisplayRGBA');
    scene.mapper.setScalarVisibility(true);
    const interfaceRange = model.interfaceOverlay && model.scalars
      ? createRenderableScalarRange(getVtkPhaseIdDisplayRange(model.scalarRange))
      : null;
    if (interfaceRange && model.scalars && model.interfaceOverlay) {
      const lookupTable = updateVtkPhaseIdLookupTable(
        scene.runtime.vtkColorTransferFunction,
        activeLookupTableRef.current,
        interfaceRange,
        model.scalars,
      );
      activeLookupTableRef.current = lookupTable;
      scene.scalarBarActor.setScalarsToColors(lookupTable);
      scene.scalarBarActor.setGenerateTicks(generatePhaseIdScalarBarTicks);
      scene.scalarBarActor.setAxisLabel(model.interfaceOverlay.baseField);
      scene.scalarBarActor.setVisibility(true);
    } else {
      scene.scalarBarActor.setVisibility(false);
    }
    return;
  }
  const isPhaseId = isVtkPhaseIdField(model.scalarName);
  const scalarRange = createRenderableScalarRange(
    isPhaseId ? getVtkPhaseIdDisplayRange(model.scalarRange) : scalarRangeOverride ?? model.scalarRange,
  );
  if (!model.scalars || !scalarRange) {
    scene.scalarBarActor.setVisibility(false);
    // Hidden scalar-bar mappers may still retain this scene's lookup table.
    scene.mapper.setScalarVisibility(false);
    return;
  }

  const lookupTable = isPhaseId
    ? updateVtkPhaseIdLookupTable(scene.runtime.vtkColorTransferFunction, activeLookupTableRef.current, scalarRange, model.scalars)
    : updateVtkLookupTable(scene.runtime.vtkColorTransferFunction, activeLookupTableRef.current, colorMap, scalarRange);
  activeLookupTableRef.current = lookupTable;

  scene.mapper.setLookupTable(lookupTable);
  scene.mapper.setUseLookupTableScalarRange(true);
  scene.mapper.setColorModeToMapScalars();
  scene.mapper.setScalarModeToUsePointData();
  if (model.scalarName) {
    scene.mapper.setColorByArrayName?.(model.scalarName);
  }
  scene.mapper.setScalarVisibility(true);
  scene.mapper.setScalarRange(...scalarRange);
  scene.scalarBarActor.setScalarsToColors(lookupTable);
  scene.scalarBarActor.setGenerateTicks(isPhaseId
    ? generatePhaseIdScalarBarTicks
    : mobileLegend ? generateMobileScalarBarTicks : generateScalarBarTicks);
  const scalarLabel = model.scalarName ?? 'Scalar';
  scene.scalarBarActor.setAxisLabel(mobileLegend && scalarLabel.length > 26 ? `${scalarLabel.slice(0, 23)}...` : scalarLabel);
  scene.scalarBarActor.setVisibility(true);
}

function isValidBounds(bounds: [number, number, number, number, number, number]): boolean {
  return bounds.every(value => Number.isFinite(value))
    && bounds[0] <= bounds[1]
    && bounds[2] <= bounds[3]
    && bounds[4] <= bounds[5];
}

/** Returns the physical center of a VTK grid bounds tuple. */
function getGridBoundsCenter(
  bounds: [number, number, number, number, number, number],
): [number, number, number] {
  return [
    (bounds[0] + bounds[1]) / 2,
    (bounds[2] + bounds[3]) / 2,
    (bounds[4] + bounds[5]) / 2,
  ];
}

function setCameraToViewPlane(
  bounds: [number, number, number, number, number, number],
  camera: VtkCameraInstance,
  viewPlane: VtkGridViewPlane,
) {
  const center = getGridBoundsCenter(bounds);
  const spans = [
    Math.max(bounds[1] - bounds[0], 1),
    Math.max(bounds[3] - bounds[2], 1),
    Math.max(bounds[5] - bounds[4], 1),
  ];
  const { verticalAxis } = getVtkGridViewAxes(viewPlane);
  const cameraDistance = Math.max(...spans) * 2;
  const cameraPosition = getVtkGridCameraPosition(center, cameraDistance, viewPlane);
  const viewUp: [number, number, number] = [0, 0, 0];
  viewUp[verticalAxis] = 1;

  camera.setFocalPoint(...center);
  camera.setPosition(...cameraPosition);
  camera.setViewUp(...viewUp);
  camera.setParallelProjection?.(true);
  camera.orthogonalizeViewUp();
}

function normalizeViewUpForPlane(
  viewUp: [number, number, number],
  viewPlane: VtkGridViewPlane,
): [number, number, number] {
  const { horizontalAxis, verticalAxis } = getVtkGridViewAxes(viewPlane);
  const horizontalValue = Number.isFinite(viewUp[horizontalAxis]) ? viewUp[horizontalAxis] : 0;
  const verticalValue = Number.isFinite(viewUp[verticalAxis]) ? viewUp[verticalAxis] : 1;
  const length = Math.hypot(horizontalValue, verticalValue);
  const normalizedViewUp: [number, number, number] = [0, 0, 0];
  if (length <= Number.EPSILON) {
    normalizedViewUp[verticalAxis] = 1;
    return normalizedViewUp;
  }

  normalizedViewUp[horizontalAxis] = horizontalValue / length;
  normalizedViewUp[verticalAxis] = verticalValue / length;
  return normalizedViewUp;
}

function getViewportFitParallelScale(
  bounds: [number, number, number, number, number, number],
  viewportSize: [number, number] | null,
  viewPlane: VtkGridViewPlane,
): number {
  const { horizontalAxis, verticalAxis } = getVtkGridViewAxes(viewPlane);
  const spans = [
    Math.max(bounds[1] - bounds[0], 0),
    Math.max(bounds[3] - bounds[2], 0),
    Math.max(bounds[5] - bounds[4], 0),
  ];
  const viewportWidth = viewportSize?.[0] ?? 0;
  const viewportHeight = viewportSize?.[1] ?? 0;
  const viewportAspect = viewportWidth > 0 && viewportHeight > 0
    ? viewportWidth / viewportHeight
    : 1;
  const parallelScale = Math.max(
    spans[verticalAxis] / 2,
    spans[horizontalAxis] / (2 * viewportAspect),
  );

  return parallelScale > Number.EPSILON
    ? parallelScale * VTK_VIEWPORT_FIT_PADDING
    : 1;
}

function orientCameraToViewPlane(
  genericRenderWindow: VtkGenericRenderWindowInstance,
  viewPlane: VtkGridViewPlane,
  gridBounds?: [number, number, number, number, number, number],
) {
  const renderer = genericRenderWindow.getRenderer();
  const bounds = gridBounds ?? renderer.computeVisiblePropBounds();
  if (!isValidBounds(bounds)) {
    renderer.resetCamera();
    return;
  }

  const camera = renderer.getActiveCamera();
  setCameraToViewPlane(bounds, camera, viewPlane);
  renderer.resetCamera(bounds);
  renderer.resetCameraClippingRange(bounds);
  setCameraToViewPlane(bounds, camera, viewPlane);
  const viewportSize = genericRenderWindow.getApiSpecificRenderWindow?.().getSize?.() ?? null;
  camera.setParallelScale?.(getViewportFitParallelScale(bounds, viewportSize, viewPlane));
  renderer.resetCameraClippingRange(bounds);
}

function constrainCameraToViewPlaneAxis(
  renderer: VtkRendererInstance,
  viewPlane: VtkGridViewPlane,
) {
  const bounds = renderer.computeVisiblePropBounds();
  const camera = renderer.getActiveCamera();
  const currentFocalPoint = camera.getFocalPoint();
  const focalPoint: [number, number, number] = currentFocalPoint.every(Number.isFinite)
    ? [...currentFocalPoint]
    : isValidBounds(bounds)
      ? getGridBoundsCenter(bounds)
      : [0, 0, 0];
  const position = camera.getPosition();
  const distance = Math.hypot(
    position[0] - focalPoint[0],
    position[1] - focalPoint[1],
    position[2] - focalPoint[2],
  );
  const fallbackDistance = isValidBounds(bounds)
    ? Math.max(bounds[1] - bounds[0], bounds[3] - bounds[2], bounds[5] - bounds[4], 1) * 2
    : 1;
  const cameraDistance = Number.isFinite(distance) && distance > Number.EPSILON
    ? distance
    : fallbackDistance;
  const viewUp = normalizeViewUpForPlane(camera.getViewUp(), viewPlane);
  const cameraPosition = getVtkGridCameraPosition(focalPoint, cameraDistance, viewPlane);

  camera.setFocalPoint(focalPoint[0], focalPoint[1], focalPoint[2]);
  camera.setPosition(...cameraPosition);
  camera.setViewUp(...viewUp);
  camera.setParallelProjection?.(true);
  camera.orthogonalizeViewUp();

  if (isValidBounds(bounds)) {
    renderer.resetCameraClippingRange(bounds);
  }
}

function fitCameraToScreen(renderer: VtkRendererInstance) {
  const bounds = renderer.computeVisiblePropBounds();
  if (!isValidBounds(bounds)) {
    renderer.resetCamera();
    return;
  }
  renderer.resetCamera(bounds);
  renderer.resetCameraClippingRange(bounds);
}

function createDefaultEditableColorStops(): EditableVtkColorStop[] {
  return DEFAULT_CUSTOM_COLOR_STOPS.map((stop, index) => ({
    ...stop,
    id: `default-${index}`,
  }));
}

function sortEditableColorStops(stops: EditableVtkColorStop[]): EditableVtkColorStop[] {
  return [...stops].sort((left, right) => left.position - right.position);
}

function getNewStopPosition(stops: EditableVtkColorStop[]): number {
  const sortedStops = sortEditableColorStops(stops);
  if (sortedStops.length < 2) return 0.5;

  let largestGapStart = sortedStops[0].position;
  let largestGapEnd = sortedStops[1].position;
  for (let index = 1; index < sortedStops.length - 1; index += 1) {
    const currentGap = sortedStops[index + 1].position - sortedStops[index].position;
    const largestGap = largestGapEnd - largestGapStart;
    if (currentGap > largestGap) {
      largestGapStart = sortedStops[index].position;
      largestGapEnd = sortedStops[index + 1].position;
    }
  }

  return Math.round(((largestGapStart + largestGapEnd) / 2) * 100) / 100;
}

function getColorStopRangeMeaning(
  position: number,
  translate?: (key: string) => string,
): string {
  if (position <= 0.02) return translate?.('simulation2.vtk.colorStopMinReference') ?? 'Minimum value reference';
  if (position >= 0.98) return translate?.('simulation2.vtk.colorStopMaxReference') ?? 'Maximum value reference';
  if (position < 0.33) return translate?.('simulation2.vtk.colorStopLowRange') ?? 'Low value range';
  if (position < 0.67) return translate?.('simulation2.vtk.colorStopMidRange') ?? 'Middle value range';
  return translate?.('simulation2.vtk.colorStopHighRange') ?? 'High value range';
}

function getColorStopDisplayMeaning(
  stop: Pick<EditableVtkColorStop, 'label' | 'position'>,
  translate?: (key: string) => string,
): string {
  return stop.label?.trim() || getColorStopRangeMeaning(stop.position, translate);
}

function getColorStopScalarLabel(
  position: number,
  scalarRange: [number, number] | null,
  translate?: (key: string) => string,
): string {
  if (!scalarRange) return translate?.('simulation2.vtk.scalarRangePendingShort') ?? 'Range pending';
  const [min, max] = scalarRange;
  return formatAnalysisNumber(min + (max - min) * position);
}

function formatAnalysisNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1000 || abs < 0.001) return value.toExponential(3);
  return value.toFixed(abs < 1 ? 5 : 4).replace(/\.?0+$/, '');
}

type KnownPhysicalTimeUnit = NonNullable<VtkPhysicalTimeMetadata['unit']>;

const PHYSICAL_TIME_UNIT_SECONDS: Record<KnownPhysicalTimeUnit, number> = {
  ns: 1e-9,
  us: 1e-6,
  ms: 1e-3,
  s: 1,
  m: 60,
};

function getReadablePhysicalTimeUnit(seconds: number): KnownPhysicalTimeUnit {
  const abs = Math.abs(seconds);
  if (abs === 0) return 's';
  if (abs < 1e-6) return 'ns';
  if (abs < 1e-3) return 'us';
  if (abs < 1) return 'ms';
  if (abs < 60) return 's';
  return 'm';
}

function formatPhysicalTimeLabel(metadata: VtkPhysicalTimeMetadata | null | undefined, compact = false): string {
  if (compact && !metadata) return '-';
  if (compact && metadata && !metadata.unit) return formatAnalysisNumber(metadata.value);
  if (!metadata) return '메타데이터 없음';
  if (!metadata.unit) return `${formatAnalysisNumber(metadata.value)} (단위 없음)`;

  const seconds = metadata.value * PHYSICAL_TIME_UNIT_SECONDS[metadata.unit];
  const displayUnit = getReadablePhysicalTimeUnit(seconds);
  const displayValue = seconds / PHYSICAL_TIME_UNIT_SECONDS[displayUnit];
  return `${formatAnalysisNumber(displayValue)} ${displayUnit}`;
}

function formatPhysicalTimeTitle(metadata: VtkPhysicalTimeMetadata | null | undefined): string {
  if (!metadata) {
    return '결과에 물리 시간 정보가 없습니다.';
  }

  const originalUnit = metadata.unit ?? 'unit metadata 없음';
  return `원본 시간 값: ${formatAnalysisNumber(metadata.value)} ${originalUnit}`;
}

function formatCoordinate(coordinate: [number, number, number] | null | undefined): string {
  return coordinate ? coordinate.map(formatAnalysisNumber).join(', ') : '-';
}

function formatLineProfileSampleDetail(sample: VtkLineProfileSample): string {
  const coordinate = formatCoordinate(sample.coordinate);
  if (sample.samplingMethod === 'cell-interpolated') {
    return `interpolated from points ${sample.supportPointIds.join(', ')}, xyz ${coordinate}`;
  }
  if (sample.samplingMethod === 'containing-cell') {
    return `containing cell ${sample.pointId}, xyz ${coordinate}`;
  }
  return `nearest point ${sample.pointId}, xyz ${coordinate}`;
}

function safeFilenameSegment(value: string | number | null | undefined): string {
  return String(value ?? 'unknown')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'unknown';
}

function parseHexColorToNormalizedRgb(
  color: string,
  fallback: [number, number, number],
): [number, number, number] {
  const match = /^#([0-9a-fA-F]{6})$/.exec(color.trim());
  if (!match) return fallback;

  const value = match[1];
  return [
    parseInt(value.slice(0, 2), 16) / 255,
    parseInt(value.slice(2, 4), 16) / 255,
    parseInt(value.slice(4, 6), 16) / 255,
  ];
}

function parseFiniteNumber(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parsePositiveInteger(value: string, fallback: number, min: number, max: number): number {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function parseRoiRange(draft: Record<keyof VtkRoiRange, string>): VtkRoiRange | null {
  const iMin = parseFiniteNumber(draft.iMin);
  const iMax = parseFiniteNumber(draft.iMax);
  const jMin = parseFiniteNumber(draft.jMin);
  const jMax = parseFiniteNumber(draft.jMax);
  const kMin = parseFiniteNumber(draft.kMin);
  const kMax = parseFiniteNumber(draft.kMax);
  if (
    iMin === null || iMax === null
    || jMin === null || jMax === null
    || kMin === null || kMax === null
  ) {
    return null;
  }
  if (iMin > iMax || jMin > jMax || kMin > kMax) return null;
  return { iMin, iMax, jMin, jMax, kMin, kMax };
}

function rangeToDraft(range: VtkRoiRange): Record<keyof VtkRoiRange, string> {
  return {
    iMin: String(range.iMin),
    iMax: String(range.iMax),
    jMin: String(range.jMin),
    jMax: String(range.jMax),
    kMin: String(range.kMin),
    kMax: String(range.kMax),
  };
}

function StatisticsGrid({ stats }: { stats: VtkSummaryStatistics | null }) {
  const rows = [
    ['count', stats?.count],
    ['invalid', stats?.invalidCount],
    ['min', stats?.min],
    ['max', stats?.max],
    ['mean', stats?.mean],
    ['std', stats?.standardDeviation],
    ['sum', stats?.sum],
  ];

  return (
    <div className="overflow-hidden rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-background text-xs shadow-inner">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="grid grid-cols-[minmax(76px,0.8fr)_minmax(0,1.2fr)] border-b border-[var(--pfm-border,#e2e8f0)] last:border-0"
        >
          <span className="bg-[var(--pfm-surface-subtle,#f8fafc)] px-2 py-1.5 font-medium text-[var(--pfm-text-muted,#475569)]">{label}</span>
          <span className="px-2 py-1.5 text-right font-mono tabular-nums text-[var(--pfm-text,#0f172a)]">
            {formatAnalysisNumber(value as number | null | undefined)}
          </span>
        </div>
      ))}
    </div>
  );
}

interface AnalysisValueTableRow {
  id: string;
  x: string;
  y: string;
  xValue?: number;
  yValue?: number;
  detail?: string;
}

type AnalysisChartKind = 'bar' | 'line';

interface AnalysisPlotRow extends AnalysisValueTableRow {
  plotX: number;
  plotY: number;
}

interface AnalysisSeriesValueTableSeries {
  id: string;
  label: string;
  color: string;
  rows: AnalysisValueTableRow[];
}

interface AnalysisSeriesPlotRow extends AnalysisPlotRow {
  seriesId: string;
  seriesLabel: string;
  color: string;
}

const ANALYSIS_CHART_WIDTH = 320;
const ANALYSIS_CHART_HEIGHT = 156;
const ANALYSIS_CHART_PADDING = {
  top: 14,
  right: 10,
  bottom: 32,
  left: 46,
};

function createRenderableNumberRange(values: number[]): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min < max) return [min, max];

  const padding = Math.max(Math.abs(min) * 0.001, 0.000001);
  return [min - padding, max + padding];
}

function getSvgPointerX(
  event: React.PointerEvent<SVGSVGElement>,
): number | null {
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width <= 0) return null;

  return ((event.clientX - rect.left) / rect.width) * ANALYSIS_CHART_WIDTH;
}

function getNearestPlotRow(plotRows: AnalysisPlotRow[], pointerX: number): AnalysisPlotRow | null {
  if (plotRows.length === 0) return null;

  return plotRows.reduce((nearest, row) => (
    Math.abs(row.plotX - pointerX) < Math.abs(nearest.plotX - pointerX) ? row : nearest
  ), plotRows[0]);
}

function getNearestSeriesPlotRow(
  plotRows: AnalysisSeriesPlotRow[],
  pointerX: number,
  pointerY: number,
): AnalysisSeriesPlotRow | null {
  if (plotRows.length === 0) return null;

  return plotRows.reduce((nearest, row) => {
    const rowDistance = Math.hypot(row.plotX - pointerX, row.plotY - pointerY);
    const nearestDistance = Math.hypot(nearest.plotX - pointerX, nearest.plotY - pointerY);
    return rowDistance < nearestDistance ? row : nearest;
  }, plotRows[0]);
}

function getSvgPointerPosition(
  event: React.PointerEvent<SVGSVGElement>,
): { x: number; y: number } | null {
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  return {
    x: ((event.clientX - rect.left) / rect.width) * ANALYSIS_CHART_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * ANALYSIS_CHART_HEIGHT,
  };
}

function AnalysisHoverChart({
  rows,
  chartKind,
  xAxisLabel,
  yAxisLabel,
}: {
  rows: AnalysisValueTableRow[];
  chartKind: AnalysisChartKind;
  xAxisLabel: string;
  yAxisLabel: string;
}) {
  const [hoveredRow, setHoveredRow] = useState<AnalysisPlotRow | null>(null);
  const numericRows = rows
    .map((row, index) => ({
      ...row,
      xValue: row.xValue ?? index,
      yValue: row.yValue,
    }))
    .filter((row): row is AnalysisValueTableRow & { xValue: number; yValue: number } => (
      Number.isFinite(row.xValue) && Number.isFinite(row.yValue)
    ));
  if (numericRows.length === 0) return null;

  const plotWidth = ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.left - ANALYSIS_CHART_PADDING.right;
  const plotHeight = ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.top - ANALYSIS_CHART_PADDING.bottom;
  const [xMin, xMax] = createRenderableNumberRange(numericRows.map(row => row.xValue));
  const [yMin, yMax] = createRenderableNumberRange(numericRows.map(row => row.yValue));
  const xSpan = xMax - xMin;
  const ySpan = yMax - yMin;
  const plotRows = numericRows.map(row => ({
    ...row,
    plotX: ANALYSIS_CHART_PADDING.left + ((row.xValue - xMin) / xSpan) * plotWidth,
    plotY: ANALYSIS_CHART_PADDING.top + (1 - ((row.yValue - yMin) / ySpan)) * plotHeight,
  }));
  const linePoints = plotRows.map(row => `${row.plotX},${row.plotY}`).join(' ');
  const barSlotWidth = plotWidth / Math.max(1, plotRows.length);
  const barWidth = Math.max(2, barSlotWidth * 0.68);

  const chartContent = (showDots: boolean) => (
    <div className="min-w-0 shrink-0 overflow-hidden rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] px-2 py-2 shadow-inner">
      <div className="relative">
        <svg
          className="block h-auto w-full shrink-0 cursor-crosshair"
          width={ANALYSIS_CHART_WIDTH}
          height={ANALYSIS_CHART_HEIGHT}
          viewBox={`0 0 ${ANALYSIS_CHART_WIDTH} ${ANALYSIS_CHART_HEIGHT}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${xAxisLabel}와 ${yAxisLabel} 값 그래프`}
          onPointerMove={event => {
            const pointerX = getSvgPointerX(event);
            if (pointerX !== null) setHoveredRow(getNearestPlotRow(plotRows, pointerX));
          }}
          onPointerLeave={() => setHoveredRow(null)}
        >
          <line
            x1={ANALYSIS_CHART_PADDING.left}
            y1={ANALYSIS_CHART_PADDING.top}
            x2={ANALYSIS_CHART_PADDING.left}
            y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
            stroke="currentColor"
            strokeWidth="0.8"
            className="text-[var(--pfm-text-muted,#64748b)]"
          />
          <line
            x1={ANALYSIS_CHART_PADDING.left}
            y1={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
            x2={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
            y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
            stroke="currentColor"
            strokeWidth="0.8"
            className="text-[var(--pfm-text-muted,#64748b)]"
          />
          {[0, 0.5, 1].map(position => {
            const y = ANALYSIS_CHART_PADDING.top + position * plotHeight;
            const value = yMax - position * ySpan;

            return (
              <g key={position}>
                <line
                  x1={ANALYSIS_CHART_PADDING.left}
                  y1={y}
                  x2={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
                  y2={y}
                  stroke="currentColor"
                  strokeWidth="0.4"
                  className="text-[var(--pfm-border,#e2e8f0)]"
                />
                <text
                  x={ANALYSIS_CHART_PADDING.left - 4}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[9px]"
                >
                  {formatAnalysisNumber(value)}
                </text>
              </g>
            );
          })}
          <text
            x={ANALYSIS_CHART_PADDING.left}
            y={ANALYSIS_CHART_HEIGHT - 8}
            className="fill-slate-500 text-[9px]"
          >
            {plotRows[0]?.x}
          </text>
          <text
            x={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
            y={ANALYSIS_CHART_HEIGHT - 8}
            textAnchor="end"
            className="fill-slate-500 text-[9px]"
          >
            {plotRows[plotRows.length - 1]?.x}
          </text>
          {chartKind === 'bar' ? (
            plotRows.map(row => {
              const baseline = ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom;
              const height = Math.max(1, baseline - row.plotY);

              return (
                <rect
                  key={row.id}
                  x={row.plotX - barWidth / 2}
                  y={row.plotY}
                  width={barWidth}
                  height={height}
                  rx="1"
                  className={cn(
                    'fill-primary/60 transition-colors motion-reduce:transition-none',
                    hoveredRow?.id === row.id && 'fill-primary',
                  )}
                />
              );
            })
          ) : (
            <>
              {plotRows.length > 1 ? (
                <polyline
                  points={linePoints}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  vectorEffect="non-scaling-stroke"
                  className="text-primary"
                />
              ) : null}
              {showDots && plotRows.map(row => (
                <circle
                  key={row.id}
                  cx={row.plotX}
                  cy={row.plotY}
                  r={hoveredRow?.id === row.id ? 3.4 : 2.4}
                  vectorEffect="non-scaling-stroke"
                  className={cn(
                    'fill-background stroke-primary transition-all motion-reduce:transition-none',
                    hoveredRow?.id === row.id && 'fill-primary',
                  )}
                  strokeWidth="1.4"
                />
              ))}
            </>
          )}
          {hoveredRow ? (
            <g data-analysis-chart-transient="true">
              <line
                x1={hoveredRow.plotX}
                y1={ANALYSIS_CHART_PADDING.top}
                x2={hoveredRow.plotX}
                y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
                stroke="currentColor"
                strokeWidth="0.8"
                vectorEffect="non-scaling-stroke"
                className="text-primary/70"
              />
              {showDots && <circle
                cx={hoveredRow.plotX}
                cy={hoveredRow.plotY}
                r="3.8"
                vectorEffect="non-scaling-stroke"
                className="fill-primary stroke-background"
                strokeWidth="1.2"
              />}
            </g>
          ) : null}
        </svg>
        {hoveredRow ? (
          <div
            className="pointer-events-none absolute z-10 max-w-[220px] -translate-x-1/2 rounded border bg-background/95 px-2 py-1 text-xs shadow-sm"
            style={{
              left: `${(hoveredRow.plotX / ANALYSIS_CHART_WIDTH) * 100}%`,
              top: `${Math.max(0, ((hoveredRow.plotY / ANALYSIS_CHART_HEIGHT) * 100) - 4)}%`,
            }}
          >
            <div className="font-medium text-foreground">x: {hoveredRow.x}</div>
            <div className="font-mono text-primary">y: {hoveredRow.y}</div>
            {hoveredRow.detail ? (
              <div className="mt-0.5 text-muted-foreground">{hoveredRow.detail}</div>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="mt-1 grid grid-cols-1 gap-1 border-t border-[var(--pfm-border,#e2e8f0)] pt-1.5 text-[0.625rem] leading-4 text-[var(--pfm-text-muted,#64748b)] sm:grid-cols-2">
        <span>x: {xAxisLabel}</span>
        <span className="sm:text-right">y: {yAxisLabel}</span>
      </div>
    </div>
  );

  return (
    <AnalysisChartFrame showDotToggle={chartKind !== 'bar'} xAxisLabel={xAxisLabel} yAxisLabel={yAxisLabel}>
      {chartContent}
    </AnalysisChartFrame>
  );
}

function AnalysisMultiSeriesHoverChart({
  series,
  chartKind,
  xAxisLabel,
  yAxisLabel,
}: {
  series: AnalysisSeriesValueTableSeries[];
  chartKind: AnalysisChartKind;
  xAxisLabel: string;
  yAxisLabel: string;
}) {
  const [hoveredRow, setHoveredRow] = useState<AnalysisSeriesPlotRow | null>(null);
  const numericRows = series.flatMap((item, seriesIndex) => (
    item.rows
      .map((row, rowIndex) => ({
        ...row,
        seriesId: item.id,
        seriesLabel: item.label,
        seriesIndex,
        color: item.color,
        xValue: row.xValue ?? rowIndex,
        yValue: row.yValue,
      }))
      .filter((row): row is AnalysisValueTableRow & {
        seriesId: string;
        seriesLabel: string;
        seriesIndex: number;
        color: string;
        xValue: number;
        yValue: number;
      } => Number.isFinite(row.xValue) && Number.isFinite(row.yValue))
  ));
  if (numericRows.length === 0) return null;

  const plotWidth = ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.left - ANALYSIS_CHART_PADDING.right;
  const plotHeight = ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.top - ANALYSIS_CHART_PADDING.bottom;
  const [xMin, xMax] = createRenderableNumberRange(numericRows.map(row => row.xValue));
  const [yMin, yMax] = createRenderableNumberRange(numericRows.map(row => row.yValue));
  const xSpan = xMax - xMin;
  const ySpan = yMax - yMin;
  const seriesCount = Math.max(1, series.length);
  const maxRowsPerSeries = Math.max(1, ...series.map(item => item.rows.length));
  const estimatedBarSlotWidth = plotWidth / maxRowsPerSeries;
  const plotRows: AnalysisSeriesPlotRow[] = numericRows.map(row => {
    const basePlotX = ANALYSIS_CHART_PADDING.left + ((row.xValue - xMin) / xSpan) * plotWidth;
    const barOffset = chartKind === 'bar'
      ? ((row.seriesIndex - (seriesCount - 1) / 2) * estimatedBarSlotWidth * 0.18)
      : 0;

    return {
      ...row,
      plotX: basePlotX + barOffset,
      plotY: ANALYSIS_CHART_PADDING.top + (1 - ((row.yValue - yMin) / ySpan)) * plotHeight,
    };
  });
  const plotRowsBySeries = series.map(item => ({
    ...item,
    rows: plotRows
      .filter(row => row.seriesId === item.id)
      .sort((left, right) => (left.xValue ?? 0) - (right.xValue ?? 0)),
  }));
  const barSlotWidth = plotWidth / Math.max(1, Math.max(...plotRowsBySeries.map(item => item.rows.length)));
  const barWidth = Math.max(1.5, (barSlotWidth / seriesCount) * 0.72);

  const chartContent = (showDots: boolean) => (
    <div className="min-w-0 shrink-0 overflow-hidden rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] px-2 py-2 shadow-inner">
      <div className="relative">
        <svg
          className="block h-auto w-full shrink-0 cursor-crosshair"
          width={ANALYSIS_CHART_WIDTH}
          height={ANALYSIS_CHART_HEIGHT}
          viewBox={`0 0 ${ANALYSIS_CHART_WIDTH} ${ANALYSIS_CHART_HEIGHT}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${xAxisLabel}와 ${yAxisLabel} 다중 값 그래프`}
          onPointerMove={event => {
            const position = getSvgPointerPosition(event);
            if (position) setHoveredRow(getNearestSeriesPlotRow(plotRows, position.x, position.y));
          }}
          onPointerLeave={() => setHoveredRow(null)}
        >
          <line
            x1={ANALYSIS_CHART_PADDING.left}
            y1={ANALYSIS_CHART_PADDING.top}
            x2={ANALYSIS_CHART_PADDING.left}
            y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
            stroke="currentColor"
            strokeWidth="0.8"
            className="text-[var(--pfm-text-muted,#64748b)]"
          />
          <line
            x1={ANALYSIS_CHART_PADDING.left}
            y1={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
            x2={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
            y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
            stroke="currentColor"
            strokeWidth="0.8"
            className="text-[var(--pfm-text-muted,#64748b)]"
          />
          {[0, 0.5, 1].map(position => {
            const y = ANALYSIS_CHART_PADDING.top + position * plotHeight;
            const value = yMax - position * ySpan;

            return (
              <g key={position}>
                <line
                  x1={ANALYSIS_CHART_PADDING.left}
                  y1={y}
                  x2={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
                  y2={y}
                  stroke="currentColor"
                  strokeWidth="0.4"
                  className="text-[var(--pfm-border,#e2e8f0)]"
                />
                <text
                  x={ANALYSIS_CHART_PADDING.left - 4}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[9px]"
                >
                  {formatAnalysisNumber(value)}
                </text>
              </g>
            );
          })}
          <text
            x={ANALYSIS_CHART_PADDING.left}
            y={ANALYSIS_CHART_HEIGHT - 8}
            className="fill-slate-500 text-[9px]"
          >
            {formatAnalysisNumber(xMin)}
          </text>
          <text
            x={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
            y={ANALYSIS_CHART_HEIGHT - 8}
            textAnchor="end"
            className="fill-slate-500 text-[9px]"
          >
            {formatAnalysisNumber(xMax)}
          </text>
          {chartKind === 'bar' ? (
            plotRowsBySeries.flatMap(item => item.rows.map(row => {
              const baseline = ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom;
              const height = Math.max(1, baseline - row.plotY);

              return (
                <rect
                  key={`${item.id}-${row.id}`}
                  x={row.plotX - barWidth / 2}
                  y={row.plotY}
                  width={barWidth}
                  height={height}
                  rx="1"
                  fill={item.color}
                  opacity={hoveredRow?.seriesId === item.id && hoveredRow.id === row.id ? 1 : 0.62}
                />
              );
            }))
          ) : (
            plotRowsBySeries.map(item => (
              <g key={item.id}>
                {item.rows.length > 1 ? (
                  <polyline
                    points={item.rows.map(row => `${row.plotX},${row.plotY}`).join(' ')}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="1.8"
                    vectorEffect="non-scaling-stroke"
                  />
                ) : null}
                {showDots && item.rows.map(row => (
                  <circle
                    key={`${item.id}-${row.id}`}
                    cx={row.plotX}
                    cy={row.plotY}
                    r={hoveredRow?.seriesId === item.id && hoveredRow.id === row.id ? 3.4 : 2.4}
                    vectorEffect="non-scaling-stroke"
                    fill={hoveredRow?.seriesId === item.id && hoveredRow.id === row.id ? item.color : 'var(--background)'}
                    stroke={item.color}
                    strokeWidth="1.4"
                  />
                ))}
              </g>
            ))
          )}
          {hoveredRow ? (
            <g data-analysis-chart-transient="true">
              <line
                x1={hoveredRow.plotX}
                y1={ANALYSIS_CHART_PADDING.top}
                x2={hoveredRow.plotX}
                y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
                stroke={hoveredRow.color}
                strokeWidth="0.8"
                vectorEffect="non-scaling-stroke"
              />
              {showDots && <circle
                cx={hoveredRow.plotX}
                cy={hoveredRow.plotY}
                r="3.8"
                vectorEffect="non-scaling-stroke"
                fill={hoveredRow.color}
                className="stroke-background"
                strokeWidth="1.2"
              />}
            </g>
          ) : null}
        </svg>
        {hoveredRow ? (
          <div
            className="pointer-events-none absolute z-10 max-w-[240px] -translate-x-1/2 rounded border bg-background/95 px-2 py-1 text-xs shadow-sm"
            style={{
              left: `${(hoveredRow.plotX / ANALYSIS_CHART_WIDTH) * 100}%`,
              top: `${Math.max(0, ((hoveredRow.plotY / ANALYSIS_CHART_HEIGHT) * 100) - 4)}%`,
            }}
          >
            <div className="font-medium text-foreground">{hoveredRow.seriesLabel}</div>
            <div className="font-medium text-foreground">x: {hoveredRow.x}</div>
            <div className="font-mono" style={{ color: hoveredRow.color }}>y: {hoveredRow.y}</div>
            {hoveredRow.detail ? (
              <div className="mt-0.5 text-muted-foreground">{hoveredRow.detail}</div>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-[var(--pfm-border,#e2e8f0)] pt-2 text-[0.625rem] text-[var(--pfm-text-muted,#475569)]">
        {series.map(item => (
          <span key={item.id} className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-1 gap-1 text-[0.625rem] leading-4 text-[var(--pfm-text-muted,#64748b)] sm:grid-cols-2">
        <span>x: {xAxisLabel}</span>
        <span className="sm:text-right">y: {yAxisLabel}</span>
      </div>
    </div>
  );

  return (
    <AnalysisChartFrame showDotToggle={chartKind !== 'bar'} xAxisLabel={xAxisLabel} yAxisLabel={yAxisLabel} series={series}>
      {chartContent}
    </AnalysisChartFrame>
  );
}

function AnalysisValueTable({
  rows,
  emptyLabel,
  xAxisLabel,
  yAxisLabel,
  detailHeader,
  chartKind,
  maxHeightClassName = 'max-h-40',
}: {
  rows: AnalysisValueTableRow[];
  emptyLabel: string;
  xAxisLabel: string;
  yAxisLabel: string;
  detailHeader?: string;
  chartKind?: AnalysisChartKind;
  maxHeightClassName?: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center rounded-[4px] border border-dashed border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-4 text-center text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {chartKind ? (
        <AnalysisHoverChart
          rows={rows}
          chartKind={chartKind}
          xAxisLabel={xAxisLabel}
          yAxisLabel={yAxisLabel}
        />
      ) : null}
      <div className={`${maxHeightClassName} overflow-auto rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-background shadow-inner`}>
        <table className="w-full min-w-[340px] text-xs">
          <thead className="sticky top-0 z-[1] bg-[var(--pfm-surface-inset,#f1f5f9)] text-[var(--pfm-text-muted,#475569)] shadow-[0_1px_0_var(--pfm-border-strong,#cbd5e1)]">
            <tr>
              <th className="px-2 py-1.5 text-left text-[0.625rem] font-semibold uppercase tracking-wide">x: {xAxisLabel}</th>
              <th className="px-2 py-1.5 text-right text-[0.625rem] font-semibold uppercase tracking-wide">y: {yAxisLabel}</th>
              {detailHeader ? (
                <th className="px-2 py-1.5 text-left text-[0.625rem] font-semibold uppercase tracking-wide">{detailHeader}</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id} className="border-b border-[var(--pfm-border,#e2e8f0)] odd:bg-[var(--pfm-surface,#fff)] even:bg-[var(--pfm-surface-subtle,#f8fafc)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] last:border-0">
                <td className="px-2 py-1.5 font-mono tabular-nums">{row.x}</td>
                <td className="px-2 py-1.5 text-right font-mono tabular-nums">{row.y}</td>
                {detailHeader ? (
                  <td className="px-2 py-1.5 text-[var(--pfm-text-muted,#64748b)]">{row.detail ?? '-'}</td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AnalysisMultiSeriesValueTable({
  series,
  emptyLabel,
  xAxisLabel,
  yAxisLabel,
  detailHeader,
  chartKind,
  maxHeightClassName = 'max-h-40',
}: {
  series: AnalysisSeriesValueTableSeries[];
  emptyLabel: string;
  xAxisLabel: string;
  yAxisLabel: string;
  detailHeader?: string;
  chartKind?: AnalysisChartKind;
  maxHeightClassName?: string;
}) {
  const visibleSeries = series.filter(item => item.rows.length > 0);
  if (visibleSeries.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center rounded-[4px] border border-dashed border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-4 text-center text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {chartKind ? (
        <AnalysisMultiSeriesHoverChart
          series={visibleSeries}
          chartKind={chartKind}
          xAxisLabel={xAxisLabel}
          yAxisLabel={yAxisLabel}
        />
      ) : null}
      <div className={`${maxHeightClassName} overflow-auto rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-background shadow-inner`}>
        <table className="w-full min-w-[420px] text-xs">
          <thead className="sticky top-0 z-[1] bg-[var(--pfm-surface-inset,#f1f5f9)] text-[var(--pfm-text-muted,#475569)] shadow-[0_1px_0_var(--pfm-border-strong,#cbd5e1)]">
            <tr>
              <th className="px-2 py-1.5 text-left text-[0.625rem] font-semibold uppercase tracking-wide">series</th>
              <th className="px-2 py-1.5 text-left text-[0.625rem] font-semibold uppercase tracking-wide">x: {xAxisLabel}</th>
              <th className="px-2 py-1.5 text-right text-[0.625rem] font-semibold uppercase tracking-wide">y: {yAxisLabel}</th>
              {detailHeader ? (
                <th className="px-2 py-1.5 text-left text-[0.625rem] font-semibold uppercase tracking-wide">{detailHeader}</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {visibleSeries.flatMap(item => item.rows.map(row => (
              <tr key={`${item.id}-${row.id}`} className="border-b border-[var(--pfm-border,#e2e8f0)] odd:bg-[var(--pfm-surface,#fff)] even:bg-[var(--pfm-surface-subtle,#f8fafc)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] last:border-0">
                <td className="px-2 py-1.5">
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} />
                    <span className="truncate">{item.label}</span>
                  </span>
                </td>
                <td className="px-2 py-1.5 font-mono tabular-nums">{row.x}</td>
                <td className="px-2 py-1.5 text-right font-mono tabular-nums">{row.y}</td>
                {detailHeader ? (
                  <td className="px-2 py-1.5 text-[var(--pfm-text-muted,#64748b)]">{row.detail ?? '-'}</td>
                ) : null}
              </tr>
            )))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HistogramValueTable({
  histogram,
  emptyLabel,
  xAxisLabel,
  yAxisLabel,
}: {
  histogram: VtkHistogramResult | null;
  emptyLabel: string;
  xAxisLabel: string;
  yAxisLabel: string;
}) {
  if (!histogram) {
    return (
      <AnalysisValueTable
        rows={[]}
        emptyLabel={emptyLabel}
        xAxisLabel={xAxisLabel}
        yAxisLabel={yAxisLabel}
      />
    );
  }

  const rows = histogram.bins.map((bin, index) => ({
    id: `${bin.min}-${bin.max}-${index}`,
    x: index === histogram.bins.length - 1
      ? `[${formatAnalysisNumber(bin.min)}, ${formatAnalysisNumber(bin.max)}]`
      : `[${formatAnalysisNumber(bin.min)}, ${formatAnalysisNumber(bin.max)})`,
    y: formatAnalysisNumber(bin.count),
    xValue: index,
    yValue: bin.count,
  }));

  return (
    <AnalysisValueTable
      rows={rows}
      emptyLabel={emptyLabel}
      xAxisLabel={xAxisLabel}
      yAxisLabel={yAxisLabel}
      chartKind="bar"
    />
  );
}

function LineProfileValueTable({
  samples,
  emptyLabel,
  xAxisLabel,
  yAxisLabel,
}: {
  samples: VtkLineProfileSample[];
  emptyLabel: string;
  xAxisLabel: string;
  yAxisLabel: string;
}) {
  const validSamples = samples.filter(sample => sample.value !== null);
  const orderedSamples = [...validSamples].sort((left, right) => (
    left.distance - right.distance || left.sampleIndex - right.sampleIndex
  ));
  const rows = orderedSamples.map(sample => ({
    id: String(sample.sampleIndex),
    x: formatAnalysisNumber(sample.distance),
    y: formatAnalysisNumber(sample.value),
    xValue: sample.distance,
    yValue: sample.value ?? undefined,
    detail: formatLineProfileSampleDetail(sample),
  }));

  return (
    <AnalysisValueTable
      rows={rows}
      emptyLabel={emptyLabel}
      xAxisLabel={xAxisLabel}
      yAxisLabel={yAxisLabel}
      detailHeader="sample"
      chartKind="line"
    />
  );
}

function TimeSeriesValueTable<TRow extends { timestep: number }>({
  rows,
  getValue,
  emptyLabel,
  xAxisLabel,
  yAxisLabel,
}: {
  rows: TRow[];
  getValue: (row: TRow) => number | null;
  emptyLabel: string;
  xAxisLabel: string;
  yAxisLabel: string;
}) {
  const validRows = rows
    .map(row => ({ timestep: row.timestep, value: getValue(row) }))
    .filter((row): row is { timestep: number; value: number } => row.value !== null);
  const tableRows = validRows.map(row => ({
    id: String(row.timestep),
    x: formatAnalysisNumber(row.timestep),
    y: formatAnalysisNumber(row.value),
    xValue: row.timestep,
    yValue: row.value,
  }));

  return (
    <AnalysisValueTable
      rows={tableRows}
      emptyLabel={emptyLabel}
      xAxisLabel={xAxisLabel}
      yAxisLabel={yAxisLabel}
      chartKind="line"
      maxHeightClassName="max-h-32"
    />
  );
}

function AnalysisPanelSection({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn(
      'overflow-hidden rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] shadow-[0_1px_2px_rgba(15,23,42,0.05)]',
      className,
    )}>
      <div className="flex min-h-9 items-center justify-between gap-3 border-b border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface-inset,#f1f5f9)] px-2.5 py-1.5">
        <div className="min-w-0">
          <h4 className="text-[0.6875rem] font-semibold leading-4 text-[var(--pfm-text,#1e293b)]">{title}</h4>
          {description ? (
            <p className="mt-0.5 text-[0.625rem] leading-4 text-[var(--pfm-text-muted,#64748b)]">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      <div className={cn('p-2.5', bodyClassName)}>{children}</div>
    </section>
  );
}

function LabeledToolbarButton({
  id,
  icon,
  label,
  title,
  iconOnly = false,
  disabled,
  variant = 'ghost',
  className,
  ariaPressed,
  onClick,
}: {
  id?: string;
  icon: React.ReactNode;
  label: string;
  title: string;
  iconOnly?: boolean;
  disabled?: boolean;
  variant?: ButtonProps['variant'];
  className?: string;
  ariaPressed?: boolean;
  onClick: React.MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <Button
      id={id}
      type="button"
      variant={variant}
      size="sm"
      className={cn(
        'min-w-0 shrink-0 gap-1.5 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs leading-none',
        className,
      )}
      title={title}
      aria-label={iconOnly ? `${label}: ${title}` : title}
      data-vtk-icon-control="true"
      aria-pressed={ariaPressed}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="flex h-5 shrink-0 items-center justify-center">{icon}</span>
      {!iconOnly && <span className="hidden max-w-20 truncate min-[1100px]:inline">{label}</span>}
    </Button>
  );
}

function CameraMouseInteractionControls({
  compact = false,
  lock2dView,
  mode,
  onModeChange,
}: {
  compact?: boolean;
  lock2dView: boolean;
  mode: VtkMouseInteractionMode;
  onModeChange: (mode: VtkMouseInteractionMode) => void;
}) {
  const { t } = useOptionalLanguage();
  const controls: Array<{
    disabled: boolean;
    icon: React.ReactNode;
    label: string;
    mode: VtkMouseInteractionMode;
    title: string;
  }> = [
    {
      disabled: lock2dView,
      icon: <Orbit className="h-4 w-4" />,
      label: t('simulation2.vtk.mouseModeRotate'),
      mode: 'rotate',
      title: lock2dView
        ? t('simulation2.vtk.mouseModeRotateLocked')
        : t('simulation2.vtk.mouseModeRotate'),
    },
    {
      disabled: false,
      icon: <Move className="h-4 w-4" />,
      label: t('simulation2.vtk.mouseModePan'),
      mode: 'pan',
      title: t('simulation2.vtk.mouseModePan'),
    },
    {
      disabled: false,
      icon: <RotateCw className="h-4 w-4" />,
      label: t('simulation2.vtk.mouseModeSpin'),
      mode: 'spin',
      title: t('simulation2.vtk.mouseModeSpin'),
    },
  ];

  return (
    <div
      role="group"
      aria-label={t('simulation2.vtk.mouseControls')}
      data-vtk-camera-controls="true"
      className="pointer-events-auto flex items-center gap-1 rounded-[var(--pfm-radius-control,8px)] border border-white/15 bg-slate-950/70 p-1 text-white/90 shadow-sm backdrop-blur"
    >
      {controls.map(control => (
        <Button
          key={control.mode}
          type="button"
          variant="ghost"
          size="icon"
          className={cn(
            'h-8 w-8 rounded-md p-0 text-white/90 hover:bg-white/15 hover:text-white md:h-8 md:w-8',
            compact && '!h-6 !w-6 !min-h-6 !min-w-6 !p-1 [&_svg]:!h-3.5 [&_svg]:!w-3.5',
            mode === control.mode && 'bg-white/20 text-white hover:bg-white/25',
          )}
          title={control.title}
          aria-label={control.label}
          aria-pressed={mode === control.mode}
          disabled={control.disabled}
          onClick={() => onModeChange(control.mode)}
        >
          {control.icon}
        </Button>
      ))}
    </div>
  );
}


function CameraAxisOverlay({
  compact = false,
  axes,
  physicalTimeLabel,
  physicalTimeTitle,
}: {
  compact?: boolean;
  axes: VtkCameraAxisOverlayVector[];
  physicalTimeLabel: string | null;
  physicalTimeTitle: string | null;
}) {
  const { t } = useOptionalLanguage();
  const center = 38;
  const axisLength = 26;
  const dotRadius = 4;
  const sortedAxes = [...axes].sort((left, right) => right.depth - left.depth);

  return (
    <div
      className={cn('pointer-events-none absolute left-2 top-2 z-20 flex items-start', compact ? 'gap-1.5' : 'gap-2')}
    >
      <div
        className={cn('rounded-[var(--pfm-radius-control,8px)] border border-white/15 bg-slate-950/70 text-white/90 shadow-sm backdrop-blur', compact ? 'p-0.5' : 'p-1')}
        aria-hidden="true"
        title={t('simulation2.vtk.cameraAxisTitle')}
      >
        <svg width={compact ? 52 : 76} height={compact ? 52 : 76} viewBox="0 0 76 76" className="block" data-vtk-camera-axes="true">
          <circle cx={center} cy={center} r="2.5" fill="#0f172a" opacity="0.55" />
          {sortedAxes.map(axis => {
            const hasScreenDirection = axis.projectionLength >= 0.12;
            const endX = center + axis.screenX * axisLength;
            const endY = center - axis.screenY * axisLength;
            const labelX = center + axis.screenX * (axisLength + 9);
            const labelY = center - axis.screenY * (axisLength + 9);
            const depthLabel = axis.depth >= 0 ? `${axis.axis}+` : `${axis.axis}-`;

            if (!hasScreenDirection) {
              return (
                <g key={axis.axis}>
                  <circle
                    cx={center}
                    cy={center}
                    r={dotRadius + Math.min(3, Math.abs(axis.depth) * 3)}
                    fill="white"
                    stroke={axis.color}
                    strokeWidth="2"
                    opacity="0.9"
                  />
                  <text
                    x={center + 11}
                    y={center + (axis.axis === 'Y' ? 3 : 13)}
                    fill={axis.color}
                    fontSize="9"
                    fontWeight="700"
                  >
                    {depthLabel}
                  </text>
                </g>
              );
            }

            return (
              <g key={axis.axis}>
                <line
                  x1={center}
                  y1={center}
                  x2={endX}
                  y2={endY}
                  stroke={axis.color}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle
                  cx={endX}
                  cy={endY}
                  r="4"
                  fill={axis.color}
                />
                <text
                  x={labelX}
                  y={labelY}
                  fill={axis.color}
                  fontSize="10"
                  fontWeight="700"
                  dominantBaseline="middle"
                  textAnchor="middle"
                >
                  {axis.axis}+
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {physicalTimeLabel && (
        <span
          data-vtk-physical-time="true"
          aria-label={`${t('simulation2.vtk.statusPhysicalTime')} ${physicalTimeLabel}`}
          className={cn('whitespace-nowrap rounded-[var(--pfm-radius-control,8px)] border border-white/15 bg-slate-950/70 font-medium text-white/90 shadow-sm backdrop-blur',
            compact ? 'px-1.5 py-1 text-[10px] leading-none' : 'px-2 py-1.5 text-xs')}
          title={physicalTimeTitle ?? undefined}
        >
          {physicalTimeLabel}
        </span>
      )}
    </div>
  );
}

function formatCacheStorageBytes(byteSize: number): string {
  const normalizedBytes = Number.isFinite(byteSize) ? Math.max(0, byteSize) : 0;
  const kibibyte = 1024;
  const mebibyte = kibibyte * 1024;
  const gibibyte = mebibyte * 1024;
  if (normalizedBytes >= gibibyte) {
    return `${Number((normalizedBytes / gibibyte).toFixed(2))} GiB`;
  }
  if (normalizedBytes >= mebibyte) {
    return `${Number((normalizedBytes / mebibyte).toFixed(1))} MiB`;
  }
  if (normalizedBytes >= kibibyte) {
    return `${Number((normalizedBytes / kibibyte).toFixed(1))} KiB`;
  }
  return `${Math.round(normalizedBytes)} B`;
}

function resizeVtkRenderSurface(
  genericRenderWindow: VtkGenericRenderWindowInstance,
  container: HTMLElement,
  resolutionScale: VtkRenderResolutionScale,
): VtkColorLegendViewport | null {
  if (genericRenderWindow.isDeleted?.() === true) return null;

  const rect = container.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const devicePixelRatio = window.devicePixelRatio || 1;
  const rasterScale = devicePixelRatio * resolutionScale;
  const width = Math.max(1, Math.floor(rect.width * rasterScale));
  const height = Math.max(1, Math.floor(rect.height * rasterScale));
  const renderWindow = genericRenderWindow.getRenderWindow();
  if (renderWindow.isDeleted?.() === true) return null;

  genericRenderWindow.getApiSpecificRenderWindow?.().setSize?.(width, height);
  renderWindow.render();

  return {
    width: rect.width,
    height: rect.height,
    rasterScale,
  };
}

/** Prevents effects and delayed callbacks from re-entering a disposed vtk.js scene. */
function isVtkSceneActive(
  sceneReference: { current: VtkScene | null },
  scene: VtkScene | null,
): scene is VtkScene {
  if (
    !scene
    || sceneReference.current !== scene
    || !scene.ready
    || scene.disposed
    || scene.genericRenderWindow.isDeleted?.() === true
  ) return false;

  try {
    return scene.genericRenderWindow.getRenderWindow().isDeleted?.() !== true;
  } catch {
    return false;
  }
}

/** Renders only the scene that still owns the viewer ref and completed initialization. */
function renderActiveVtkScene(
  sceneReference: { current: VtkScene | null },
  scene: VtkScene,
): boolean {
  if (!isVtkSceneActive(sceneReference, scene)) return false;
  scene.genericRenderWindow.getRenderWindow().render();
  return true;
}

/** Gives the first WebGPU data pipeline one browser frame to become presentable. */
function scheduleWebGpuPipelineSettleRender(
  sceneReference: { current: VtkScene | null },
  scene: VtkScene,
) {
  if (scene.renderingBackend !== 'WebGPU' || !isVtkSceneActive(sceneReference, scene)) return;

  if (scene.pipelineSettleFrameId !== null) {
    window.cancelAnimationFrame(scene.pipelineSettleFrameId);
  }
  scene.pipelineSettleFrameId = window.requestAnimationFrame(() => {
    scene.pipelineSettleFrameId = null;
    renderActiveVtkScene(sceneReference, scene);
  });
}

export function VtkResultViewer({
  sessionId = null,
  resultId,
  jobId = null,
  jobStatus,
  fieldName,
  initialGrid = null,
  initialTimestep = null,
  requestedTimestep = null,
  cacheStrategy,
  prefetchTimesteps = true,
  geometryDetail = 'balanced',
  renderingBackend = 'WebGL',
  renderResolutionScale = 1,
  fieldsAvailable,
  externalLoadingLabel = null,
  onFieldChange,
  onFirstTimestepLoaded,
  onCurrentTimestepChange,
  onCurrentTimestepRendered,
  onRenderedFrameChange,
  onCurrentTimestepLoadError,
  onTimestepCatalogChange,
  onExternalLoadingError,
  preferExternalTools = false,
  toolsPortalElement = null,
  statusPortalElement = null,
  viewerChromePortalElement,
  toolbarStartContent = null,
  showViewerChrome = true,
  keyboardShortcutsEnabled = false,
  isViewerUiVisible = true,
  showAnalysisShortcuts = true,
  fillContainer = false,
}: VtkResultViewerProps) {
  const { language, t } = useOptionalLanguage();
  const savedWorkspace = useViewerWorkspaceContext();
  const analysisEvidence = useAnalysisEvidenceContext();
  const restoredWorkspace = savedWorkspace?.restored;
  const restorationApplied = useRef<string | null>(null);
  const restorationTimeApplied = useRef<string | null>(null);
  const [workspaceWarning, setWorkspaceWarning] = useState<string | null>(null);
  const formControlIdPrefix = useId();
  const scalarBarDescriptionId = `${formControlIdPrefix}-scalar-bar-description`;
  const scalarBarInteractionDescriptionId = `${formControlIdPrefix}-scalar-bar-interaction-description`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const recordViewedPreview = useViewedVisualizationPreview();
  const sceneRef = useRef<VtkScene | null>(null);
  const activePolyDataRef = useRef<VtkPolyDataInstance | null>(null);
  const activeInitialGroundPlaneSourceRef = useRef<VtkPlaneSourceInstance | null>(null);
  const activeProfileLinePolyDataRef = useRef<VtkPolyDataInstance | null>(null);
  const activeProfileStartPolyDataRef = useRef<VtkPolyDataInstance | null>(null);
  const probeCursorPreviewRef = useRef<HTMLDivElement | null>(null);
  const pendingProbePointerRef = useRef<VtkPointerPosition | null>(null);
  const probePointerFrameRef = useRef<number | null>(null);
  const profileCursorGuideRef = useRef<HTMLDivElement | null>(null);
  const profilePointerCandidateRef = useRef<VtkViewerPointerCandidate | null>(null);
  const pendingProfilePointerRef = useRef<VtkPointerPosition | null>(null);
  const profilePointerFrameRef = useRef<number | null>(null);
  const lastViewerPointerTypeRef = useRef<string | null>(null);
  const lineStartPointIdRef = useRef<number | null>(null);
  const lineEndPointIdRef = useRef<number | null>(null);
  const lineStartCoordinateRef = useRef<[number, number, number] | null>(null);
  const lineEndCoordinateRef = useRef<[number, number, number] | null>(null);
  const activeLookupTableRef = useRef<VtkColorTransferFunctionInstance | null>(null);
  const appliedColorMapStateRef = useRef<{
    model: VtkRectilinearPointCloud;
    colorMap: VtkColorMapDefinition;
    scalarRange: [number, number] | null;
  } | null>(null);
  const hasFittedCurrentResultCameraRef = useRef(false);
  const renderedResultIdsRef = useRef<Set<string>>(new Set());
  const resultIdRef = useRef(resultId);
  const initialGridRef = useRef(initialGrid);
  const viewPlaneRef = useRef<VtkGridViewPlane>(
    initialGrid ? resolveVtkGridViewPlane(initialGrid) : 'xz',
  );
  const restoredViewPlaneRef = useRef<VtkGridViewPlane | null>(null);
  const lock2dViewRef = useRef(true);
  const mouseInteractionModeRef = useRef<VtkMouseInteractionMode>('pan');
  const hasNotifiedFirstTimestepLoadedRef = useRef(false);
  const onCurrentTimestepChangeRef = useRef(onCurrentTimestepChange);
  const onCurrentTimestepRenderedRef = useRef(onCurrentTimestepRendered);
  const onRenderedFrameChangeRef = useRef(onRenderedFrameChange);
  onRenderedFrameChangeRef.current = onRenderedFrameChange;
  const onCurrentTimestepLoadErrorRef = useRef(onCurrentTimestepLoadError);
  const onTimestepCatalogChangeRef = useRef(onTimestepCatalogChange);
  const onExternalLoadingErrorRef = useRef(onExternalLoadingError);
  const viewerBackgroundColorRef = useRef(DEFAULT_VIEWER_BACKGROUND_COLOR);
  const selectedRenderModeRef = useRef<VtkRenderMode>(DEFAULT_VTK_RENDER_MODE);
  const cameraAxisFrameRef = useRef<number | null>(null);
  const scalarBarLayoutRef = useRef(DEFAULT_VTK_COLOR_LEGEND_LAYOUT);
  const scalarBarTextSettingsRef = useRef(DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS);
  const renderResolutionScaleRef = useRef(renderResolutionScale);
  const viewerModelCacheRef = useRef<Map<string, VtkViewerModelCacheEntry>>(new Map());
  const [draftTimestep, setDraftTimestep] = useState<number | null>(null);
  const [timestepInputDraft, setTimestepInputDraft] = useState('');
  const [timestepInputError, setTimestepInputError] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const scaleBarElementRef = useRef<HTMLDivElement | null>(null);
  const [scaleProjection, setScaleProjection] = useState<ScaleProjection | null>(null);
  const [cameraAxes, setCameraAxes] = useState<VtkCameraAxisOverlayVector[]>([]);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderedModel, setRenderedModel] = useState<VtkRectilinearPointCloud | null>(null);
  const [renderedTimestep, setRenderedTimestep] = useState<number | null>(null);
  const [isInitialGridVisible, setIsInitialGridVisible] = useState(() => initialGrid !== null);
  const [readyScene, setReadyScene] = useState<VtkScene | null>(null);
  const [selectedRenderMode, setSelectedRenderMode] = useState<VtkRenderMode>(DEFAULT_VTK_RENDER_MODE);
  const [viewerBackgroundColor, setViewerBackgroundColor] = useState(DEFAULT_VIEWER_BACKGROUND_COLOR);
  const analysis = useAnalysisWorkspace(renderedModel, resultId, renderedTimestep);
  const activeAnalysisTool = analysis.focused?.enabled && analysis.focused.visible ? analysis.focused.type : null;
  const addAnalysis = analysis.add;
  const setActiveAnalysisTool = useCallback((type: AnalysisType) => {
    addAnalysis(type);
    containerRef.current?.dispatchEvent(new CustomEvent('pfm-open-analysis', { bubbles: true }));
  }, [addAnalysis]);
  const isMobilePresentation = useMobileWorkbenchPresentation();
  const mobilePresentationRef = useRef(false);
  mobilePresentationRef.current = !!isMobilePresentation;
  const [areAnalysisShortcutsExpanded, setAreAnalysisShortcutsExpanded] = usePersistentWorkbenchDisclosure(WORKBENCH_DISCLOSURE_KEYS.analysisShortcuts, true);
  useWorkbenchKeyboardShortcuts({
    enabled: keyboardShortcutsEnabled && showViewerChrome,
    handlers: {
      analysisColorMap: () => setActiveAnalysisTool('colorMap'),
      analysisRange: () => setActiveAnalysisTool('range'),
      analysisProbe: () => setActiveAnalysisTool('probe'),
      analysisProfile: () => setActiveAnalysisTool('profile'),
      analysisStatistics: () => setActiveAnalysisTool('statistics'),
      analysisTime: () => setActiveAnalysisTool('timePlot'),
      analysisExport: () => setActiveAnalysisTool('export'),
      analysisShortcuts: isMobilePresentation === false && isViewerUiVisible
        ? () => setAreAnalysisShortcutsExpanded(expanded => !expanded) : undefined,
    },
  });
  const [selectedColorMapId, setSelectedColorMapId] = useState(DEFAULT_VTK_COLOR_MAP_ID);
  const [scalarBarLayout, setScalarBarLayout] = useState(DEFAULT_VTK_COLOR_LEGEND_LAYOUT);
  const [scalarBarTextSettings, setScalarBarTextSettings] = useState(
    DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS,
  );
  const [mobileScalarBarTextSettings, setMobileScalarBarTextSettings] = useState({ ...DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS, fieldNameFontSize: 10, valueFontSize: 10 });
  const [scalarBarViewport, setScalarBarViewport] = useState<VtkColorLegendViewport | null>(null);
  const [customColorStops, setCustomColorStops] = useState<EditableVtkColorStop[]>(() => (
    createDefaultEditableColorStops()
  ));
  const [scalarRangeMode, setScalarRangeMode] = useState<ScalarRangeMode>('auto-current');
  const [manualRangeDraft, setManualRangeDraft] = useState({ min: '', max: '' });
  const [manualScalarRange, setManualScalarRange] = useState<[number, number] | null>(null);
  const [rangeValidationError, setRangeValidationError] = useState<string | null>(null);
  const [lock2dView, setLock2dView] = useState(true);
  const [mouseInteractionMode, setMouseInteractionMode] = useState<VtkMouseInteractionMode>('pan');
  const [selectedPointId, setSelectedPointId] = useState<number | null>(null);
  const [probePreviewPointId, setProbePreviewPointId] = useState<number | null>(null);
  const [isProbePointerInside, setIsProbePointerInside] = useState(false);
  const [lineStartPointId, setLineStartPointId] = useState<number | null>(null);
  const [lineEndPointId, setLineEndPointId] = useState<number | null>(null);
  const [isProfilePointerInside, setIsProfilePointerInside] = useState(false);
  const [isProfilePreviewVisible, setIsProfilePreviewVisible] = useState(false);
  const [profileLineColor, setProfileLineColor] = useState(DEFAULT_PROFILE_LINE_COLOR);
  const [profileLineStyle, setProfileLineStyle] = useState<VtkProfileLineStyle>('solid');
  const [lineResolutionDraft, setLineResolutionDraft] = useState(String(VTK_PROFILE_DEFAULT_RESOLUTION));
  const [lineResolution, setLineResolution] = useState(VTK_PROFILE_DEFAULT_RESOLUTION);
  const [lineSamplingPattern, setLineSamplingPattern] = useState<VtkProfileSamplingPattern>('sample-uniformly');
  const [histogramBinCountDraft, setHistogramBinCountDraft] = useState('32');
  const [roiDraft, setRoiDraft] = useState<Record<keyof VtkRoiRange, string>>({
    iMin: '',
    iMax: '',
    jMin: '',
    jMax: '',
    kMin: '',
    kMax: '',
  });
  const [massThresholdDraft, setMassThresholdDraft] = useState('1');
  const [timeAnalysisRangeDraft, setTimeAnalysisRangeDraft] = useState({
    startTimestep: '',
    endTimestep: '',
    stride: '1',
  });
  const [appliedTimeAnalysisRange, setAppliedTimeAnalysisRange] = useState<(
    VtkTimeAnalysisRange & { ownerKey: string }
  ) | null>(null);
  const [timeAnalysisRangeError, setTimeAnalysisRangeError] = useState<VtkTimeAnalysisRangeError | null>(null);
  const [analysisSeriesColors, setAnalysisSeriesColors] = useState<Record<string, string>>({});
  const handleLegacyAnalysisReset = useCallback((type: LegacyAnalysisType) => {
    if (type === 'colorMap') { setSelectedColorMapId(DEFAULT_VTK_COLOR_MAP_ID); setCustomColorStops(createDefaultEditableColorStops()); }
    if (type === 'range') { setScalarRangeMode('auto-current'); setManualScalarRange(null); setManualRangeDraft({ min: '', max: '' }); setRangeValidationError(null); }
    if (type === 'profile') { setLineStartPointId(null); setLineEndPointId(null); lineStartPointIdRef.current = null; lineEndPointIdRef.current = null; lineStartCoordinateRef.current = null; lineEndCoordinateRef.current = null; setLineResolution(VTK_PROFILE_DEFAULT_RESOLUTION); setLineResolutionDraft(String(VTK_PROFILE_DEFAULT_RESOLUTION)); }
    if (type === 'stats') { setHistogramBinCountDraft('32'); setRoiDraft({ iMin: '', iMax: '', jMin: '', jMax: '', kMin: '', kMax: '' }); }
    if (type === 'time') { setAppliedTimeAnalysisRange(null); setTimeAnalysisRangeDraft({ startTimestep: '', endTimestep: '', stride: '1' }); setMassThresholdDraft('1'); }
  }, []);
  const isProbeInteractionActive = isViewerUiVisible && activeAnalysisTool === 'probe';
  const isProfileInteractionActive = isViewerUiVisible && activeAnalysisTool === 'profile';
  const isProfileResultVisible = isViewerUiVisible && analysis.instances.some(instance => instance.type === 'profile' && instance.enabled && instance.visible);
  const legacyStatsEnabled = analysis.instances.some(instance => instance.type === 'stats' && instance.enabled);
  const legacyTimeEnabled = analysis.instances.some(instance => instance.type === 'time' && instance.enabled);
  const isPointerAnalysisToolActive = isProbeInteractionActive || isProfileInteractionActive;
  const profileCursorGuideStage: VtkProfileCursorGuideStage = lineStartPointId === null
    ? 'start'
    : lineEndPointId === null
      ? 'end'
      : 'restart';
  const profileInteractionStage = !isProfileInteractionActive
    ? 'inactive'
    : lineStartPointId === null
      ? 'awaiting-start'
      : lineEndPointId === null
        ? 'awaiting-end'
        : 'complete';
  const profileLineState = !isProfileInteractionActive
    ? 'hidden'
    : isProfilePreviewVisible
      ? 'preview'
      : lineStartPointId !== null && lineEndPointId !== null
        ? 'final'
        : 'hidden';
  const responsiveScalarBarLayout = useMemo(
    () => isMobilePresentation ? getMobileColorLegendLayout(scalarBarViewport) : getResponsiveColorLegendLayout(scalarBarLayout, scalarBarViewport),
    [isMobilePresentation, scalarBarLayout, scalarBarViewport],
  );
  const nextCustomStopIdRef = useRef(DEFAULT_CUSTOM_COLOR_STOPS.length);
  const selectedColorMapIdRef = useRef(DEFAULT_VTK_COLOR_MAP_ID);
  const previousColorMapFieldRef = useRef<string | null>(null);
  const colorMapBeforeElectricPotentialRef = useRef(DEFAULT_VTK_COLOR_MAP_ID);
  const { toast } = useToast();
  initialGridRef.current = initialGrid;
  resultIdRef.current = resultId;
  renderResolutionScaleRef.current = renderResolutionScale;
  if (initialGrid) viewPlaneRef.current = resolveViewerPlane(restoredViewPlaneRef.current, resolveVtkGridViewPlane(initialGrid));

  useEffect(() => {
    selectedColorMapIdRef.current = selectedColorMapId;
  }, [selectedColorMapId]);

  useEffect(() => {
    const wasElectricPotential = isElectricPotentialField(previousColorMapFieldRef.current);
    const isElectricPotential = isElectricPotentialField(fieldName);
    const transition = resolveElectricPotentialColorMapTransition(
      wasElectricPotential,
      isElectricPotential,
      selectedColorMapIdRef.current,
      colorMapBeforeElectricPotentialRef.current,
    );

    colorMapBeforeElectricPotentialRef.current = transition.colorMapBeforeElectricPotential;
    if (transition.nextColorMapId) setSelectedColorMapId(transition.nextColorMapId);

    previousColorMapFieldRef.current = fieldName;
  }, [fieldName]);

  useEffect(() => {
    onCurrentTimestepChangeRef.current = onCurrentTimestepChange;
  }, [onCurrentTimestepChange]);

  useEffect(() => {
    onRenderedFrameChangeRef.current?.(null);
    return () => onRenderedFrameChangeRef.current?.(null);
  }, [resultId, fieldName]);

  useEffect(() => {
    onCurrentTimestepRenderedRef.current = onCurrentTimestepRendered;
  }, [onCurrentTimestepRendered]);

  useEffect(() => {
    onCurrentTimestepLoadErrorRef.current = onCurrentTimestepLoadError;
  }, [onCurrentTimestepLoadError]);

  useEffect(() => {
    onTimestepCatalogChangeRef.current = onTimestepCatalogChange;
  }, [onTimestepCatalogChange]);

  useEffect(() => {
    onExternalLoadingErrorRef.current = onExternalLoadingError;
  }, [onExternalLoadingError]);

  const customFieldParseResult = useMemo(
    () => parseCustomFieldSelection(fieldName, fieldsAvailable),
    [fieldName, fieldsAvailable],
  );
  const customFieldSpec = customFieldParseResult?.ok ? customFieldParseResult.spec : null;
  const customFieldError = customFieldParseResult?.ok === false
    ? customFieldParseResult.error
    : null;
  const cacheFieldName = customFieldSpec?.referencedFields[0]
    ?? (isCustomFieldSelection(fieldName) ? null : fieldName);
  const electricPotentialMetadataField = useMemo(() => {
    if (!isElectricPotentialField(cacheFieldName)) return cacheFieldName;
    return getElectricPotentialMetadataField(fieldsAvailable);
  }, [cacheFieldName, fieldsAvailable]);
  const supplementalFieldNames = useMemo(
    () => customFieldSpec?.referencedFields.slice(1) ?? [],
    [customFieldSpec],
  );

  const cache = useVtkTimestepCache({
    resultId,
    fieldName: cacheFieldName,
    initialTimestep: restoredWorkspace?.selection.frame.resultId === resultId && restoredWorkspace.selection.frame.fieldName === fieldName
      ? restoredWorkspace.selection.frame.outputTimestep : initialTimestep,
    metadataFieldName: electricPotentialMetadataField,
    enabled: cacheFieldName !== null && electricPotentialMetadataField !== null,
    cacheStrategy,
    currentOnly: !prefetchTimesteps || isElectricPotentialField(cacheFieldName),
    metadataStreamingEnabled: isActiveJobStatus(jobStatus),
  });
  const { prefetchBufferedTimesteps, setCurrentTimestep, timesteps } = cache;
  useEvidenceFrameSelection(analysisEvidence?.navigationTarget, resultId, fieldName, timesteps, setCurrentTimestep);
  const physicalTimeCatalog = useVtkPhysicalTimeCatalog({
    resultId,
    fieldName: electricPotentialMetadataField,
    timesteps,
    enabled: showViewerChrome && !cache.metadataPending && (!isMobilePresentation || cache.currentTimestep !== null),
    currentTimestep: cache.currentTimestep,
    currentOnly: isMobilePresentation !== false,
    catalogReady: cache.catalogReady,
  });
  useEffect(() => {
    if (!restoredWorkspace || restorationTimeApplied.current === restoredWorkspace.key) return;
    const frame = restoredWorkspace.selection.frame;
    if (frame.resultId !== resultId || frame.fieldName !== fieldName || !timesteps.includes(frame.outputTimestep)) return;
    restorationTimeApplied.current = restoredWorkspace.key;
    setCurrentTimestep(frame.outputTimestep);
  }, [restoredWorkspace, resultId, fieldName, timesteps, setCurrentTimestep]);
  const latestRenderedTime = physicalTimeCatalog.values.find(entry => entry.timestep === renderedTimestep)?.value;
  const displayedPhysicalTime: VtkPhysicalTimeMetadata | null = latestRenderedTime
    ? latestRenderedTime.physicalTime === null ? null : { value: latestRenderedTime.physicalTime,
      unit: latestRenderedTime.physicalTimeUnit ?? null, source: 'backend', rawName: 'physical_time' }
    : renderedModel?.physicalTime ?? null;
  lock2dViewRef.current = lock2dView;
  mouseInteractionModeRef.current = mouseInteractionMode;
  scalarBarTextSettingsRef.current = scalarBarTextSettings;
  lineStartPointIdRef.current = lineStartPointId;
  lineEndPointIdRef.current = lineEndPointId;

  useEffect(() => {
    onTimestepCatalogChangeRef.current?.(timesteps);
  }, [fieldName, resultId, timesteps]);

  useEffect(() => {
    if (
      requestedTimestep === null
      || requestedTimestep === cache.currentTimestep
      || !timesteps.includes(requestedTimestep)
    ) return;

    setCurrentTimestep(requestedTimestep);
  }, [
    cache.currentTimestep,
    requestedTimestep,
    setCurrentTimestep,
    timesteps,
  ]);
  const supplementalFieldCache = useVtkSupplementalFieldCache({
    resultId,
    fieldNames: supplementalFieldNames,
    timesteps: cache.cacheWindow,
    currentTimestep: cache.currentTimestep,
    enabled: customFieldSpec !== null,
  });
  const {
    getContent: getSupplementalFieldContent,
    hasReadyContent: hasSupplementalFieldContent,
    contentError: supplementalFieldContentError,
  } = supplementalFieldCache;
  const timeAnalysisOwnerKey = JSON.stringify([resultId, cacheFieldName]);
  const activeTimeAnalysisRange = appliedTimeAnalysisRange?.ownerKey === timeAnalysisOwnerKey
    ? appliedTimeAnalysisRange
    : null;

  useEffect(() => {
    if (cache.metadataPending || timesteps.length === 0 || activeTimeAnalysisRange) return;

    const defaultRange: VtkTimeAnalysisRange & { ownerKey: string } = {
      ownerKey: timeAnalysisOwnerKey,
      startTimestep: timesteps[0],
      endTimestep: timesteps[timesteps.length - 1],
      stride: 1,
    };
    setTimeAnalysisRangeDraft({
      startTimestep: String(defaultRange.startTimestep),
      endTimestep: String(defaultRange.endTimestep),
      stride: String(defaultRange.stride),
    });
    setAppliedTimeAnalysisRange(defaultRange);
    setTimeAnalysisRangeError(null);
  }, [
    activeTimeAnalysisRange,
    cache.metadataPending,
    timeAnalysisOwnerKey,
    timesteps,
  ]);

  const timeAnalysisTimestepSelection = useMemo(() => (
    activeTimeAnalysisRange
      ? selectTimeAnalysisTimesteps(timesteps, activeTimeAnalysisRange)
      : { timesteps: [], error: null }
  ), [activeTimeAnalysisRange, timesteps]);
  const effectiveTimeAnalysisRangeError = timeAnalysisRangeError
    ?? timeAnalysisTimestepSelection.error;
  const timeAnalysisScalarNames = useMemo(() => (
    customFieldSpec
      ? [...customFieldSpec.referencedFields, customFieldSpec.scalarName]
      : [fieldName]
  ), [customFieldSpec, fieldName]);
  const createTimeAnalysisSampleFromContent = useCallback((
    content: VtkAnalysisTimestepContent,
  ) => {
    const maxRenderPoints = getVtkGeometryPointBudget(geometryDetail);
    const baseModel = buildRectilinearPointCloud(content.primary, maxRenderPoints);
    const model = customFieldSpec
      ? buildCustomFieldPointCloud(
        baseModel,
        supplementalFieldNames.map(fieldName => {
          const supplementalContent = content.supplementalByField[fieldName];
          if (!supplementalContent) {
            throw new Error(`Missing time analysis field: ${fieldName}`);
          }
          return buildRectilinearPointCloud(supplementalContent, maxRenderPoints);
        }),
        customFieldSpec,
      )
      : baseModel;

    return createTimeAnalysisSample(
      model,
      content.timestep,
      model.scalarName
        ? [...timeAnalysisScalarNames, model.scalarName]
        : timeAnalysisScalarNames,
    );
  }, [
    customFieldSpec,
    geometryDetail,
    supplementalFieldNames,
    timeAnalysisScalarNames,
  ]);
  const timeAnalysisContents = useVtkAnalysisTimestepContents({
    resultId,
    primaryFieldName: cacheFieldName,
    supplementalFieldNames,
    timesteps: timeAnalysisTimestepSelection.timesteps,
    createSample: createTimeAnalysisSampleFromContent,
    enabled: legacyTimeEnabled
      && timeAnalysisTimestepSelection.error === null
      && !cache.metadataPending,
  });

  const buildViewerModel = useCallback((
    data: Parameters<typeof buildRectilinearPointCloud>[0],
    timestep: number | null,
  ) => {
    const maxRenderPoints = getVtkGeometryPointBudget(geometryDetail);
    const baseModel = buildRectilinearPointCloud(data, maxRenderPoints);
    if (!customFieldSpec) return baseModel;

    const supplementalModels = supplementalFieldNames.map(field => {
      const supplementalContent = getSupplementalFieldContent(field, timestep);
      if (!supplementalContent) {
        throw new Error(t('simulation2.vtk.customFieldLoading').replace('{field}', field));
      }
      return buildRectilinearPointCloud(supplementalContent, maxRenderPoints);
    });

    return buildCustomFieldPointCloud(baseModel, supplementalModels, customFieldSpec);
  }, [customFieldSpec, geometryDetail, getSupplementalFieldContent, supplementalFieldNames, t]);

  const getOrBuildViewerModel = useCallback((
    data: Parameters<typeof buildRectilinearPointCloud>[0],
    timestep: number | null,
  ): VtkRectilinearPointCloud => {
    if (customFieldSpec || timestep === null) return buildViewerModel(data, timestep);

    const cacheKey = `${resultId}:${cacheFieldName}:${timestep}:${geometryDetail}`;
    const cachedModel = viewerModelCacheRef.current.get(cacheKey);
    if (cachedModel?.source === data) {
      viewerModelCacheRef.current.delete(cacheKey);
      viewerModelCacheRef.current.set(cacheKey, cachedModel);
      return cachedModel.model;
    }

    const model = buildViewerModel(data, timestep);
    viewerModelCacheRef.current.set(cacheKey, { source: data, model });
    while (viewerModelCacheRef.current.size > VTK_VIEWER_MODEL_CACHE_LIMIT) {
      const oldestKey = viewerModelCacheRef.current.keys().next().value as string | undefined;
      if (oldestKey === undefined) break;
      viewerModelCacheRef.current.delete(oldestKey);
    }
    return model;
  }, [buildViewerModel, cacheFieldName, customFieldSpec, geometryDetail, resultId]);

  useEffect(() => {
    if (customFieldSpec || cache.cachedContents.length === 0) return undefined;

    const currentTimestep = cache.currentTimestep;
    const candidates = [...cache.cachedContents].sort((left, right) => (
      Math.abs(left.timestep - (currentTimestep ?? left.timestep))
      - Math.abs(right.timestep - (currentTimestep ?? right.timestep))
    ));
    let candidateIndex = 0;
    let cancelled = false;
    let timerId: number | null = null;
    let idleCallbackId: number | null = null;

    const warmModelBatch = () => {
      if (cancelled) return;

      for (let batchIndex = 0; batchIndex < 2; batchIndex += 1) {
        const candidate = candidates[candidateIndex];
        candidateIndex += 1;
        if (!candidate) return;

        try {
          getOrBuildViewerModel(candidate.data, candidate.timestep);
        } catch {
          // Demand rendering owns user-visible model errors.
        }
      }
      scheduleNextBatch();
    };

    const scheduleNextBatch = () => {
      if (cancelled || candidateIndex >= candidates.length) return;
      if (typeof window.requestIdleCallback === 'function') {
        idleCallbackId = window.requestIdleCallback(warmModelBatch, { timeout: 100 });
        return;
      }
      timerId = window.setTimeout(warmModelBatch, 0);
    };

    scheduleNextBatch();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (idleCallbackId !== null) window.cancelIdleCallback(idleCallbackId);
    };
  }, [cache.cachedContents, cache.currentTimestep, customFieldSpec, getOrBuildViewerModel]);

  useEffect(() => {
    if ((!isProfileInteractionActive && !isProbeInteractionActive) || !renderedModel) return undefined;
    if (typeof window.requestIdleCallback !== 'function') return undefined;

    let cancelled = false;
    let idleCallbackId: number | null = null;

    const prepareLookup = (deadline: IdleDeadline) => {
      if (cancelled) return;
      if (deadline.timeRemaining() < 16) {
        idleCallbackId = window.requestIdleCallback(prepareLookup);
        return;
      }
      try {
        prepareNearestPointLookup(renderedModel);
      } catch {
        // The demand path remains available if an idle prewarm cannot allocate its cache.
      }
    };

    idleCallbackId = window.requestIdleCallback(prepareLookup);
    return () => {
      cancelled = true;
      if (idleCallbackId !== null) window.cancelIdleCallback(idleCallbackId);
    };
  }, [isProbeInteractionActive, isProfileInteractionActive, renderedModel]);

  const cachedAnalysisModels = useMemo<CachedVtkModel[]>(() => (
    scalarRangeMode === 'cached-global'
      ? cache.cachedContents
      .map(entry => {
        try {
          return {
            timestep: entry.timestep,
            model: getOrBuildViewerModel(entry.data, entry.timestep),
          };
        } catch {
          return null;
        }
      })
      .filter((entry): entry is CachedVtkModel => entry !== null)
      : []
  ), [cache.cachedContents, getOrBuildViewerModel, scalarRangeMode]);
  const timeAnalysisSamples = timeAnalysisContents.samples;
  const timeAnalysisError = timeAnalysisContents.error;
  const effectiveRenderMode = getEffectiveRenderMode(selectedRenderMode, renderedModel);
  const selectedRenderModeOption = VTK_RENDER_MODE_OPTIONS.find(option => option.value === selectedRenderMode);
  const effectiveRenderModeOption = VTK_RENDER_MODE_OPTIONS.find(option => option.value === effectiveRenderMode);
  const selectedRenderModeLabel = selectedRenderModeOption
    ? t(selectedRenderModeOption.labelKey)
    : 'Points';
  const effectiveRenderModeLabel = effectiveRenderModeOption
    ? t(effectiveRenderModeOption.labelKey)
    : 'Points';

  const currentSliderTimestep = draftTimestep
    ?? cache.currentTimestep
    ?? cache.firstTimestep;
  const hasTimesteps = cache.timesteps.length > 0;
  const currentTimestepIndex = cache.currentTimestep === null
    ? -1
    : cache.timesteps.indexOf(cache.currentTimestep);
  const canMoveToPreviousTimestep = currentTimestepIndex > 0;
  const canMoveToNextTimestep = currentTimestepIndex >= 0
    && currentTimestepIndex < cache.timesteps.length - 1;
  const directTimestepMax = getDirectTimestepMax(cache.lastTimestep);
  const directTimestepInputMessages = useMemo(() => ({
    min: t('simulation2.viewerControl.timestepErrorMin'),
    rangePrefix: t('simulation2.viewerControl.timestepErrorRangePrefix'),
    rangeSuffix: t('simulation2.viewerControl.timestepErrorRangeSuffix'),
    required: t('simulation2.vtk.timestepInputRequired'),
  }), [t]);
  const directTimestepInputHint = getDirectTimestepInputHint(
    directTimestepMax,
    directTimestepInputMessages,
  );
  const sortedCustomColorStops = useMemo(
    () => sortEditableColorStops(customColorStops),
    [customColorStops],
  );
  const customColorMapResult = useMemo(
    () => buildCustomColorMap(customColorStops),
    [customColorStops],
  );
  const colorMapEnabled = !analysis.instances.some(instance => instance.type === 'colorMap' && (!instance.enabled || !instance.visible));
  const rangeEnabled = !analysis.instances.some(instance => instance.type === 'range' && (!instance.enabled || !instance.visible));
  const activeColorMap = useMemo(() => {
    if (!colorMapEnabled) return getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID);
    if (selectedColorMapId !== CUSTOM_VTK_COLOR_MAP_ID) {
      return getColorMapTemplate(selectedColorMapId);
    }

    return customColorMapResult.colorMap ?? getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID);
  }, [colorMapEnabled, customColorMapResult.colorMap, selectedColorMapId]);
  const colorMapError = selectedColorMapId === CUSTOM_VTK_COLOR_MAP_ID
    ? customColorMapResult.error
    : null;
  const activeScalarName = renderedModel?.scalarName ?? fieldName;
  const isCustomCurrentContentPending = Boolean(
    customFieldSpec
      && cache.currentTimestep !== null
      && supplementalFieldNames.some(field => !hasSupplementalFieldContent(field, cache.currentTimestep)),
  );
  const hasViewerDataError = Boolean(
    customFieldError
      || cache.metadataError
      || cache.currentEntry?.status === 'error'
      || cache.pieceResponseError
      || supplementalFieldContentError
      || renderError,
  );
  const isViewerDataPending = Boolean(externalLoadingLabel) || shouldShowVtkTimestepLoadingOverlay({
    currentTimestep: cache.currentTimestep,
    currentEntryStatus: cache.currentEntry?.status ?? null,
    renderedTimestep,
    supplementalContentPending: isCustomCurrentContentPending,
    hasViewerDataError,
  });
  const isCurrentTimestepRendering = Boolean(
    !externalLoadingLabel
      && cache.currentTimestep !== null
      && cache.currentContent
      && cache.currentEntry?.status === 'ready'
      && !isCustomCurrentContentPending
      && renderedTimestep !== cache.currentTimestep
      && !hasViewerDataError,
  );
  const timestepLoadingLabel = t('simulation2.vtk.loadingTimestep')
    .replace('{timestep}', String(cache.currentTimestep ?? ''));
  const timestepRenderingLabel = t('simulation2.vtk.renderingTimestep')
    .replace('{timestep}', String(cache.currentTimestep ?? ''));
  useEffect(() => {
    if (!externalLoadingLabel || !hasViewerDataError) return;
    onExternalLoadingErrorRef.current?.();
  }, [externalLoadingLabel, hasViewerDataError]);
  const customAnalysisSeries = useMemo(() => {
    if (!customFieldSpec || customFieldSpec.interfaceOverlay || customFieldSpec.referencedFields.length < 2) return [];

    return [...customFieldSpec.referencedFields, customFieldSpec.scalarName].map((scalarName, index) => ({
      id: scalarName,
      scalarName,
      label: scalarName === customFieldSpec.scalarName ? customFieldSpec.displayName : scalarName,
      color: analysisSeriesColors[scalarName] ?? DEFAULT_ANALYSIS_SERIES_COLORS[index % DEFAULT_ANALYSIS_SERIES_COLORS.length],
    }));
  }, [analysisSeriesColors, customFieldSpec]);
  const hasCustomMultiSeriesAnalysis = customAnalysisSeries.length > 1;
  const activeScalarArray = useMemo(
    () => getScalarArray(renderedModel, activeScalarName),
    [activeScalarName, renderedModel],
  );
  const isPhaseIdField = isVtkPhaseIdField(activeScalarName);
  const cachedGlobalScalarRange = useMemo(
    () => mergeScalarRanges(cachedAnalysisModels, activeScalarName),
    [activeScalarName, cachedAnalysisModels],
  );
  const appliedScalarRange = useMemo<[number, number] | null>(() => {
    if (isPhaseIdField) return getVtkPhaseIdDisplayRange(activeScalarArray?.range ?? null);
    if (!rangeEnabled) return activeScalarArray?.range ?? null;
    if (scalarRangeMode === 'manual') {
      return manualScalarRange ?? activeScalarArray?.range ?? null;
    }
    if (scalarRangeMode === 'cached-global') {
      return cachedGlobalScalarRange ?? activeScalarArray?.range ?? null;
    }
    return activeScalarArray?.range ?? null;
  }, [activeScalarArray?.range, cachedGlobalScalarRange, isPhaseIdField, manualScalarRange, rangeEnabled, scalarRangeMode]);
  useAnalysisActors(readyScene, analysis, activeColorMap, renderedModel, appliedScalarRange);
  const renderScalarRangeOverride = isPhaseIdField || !rangeEnabled ? null : scalarRangeMode === 'manual'
    ? manualScalarRange
    : scalarRangeMode === 'cached-global'
      ? cachedGlobalScalarRange
      : null;
  const activeColorMapRef = useRef(activeColorMap);
  const renderScalarRangeOverrideRef = useRef(renderScalarRangeOverride);
  activeColorMapRef.current = activeColorMap;
  renderScalarRangeOverrideRef.current = renderScalarRangeOverride;
  const scalarBarTicks = useMemo(
    () => isPhaseIdField
      ? getVtkPhaseIdLegendTicks(appliedScalarRange)
      : getColorLegendTicks(createRenderableScalarRange(appliedScalarRange), isMobilePresentation ? 3 : 11),
    [appliedScalarRange, isMobilePresentation, isPhaseIdField],
  );
  const scalarBarDescription = renderedModel?.interfaceOverlay
    ? `${renderedModel.interfaceOverlay.baseField}. ${language === 'en' ? 'Categorical ID colors. Black interfaces where' : 'ID별 범주 색상. 검은 계면 조건:'} rP2 > ${renderedModel.interfaceOverlay.threshold}.`
    : scalarBarTicks.length > 0
    ? `${t('simulation2.vtk.colorMap')}: ${activeColorMap.name}. ${activeScalarName}. ${scalarBarTicks
      .map(tick => `${Math.round(tick.position * 100)}% ${tick.valueLabel}`)
      .join(', ')}`
    : `${t('simulation2.vtk.colorMap')}: ${activeColorMap.name}. ${t('simulation2.vtk.scalarRangePending')}`;
  const histogramBinCount = parsePositiveInteger(histogramBinCountDraft, 32, 1, 128);
  const histogram = useMemo(
    () => legacyStatsEnabled ? computeHistogram(renderedModel, activeScalarName, appliedScalarRange, histogramBinCount) : null,
    [activeScalarName, appliedScalarRange, histogramBinCount, legacyStatsEnabled, renderedModel],
  );
  const histogramSeries = useMemo<AnalysisSeriesValueTableSeries[]>(() => (
    (legacyStatsEnabled ? customAnalysisSeries : []).map(series => {
      const seriesHistogram = computeHistogram(renderedModel, series.scalarName, null, histogramBinCount);
      const rows = seriesHistogram?.bins.map((bin, index) => ({
        id: `${series.id}-${bin.min}-${bin.max}-${index}`,
        x: index === seriesHistogram.bins.length - 1
          ? `[${formatAnalysisNumber(bin.min)}, ${formatAnalysisNumber(bin.max)}]`
          : `[${formatAnalysisNumber(bin.min)}, ${formatAnalysisNumber(bin.max)})`,
        y: formatAnalysisNumber(bin.count),
        xValue: index,
        yValue: bin.count,
      })) ?? [];

      return { ...series, rows };
    })
  ), [customAnalysisSeries, histogramBinCount, legacyStatsEnabled, renderedModel]);
  const gridIndexBounds = useMemo(
    () => getGridIndexBounds(renderedModel),
    [renderedModel],
  );
  const roiRange = useMemo(
    () => parseRoiRange(roiDraft),
    [roiDraft],
  );
  const roiStatistics = useMemo(
    () => legacyStatsEnabled ? computeRoiStatistics(renderedModel, activeScalarName, roiRange) : null,
    [activeScalarName, legacyStatsEnabled, renderedModel, roiRange],
  );
  const pointProbe = useMemo(
    () => (
      renderedModel && selectedPointId !== null
        ? buildPointProbeResult(
            renderedModel,
            selectedPointId,
            cache.currentTimestep,
            activeScalarName,
          )
        : null
    ),
    [activeScalarName, cache.currentTimestep, renderedModel, selectedPointId],
  );
  const pointProbePreview = useMemo(
    () => (
      renderedModel && probePreviewPointId !== null
        ? buildPointProbeResult(
            {
              ...renderedModel,
              scalarArrays: [...renderedModel.scalarArrays, ...Object.values(analysis.outcomes).flatMap(outcome => outcome.result?.derived ? [outcome.result.derived] : [])],
            },
            probePreviewPointId,
            cache.currentTimestep,
            analysis.focused?.type === 'probe' ? analysis.focused.field : activeScalarName,
          )
        : null
    ),
    [activeScalarName, analysis.focused, analysis.outcomes, cache.currentTimestep, probePreviewPointId, renderedModel],
  );
  const lineStartCoordinate = useMemo(
    () => (
      renderedModel && lineStartPointId !== null
        ? getPointCoordinate(renderedModel, lineStartPointId)
        : null
    ),
    [lineStartPointId, renderedModel],
  );
  const lineEndCoordinate = useMemo(
    () => (
      renderedModel && lineEndPointId !== null
        ? getPointCoordinate(renderedModel, lineEndPointId)
        : null
    ),
    [lineEndPointId, renderedModel],
  );
  lineStartCoordinateRef.current = lineStartCoordinate;
  lineEndCoordinateRef.current = lineEndCoordinate;
  const lineProfileSamples = useMemo(
    () => sampleLineProfile(
      renderedModel,
      activeScalarName,
      lineStartPointId,
      lineEndPointId,
      lineResolution,
      lineSamplingPattern,
    ),
    [activeScalarName, lineEndPointId, lineResolution, lineSamplingPattern, lineStartPointId, renderedModel],
  );
  const lineProfileSamplingMethod = getVtkLineProfileSamplingMethod(renderedModel);
  const lineProfileResolutionMetrics = useMemo(() => getVtkProfileResolutionMetrics({
    resolution: lineResolution,
    samplingPattern: lineSamplingPattern,
    start: lineStartCoordinate,
    end: lineEndCoordinate,
    samples: lineProfileSamples,
  }), [lineEndCoordinate, lineProfileSamples, lineResolution, lineSamplingPattern, lineStartCoordinate]);
  const lineProfileSeries = useMemo<AnalysisSeriesValueTableSeries[]>(() => (
    customAnalysisSeries.map(series => {
      const samples = sampleLineProfile(
        renderedModel,
        series.scalarName,
        lineStartPointId,
        lineEndPointId,
        lineResolution,
        lineSamplingPattern,
      );
      const rows = samples
        .filter(sample => sample.value !== null)
        .sort((left, right) => left.distance - right.distance || left.sampleIndex - right.sampleIndex)
        .map(sample => ({
          id: `${series.id}-${sample.sampleIndex}`,
          x: formatAnalysisNumber(sample.distance),
          y: formatAnalysisNumber(sample.value),
          xValue: sample.distance,
          yValue: sample.value ?? undefined,
          detail: formatLineProfileSampleDetail(sample),
        }));

      return { ...series, rows };
    })
  ), [
    customAnalysisSeries,
    lineEndPointId,
    lineResolution,
    lineSamplingPattern,
    lineStartPointId,
    renderedModel,
  ]);
  const phaseFraction = useMemo(
    () => computePhaseFractionsFromSamples(timeAnalysisSamples, activeScalarName),
    [activeScalarName, timeAnalysisSamples],
  );
  const phaseFractionSeries = useMemo<AnalysisSeriesValueTableSeries[]>(() => (
    customAnalysisSeries.map(series => {
      const result = computePhaseFractionsFromSamples(timeAnalysisSamples, series.scalarName);
      const rows = result.rows.map(row => ({
        id: `${series.id}-${row.timestep}`,
        x: formatAnalysisNumber(row.timestep),
        y: formatAnalysisNumber(row.fraction),
        xValue: row.timestep,
        yValue: row.fraction,
      }));

      return { ...series, rows };
    })
  ), [customAnalysisSeries, timeAnalysisSamples]);
  const massThreshold = Math.max(0, parseFiniteNumber(massThresholdDraft) ?? 1);
  const timeAnalysisEndTimestep = timeAnalysisTimestepSelection.timesteps.at(-1) ?? null;
  const massCheck = useMemo(
    () => computeMassCheckFromSamples(
      timeAnalysisSamples,
      activeScalarName,
      timeAnalysisEndTimestep,
      massThreshold,
    ),
    [activeScalarName, massThreshold, timeAnalysisEndTimestep, timeAnalysisSamples],
  );
  const massCheckSeries = useMemo<AnalysisSeriesValueTableSeries[]>(() => (
    customAnalysisSeries.map(series => {
      const result = computeMassCheckFromSamples(
        timeAnalysisSamples,
        series.scalarName,
        timeAnalysisEndTimestep,
        massThreshold,
      );
      const rows = result?.rows.map(row => ({
        id: `${series.id}-${row.timestep}`,
        x: formatAnalysisNumber(row.timestep),
        y: formatAnalysisNumber(row.mean),
        xValue: row.timestep,
        yValue: row.mean ?? undefined,
      })) ?? [];

      return { ...series, rows };
    })
  ), [customAnalysisSeries, massThreshold, timeAnalysisEndTimestep, timeAnalysisSamples]);
  const completedWorkspaceFrame = renderedModel && renderedTimestep === cache.currentTimestep
    ? captureResultRenderedFrame(resultId, fieldName, cache.currentContent, renderedModel) : null;
  const completedWorkspaceFrameRef = useRef(completedWorkspaceFrame);
  completedWorkspaceFrameRef.current = completedWorkspaceFrame;
  const coordinateUnit = useResultCoordinateUnit(sessionId, completedWorkspaceFrame);
  const physicalScale = completedWorkspaceFrame && scaleProjection ? resultScaleBar(scaleProjection, coordinateUnit) : null;
  const baseExportName = useMemo(() => (
    `pfm_${safeFilenameSegment(customFieldSpec?.scalarName ?? fieldName)}_timestep_${safeFilenameSegment(cache.currentTimestep)}`
  ), [cache.currentTimestep, customFieldSpec?.scalarName, fieldName]);
  const downloadCache = useVtkRequestCache();
  const sidebarDownload = useSidebarDownload(`${jobId}:${resultId}:${fieldName}:${showViewerChrome}`, () => {
    const camera = sceneRef.current?.genericRenderWindow.getRenderer().getActiveCamera();
    const size = sceneRef.current?.genericRenderWindow.getApiSpecificRenderWindow?.().getSize?.();
    const capture = camera?.getParallelScale && camera.getParallelProjection && camera.getViewAngle && size ? {
      width: size[0], height: size[1], coordinateUnit,
      camera: { position: [...camera.getPosition()], focalPoint: [...camera.getFocalPoint()], viewUp: [...camera.getViewUp()], parallelProjection: camera.getParallelProjection(), parallelScale: camera.getParallelScale(), viewAngle: camera.getViewAngle() },
      colorMap: activeColorMap, scalarRange: scalarRangeMode === 'auto-current' ? null : appliedScalarRange, renderMode: selectedRenderMode,
    } : undefined;
    const vtkSources = createVtkDataSources(downloadCache, {
      resultId, jobId, field: activeScalarName, primaryField: cacheFieldName, customField: customFieldSpec,
      availableFields: renderedModel?.scalarArrays.map(array => array.name) ?? [],
      supplementalFields: supplementalFieldNames, maxPoints: getVtkGeometryPointBudget(geometryDetail), instances: analysis.instances, probeCoordinate: pointProbe?.coordinate ?? null,
      profile: { start: lineStartCoordinate, end: lineEndCoordinate, resolution: lineResolution, pattern: lineSamplingPattern },
      roi: roiRange, histogram: { bins: histogramBinCount, range: appliedScalarRange }, massThreshold,
      display: { colorMap: activeColorMap, scalarRangeMode, appliedScalarRange, renderMode: selectedRenderMode },
      capture,
    });

    // Desktop exposes only the profile CSV from this dialog; Integrated CSV has its own entry.
    if (isMobilePresentation !== true) return vtkSources.filter(source => source.id === 'profile:csv');

    return [
      ...(jobId && jobStatus !== 'imported' ? [createIntegratedDataSource(jobId)] : []),
      ...vtkSources,
      createOriginalVtkSource(downloadCache, resultId, cacheFieldName),
    ];
  });
  const analysisScopeLabel = renderedModel?.sampled
    ? `${t('simulation2.vtk.analysisScopeSamplePrefix')} ${renderedModel.pointCount.toLocaleString()} ${t('simulation2.vtk.analysisScopeSampleSuffix')}`
    : t('simulation2.vtk.analysisScopeLoaded');
  const shouldUseExternalToolLayout = preferExternalTools || !!toolsPortalElement;
  const toolSectionClass = 'pfm-vtk-tool-surface space-y-3 text-xs text-[var(--pfm-text,#132238)]';
  const customColorStopClass = 'space-y-2 rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-2.5 shadow-inner';
  const analysisSectionClass = shouldUseExternalToolLayout
    ? 'pfm-vtk-tool-surface space-y-4 text-xs text-[var(--pfm-text,#132238)]'
    : 'pfm-vtk-tool-surface border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-4 py-4 text-xs text-[var(--pfm-text,#132238)] max-md:px-3';
  const rangeTabLayoutClass = shouldUseExternalToolLayout
    ? 'space-y-3'
    : 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]';
  const rangeInputLayoutClass = shouldUseExternalToolLayout
    ? 'grid gap-2'
    : 'grid gap-2 sm:grid-cols-[180px_1fr_auto]';
  const twoColumnAnalysisClass = shouldUseExternalToolLayout
    ? 'space-y-3'
    : 'grid gap-3 lg:grid-cols-2';
  const exportButtonGridClass = shouldUseExternalToolLayout
    ? 'grid gap-2'
    : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-4';

  const updateCameraAxes = useCallback(() => {
    const scene = sceneRef.current;
    if (!isVtkSceneActive(sceneRef, scene)) {
      setCameraAxes([]);
      setScaleProjection(null);
      return;
    }

    const camera = scene.genericRenderWindow.getRenderer().getActiveCamera();
    const rect = containerRef.current?.getBoundingClientRect();
    setScaleProjection(rect && camera.getParallelScale && camera.getParallelProjection ? {
      width: rect.width, height: rect.height, parallelScale: camera.getParallelScale(), parallelProjection: camera.getParallelProjection(),
    } : null);
    setCameraAxes(buildCameraAxisOverlayVectors({
      position: camera.getPosition(),
      focalPoint: camera.getFocalPoint(),
      viewUp: camera.getViewUp(),
    }));
  }, []);

  const scheduleCameraAxesUpdate = useCallback(() => {
    if (cameraAxisFrameRef.current !== null) return;

    cameraAxisFrameRef.current = window.requestAnimationFrame(() => {
      cameraAxisFrameRef.current = null;
      updateCameraAxes();
    });
  }, [updateCameraAxes]);

  const markRenderedFieldStale = useCallback(() => {
    onRenderedFrameChangeRef.current?.(null);
    setRenderedModel(null);
    setRenderedTimestep(null);
    setRenderError(null);

    const scene = sceneRef.current;
    if (!isVtkSceneActive(sceneRef, scene)) return;

    scene.scalarBarActor.setVisibility(false);
    const detachedActors = detachStaleFieldActors(scene);
    if (!detachedActors) {
      renderActiveVtkScene(sceneRef, scene);
    }
  }, []);

  const handleViewerFieldChange = useCallback((nextFieldName: string) => {
    if (nextFieldName === fieldName) return;

    markRenderedFieldStale();
    onFieldChange(nextFieldName);
  }, [fieldName, markRenderedFieldStale, onFieldChange]);

  const commitTimestep = useCallback((value: number | null) => {
    const timestep = findNearestTimestep(timesteps, value);
    if (timestep === null) return;
    setCurrentTimestep(timestep);
    setDraftTimestep(timestep);
  }, [setCurrentTimestep, timesteps]);

  useEffect(() => {
    setDraftTimestep(cache.currentTimestep);
    setTimestepInputDraft(cache.currentTimestep === null ? '' : String(cache.currentTimestep));
    setTimestepInputError(null);
  }, [cache.currentTimestep]);

  useEffect(() => {
    onCurrentTimestepChangeRef.current?.(cache.currentTimestep);
  }, [cache.currentTimestep]);

  useLayoutEffect(() => {
    markRenderedFieldStale();
  }, [fieldName, geometryDetail, markRenderedFieldStale, renderingBackend, resultId, cache.currentTimestep]);

  useEffect(() => {
    hasNotifiedFirstTimestepLoadedRef.current = false;
  }, [fieldName, resultId]);

  useEffect(() => {
    hasFittedCurrentResultCameraRef.current = false;
    restoredViewPlaneRef.current = null;
    viewPlaneRef.current = initialGridRef.current
      ? resolveVtkGridViewPlane(initialGridRef.current)
      : 'xz';
    setIsInitialGridVisible(
      initialGridRef.current !== null
      && !renderedResultIdsRef.current.has(resultId),
    );
  }, [resultId]);

  useEffect(() => {
    if (cache.currentTimestep !== null && cache.currentEntry?.status === 'ready') {
      if (!hasNotifiedFirstTimestepLoadedRef.current) {
        hasNotifiedFirstTimestepLoadedRef.current = true;
        onFirstTimestepLoaded?.();
      }
    }
  }, [cache.currentEntry?.status, cache.currentTimestep, onFirstTimestepLoaded]);

  const handleTimestepLoadFailure = useCallback((failedTimestep: number) => {
    markRenderedFieldStale();
    onCurrentTimestepLoadErrorRef.current?.(failedTimestep);

    toast({
      variant: 'destructive',
      title: t('simulation2.vtk.timestepLoadFailedTitle'),
      description: t('simulation2.vtk.timestepLoadFailed')
        .replace('{failed}', String(failedTimestep)),
    });
  }, [markRenderedFieldStale, t, toast]);

  useVtkTimestepLoadFailureNotification({
    currentTimestep: cache.currentTimestep,
    currentEntryStatus: cache.currentEntry?.status ?? null,
    onFailure: handleTimestepLoadFailure,
  });

  useEffect(() => {
    setSelectedPointId(null);
    setLineStartPointId(null);
    setLineEndPointId(null);
  }, [cache.currentTimestep, fieldName]);

  useEffect(() => {
    setManualRangeDraft({ min: '', max: '' });
    setManualScalarRange(null);
    setRangeValidationError(null);
  }, [fieldName]);

  useEffect(() => {
    if (!gridIndexBounds) return;
    setRoiDraft(rangeToDraft(gridIndexBounds));
  }, [gridIndexBounds]);

  const literatureCaptureIdentity = !isViewerDataPending && !hasViewerDataError
    && (!customFieldSpec || customFieldSpec.interfaceOverlay)
    ? comparisonFrameCapture(resultId, cacheFieldName, cache.currentContent, renderedModel, renderedTimestep,
      getSupplementalFieldContent('rP2', renderedTimestep)) : null;
  const literatureCaptureIdentityRef = useRef(literatureCaptureIdentity);
  literatureCaptureIdentityRef.current = literatureCaptureIdentity;

  const captureLiteratureAppearance: SimulationAppearanceCapture = async () => {
    const scene = sceneRef.current;
    const identity = literatureCaptureIdentityRef.current;
    if (!identity || !isVtkSceneActive(sceneRef, scene)) {
      throw new Error(language === 'en' ? 'Load the current frame completely, then capture again.' : '현재 출력을 완전히 불러온 뒤 화면을 다시 저장하세요.');
    }
    const camera = captureViewerCamera(scene.genericRenderWindow.getRenderer().getActiveCamera(), lock2dViewRef.current, viewPlaneRef.current);
    const originalIdentity = JSON.stringify(identity);
    const capture = scene.genericRenderWindow.getRenderWindow().captureImages?.('image/png', { resetCamera: false })[0];
    renderActiveVtkScene(sceneRef, scene);
    const image = capture ? await capture : containerRef.current?.querySelector('canvas')?.toDataURL('image/png');
    if (!image) throw new Error(language === 'en' ? 'Capture the visible simulation again.' : '표시된 시뮬레이션 화면을 다시 저장하세요.');
    const imageDataUrl = await boundSimulationCapture(image);
    const currentCamera = captureViewerCamera(scene.genericRenderWindow.getRenderer().getActiveCamera(), lock2dViewRef.current, viewPlaneRef.current);
    if (!isVtkSceneActive(sceneRef, scene) || originalIdentity !== JSON.stringify(literatureCaptureIdentityRef.current)
      || JSON.stringify(camera) !== JSON.stringify(currentCamera)) {
      throw new Error(language === 'en' ? 'The view changed during capture. Pause playback and capture again.' : '화면 저장 중 출력이 바뀌었습니다. 재생을 멈춘 뒤 다시 저장하세요.');
    }
    return { kind: 'simulation', imageDataUrl, capture: { ...identity, ...(camera ? { camera } : {}) } };
  };
  const restoreAnalysis = analysis.restore;
  useEffect(() => {
    if (!restoredWorkspace || restorationApplied.current === restoredWorkspace.key || !completedWorkspaceFrame) return;
    const saved = restoredWorkspace.selection;
    if (saved.frame.resultId !== resultId || saved.frame.fieldName !== fieldName
      || saved.frame.outputTimestep !== renderedTimestep) return;
    const scene = sceneRef.current;
    if (saved.camera && (!scene || !isVtkSceneActive(sceneRef, scene))) return;
    restorationApplied.current = restoredWorkspace.key;
    if (!matchesSavedViewerFrame(completedWorkspaceFrame, saved)) {
      setWorkspaceWarning('표시된 원본이 저장 시점과 달라 분석 설정을 적용하지 않았습니다. 현재 화면을 확인하고 다시 저장해 주세요.');
      return;
    }
    setWorkspaceWarning(null);
    if (saved.camera && scene) {
      const camera = scene.genericRenderWindow.getRenderer().getActiveCamera();
      if (applyViewerCamera(camera, saved.camera)) {
        restoredViewPlaneRef.current = restoredViewerPlane(saved.camera);
        viewPlaneRef.current = resolveViewerPlane(restoredViewPlaneRef.current, viewPlaneRef.current);
        if (saved.camera.lock2dView != null) {
          lock2dViewRef.current = saved.camera.lock2dView;
          setLock2dView(saved.camera.lock2dView);
          mouseInteractionModeRef.current = saved.camera.lock2dView ? 'pan' : 'rotate';
          setMouseInteractionMode(saved.camera.lock2dView ? 'pan' : 'rotate');
        }
        hasFittedCurrentResultCameraRef.current = true;
        renderActiveVtkScene(sceneRef, scene); scheduleCameraAxesUpdate();
      } else setWorkspaceWarning('카메라 설정을 확인해 주세요. 결과와 분석 설정은 복원했습니다.');
    }
    restoreAnalysis(restoreAnalysisTools(saved));
    if (saved.indexRegion) {
      const [iMin, iMax, jMin, jMax, kMin, kMax] = saved.indexRegion;
      setRoiDraft(rangeToDraft({ iMin, iMax, jMin, jMax, kMin, kMax }));
    } else setRoiDraft({ iMin: '', iMax: '', jMin: '', jMax: '', kMin: '', kMax: '' });
  }, [restoredWorkspace, completedWorkspaceFrame, resultId, fieldName, renderedTimestep, restoreAnalysis, readyScene, scheduleCameraAxesUpdate]);

  useEffect(() => {
    const range = activeScalarArray?.range;
    if (!range) return;
    setManualRangeDraft(prev => (
      prev.min || prev.max
        ? prev
        : { min: String(range[0]), max: String(range[1]) }
    ));
  }, [activeScalarArray?.range]);


  useEffect(() => {
    let cancelled = false;
    let cleanupScene: (() => void) | null = null;
    let initializationSubscription: { unsubscribe: () => void } | null = null;

    setReadyScene(null);
    setRenderError(null);

    void loadVtkRuntime()
      .then(runtime => {
        const container = containerRef.current;
        if (cancelled || !container) return;

        const genericRenderWindow = runtime.vtkGenericRenderWindow.newInstance({
          background: [
            ...parseHexColorToNormalizedRgb(
              viewerBackgroundColorRef.current,
              [1, 1, 1],
            ),
            1,
          ],
          defaultViewAPI: renderingBackend,
        });
        genericRenderWindow.setContainer(container);
        const interactionController = installVtkViewerInteractionController(
          genericRenderWindow.getInteractor(),
          container,
          {
            getMouseInteractionMode: () => mouseInteractionModeRef.current,
            getTouchInteractionMode: () => mobilePresentationRef.current ? mouseInteractionModeRef.current : 'rotate',
            is2dViewLocked: () => lock2dViewRef.current,
          },
        );
        const initialScalarBarViewport = resizeVtkRenderSurface(
          genericRenderWindow,
          container,
          renderResolutionScaleRef.current,
        );
        setScalarBarViewport(initialScalarBarViewport);

        const mapper = runtime.vtkMapper.newInstance();
        const actor = runtime.vtkActor.newInstance();
        actor.setMapper(mapper);
        applyRenderModeToActor(actor, DEFAULT_VTK_RENDER_MODE, null);

        const initialGridMapper = runtime.vtkMapper.newInstance();
        const initialGridActor = runtime.vtkActor.newInstance();
        initialGridActor.setMapper(initialGridMapper);
        initialGridMapper.setScalarVisibility(false);
        applyInitialGroundPlaneStyle(initialGridActor);

        const profileLineMapper = runtime.vtkMapper.newInstance();
        const profileLineActor = runtime.vtkActor.newInstance();
        profileLineActor.setMapper(profileLineMapper);
        profileLineMapper.setScalarVisibility(false);
        applyProfileLineStyleToActor(profileLineActor, DEFAULT_PROFILE_LINE_COLOR);

        const profileStartMapper = runtime.vtkMapper.newInstance();
        const profileStartActor = runtime.vtkActor.newInstance();
        profileStartActor.setMapper(profileStartMapper);
        profileStartMapper.setScalarVisibility(false);
        applyProfileStartStyleToActor(profileStartActor);

        const scalarBarActor = runtime.vtkScalarBarActor.newInstance();
        configureScalarBarActor(
          scalarBarActor,
          viewerBackgroundColorRef.current,
          getResponsiveColorLegendLayout(
            scalarBarLayoutRef.current,
            initialScalarBarViewport,
          ),
          initialScalarBarViewport,
          scalarBarTextSettingsRef.current,
        );

        const renderer = genericRenderWindow.getRenderer();
        renderer.setUseShadows?.(false);
        renderer.addActor(scalarBarActor);

        const scene: VtkScene = {
          genericRenderWindow,
          interactionController,
          mapper,
          actor,
          initialGridMapper,
          initialGridActor,
          profileLineMapper,
          profileLineActor,
          profileStartMapper,
          profileStartActor,
          scalarBarActor,
          runtime,
          actorAdded: false,
          initialGridActorAdded: false,
          profileLineActorAdded: false,
          profileStartActorAdded: false,
          scalarBarActorAdded: true,
          renderingBackend,
          pipelineSettleFrameId: null,
          ready: false,
          disposed: false,
        };
        sceneRef.current = scene;

        const resizeObserver = typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              if (!isVtkSceneActive(sceneRef, scene)) return;

              const nextScalarBarViewport = resizeVtkRenderSurface(
                genericRenderWindow,
                container,
                renderResolutionScaleRef.current,
              );
              scheduleCameraAxesUpdate();
              setScalarBarViewport(current => {
                if (current === null || nextScalarBarViewport === null) {
                  return current === nextScalarBarViewport ? current : nextScalarBarViewport;
                }
                return current.width === nextScalarBarViewport.width
                  && current.height === nextScalarBarViewport.height
                  && current.rasterScale === nextScalarBarViewport.rasterScale
                  ? current
                  : nextScalarBarViewport;
              });
              if (
                scene.initialGridActorAdded
                && !renderedResultIdsRef.current.has(resultIdRef.current)
              ) {
                orientCameraToViewPlane(genericRenderWindow, viewPlaneRef.current);
                renderActiveVtkScene(sceneRef, scene);
                scheduleCameraAxesUpdate();
              }
            })
          : null;
        resizeObserver?.observe(container);

        cleanupScene = () => {
          if (scene.disposed) return;

          scene.ready = false;
          scene.disposed = true;
          if (sceneRef.current === scene) sceneRef.current = null;
          setReadyScene(currentScene => currentScene === scene ? null : currentScene);
          initializationSubscription?.unsubscribe();
          resizeObserver?.disconnect();
          if (scene.pipelineSettleFrameId !== null) {
            window.cancelAnimationFrame(scene.pipelineSettleFrameId);
            scene.pipelineSettleFrameId = null;
          }
          if (scene.actorAdded) {
            renderer.removeActor(actor);
          }
          if (scene.initialGridActorAdded) {
            renderer.removeActor(initialGridActor);
          }
          if (scene.profileLineActorAdded) {
            renderer.removeActor(profileLineActor);
          }
          if (scene.profileStartActorAdded) {
            renderer.removeActor(profileStartActor);
          }
          if (scene.scalarBarActorAdded) {
            renderer.removeActor(scalarBarActor);
          }
          if (cameraAxisFrameRef.current !== null) {
            window.cancelAnimationFrame(cameraAxisFrameRef.current);
            cameraAxisFrameRef.current = null;
          }
          activePolyDataRef.current?.delete?.();
          activePolyDataRef.current = null;
          activeInitialGroundPlaneSourceRef.current?.delete?.();
          activeInitialGroundPlaneSourceRef.current = null;
          activeProfileLinePolyDataRef.current?.delete?.();
          activeProfileLinePolyDataRef.current = null;
          activeProfileStartPolyDataRef.current?.delete?.();
          activeProfileStartPolyDataRef.current = null;
          scalarBarActor.delete?.();
          const lookupTable = activeLookupTableRef.current;
          activeLookupTableRef.current = null;
          interactionController.dispose();
          profileLineActor.delete?.();
          profileLineMapper.delete?.();
          profileStartActor.delete?.();
          profileStartMapper.delete?.();
          initialGridActor.delete?.();
          initialGridMapper.delete?.();
          actor.delete?.();
          mapper.delete?.();
          genericRenderWindow.delete?.();
          lookupTable?.delete?.();
          hasFittedCurrentResultCameraRef.current = false;
          setCameraAxes([]);
        };

        const activateScene = () => {
          if (cancelled || sceneRef.current !== scene || scene.disposed) return;
          scene.ready = true;
          setReadyScene(scene);
          scheduleCameraAxesUpdate();
        };
        const apiSpecificRenderWindow = genericRenderWindow.getApiSpecificRenderWindow?.();
        if (
          renderingBackend === 'WebGPU'
          && apiSpecificRenderWindow?.getInitialized
          && !apiSpecificRenderWindow.getInitialized()
          && apiSpecificRenderWindow.onInitialized
        ) {
          initializationSubscription = apiSpecificRenderWindow.onInitialized(() => {
            initializationSubscription?.unsubscribe();
            initializationSubscription = null;
            activateScene();
          });
          apiSpecificRenderWindow.initialize?.();
        } else {
          activateScene();
        }
      })
      .catch(error => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'VTK.js renderer failed to load.';
        setRenderError(message);
        setReadyScene(null);
      });

    return () => {
      cancelled = true;
      cleanupScene?.();
    };
  }, [renderingBackend, scheduleCameraAxesUpdate]);

  useEffect(() => {
    const scene = sceneRef.current;
    const container = containerRef.current;
    if (!readyScene || !isVtkSceneActive(sceneRef, scene) || !container) return;

    setScalarBarViewport(resizeVtkRenderSurface(
      scene.genericRenderWindow,
      container,
      renderResolutionScale,
    ));
    scheduleCameraAxesUpdate();
  }, [readyScene, renderResolutionScale, scheduleCameraAxesUpdate]);

  useEffect(() => {
    viewerBackgroundColorRef.current = viewerBackgroundColor;

    const scene = sceneRef.current;
    if (!readyScene || !isVtkSceneActive(sceneRef, scene)) return;

    scene.genericRenderWindow.getRenderer().setBackground(
      ...parseHexColorToNormalizedRgb(
        viewerBackgroundColor,
        DEFAULT_VIEWER_BACKGROUND_RGB,
      ),
      1,
    );
    applyScalarBarTextStyle(
      scene.scalarBarActor,
      viewerBackgroundColor,
      scalarBarViewport,
      isMobilePresentation ? mobileScalarBarTextSettings : scalarBarTextSettings,
    );
    renderActiveVtkScene(sceneRef, scene);
  }, [readyScene, scalarBarTextSettings, mobileScalarBarTextSettings, isMobilePresentation, scalarBarViewport, viewerBackgroundColor]);

  useEffect(() => {
    scalarBarLayoutRef.current = scalarBarLayout;

    const scene = sceneRef.current;
    if (!readyScene || !isVtkSceneActive(sceneRef, scene)) return;

    const actor = scene.scalarBarActor;
    if (isMobilePresentation) actor.setOrientationToHorizontal();
    else actor.setOrientationToVertical();
    actor.setAxisTitlePixelOffset(isMobilePresentation ? 3 : 6);
    actor.setTickLabelPixelOffset(isMobilePresentation ? 3 : 6);
    actor.setAutoLayout(createScalarBarAutoLayout(actor, !!isMobilePresentation));
    actor.setGenerateTicks(isVtkPhaseIdField(renderedModel?.scalarName)
      ? generatePhaseIdScalarBarTicks
      : isMobilePresentation ? generateMobileScalarBarTicks : generateScalarBarTicks);
    const label = renderedModel?.scalarName ?? 'Scalar';
    actor.setAxisLabel(isMobilePresentation && label.length > 26 ? `${label.slice(0, 23)}...` : label);
    applyScalarBarLayout(actor, responsiveScalarBarLayout, !!isMobilePresentation);
    renderActiveVtkScene(sceneRef, scene);
  }, [readyScene, responsiveScalarBarLayout, scalarBarLayout, isMobilePresentation, renderedModel]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!readyScene || !isVtkSceneActive(sceneRef, scene)) return;

    const renderer = scene.genericRenderWindow.getRenderer();
    if (!initialGrid || renderedResultIdsRef.current.has(resultId)) {
      if (scene.initialGridActorAdded) {
        renderer.removeActor(scene.initialGridActor);
        scene.initialGridActorAdded = false;
      }
      activeInitialGroundPlaneSourceRef.current?.delete?.();
      activeInitialGroundPlaneSourceRef.current = null;
      setIsInitialGridVisible(false);
      renderActiveVtkScene(sceneRef, scene);
      return;
    }

    const groundPlaneSource = createInitialGroundPlaneSource(scene.runtime);
    const viewPlane: VtkGridViewPlane = 'xz';
    viewPlaneRef.current = viewPlane;
    activeInitialGroundPlaneSourceRef.current?.delete?.();
    activeInitialGroundPlaneSourceRef.current = groundPlaneSource;
    scene.initialGridMapper.setInputConnection(groundPlaneSource.getOutputPort());
    scene.initialGridMapper.setScalarVisibility(false);
    applyInitialGroundPlaneStyle(scene.initialGridActor);
    if (!scene.initialGridActorAdded) {
      renderer.addActor(scene.initialGridActor);
      scene.initialGridActorAdded = true;
    }
    orientCameraToViewPlane(scene.genericRenderWindow, viewPlane);
    setIsInitialGridVisible(true);
    renderActiveVtkScene(sceneRef, scene);
    scheduleCameraAxesUpdate();
  }, [initialGrid, readyScene, resultId, scheduleCameraAxesUpdate]);

  useLayoutEffect(() => {
    const scene = readyScene;
    if (!isVtkSceneActive(sceneRef, scene) || !cache.currentContent) return;
    if (isCustomCurrentContentPending) return;

    try {
      const model = getOrBuildViewerModel(cache.currentContent, cache.currentTimestep);
      const polyData = createPolyData(model, scene.runtime, selectedRenderModeRef.current);
      activePolyDataRef.current?.delete?.();
      activePolyDataRef.current = polyData;

      scene.mapper.setInputData(polyData);
      scene.mapper.setScalarVisibility(false);
      scene.actor.getProperty().setPointSize?.(model.sampled ? 2 : 3);

      const renderer = scene.genericRenderWindow.getRenderer();
      if (!scene.actorAdded) {
        renderer.addActor(scene.actor);
        scene.actorAdded = true;
      }
      if (scene.initialGridActorAdded) {
        renderer.removeActor(scene.initialGridActor);
        scene.initialGridActorAdded = false;
      }
      activeInitialGroundPlaneSourceRef.current?.delete?.();
      activeInitialGroundPlaneSourceRef.current = null;
      const shouldFitCurrentResultCamera = !hasFittedCurrentResultCameraRef.current;
      if (shouldFitCurrentResultCamera) {
        orientCameraToViewPlane(
          scene.genericRenderWindow,
          viewPlaneRef.current,
          model.bounds,
        );
      } else if (lock2dView) {
        constrainCameraToViewPlaneAxis(renderer, viewPlaneRef.current);
      }
      applyRenderModeToActor(scene.actor, selectedRenderModeRef.current, model);
      applyColorMapToScene(
        scene,
        model,
        activeColorMapRef.current,
        activeLookupTableRef,
        renderScalarRangeOverrideRef.current,
        mobilePresentationRef.current,
      );
      appliedColorMapStateRef.current = {
        model,
        colorMap: activeColorMapRef.current,
        scalarRange: createRenderableScalarRange(isVtkPhaseIdField(model.scalarName)
          ? getVtkPhaseIdDisplayRange(model.scalarRange)
          : renderScalarRangeOverrideRef.current ?? model.scalarRange),
      };
      if (!renderActiveVtkScene(sceneRef, scene)) return;
      if (shouldFitCurrentResultCamera) {
        scheduleWebGpuPipelineSettleRender(sceneRef, scene);
      }
      if (shouldFitCurrentResultCamera) {
        hasFittedCurrentResultCameraRef.current = true;
      }
      renderedResultIdsRef.current.add(resultId);
      setIsInitialGridVisible(false);
      scheduleCameraAxesUpdate();
      setRenderedModel(model);
      setRenderedTimestep(cache.currentTimestep);
      setRenderError(null);
      onRenderedFrameChangeRef.current?.(
        captureResultRenderedFrame(resultId, fieldName, cache.currentContent, model),
      );
      if (cache.currentTimestep !== null) {
        onCurrentTimestepRenderedRef.current?.(cache.currentTimestep);
        if (isViewedPreviewVisible(containerRef.current)) {
          recordViewedPreview({ resultId, fieldName, timestep: cache.currentTimestep, viewedAt: new Date().toISOString() }, async () => {
            if (!isVtkSceneActive(sceneRef, scene) || !isViewedPreviewVisible(containerRef.current)) return null;
            const capture = scene.genericRenderWindow.getRenderWindow().captureImages?.('image/png', { resetCamera: false })[0];
            renderActiveVtkScene(sceneRef, scene);
            return capture ? await capture : containerRef.current?.querySelector('canvas')?.toDataURL('image/png') ?? null;
          });
        }
      }
      prefetchBufferedTimesteps();
    } catch (error) {
      if (!isVtkSceneActive(sceneRef, scene)) return;

      const message = error instanceof Error ? error.message : 'VTK 데이터를 렌더링하지 못했습니다.';
      setRenderError(message);
      onRenderedFrameChangeRef.current?.(null);
      if (cache.currentTimestep !== null) {
        onCurrentTimestepLoadErrorRef.current?.(cache.currentTimestep);
      }
    }
  }, [
    cache.currentContent,
    cache.currentTimestep,
    getOrBuildViewerModel,
    isCustomCurrentContentPending,
    lock2dView,
    prefetchBufferedTimesteps,
    resultId,
    readyScene,
    scheduleCameraAxesUpdate,
    fieldName,
    recordViewedPreview,
  ]);

  useEffect(() => {
    selectedRenderModeRef.current = selectedRenderMode;

    const scene = sceneRef.current;
    if (!readyScene || !isVtkSceneActive(sceneRef, scene)) return;

    const activePolyData = activePolyDataRef.current;
    if (activePolyData && renderedModel) {
      applyRenderModeToPolyData(activePolyData, selectedRenderMode, renderedModel);
    }
    applyRenderModeToActor(scene.actor, selectedRenderMode, renderedModel);
    renderActiveVtkScene(sceneRef, scene);
    scheduleCameraAxesUpdate();
  }, [readyScene, renderedModel, scheduleCameraAxesUpdate, selectedRenderMode]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!readyScene || !isVtkSceneActive(sceneRef, scene) || !renderedModel) return;

    const scalarRange = createRenderableScalarRange(appliedScalarRange ?? renderedModel.scalarRange);
    const previousApplication = appliedColorMapStateRef.current;
    if (
      previousApplication?.model === renderedModel
      && previousApplication.colorMap === activeColorMap
      && previousApplication.scalarRange?.[0] === scalarRange?.[0]
      && previousApplication.scalarRange?.[1] === scalarRange?.[1]
    ) return;

    applyColorMapToScene(scene, renderedModel, activeColorMap, activeLookupTableRef, appliedScalarRange, mobilePresentationRef.current);
    appliedColorMapStateRef.current = {
      model: renderedModel,
      colorMap: activeColorMap,
      scalarRange,
    };
    renderActiveVtkScene(sceneRef, scene);
    scheduleCameraAxesUpdate();
  }, [activeColorMap, appliedScalarRange, readyScene, renderedModel, scheduleCameraAxesUpdate]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!readyScene || !isVtkSceneActive(sceneRef, scene)) return;

    const pointerCandidate = profilePointerCandidateRef.current;
    const previewEndCoordinate = (
      isProfilePointerInside
      && lineEndCoordinate === null
      && pointerCandidate?.model === renderedModel
    ) ? pointerCandidate.coordinate : null;
    const displayedEndCoordinate = lineEndCoordinate ?? previewEndCoordinate;
    syncProfileStartActor(
      scene,
      activeProfileStartPolyDataRef,
      isProfileResultVisible ? lineStartCoordinate : null,
      renderedModel?.bounds ?? null,
    );
    const hasRenderableLine = syncProfileLineActor(
      scene,
      activeProfileLinePolyDataRef,
      isProfileResultVisible ? lineStartCoordinate : null,
      isProfileResultVisible ? displayedEndCoordinate : null,
      profileLineStyle,
      profileLineColor,
    );
    setIsProfilePreviewVisible(hasRenderableLine && lineEndCoordinate === null);

    renderActiveVtkScene(sceneRef, scene);
    scheduleCameraAxesUpdate();
  }, [
    isProfileResultVisible,
    isProfilePointerInside,
    lineEndCoordinate,
    lineStartCoordinate,
    profileLineColor,
    profileLineStyle,
    renderedModel,
    scheduleCameraAxesUpdate,
    readyScene,
  ]);

  const applyCurrentViewPlane = useCallback(() => {
    const scene = sceneRef.current;
    if (!isVtkSceneActive(sceneRef, scene)) return;

    orientCameraToViewPlane(scene.genericRenderWindow, viewPlaneRef.current);
    renderActiveVtkScene(sceneRef, scene);
    scheduleCameraAxesUpdate();
  }, [scheduleCameraAxesUpdate]);

  const applyLockedViewPlaneAxis = useCallback(() => {
    const scene = sceneRef.current;
    if (!isVtkSceneActive(sceneRef, scene)) return;

    constrainCameraToViewPlaneAxis(
      scene.genericRenderWindow.getRenderer(),
      viewPlaneRef.current,
    );
    renderActiveVtkScene(sceneRef, scene);
    scheduleCameraAxesUpdate();
  }, [scheduleCameraAxesUpdate]);

  const requestLockedViewPlane = useCallback(() => {
    window.requestAnimationFrame(() => {
      if (lock2dViewRef.current) {
        applyLockedViewPlaneAxis();
      } else {
        updateCameraAxes();
      }
    });
  }, [applyLockedViewPlaneAxis, updateCameraAxes]);

  const handleLock2dViewChange = useCallback((checked: boolean) => {
    lock2dViewRef.current = checked;
    mouseInteractionModeRef.current = checked ? 'pan' : 'rotate';
    setLock2dView(checked);
    setMouseInteractionMode(checked ? 'pan' : 'rotate');
    if (!checked) return;

    const scene = sceneRef.current;
    if (isVtkSceneActive(sceneRef, scene)) {
      scene.interactionController.reset();
    }
    window.requestAnimationFrame(() => {
      if (lock2dViewRef.current) applyLockedViewPlaneAxis();
    });
  }, [applyLockedViewPlaneAxis]);

  const handleMouseInteractionModeChange = useCallback((mode: VtkMouseInteractionMode) => {
    if (lock2dView && mode === 'rotate') return;
    setMouseInteractionMode(mode);
  }, [lock2dView]);

  const handleTimelineMove = useCallback((delta: number) => {
    const timestep = moveTimestepByIndex(cache.timesteps, cache.currentTimestep, delta);
    if (timestep !== null) commitTimestep(timestep);
  }, [
    cache.currentTimestep,
    cache.timesteps,
    commitTimestep,
  ]);

  const handleDirectTimestepCommit = useCallback(() => {
    const result = parseDirectTimestepInput(
      timestepInputDraft,
      directTimestepMax,
      directTimestepInputMessages,
    );
    if (result.error || result.timestep === null) {
      setTimestepInputError(result.error ?? directTimestepInputHint);
      return;
    }

    setTimestepInputError(null);
    setTimestepInputDraft(String(result.timestep));
    commitTimestep(result.timestep);
  }, [
    commitTimestep,
    directTimestepInputHint,
    directTimestepInputMessages,
    directTimestepMax,
    timestepInputDraft,
  ]);

  const handleResetCamera = useCallback(() => {
    restoredViewPlaneRef.current = null;
    viewPlaneRef.current = initialGridRef.current
      ? resolveVtkGridViewPlane(initialGridRef.current)
      : 'xz';
    applyCurrentViewPlane();
  }, [applyCurrentViewPlane]);

  const handleFitCamera = useCallback(() => {
    const scene = sceneRef.current;
    if (!isVtkSceneActive(sceneRef, scene)) return;
    // Fit preserves the current view direction. Reset is the separate action
    // that restores the configured default plane and camera orientation.
    fitCameraToScreen(scene.genericRenderWindow.getRenderer());
    renderActiveVtkScene(sceneRef, scene);
    scheduleCameraAxesUpdate();
  }, [scheduleCameraAxesUpdate]);

  const handleApplyManualRange = useCallback(() => {
    const min = parseFiniteNumber(manualRangeDraft.min);
    const max = parseFiniteNumber(manualRangeDraft.max);
    if (min === null || max === null) {
      setRangeValidationError(t('simulation2.vtk.rangeNumbersRequired'));
      return;
    }
    if (min >= max) {
      setRangeValidationError(t('simulation2.vtk.rangeMinLessThanMax'));
      return;
    }
    setManualScalarRange([min, max]);
    setScalarRangeMode('manual');
    setRangeValidationError(null);
  }, [manualRangeDraft.max, manualRangeDraft.min, t]);

  const handleApplyTimeAnalysisRange = useCallback(() => {
    const range: VtkTimeAnalysisRange = {
      startTimestep: parseFiniteNumber(timeAnalysisRangeDraft.startTimestep) ?? Number.NaN,
      endTimestep: parseFiniteNumber(timeAnalysisRangeDraft.endTimestep) ?? Number.NaN,
      stride: parseFiniteNumber(timeAnalysisRangeDraft.stride) ?? Number.NaN,
    };
    const selection = selectTimeAnalysisTimesteps(timesteps, range);
    if (selection.error) {
      setTimeAnalysisRangeError(selection.error);
      return;
    }

    setAppliedTimeAnalysisRange({ ...range, ownerKey: timeAnalysisOwnerKey });
    setTimeAnalysisRangeError(null);
  }, [timeAnalysisOwnerKey, timeAnalysisRangeDraft, timesteps]);

  const positionPointerOverlay = useCallback((
    pointer: VtkPointerPosition,
    overlay: HTMLDivElement | null,
  ) => {
    const container = containerRef.current;
    if (!container || !overlay) return;

    const rect = container.getBoundingClientRect();
    const localX = pointer.clientX - rect.left;
    const localY = pointer.clientY - rect.top;
    const margin = 8;
    const pointerOffset = 14;
    const overlayWidth = overlay.offsetWidth;
    const overlayHeight = overlay.offsetHeight;
    const preferredLeft = localX + pointerOffset;
    const preferredTop = localY + pointerOffset;
    const left = preferredLeft + overlayWidth <= rect.width - margin
      ? preferredLeft
      : localX - overlayWidth - pointerOffset;
    const top = preferredTop + overlayHeight <= rect.height - margin
      ? preferredTop
      : localY - overlayHeight - pointerOffset;
    const clampedLeft = Math.min(
      Math.max(margin, left),
      Math.max(margin, rect.width - overlayWidth - margin),
    );
    const clampedTop = Math.min(
      Math.max(margin, top),
      Math.max(margin, rect.height - overlayHeight - margin),
    );

    overlay.style.transform = `translate3d(${Math.round(clampedLeft)}px, ${Math.round(clampedTop)}px, 0)`;
  }, []);

  const resolveViewerPointerCandidate = useCallback((pointer: VtkPointerPosition) => {
    const container = containerRef.current;
    const scene = sceneRef.current;
    if (!container || !renderedModel) return null;

    const world = isVtkSceneActive(sceneRef, scene)
      ? projectPointerToCurrentViewPlane(
        pointer,
        scene,
        renderedModel,
        container,
        viewPlaneRef.current,
      )
      : projectPointerToViewPlaneBounds(
        pointer,
        renderedModel.bounds,
        container,
        viewPlaneRef.current,
      );
    if (!world) return null;

    const nearest = findNearestPointId(renderedModel, world);
    if (!nearest) return null;

    return {
      model: renderedModel,
      pointId: nearest.pointId,
      coordinate: getPointCoordinate(renderedModel, nearest.pointId),
    } satisfies VtkViewerPointerCandidate;
  }, [renderedModel]);

  const restoreCommittedProfileLine = useCallback(() => {
    const scene = sceneRef.current;
    if (!isVtkSceneActive(sceneRef, scene)) return;

    syncProfileLineActor(
      scene,
      activeProfileLinePolyDataRef,
      isProfileResultVisible ? lineStartCoordinateRef.current : null,
      isProfileResultVisible ? lineEndCoordinateRef.current : null,
      profileLineStyle,
      profileLineColor,
    );
    setIsProfilePreviewVisible(false);
    renderActiveVtkScene(sceneRef, scene);
    scheduleCameraAxesUpdate();
  }, [
    isProfileResultVisible,
    profileLineColor,
    profileLineStyle,
    scheduleCameraAxesUpdate,
  ]);

  const resetProfilePointerTracking = useCallback(() => {
    if (profilePointerFrameRef.current !== null) {
      window.cancelAnimationFrame(profilePointerFrameRef.current);
      profilePointerFrameRef.current = null;
    }
    pendingProfilePointerRef.current = null;
    profilePointerCandidateRef.current = null;
    setIsProfilePointerInside(false);
    setIsProfilePreviewVisible(false);
  }, []);

  const clearProfilePointerInteraction = useCallback((restoreCommittedLine: boolean) => {
    resetProfilePointerTracking();
    if (restoreCommittedLine) restoreCommittedProfileLine();
  }, [resetProfilePointerTracking, restoreCommittedProfileLine]);

  const flushPendingProfilePointerCandidate = useCallback(() => {
    const pendingPointer = pendingProfilePointerRef.current;
    if (!pendingPointer) return profilePointerCandidateRef.current;

    if (profilePointerFrameRef.current !== null) {
      window.cancelAnimationFrame(profilePointerFrameRef.current);
      profilePointerFrameRef.current = null;
    }
    pendingProfilePointerRef.current = null;
    const candidate = resolveViewerPointerCandidate(pendingPointer);
    profilePointerCandidateRef.current = candidate;
    return candidate;
  }, [resolveViewerPointerCandidate]);

  const scheduleProfilePointerCandidate = useCallback((pointer: VtkPointerPosition) => {
    positionPointerOverlay(pointer, profileCursorGuideRef.current);
    setIsProfilePointerInside(true);
    pendingProfilePointerRef.current = pointer;
    if (profilePointerFrameRef.current !== null) return;

    profilePointerFrameRef.current = window.requestAnimationFrame(() => {
      profilePointerFrameRef.current = null;
      const pendingPointer = pendingProfilePointerRef.current;
      if (!pendingPointer) return;
      pendingProfilePointerRef.current = null;

      const candidate = resolveViewerPointerCandidate(pendingPointer);
      if (!candidate) {
        profilePointerCandidateRef.current = null;
        if (lineEndPointIdRef.current === null) restoreCommittedProfileLine();
        return;
      }

      const previousCandidate = profilePointerCandidateRef.current;
      profilePointerCandidateRef.current = candidate;
      if (
        previousCandidate?.model === candidate.model
        && previousCandidate.pointId === candidate.pointId
      ) return;
      if (lineStartPointIdRef.current === null || lineEndPointIdRef.current !== null) return;

      const scene = sceneRef.current;
      if (!isVtkSceneActive(sceneRef, scene)) return;
      const hasPreview = syncProfileLineActor(
        scene,
        activeProfileLinePolyDataRef,
        lineStartCoordinateRef.current,
        candidate.coordinate,
        profileLineStyle,
        profileLineColor,
      );
      setIsProfilePreviewVisible(hasPreview);
      renderActiveVtkScene(sceneRef, scene);
      scheduleCameraAxesUpdate();
    });
  }, [
    positionPointerOverlay,
    profileLineColor,
    profileLineStyle,
    resolveViewerPointerCandidate,
    restoreCommittedProfileLine,
    scheduleCameraAxesUpdate,
  ]);

  const resetProbePointerTracking = useCallback(() => {
    if (probePointerFrameRef.current !== null) {
      window.cancelAnimationFrame(probePointerFrameRef.current);
      probePointerFrameRef.current = null;
    }
    pendingProbePointerRef.current = null;
    setProbePreviewPointId(null);
    setIsProbePointerInside(false);
  }, []);

  const scheduleProbePointerPreview = useCallback((pointer: VtkPointerPosition) => {
    positionPointerOverlay(pointer, probeCursorPreviewRef.current);
    setIsProbePointerInside(true);
    pendingProbePointerRef.current = pointer;
    if (probePointerFrameRef.current !== null) return;

    probePointerFrameRef.current = window.requestAnimationFrame(() => {
      probePointerFrameRef.current = null;
      const pendingPointer = pendingProbePointerRef.current;
      if (!pendingPointer) return;
      pendingProbePointerRef.current = null;

      const candidate = resolveViewerPointerCandidate(pendingPointer);
      setProbePreviewPointId(currentPointId => (
        currentPointId === candidate?.pointId ? currentPointId : candidate?.pointId ?? null
      ));
    });
  }, [positionPointerOverlay, resolveViewerPointerCandidate]);

  const handleViewerPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest?.('[data-vtk-overlay-control]')) return;
    if (
      !isPointerAnalysisToolActive
      || isMobilePresentation !== false
      || event.pointerType !== 'mouse'
      || !renderedModel
    ) return;

    lastViewerPointerTypeRef.current = event.pointerType;
    if (event.buttons !== 0) {
      if (isProfileInteractionActive && (
        profilePointerFrameRef.current !== null
        || pendingProfilePointerRef.current !== null
        || profilePointerCandidateRef.current !== null
      )) clearProfilePointerInteraction(true);
      if (isProbeInteractionActive) resetProbePointerTracking();
      return;
    }

    event.currentTarget.focus({ preventScroll: true });
    const pointer = { clientX: event.clientX, clientY: event.clientY };
    if (isProfileInteractionActive) scheduleProfilePointerCandidate(pointer);
    if (isProbeInteractionActive) scheduleProbePointerPreview(pointer);
  }, [
    clearProfilePointerInteraction,
    isMobilePresentation,
    isPointerAnalysisToolActive,
    isProbeInteractionActive,
    isProfileInteractionActive,
    renderedModel,
    resetProbePointerTracking,
    scheduleProbePointerPreview,
    scheduleProfilePointerCandidate,
  ]);

  const handleViewerPointerLeave = useCallback(() => {
    clearProfilePointerInteraction(true);
    resetProbePointerTracking();
  }, [clearProfilePointerInteraction, resetProbePointerTracking]);

  const handleViewerPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest?.('[data-vtk-overlay-control]')) return;
    lastViewerPointerTypeRef.current = event.pointerType;
    if (
      isPointerAnalysisToolActive
      && isMobilePresentation === false
    ) {
      if (isProfileInteractionActive) clearProfilePointerInteraction(true);
      if (isProbeInteractionActive) resetProbePointerTracking();
    }
  }, [
    clearProfilePointerInteraction,
    isMobilePresentation,
    isPointerAnalysisToolActive,
    isProbeInteractionActive,
    isProfileInteractionActive,
    resetProbePointerTracking,
  ]);

  const handleViewerPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest?.('[data-vtk-overlay-control]')) return;
    lastViewerPointerTypeRef.current = event.pointerType;
    requestLockedViewPlane();
    if (
      isPointerAnalysisToolActive
      && isMobilePresentation === false
      && event.pointerType === 'mouse'
    ) handleViewerPointerMove(event);
  }, [
    handleViewerPointerMove,
    isMobilePresentation,
    isPointerAnalysisToolActive,
    requestLockedViewPlane,
  ]);

  const handleViewerWheel = useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    requestLockedViewPlane();
    if (
      !isPointerAnalysisToolActive
      || isMobilePresentation !== false
      || !renderedModel
    ) return;

    const pointer = { clientX: event.clientX, clientY: event.clientY };
    if (isProfileInteractionActive) {
      clearProfilePointerInteraction(true);
      scheduleProfilePointerCandidate(pointer);
    }
    if (isProbeInteractionActive) {
      resetProbePointerTracking();
      scheduleProbePointerPreview(pointer);
    }
  }, [
    clearProfilePointerInteraction,
    isMobilePresentation,
    isPointerAnalysisToolActive,
    isProbeInteractionActive,
    isProfileInteractionActive,
    renderedModel,
    requestLockedViewPlane,
    resetProbePointerTracking,
    scheduleProbePointerPreview,
    scheduleProfilePointerCandidate,
  ]);

  const handleViewerClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest?.('[data-vtk-overlay-control]')) return;
    if (event.shiftKey) return;
    const candidate = resolveViewerPointerCandidate(event);
    if (!candidate) return;

    if (isProbeInteractionActive) {
      setSelectedPointId(candidate.pointId);
      analysis.pick(candidate.coordinate);
      return;
    }

    const pointerType = lastViewerPointerTypeRef.current;
    const usesTapProfileSelection = isMobilePresentation === true
      || pointerType === 'touch'
      || pointerType === 'pen';
    if (!isProfileInteractionActive || !usesTapProfileSelection) return;

    if (lineStartPointIdRef.current === null || lineEndPointIdRef.current !== null) {
      lineStartPointIdRef.current = candidate.pointId;
      lineEndPointIdRef.current = null;
      lineStartCoordinateRef.current = candidate.coordinate;
      lineEndCoordinateRef.current = null;
      setLineStartPointId(candidate.pointId);
      setLineEndPointId(null);
      return;
    }

    if (!hasDistinctProfileCoordinates(lineStartCoordinateRef.current, candidate.coordinate)) return;

    lineEndPointIdRef.current = candidate.pointId;
    lineEndCoordinateRef.current = candidate.coordinate;
    setLineEndPointId(candidate.pointId);
  }, [
    analysis,
    isMobilePresentation,
    isProbeInteractionActive,
    isProfileInteractionActive,
    resolveViewerPointerCandidate,
  ]);

  useEffect(() => {
    if (
      !isProfileInteractionActive
      || isMobilePresentation !== false
      || !isProfilePointerInside
      || !renderedModel
    ) return undefined;

    const handleProfileShortcut = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented
        || event.repeat
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || event.shiftKey
        || (event.key !== '1' && event.key !== '2')
        || isProfileShortcutBlockedTarget(event.target)
      ) return;

      const candidate = flushPendingProfilePointerCandidate();
      if (!candidate || candidate.model !== renderedModel) {
        if (lineEndPointIdRef.current === null) restoreCommittedProfileLine();
        return;
      }

      if (event.key === '1') {
        event.preventDefault();
        lineStartPointIdRef.current = candidate.pointId;
        lineEndPointIdRef.current = null;
        lineStartCoordinateRef.current = candidate.coordinate;
        lineEndCoordinateRef.current = null;
        setLineStartPointId(candidate.pointId);
        setLineEndPointId(null);
        setIsProfilePreviewVisible(false);
        return;
      }

      if (lineStartPointIdRef.current === null || lineEndPointIdRef.current !== null) return;
      if (!hasDistinctProfileCoordinates(lineStartCoordinateRef.current, candidate.coordinate)) {
        restoreCommittedProfileLine();
        return;
      }
      event.preventDefault();
      lineEndPointIdRef.current = candidate.pointId;
      lineEndCoordinateRef.current = candidate.coordinate;
      setLineEndPointId(candidate.pointId);
      setIsProfilePreviewVisible(false);
    };

    window.addEventListener('keydown', handleProfileShortcut);
    return () => window.removeEventListener('keydown', handleProfileShortcut);
  }, [
    flushPendingProfilePointerCandidate,
    isMobilePresentation,
    isProfileInteractionActive,
    isProfilePointerInside,
    renderedModel,
    restoreCommittedProfileLine,
  ]);

  useEffect(() => {
    if (isProfileInteractionActive && isMobilePresentation === false && renderedModel) return;
    resetProfilePointerTracking();
  }, [
    isMobilePresentation,
    isProfileInteractionActive,
    renderedModel,
    resetProfilePointerTracking,
  ]);

  useEffect(() => {
    if (isProbeInteractionActive && isMobilePresentation === false && renderedModel) return;
    resetProbePointerTracking();
  }, [
    isMobilePresentation,
    isProbeInteractionActive,
    renderedModel,
    resetProbePointerTracking,
  ]);

  useEffect(() => {
    resetProfilePointerTracking();
    resetProbePointerTracking();
  }, [renderedModel, resetProbePointerTracking, resetProfilePointerTracking]);

  useEffect(() => () => {
    if (profilePointerFrameRef.current !== null) {
      window.cancelAnimationFrame(profilePointerFrameRef.current);
      profilePointerFrameRef.current = null;
    }
    if (probePointerFrameRef.current !== null) {
      window.cancelAnimationFrame(probePointerFrameRef.current);
      probePointerFrameRef.current = null;
    }
  }, []);

  const handleDownloadPng = useCallback(async () => {
    setCaptureError(null);
    if (!completedWorkspaceFrameRef.current) return;
    const captureEpoch = getAuthSessionEpoch();
    const frameIdentity = JSON.stringify(completedWorkspaceFrameRef.current);
    const scene = sceneRef.current;
    if (!isVtkSceneActive(sceneRef, scene)) return;
    const before = captureViewerCamera(scene.genericRenderWindow.getRenderer().getActiveCamera(), lock2dViewRef.current, viewPlaneRef.current);
    const canvas = containerRef.current?.querySelector('canvas');
    const rect = containerRef.current?.getBoundingClientRect();
    if (!canvas || !rect || !before) return;
    const scaleRect = scaleBarElementRef.current?.getBoundingClientRect();
    const scalePlacement = scaleRect ? { left: scaleRect.left - rect.left, top: scaleRect.top - rect.top, width: scaleRect.width, height: scaleRect.height } : undefined;
    const captureScale = resultScaleBar({ width: rect.width, height: rect.height, parallelScale: before.parallelScale, parallelProjection: before.parallelProjection }, coordinateUnit);
    try {
      const capture = scene.genericRenderWindow.getRenderWindow().captureImages?.('image/png', { resetCamera: false })[0];
      renderActiveVtkScene(sceneRef, scene);
      const url = capture ? await capture : canvas.toDataURL('image/png');
      const image = new Image(); image.src = url; await image.decode();
      if (getAuthSessionEpoch() !== captureEpoch || !isVtkSceneActive(sceneRef, scene) || frameIdentity !== JSON.stringify(completedWorkspaceFrameRef.current) || JSON.stringify(before) !== JSON.stringify(captureViewerCamera(scene.genericRenderWindow.getRenderer().getActiveCamera(), lock2dViewRef.current, viewPlaneRef.current))) return;
      const currentRect = containerRef.current?.getBoundingClientRect();
      if (!currentRect || currentRect.width !== rect.width || currentRect.height !== rect.height) return;
      const output = document.createElement('canvas'); output.width = image.naturalWidth; output.height = image.naturalHeight;
      const context = output.getContext('2d'); if (!context) return;
      context.drawImage(image, 0, 0);
      if (captureScale && rect.height > 0) paintResultScaleBar(context, captureScale, output.height / rect.height, scalePlacement);
      const link = document.createElement('a'); link.href = output.toDataURL('image/png'); link.download = `${baseExportName}.png`; link.click();
    } catch { setCaptureError(language === 'en' ? 'Pause playback and capture the visible frame again.' : '재생을 멈춘 뒤 현재 화면을 다시 저장해 주세요.'); }
  }, [baseExportName, coordinateUnit, language]);

  const handleExportScalarCsv = () => sidebarDownload.show('scalar:csv');
  const handleExportProbeCsv = () => sidebarDownload.show('probe_point:csv');
  const handleExportLineProfileCsv = () => sidebarDownload.show('profile:csv');
  const handleExportRoiStatsCsv = () => sidebarDownload.show('roi:csv');
  const handleExportHistogramCsv = () => sidebarDownload.show('histogram:csv');
  const handleExportPhaseFractionCsv = () => sidebarDownload.show('phase:csv');
  const handleExportMassCheckCsv = () => sidebarDownload.show('mass:csv');

  const updateCustomColorStop = useCallback((
    id: string,
    patch: Partial<Pick<EditableVtkColorStop, 'color' | 'label' | 'position'>>,
  ) => {
    setCustomColorStops(stops => stops.map(stop => (
      stop.id === id ? { ...stop, ...patch } : stop
    )));
  }, []);

  const addCustomColorStop = useCallback(() => {
    setCustomColorStops(stops => {
      const position = getNewStopPosition(stops);
      const nextId = nextCustomStopIdRef.current;
      nextCustomStopIdRef.current += 1;

      return [
        ...stops,
        {
          id: `custom-${nextId}`,
          position,
          color: '#00bcd4',
        },
      ];
    });
  }, []);

  const removeCustomColorStop = useCallback((id: string) => {
    setCustomColorStops(stops => (
      stops.length <= 2 ? stops : stops.filter(stop => stop.id !== id)
    ));
  }, []);

  const resetCustomColorStops = useCallback(() => {
    setCustomColorStops(createDefaultEditableColorStops());
    nextCustomStopIdRef.current = DEFAULT_CUSTOM_COLOR_STOPS.length;
  }, []);

  const completedCatalogCacheTimesteps = Math.min(
    cache.catalogCacheProgress.completedTimesteps,
    cache.catalogCacheProgress.totalTimesteps,
  );
  const persistentCacheStats = cache.requestCacheStats;
  const persistentCacheProgressPercent = persistentCacheStats.persistentMaxByteSize > 0
    ? Math.min(
      100,
      (persistentCacheStats.persistentByteSize / persistentCacheStats.persistentMaxByteSize) * 100,
    )
    : 0;
  const persistentCacheUsageLabel = `${formatCacheStorageBytes(
    persistentCacheStats.persistentByteSize,
  )} / ${formatCacheStorageBytes(persistentCacheStats.persistentMaxByteSize)}`;

  const viewerStatusNode = isMobilePresentation ? null : (
    <div
      className={cn(
        'flex min-w-0 flex-nowrap items-center gap-3 overflow-x-auto overscroll-x-contain whitespace-nowrap px-2 text-[0.6875rem] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        statusPortalElement
          ? 'h-full text-inherit'
          : 'h-6 min-h-6 border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] text-[var(--pfm-text-muted,#5d6b7c)]',
      )}
      data-testid="vtk-viewer-status"
    >
      <span>
        {t('simulation2.vtk.statusTimestep')} {cache.currentTimestep ?? '-'}
      </span>
      <span className="shrink-0" title={resultId}>
        {t('simulation2.visualization.currentResultPrefix')} Result{' '}
        <span className="font-mono">{resultId.slice(0, 8)}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <span>{t('simulation2.vtk.statusCaching')}</span>
        <span className="font-mono tabular-nums">
          {completedCatalogCacheTimesteps}/{cache.catalogCacheProgress.totalTimesteps}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <span>{t('simulation2.vtk.statusIndexedDb')}</span>
        {!persistentCacheStats.persistentReady ? (
          <span>{t('simulation2.vtk.statusStorageChecking')}</span>
        ) : !persistentCacheStats.persistentAvailable ? (
          <span>{t('simulation2.vtk.statusStorageUnavailable')}</span>
        ) : (
          <>
            <span
              role="progressbar"
              aria-label={t('simulation2.vtk.statusIndexedDb')}
              aria-valuemin={0}
              aria-valuemax={persistentCacheStats.persistentMaxByteSize}
              aria-valuenow={persistentCacheStats.persistentByteSize}
              aria-valuetext={persistentCacheUsageLabel}
              className="h-1.5 w-20 overflow-hidden rounded-full bg-current/20"
            >
              <span
                className="block h-full rounded-full bg-[var(--pfm-primary,#07539a)] transition-[width] duration-200 motion-reduce:transition-none"
                style={{ width: `${persistentCacheProgressPercent}%` }}
              />
            </span>
            <span className="font-mono tabular-nums">{persistentCacheUsageLabel}</span>
          </>
        )}
      </span>
      {timestepInputError && (
        <span
          id={`${formControlIdPrefix}-timestep-input-error`}
          role="alert"
          className="font-medium text-destructive"
        >
          {timestepInputError}
        </span>
      )}
      {renderedModel && (
        <span>
          {t('simulation2.vtk.statusPoints')} {renderedModel.pointCount.toLocaleString()}
          {renderedModel.sampled ? ` / ${t('simulation2.vtk.statusSource')} ${renderedModel.sourcePointCount.toLocaleString()}` : ''}
        </span>
      )}
      {renderedModel && (
        <span>
          {t('simulation2.vtk.statusRender')} {effectiveRenderModeLabel}
          {selectedRenderMode !== effectiveRenderMode ? ` (${selectedRenderModeLabel} ${t('simulation2.vtk.statusRequested')})` : ''}
          {renderedModel.surfaceCellCount > 0 ? ` · surface ${renderedModel.surfaceCellCount.toLocaleString()}` : ''}
        </span>
      )}
    </div>
  );

  const handleRefreshViewerMetadata = () => {
    cache.retryCurrentTimestep();
    supplementalFieldCache.retryCurrentTimestep();
    void refreshVisualization(resultId);
  };

  const viewerChromeNode = showViewerChrome ? (
    <>
      <VtkViewerToolbar
        ariaLabel={t('simulation2.vtk.viewerControls')}
        showAdvancedLabel={t('simulation2.vtk.showAdvancedControls')}
        hideAdvancedLabel={t('simulation2.vtk.hideAdvancedControls')}
      >
        {({ advancedControlClassName, controlIds, mobileDisclosure, renderAdvancedControls }) => (
          <>
            <div
              data-vtk-toolbar-row="controls"
              className="flex w-full min-w-0 flex-nowrap items-center gap-2 overflow-x-auto max-md:gap-1.5"
            >
              {toolbarStartContent}
              <LiteratureComparisonDialog resultId={resultId} compact={isMobilePresentation}
                canCapture={!!literatureCaptureIdentity} capture={captureLiteratureAppearance} />
              {savedWorkspace && <Button aria-label="작업 저장" title={savedWorkspace.saving ? "작업 저장 중" : "작업 저장"} variant="outline" size="sm" className="shrink-0 gap-1.5" disabled={!savedWorkspace.ready || savedWorkspace.saving || !jobId || !completedWorkspaceFrame}
                onClick={() => { if (jobId && completedWorkspaceFrame) void savedWorkspace.save(jobId, completedWorkspaceFrame, analysis.instances,
                  roiRange ? [roiRange.iMin, roiRange.iMax, roiRange.jMin, roiRange.jMax, roiRange.kMin, roiRange.kMax] : null,
                  captureViewerCamera(sceneRef.current?.genericRenderWindow.getRenderer().getActiveCamera(), lock2dViewRef.current, viewPlaneRef.current)); }}>
                {savedWorkspace.saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                {!isMobilePresentation && <span>{savedWorkspace.saving ? '저장 중…' : '작업 저장'}</span>}
              </Button>}
              {savedWorkspace?.snapshots && <ViewerSnapshotsDialog controller={savedWorkspace.snapshots} compact={isMobilePresentation}
                canSave={!!jobId && !!completedWorkspaceFrame} capture={() => jobId && completedWorkspaceFrame ? {
                  jobId, frame: completedWorkspaceFrame, tools: analysis.instances,
                  indexRegion: roiRange ? [roiRange.iMin, roiRange.iMax, roiRange.jMin, roiRange.jMax, roiRange.kMin, roiRange.kMax] : null,
                  camera: captureViewerCamera(sceneRef.current?.genericRenderWindow.getRenderer().getActiveCamera(), lock2dViewRef.current, viewPlaneRef.current),
                } : null} />}
              {workspaceWarning && <span role="status" className="max-w-64 shrink-0 whitespace-normal text-xs">{workspaceWarning}</span>}

            {!shouldUseExternalToolLayout && (
              <CustomFieldSelector
                selectedField={fieldName}
                fieldsAvailable={fieldsAvailable}
                className="max-xl:shrink-0"
                triggerClassName="w-[168px] shrink-0 rounded-[var(--pfm-radius-control,8px)] text-xs max-md:w-[112px]"
                inputClassName="min-w-0"
                compact
                mobileDialog
                onFieldChange={handleViewerFieldChange}
              />
            )}

            {shouldUseExternalToolLayout && isMobilePresentation && (
              <CustomFieldSelector
                selectedField={fieldName}
                fieldsAvailable={fieldsAvailable}
                className="shrink-0"
                triggerClassName="h-9 w-[112px] shrink-0 rounded-[var(--pfm-radius-control,8px)] text-xs"
                inputClassName="h-9"
                compact
                mobileDialog
                onFieldChange={handleViewerFieldChange}
              />
            )}

            <LabeledToolbarButton
              icon={cache.metadataPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <RefreshCcw className="h-3.5 w-3.5" />
              )}
              label={t('simulation2.vtk.refresh')}
              iconOnly
              className="hidden !h-9 !min-w-9 !px-1.5 max-md:inline-flex [@media(max-width:932px)_and_(max-height:536px)_and_(orientation:landscape)]:inline-flex"
              title={t('simulation2.vtk.refreshMetadata')}
              onClick={handleRefreshViewerMetadata}
              disabled={cache.metadataPending}
            />

            {mobileDisclosure}

            {renderAdvancedControls(<>
            <div
              id={controlIds.settings}
              className={cn(
                'max-md:flex max-md:shrink-0 max-md:flex-nowrap max-md:items-center max-md:gap-2 md:contents',
                advancedControlClassName,
              )}
            >
              {isMobilePresentation ? <MobileViewerChoice
                label={t('simulation2.vtk.renderMode')} icon={<Box aria-hidden="true" />}
                value={selectedRenderMode}
                options={VTK_RENDER_MODE_OPTIONS.map(option => ({ value: option.value, label: t(option.labelKey) }))}
                onValueChange={value => setSelectedRenderMode(value as VtkRenderMode)}
              /> : (
              <Select
                name="renderMode"
                value={selectedRenderMode}
                onValueChange={value => setSelectedRenderMode(value as VtkRenderMode)}
              >
                <SelectTrigger
                  id={`${formControlIdPrefix}-render-mode`}
                  className="w-[104px] shrink-0 rounded-[var(--pfm-radius-control,8px)] text-xs"
                  title={t('simulation2.vtk.renderMode')}
                  aria-label={t('simulation2.vtk.renderMode')}
                >
                  <SelectValue placeholder={t('simulation2.vtk.renderMode')} />
                </SelectTrigger>
                <SelectContent>
                  {VTK_RENDER_MODE_OPTIONS.map(option => (
                    <SelectItem
                      key={option.value}
                      value={option.value}
                    >
                      {t(option.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              )}

              <label
                htmlFor={`${formControlIdPrefix}-background-color`}
                className="flex h-[var(--input-height,36px)] shrink-0 items-center gap-1 rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-1 text-xs"
                title={t('simulation2.vtk.background')}
              >
                <span className="sr-only">{t('simulation2.vtk.background')}</span>
                <input
                  id={`${formControlIdPrefix}-background-color`}
                  name="viewerBackgroundColor"
                  type="color"
                  value={viewerBackgroundColor}
                  aria-label={t('simulation2.vtk.background')}
                  className="h-5 w-8 cursor-pointer rounded border border-input bg-transparent p-0"
                  onChange={event => setViewerBackgroundColor(event.target.value)}
                />
              </label>
            </div>

            <div
              id={controlIds.camera}
              className={cn(
                'flex shrink-0 flex-nowrap items-center gap-1 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-1',
                advancedControlClassName,
              )}
            >
              <LabeledToolbarButton
                icon={cache.metadataPending ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <RefreshCcw className="h-4 w-4" />
                )}
                label={t('simulation2.vtk.refresh')}
                className="max-md:hidden [@media(max-width:932px)_and_(max-height:536px)_and_(orientation:landscape)]:hidden"
                title={t('simulation2.vtk.refreshMetadata')}
                onClick={handleRefreshViewerMetadata}
                disabled={cache.metadataPending}
              />
              <LabeledToolbarButton
                icon={<Maximize className="h-4 w-4" />}
                label={t('simulation2.vtk.fit')}
                title={t('simulation2.vtk.fitToScreen')}
                onClick={handleFitCamera}
              />
              <LabeledToolbarButton
                icon={<RotateCcw className="h-4 w-4" />}
                label={t('simulation2.vtk.reset')}
                title={t('simulation2.vtk.resetCamera')}
                onClick={handleResetCamera}
              />
              <LabeledToolbarButton
                icon={lock2dView ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                label={t('simulation2.vtk.lock2d')}
                variant={lock2dView ? 'default' : 'ghost'}
                className={cn(
                  'min-w-[5.5rem]',
                  lock2dView && 'bg-[var(--pfm-primary,#07539a)] text-white hover:bg-[var(--pfm-primary,#07539a)]/90',
                )}
                title={lock2dView ? t('simulation2.vtk.lock2dOnTitle') : t('simulation2.vtk.lock2dOffTitle')}
                ariaPressed={lock2dView}
                onClick={() => handleLock2dViewChange(!lock2dView)}
              />
              <LabeledToolbarButton
                icon={<Download className="h-4 w-4" />}
                label="PNG"
                title={t('simulation2.vtk.savePng')}
                disabled={!renderedModel}
                onClick={handleDownloadPng}
              />
            </div>
            </>)}
            </div>

            <div
              data-vtk-timeline-toolbar-row="true"
              className="flex w-full min-w-0 flex-wrap items-center gap-1.5 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-1"
            >
              {isMobilePresentation === false && (
                <VtkTimestepTimeline
                  className="pfm-vtk-timestep-slider flex-1"
                  timesteps={timesteps}
                  currentTimestep={currentSliderTimestep}
                  physicalTimeEntries={physicalTimeCatalog.entries}
                  physicalTimeStatus={physicalTimeCatalog.status}
                  timestepLabel={t('simulation2.viewerControl.timestep')}
                  physicalTimeLabel={t('simulation2.vtk.statusPhysicalTime')}
                  physicalTimeProgressLabel={`${physicalTimeCatalog.completedTimesteps}/${physicalTimeCatalog.totalTimesteps}`}
                  physicalTimeUnavailableLabel={t('simulation2.vtk.physicalTimeUnavailable')}
                  onTimestepChange={commitTimestep}
                />
              )}
              <span
                data-vtk-mobile-timestep-status="true"
                className={cn('min-w-0 flex-1 items-center whitespace-nowrap px-2 font-mono text-sm font-medium tabular-nums text-[var(--pfm-text,#132238)]', isMobilePresentation ? 'flex' : 'hidden')}
                aria-label={t('simulation2.viewerControl.timestep')}
              >
                {currentSliderTimestep ?? 0} / {directTimestepMax ?? 0}
              </span>
              <span
                className={cn('shrink-0 whitespace-nowrap px-1 text-xs text-[var(--pfm-text-muted,#5d6b7c)]', isMobilePresentation && 'hidden')}
                title={`${cache.totalTimesteps || 0} ${t('simulation2.vtk.statusTimestepCount')}`}
              >
                {cache.totalTimesteps || 0} {t('simulation2.vtk.statusTimestepCount')}
              </span>
              <div
                id={controlIds.directTimestep}
                data-vtk-direct-timestep="true"
                className="flex shrink-0 items-center gap-1"
              >
                <Input
                  id={`${formControlIdPrefix}-timestep-input`}
                  name="timestepInput"
                  type="text"
                  value={timestepInputDraft}
                  aria-label={t('simulation2.vtk.directTimestepInput')}
                  aria-invalid={timestepInputError ? true : undefined}
                  aria-describedby={timestepInputError ? `${formControlIdPrefix}-timestep-input-error` : undefined}
                  title={directTimestepInputHint}
                  inputMode="numeric"
                  min={0}
                  max={directTimestepMax ?? undefined}
                  placeholder={directTimestepMax === null ? '0' : `0-${directTimestepMax}`}
                  className="w-20 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs font-mono max-md:w-[4.75rem]"
                  disabled={!hasTimesteps}
                  onChange={event => {
                    setTimestepInputDraft(event.target.value);
                    if (timestepInputError) setTimestepInputError(null);
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleDirectTimestepCommit();
                    }
                  }}
                />
                <LabeledToolbarButton
                  icon={<Check className="h-4 w-4" />}
                  label={t('simulation2.vtk.move')}
                  iconOnly
                  variant="outline"
                  className="w-12"
                  title={t('simulation2.vtk.moveToInputTimestep')}
                  disabled={!hasTimesteps}
                  onClick={handleDirectTimestepCommit}
                />
              </div>
              <LabeledToolbarButton
                icon={<SkipBack className="h-4 w-4" />}
                label={t('simulation2.vtk.previous')}
                iconOnly
                title={`-1 ${t('simulation2.viewerControl.timestep')}`}
                disabled={!canMoveToPreviousTimestep}
                onClick={() => handleTimelineMove(-1)}
              />
              <LabeledToolbarButton
                icon={<SkipForward className="h-4 w-4" />}
                label={t('simulation2.vtk.next')}
                iconOnly
                title={`+1 ${t('simulation2.viewerControl.timestep')}`}
                disabled={!canMoveToNextTimestep}
                onClick={() => handleTimelineMove(1)}
              />
            </div>
          </>
        )}
      </VtkViewerToolbar>
      {isMobilePresentation && timestepInputError && (
        <p id={`${formControlIdPrefix}-timestep-input-error`} role="alert" className="px-2 text-xs text-destructive">
          {timestepInputError}
        </p>
      )}
    </>
  ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)]">
      <EvidenceFrameNotice frame={completedWorkspaceFrame} />
      {viewerChromeNode
        ? viewerChromePortalElement
          ? createPortal(viewerChromeNode, viewerChromePortalElement)
          : viewerChromePortalElement === null
            ? null
            : viewerChromeNode
        : null}

      {showViewerChrome && statusPortalElement
        ? createPortal(viewerStatusNode, statusPortalElement)
        : null}

      {showViewerChrome && (() => {
        const colorMapToolPanel = (
      <div className={toolSectionClass}>
        <div className={
          shouldUseExternalToolLayout || selectedColorMapId !== CUSTOM_VTK_COLOR_MAP_ID
            ? 'space-y-3'
            : 'grid gap-3 lg:grid-cols-[minmax(180px,0.75fr)_minmax(0,1.25fr)]'
        }>
        <AnalysisPanelSection
          title={t('simulation2.vtk.colorMappingSection')}
          description={t('simulation2.vtk.colorMappingSectionDescription')}
          bodyClassName="space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${formControlIdPrefix}-color-map`} className="flex items-center gap-1.5 text-xs">
              <Palette className="h-3.5 w-3.5" />
              {t('simulation2.vtk.colorMap')}
            </Label>
          </div>
          <Select name="colorMap" value={isPhaseIdField ? 'phase-fixed' : selectedColorMapId} disabled={isPhaseIdField} onValueChange={setSelectedColorMapId}>
            <SelectTrigger id={`${formControlIdPrefix}-color-map`} className="h-8 text-xs">
              <SelectValue placeholder={t('simulation2.vtk.colorMap')} />
            </SelectTrigger>
            <SelectContent>
              {isPhaseIdField && <SelectItem value="phase-fixed">{language === 'en' ? 'Fixed phase ID colors' : '상 ID 색상 고정'}</SelectItem>}
              {VTK_COLOR_MAP_TEMPLATES.map(colorMap => (
                <SelectItem key={colorMap.id} value={colorMap.id}>
                  {colorMap.name}
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM_VTK_COLOR_MAP_ID}>{t('simulation2.vtk.custom')}</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs leading-4 text-muted-foreground">{isPhaseIdField
            ? language === 'en' ? 'Phase and grain IDs use the same fixed colors as the interface overlay.' : '상·결정립 ID는 계면 오버레이와 동일한 고정 색상을 사용합니다.'
            : activeColorMap.description}</p>
        </AnalysisPanelSection>

        {!isPhaseIdField && selectedColorMapId === CUSTOM_VTK_COLOR_MAP_ID ? (
        <AnalysisPanelSection
          title={t('simulation2.vtk.colorEditorSection')}
          description={t('simulation2.vtk.colorEditorSectionDescription')}
          className="min-w-0"
          bodyClassName="space-y-2"
        >
          <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">{t('simulation2.vtk.customPalette')}</span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title={t('simulation2.vtk.addColorStop')}
                    onClick={addCustomColorStop}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title={t('simulation2.vtk.resetPalette')}
                    onClick={resetCustomColorStops}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="max-h-64 space-y-2 overflow-auto pr-1">
                {sortedCustomColorStops.map((stop, index) => {
                  const percent = Math.round(stop.position * 100);
                  const rangeMeaning = getColorStopRangeMeaning(stop.position, t);
                  const displayMeaning = getColorStopDisplayMeaning(stop, t);
                  const scalarLabel = getColorStopScalarLabel(stop.position, appliedScalarRange, t);

                  return (
                    <div
                      key={stop.id}
                      className={customColorStopClass}
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        <input
                          id={`${formControlIdPrefix}-color-stop-${stop.id}-color`}
                          name={`colorMapStops.${index}.color`}
                          type="color"
                          value={stop.color}
                          aria-label={`${t('simulation2.vtk.colorStopColor')} ${index + 1}`}
                          className="h-8 w-10 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
                          onChange={event => updateCustomColorStop(stop.id, { color: event.target.value })}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
                              {rangeMeaning}
                            </span>
                            <span className="rounded border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                              {percent}%
                            </span>
                            <span className="rounded border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                              scalar {scalarLabel}
                            </span>
                          </div>
                          <Input
                            id={`${formControlIdPrefix}-color-stop-${stop.id}-label`}
                            name={`colorMapStops.${index}.label`}
                            className="h-7 text-xs"
                            value={stop.label ?? ''}
                            placeholder={`${displayMeaning} ${t('simulation2.vtk.colorStopNameSuffix')}`}
                            aria-label={`${t('simulation2.vtk.colorStopMeaning')} ${index + 1}`}
                            onChange={event => {
                              const label = event.target.value;
                              updateCustomColorStop(stop.id, {
                                label: label.trim() ? label : undefined,
                              });
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          title={t('simulation2.vtk.deleteColorStop')}
                          disabled={customColorStops.length <= 2}
                          onClick={() => removeCustomColorStop(stop.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-[minmax(0,1fr)_42px] items-center gap-2">
                        <Slider
                          id={`${formControlIdPrefix}-color-stop-${stop.id}-position`}
                          name={`colorMapStops.${index}.position`}
                          min={0}
                          max={100}
                          step={1}
                          value={[percent]}
                          aria-label={`${t('simulation2.vtk.colorStopPosition')} ${index + 1}`}
                          onValueChange={value => {
                            const nextPercent = value[0] ?? 0;
                            updateCustomColorStop(stop.id, { position: nextPercent / 100 });
                          }}
                        />
                        <span className="text-right font-mono text-xs text-muted-foreground">
                          {percent}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              {colorMapError ? (
                <p role="alert" className="text-xs leading-4 text-destructive">{colorMapError}</p>
              ) : null}
          </>
        </AnalysisPanelSection>
        ) : null}

        </div>
      </div>
        );

        const toolPanel = (
          <VisualizationDownloadAvailabilityProvider enabled={isMobilePresentation === true}>
      <div className={analysisSectionClass}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pfm-border-strong,#cbd5e1)] pb-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--pfm-text,#0f172a)]">
            <span className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface-inset,#f1f5f9)] text-[var(--pfm-text-muted,#475569)]">
              <Sigma className="h-3.5 w-3.5" />
            </span>
            {t('simulation2.vtk.analysisTools')}
          </div>
          <span className="rounded-[3px] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-2 py-1 text-[0.625rem] leading-4 text-[var(--pfm-text-muted,#64748b)]">
            {analysisScopeLabel}
          </span>
        </div>

        {isMobilePresentation === false && jobId && jobStatus !== 'imported' ? (
          <div className="mb-3">
            <IntegratedDataDownloadButton jobId={jobId} jobLabel={`Job ${jobId}`} />
          </div>
        ) : isMobilePresentation === true ? (
          <Button type="button" variant="outline" className="mb-3 min-h-11 w-full text-xs" onClick={() => sidebarDownload.show()}><Download size={16} className="mr-2" />데이터 다운로드</Button>
        ) : null}
        <SidebarDownloadDialog controller={sidebarDownload} contextLabel={`Job ${jobId ?? '—'} · ${fieldName}`} />
        {jobId && jobStatus !== 'imported' && !shouldUseExternalToolLayout && <IntegratedChartsButton jobId={jobId} jobLabel={`Job ${jobId}`} />}
        <AnalysisWorkspace controller={analysis} model={renderedModel} onLegacyReset={handleLegacyAnalysisReset} onDownload={(id, format) => sidebarDownload.show(`${id}:${format}`)}>
          {hasCustomMultiSeriesAnalysis ? (
            <div className="mb-3 overflow-hidden rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)]">
              <div className="border-b border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface-inset,#f1f5f9)] px-2.5 py-1.5 text-[0.6875rem] font-semibold text-[var(--pfm-text,#334155)]">
                {t('simulation2.vtk.graphSeriesColors')}
              </div>
              <div className="grid gap-1.5 p-2.5">
                {customAnalysisSeries.map(series => (
                  <label
                    key={series.id}
                    htmlFor={`${formControlIdPrefix}-analysis-series-${series.id}`}
                    className="grid grid-cols-[32px_minmax(0,1fr)] items-center gap-2 rounded-[3px] px-1 py-0.5 text-xs hover:bg-[var(--pfm-surface-subtle,#f8fafc)]"
                  >
                    <input
                      id={`${formControlIdPrefix}-analysis-series-${series.id}`}
                      name={`analysisSeriesColors.${series.id}`}
                      type="color"
                      value={series.color}
                      aria-label={`${series.label} graph color`}
                      className="h-7 w-8 cursor-pointer rounded border border-input bg-transparent p-0"
                      onChange={event => {
                        const color = event.target.value;
                        setAnalysisSeriesColors(prev => ({
                          ...prev,
                          [series.scalarName]: color,
                        }));
                      }}
                    />
                    <span className="truncate" title={series.label}>{series.label}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <AnalysisLegacyContent type="colorMap">
            <VtkToolHelpPreview content={(language === 'en' ? VTK_TOOL_HELP_CONTENT_EN : VTK_TOOL_HELP_CONTENT).colorMap} helpLabel="colorMap 도움말" />
            {colorMapToolPanel}
          </AnalysisLegacyContent>

          <AnalysisLegacyContent type="range">
            <VtkToolHelpPreview content={(language === 'en' ? VTK_TOOL_HELP_CONTENT_EN : VTK_TOOL_HELP_CONTENT).range} helpLabel="range 도움말" />
            <div className={rangeTabLayoutClass}>
              <AnalysisPanelSection
                title={t('simulation2.vtk.propertiesSection')}
                description={t('simulation2.vtk.rangePropertiesDescription')}
                bodyClassName={rangeInputLayoutClass}
              >
                <div className="space-y-1">
                  <Label htmlFor={`${formControlIdPrefix}-range-mode`} className="text-xs">
                    {t('simulation2.vtk.rangeMode')}
                  </Label>
                  <Select
                    name="scalarRangeMode"
                    value={isPhaseIdField ? 'phase-fixed' : scalarRangeMode}
                    disabled={isPhaseIdField}
                    onValueChange={value => {
                      setScalarRangeMode(value as ScalarRangeMode);
                      setRangeValidationError(null);
                    }}
                  >
                    <SelectTrigger id={`${formControlIdPrefix}-range-mode`} className="h-8 text-xs">
                      <SelectValue placeholder={t('simulation2.vtk.rangeMode')} />
                    </SelectTrigger>
                    <SelectContent>
                      {isPhaseIdField && <SelectItem value="phase-fixed">{language === 'en' ? 'Fixed phase ID colors' : '상 ID 색상 고정'}</SelectItem>}
                      <SelectItem value="auto-current">{t('simulation2.vtk.rangeAutoCurrent')}</SelectItem>
                      <SelectItem value="cached-global">{t('simulation2.vtk.rangeCachedGlobal')}</SelectItem>
                      <SelectItem value="manual">{t('simulation2.vtk.rangeManual')}</SelectItem>
                    </SelectContent>
                  </Select>
                  {isPhaseIdField && <p className="text-xs text-muted-foreground">{language === 'en' ? 'Each ID keeps its color across timesteps; the legend uses 0.2 intervals.' : '상 ID별 색상은 타임스텝과 무관하게 고정되고 범례는 0.2 간격을 사용합니다.'}</p>}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor={`${formControlIdPrefix}-range-min`} className="text-xs">Min</Label>
                    <Input
                      id={`${formControlIdPrefix}-range-min`}
                      name="scalarRangeMin"
                      className="h-8 text-xs"
                      inputMode="decimal"
                      value={manualRangeDraft.min}
                      disabled={isPhaseIdField}
                      aria-invalid={rangeValidationError ? true : undefined}
                      aria-describedby={rangeValidationError ? `${formControlIdPrefix}-range-error` : undefined}
                      onChange={event => {
                        setManualRangeDraft(prev => ({ ...prev, min: event.target.value }));
                        if (rangeValidationError) setRangeValidationError(null);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${formControlIdPrefix}-range-max`} className="text-xs">Max</Label>
                    <Input
                      id={`${formControlIdPrefix}-range-max`}
                      name="scalarRangeMax"
                      className="h-8 text-xs"
                      inputMode="decimal"
                      value={manualRangeDraft.max}
                      disabled={isPhaseIdField}
                      aria-invalid={rangeValidationError ? true : undefined}
                      aria-describedby={rangeValidationError ? `${formControlIdPrefix}-range-error` : undefined}
                      onChange={event => {
                        setManualRangeDraft(prev => ({ ...prev, max: event.target.value }));
                        if (rangeValidationError) setRangeValidationError(null);
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-end">
                  <Button type="button" size="sm" className="h-8 text-xs" disabled={isPhaseIdField} onClick={handleApplyManualRange}>
                    {t('simulation2.viewerControl.apply')}
                  </Button>
                </div>
                {rangeValidationError ? (
                  <p id={`${formControlIdPrefix}-range-error`} role="alert" className="sm:col-span-3 text-xs text-destructive">{rangeValidationError}</p>
                ) : null}
              </AnalysisPanelSection>

              <AnalysisPanelSection
                title={t('simulation2.vtk.informationSection')}
                description={t('simulation2.vtk.rangeInformationDescription')}
                bodyClassName="grid gap-1.5 text-xs"
              >
                <div className="overflow-hidden rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] shadow-inner">
                <div className="grid grid-cols-[minmax(76px,0.8fr)_minmax(0,1.2fr)] border-b border-[var(--pfm-border,#e2e8f0)]">
                  <span className="bg-[var(--pfm-surface-subtle,#f8fafc)] px-2 py-1.5 font-medium text-[var(--pfm-text-muted,#475569)]">{t('simulation2.vtk.rangeCurrent')}</span>
                  <span className="px-2 py-1.5 text-right font-mono tabular-nums">
                    {formatAnalysisNumber(activeScalarArray?.range?.[0])}
                    {' - '}
                    {formatAnalysisNumber(activeScalarArray?.range?.[1])}
                  </span>
                </div>
                <div className="grid grid-cols-[minmax(76px,0.8fr)_minmax(0,1.2fr)] border-b border-[var(--pfm-border,#e2e8f0)]">
                  <span className="bg-[var(--pfm-surface-subtle,#f8fafc)] px-2 py-1.5 font-medium text-[var(--pfm-text-muted,#475569)]">{t('simulation2.vtk.rangeCachedGlobal')}</span>
                  <span className="px-2 py-1.5 text-right font-mono tabular-nums">
                    {formatAnalysisNumber(cachedGlobalScalarRange?.[0])}
                    {' - '}
                    {formatAnalysisNumber(cachedGlobalScalarRange?.[1])}
                  </span>
                </div>
                <div className="grid grid-cols-[minmax(76px,0.8fr)_minmax(0,1.2fr)]">
                  <span className="bg-[var(--pfm-surface-subtle,#f8fafc)] px-2 py-1.5 font-medium text-[var(--pfm-text-muted,#475569)]">{t('simulation2.vtk.rangeApplied')}</span>
                  <span className="px-2 py-1.5 text-right font-mono tabular-nums">
                    {formatAnalysisNumber(appliedScalarRange?.[0])}
                    {' - '}
                    {formatAnalysisNumber(appliedScalarRange?.[1])}
                  </span>
                </div>
                </div>
              </AnalysisPanelSection>
            </div>
          </AnalysisLegacyContent>



          <AnalysisLegacyContent type="profile">
            <VtkToolHelpPreview content={(language === 'en' ? VTK_TOOL_HELP_CONTENT_EN : VTK_TOOL_HELP_CONTENT).profile} helpLabel="profile 도움말" />
            <div className={shouldUseExternalToolLayout ? 'space-y-3' : 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]'}>
              <AnalysisPanelSection
                title={t('simulation2.vtk.propertiesSection')}
                description={t('simulation2.vtk.profilePropertiesDescription')}
                bodyClassName="space-y-2.5"
              >
                {isMobilePresentation === true ? (
                  <p className="rounded border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-2.5 py-2 text-xs leading-5 text-[var(--pfm-text-muted,#475569)]">
                    {t('simulation2.vtk.profileTouchInstruction')}
                  </p>
                ) : null}
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      lineStartPointIdRef.current = null;
                      lineEndPointIdRef.current = null;
                      lineStartCoordinateRef.current = null;
                      lineEndCoordinateRef.current = null;
                      setLineStartPointId(null);
                      setLineEndPointId(null);
                      setIsProfilePreviewVisible(false);
                    }}
                  >
                    {t('simulation2.vtk.profileClear')}
                  </Button>
                </div>
                <ProfileResolutionControl
                  idPrefix={formControlIdPrefix}
                  draft={lineResolutionDraft}
                  appliedResolution={lineResolution}
                  samplingPattern={lineSamplingPattern}
                  metrics={lineProfileResolutionMetrics}
                  samplingMethod={lineProfileResolutionMetrics.samplingMethod ?? lineProfileSamplingMethod}
                  renderedModelSampled={renderedModel?.sampled ?? false}
                  onDraftChange={setLineResolutionDraft}
                  onApply={resolution => {
                    setLineResolutionDraft(String(resolution));
                    setLineResolution(resolution);
                  }}
                  onSamplingPatternChange={setLineSamplingPattern}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t('simulation2.vtk.profileLineAppearance')}
                  </span>
                  <label htmlFor={`${formControlIdPrefix}-profile-line-color`} className="flex items-center gap-2">
                    <span className="sr-only">{t('simulation2.vtk.profileLineColor')}</span>
                    <input
                      id={`${formControlIdPrefix}-profile-line-color`}
                      name="profileLineColor"
                      type="color"
                      value={profileLineColor}
                      aria-label={t('simulation2.vtk.profileLineColor')}
                      className="h-7 w-9 cursor-pointer rounded border border-input bg-transparent p-0 [@media(pointer:coarse)]:h-11"
                      onChange={event => setProfileLineColor(event.target.value)}
                    />
                  </label>
                  <Select
                    name="profileLineStyle"
                    value={profileLineStyle}
                    onValueChange={value => setProfileLineStyle(value as VtkProfileLineStyle)}
                  >
                    <SelectTrigger
                      id={`${formControlIdPrefix}-profile-line-style`}
                      className="h-7 min-w-[104px] flex-1 text-xs [@media(pointer:coarse)]:h-11"
                      title={t('simulation2.vtk.profileLineStyle')}
                      aria-label={t('simulation2.vtk.profileLineStyle')}
                    >
                      <SelectValue placeholder={t('simulation2.vtk.profileLineStyle')} />
                    </SelectTrigger>
                    <SelectContent>
                      {VTK_PROFILE_LINE_STYLE_OPTIONS.map(option => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">start x,y,z</span>
                    <span
                      className="block text-right font-mono"
                      data-vtk-profile-coordinate="start"
                    >
                      {formatCoordinate(lineStartCoordinate)}
                    </span>
                  </div>
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">end x,y,z</span>
                    <span
                      className="block text-right font-mono"
                      data-vtk-profile-coordinate="end"
                    >
                      {formatCoordinate(lineEndCoordinate)}
                    </span>
                  </div>
                </div>
              </AnalysisPanelSection>
              <AnalysisPanelSection
                title={t('simulation2.vtk.resultsSection')}
                description={t('simulation2.vtk.profileResultsDescription')}
                actions={(
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 bg-[var(--pfm-surface,#fff)] px-2 text-xs"
                    disabled={lineProfileSamples.length === 0}
                    onClick={handleExportLineProfileCsv}
                  >
                    <LineChart className="mr-1 h-3.5 w-3.5" />
                    CSV
                  </Button>
                )}
                bodyClassName="space-y-2"
              >
                {hasCustomMultiSeriesAnalysis ? (
                  <AnalysisMultiSeriesValueTable
                    series={lineProfileSeries}
                    emptyLabel={t('simulation2.vtk.profileEmpty')}
                    xAxisLabel={t('simulation2.vtk.profileXAxis')}
                    yAxisLabel={t('simulation2.vtk.profileYAxis')}
                    detailHeader="sample"
                    chartKind="line"
                  />
                ) : (
                  <LineProfileValueTable
                    samples={lineProfileSamples}
                    emptyLabel={t('simulation2.vtk.profileEmpty')}
                    xAxisLabel={t('simulation2.vtk.profileXAxis')}
                    yAxisLabel={t('simulation2.vtk.profileYAxis')}
                  />
                )}
              </AnalysisPanelSection>
            </div>
          </AnalysisLegacyContent>

          <AnalysisLegacyContent type="stats">
            <VtkToolHelpPreview content={(language === 'en' ? VTK_TOOL_HELP_CONTENT_EN : VTK_TOOL_HELP_CONTENT).stats} helpLabel="stats 도움말" />
            <div className={twoColumnAnalysisClass}>
              <AnalysisPanelSection
                title={t('simulation2.vtk.distributionSection')}
                description={t('simulation2.vtk.distributionSectionDescription')}
                actions={isMobilePresentation === true ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 bg-[var(--pfm-surface,#fff)] px-2 text-xs"
                    disabled={!histogram}
                    onClick={handleExportHistogramCsv}
                  >
                    <Download className="mr-1 h-3.5 w-3.5" />
                    CSV
                  </Button>
                ) : undefined}
                bodyClassName="space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`${formControlIdPrefix}-histogram-bins`} className="text-xs">
                    Histogram bins
                  </Label>
                  <Input
                    id={`${formControlIdPrefix}-histogram-bins`}
                    name="histogramBinCount"
                    className="h-7 w-20 text-xs"
                    inputMode="numeric"
                    value={histogramBinCountDraft}
                    onChange={event => setHistogramBinCountDraft(event.target.value)}
                  />
                </div>
                {hasCustomMultiSeriesAnalysis ? (
                  <AnalysisMultiSeriesValueTable
                    series={histogramSeries}
                    emptyLabel={t('simulation2.vtk.histogramEmpty')}
                    xAxisLabel={t('simulation2.vtk.histogramXAxis')}
                    yAxisLabel={t('simulation2.vtk.histogramYAxis')}
                    chartKind="bar"
                  />
                ) : (
                  <HistogramValueTable
                    histogram={histogram}
                    emptyLabel={t('simulation2.vtk.histogramEmpty')}
                    xAxisLabel={t('simulation2.vtk.histogramXAxis')}
                    yAxisLabel={t('simulation2.vtk.histogramYAxis')}
                  />
                )}
                <StatisticsGrid stats={histogram?.statistics ?? null} />
              </AnalysisPanelSection>

              <AnalysisPanelSection
                title={t('simulation2.vtk.roiSection')}
                description={t('simulation2.vtk.roiSectionDescription')}
                actions={isMobilePresentation === true ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 bg-[var(--pfm-surface,#fff)] px-2 text-xs"
                    disabled={!roiStatistics}
                    onClick={handleExportRoiStatsCsv}
                  >
                    <Download className="mr-1 h-3.5 w-3.5" />
                    CSV
                  </Button>
                ) : undefined}
                bodyClassName="space-y-2.5"
              >
                <div className="grid grid-cols-[28px_minmax(0,1fr)_minmax(0,1fr)_38px] items-center gap-1.5">
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#64748b)]">
                    {t('simulation2.vtk.roiAxis')}
                  </span>
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#64748b)]">Min</span>
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#64748b)]">Max</span>
                  <span className="text-center text-[9px] font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#64748b)]">
                    {t('simulation2.vtk.roiFull')}
                  </span>
                  {(['i', 'j', 'k'] as const).map(axis => (
                    <React.Fragment key={axis}>
                      <span className="text-xs font-semibold uppercase text-[var(--pfm-text,#334155)]">{axis}</span>
                      <Input
                        id={`${formControlIdPrefix}-roi-${axis}-min`}
                        name={`roi.${axis}Min`}
                        className="h-7 text-xs"
                        aria-label={`${axis} min`}
                        inputMode="numeric"
                        value={roiDraft[`${axis}Min` as keyof VtkRoiRange]}
                        onChange={event => setRoiDraft(prev => ({
                          ...prev,
                          [`${axis}Min`]: event.target.value,
                        }))}
                      />
                      <Input
                        id={`${formControlIdPrefix}-roi-${axis}-max`}
                        name={`roi.${axis}Max`}
                        className="h-7 text-xs"
                        aria-label={`${axis} max`}
                        inputMode="numeric"
                        value={roiDraft[`${axis}Max` as keyof VtkRoiRange]}
                        onChange={event => setRoiDraft(prev => ({
                          ...prev,
                          [`${axis}Max`]: event.target.value,
                        }))}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-1 text-xs"
                        disabled={!gridIndexBounds}
                        onClick={() => {
                          if (gridIndexBounds) setRoiDraft(rangeToDraft(gridIndexBounds));
                        }}
                      >
                        {t('simulation2.vtk.roiAll')}
                      </Button>
                    </React.Fragment>
                  ))}
                </div>
                <StatisticsGrid stats={roiStatistics} />
              </AnalysisPanelSection>
            </div>
          </AnalysisLegacyContent>

          <AnalysisLegacyContent type="time">
            <VtkToolHelpPreview content={(language === 'en' ? VTK_TOOL_HELP_CONTENT_EN : VTK_TOOL_HELP_CONTENT).time} helpLabel="time 도움말" />
            <AnalysisPanelSection
              title={t('simulation2.vtk.timeRangeTitle')}
              description={t('simulation2.vtk.timeRangeDescription')}
              bodyClassName="space-y-2.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor={`${formControlIdPrefix}-time-range-start`} className="text-xs">
                    {t('simulation2.vtk.timeRangeStart')}
                  </Label>
                  <Input
                    id={`${formControlIdPrefix}-time-range-start`}
                    name="timeAnalysisStartTimestep"
                    className="h-8 text-xs"
                    inputMode="decimal"
                    list={`${formControlIdPrefix}-time-range-timesteps`}
                    value={timeAnalysisRangeDraft.startTimestep}
                    onChange={event => setTimeAnalysisRangeDraft(current => ({
                      ...current,
                      startTimestep: event.target.value,
                    }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${formControlIdPrefix}-time-range-end`} className="text-xs">
                    {t('simulation2.vtk.timeRangeEnd')}
                  </Label>
                  <Input
                    id={`${formControlIdPrefix}-time-range-end`}
                    name="timeAnalysisEndTimestep"
                    className="h-8 text-xs"
                    inputMode="decimal"
                    list={`${formControlIdPrefix}-time-range-timesteps`}
                    value={timeAnalysisRangeDraft.endTimestep}
                    onChange={event => setTimeAnalysisRangeDraft(current => ({
                      ...current,
                      endTimestep: event.target.value,
                    }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${formControlIdPrefix}-time-range-stride`} className="text-xs">
                    {t('simulation2.vtk.timeRangeStride')}
                  </Label>
                  <Input
                    id={`${formControlIdPrefix}-time-range-stride`}
                    name="timeAnalysisStride"
                    type="number"
                    min={1}
                    step={1}
                    className="h-8 text-xs"
                    value={timeAnalysisRangeDraft.stride}
                    onChange={event => setTimeAnalysisRangeDraft(current => ({
                      ...current,
                      stride: event.target.value,
                    }))}
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-8 w-full text-xs"
                    disabled={cache.metadataPending || timesteps.length === 0}
                    onClick={handleApplyTimeAnalysisRange}
                  >
                    {t('simulation2.vtk.timeRangeApply')}
                  </Button>
                </div>
              </div>
              <datalist id={`${formControlIdPrefix}-time-range-timesteps`}>
                {timesteps.map(timestep => (
                  <option key={timestep} value={timestep} />
                ))}
              </datalist>
              <p className="text-xs text-muted-foreground">
                {t('simulation2.vtk.timeRangeStrideHint')}
              </p>
              {effectiveTimeAnalysisRangeError ? (
                <p className="text-xs text-destructive" role="alert">
                  {t(VTK_TIME_ANALYSIS_RANGE_ERROR_KEYS[effectiveTimeAnalysisRangeError])}
                </p>
              ) : null}
              {timeAnalysisContents.totalCount > 0 ? (
                <div className="space-y-1" role="status">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      {timeAnalysisContents.pending ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                      {t('simulation2.vtk.timeRangeLoadProgress')}
                    </span>
                    <span className="font-mono">
                      {timeAnalysisContents.completedCount}/{timeAnalysisContents.totalCount}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary transition-[width]"
                      style={{
                        width: `${timeAnalysisContents.totalCount > 0
                          ? (timeAnalysisContents.completedCount / timeAnalysisContents.totalCount) * 100
                          : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}
              {timeAnalysisError ? <ApiErrorNotice error={timeAnalysisError} showDetails compact /> : null}
            </AnalysisPanelSection>
            <div className={cn('mt-3', twoColumnAnalysisClass)}>
              <AnalysisPanelSection
                title={t('simulation2.vtk.phaseFractionTitle')}
                description={t('simulation2.vtk.phaseFractionSectionDescription')}
                actions={isMobilePresentation === true ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 bg-[var(--pfm-surface,#fff)] px-2 text-xs"
                    disabled={timeAnalysisContents.pending || phaseFraction.rows.length === 0}
                    onClick={handleExportPhaseFractionCsv}
                  >
                    <Download className="mr-1 h-3.5 w-3.5" />
                    CSV
                  </Button>
                ) : undefined}
                bodyClassName="space-y-2"
              >
                {hasCustomMultiSeriesAnalysis ? (
                  <AnalysisMultiSeriesValueTable
                    series={phaseFractionSeries}
                    emptyLabel={t('simulation2.vtk.phaseFractionEmpty')}
                    xAxisLabel="timestep"
                    yAxisLabel={t('simulation2.vtk.phaseFractionYAxis')}
                    chartKind="line"
                    maxHeightClassName="max-h-32"
                  />
                ) : (
                  <TimeSeriesValueTable
                    rows={phaseFraction.rows}
                    getValue={row => row.fraction}
                    emptyLabel={phaseFraction.reason ?? t('simulation2.vtk.phaseFractionEmpty')}
                    xAxisLabel="timestep"
                    yAxisLabel={t('simulation2.vtk.phaseFractionYAxis')}
                  />
                )}
                {phaseFraction.reason ? (
                  <p className="text-xs text-muted-foreground">{phaseFraction.reason}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t('simulation2.vtk.phaseFractionRowsPrefix')}{phaseFraction.rows.length}{t('simulation2.vtk.phaseFractionRowsSuffix')}
                  </p>
                )}
              </AnalysisPanelSection>

              <AnalysisPanelSection
                title={t('simulation2.vtk.massCheckTitle')}
                description={t('simulation2.vtk.massCheckDescription')}
                actions={(
                  <div className="flex items-center gap-1">
                    <Label htmlFor={`${formControlIdPrefix}-mass-threshold`} className="text-xs">%</Label>
                    <Input
                      id={`${formControlIdPrefix}-mass-threshold`}
                      name="massThresholdPercent"
                      className="h-7 w-16 text-xs"
                      inputMode="decimal"
                      value={massThresholdDraft}
                      onChange={event => setMassThresholdDraft(event.target.value)}
                    />
                  </div>
                )}
                bodyClassName="space-y-2"
              >
                {hasCustomMultiSeriesAnalysis ? (
                  <AnalysisMultiSeriesValueTable
                    series={massCheckSeries}
                    emptyLabel={t('simulation2.vtk.massCheckEmpty')}
                    xAxisLabel="timestep"
                    yAxisLabel={t('simulation2.vtk.massCheckYAxis')}
                    chartKind="line"
                    maxHeightClassName="max-h-32"
                  />
                ) : (
                  <TimeSeriesValueTable
                    rows={massCheck?.rows ?? []}
                    getValue={row => row.mean}
                    emptyLabel={t('simulation2.vtk.massCheckEmpty')}
                    xAxisLabel="timestep"
                    yAxisLabel={t('simulation2.vtk.massCheckYAxis')}
                  />
                )}
                <div className="grid grid-cols-2 overflow-hidden rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] text-xs shadow-inner">
                  <div className="border-r border-[var(--pfm-border,#e2e8f0)] px-2 py-1.5">
                    <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.vtk.massCheckStatus')}</span>
                    <span className={cn(
                      'float-right font-semibold',
                      massCheck?.status === 'ok' && 'text-emerald-700',
                      massCheck?.status === 'warning' && 'text-amber-700',
                      (!massCheck || massCheck.status === 'unavailable') && 'text-[var(--pfm-text-muted,#64748b)]',
                    )}>
                      {t(`simulation2.vtk.massCheckStatus.${massCheck?.status ?? 'unavailable'}`)}
                    </span>
                  </div>
                  <div className="px-2 py-1.5">
                    <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.vtk.massCheckError')}</span>
                    <span className="float-right font-mono tabular-nums">
                      {formatAnalysisNumber(massCheck?.relativeErrorPercent)}%
                    </span>
                  </div>
                </div>
                {isMobilePresentation === true && <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full bg-[var(--pfm-surface,#fff)] text-xs"
                  disabled={timeAnalysisContents.pending || !massCheck}
                  onClick={handleExportMassCheckCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  Mass CSV
                </Button>}
              </AnalysisPanelSection>
            </div>
          </AnalysisLegacyContent>

          <AnalysisLegacyContent type="export">
            <VtkToolHelpPreview content={(language === 'en' ? VTK_TOOL_HELP_CONTENT_EN : VTK_TOOL_HELP_CONTENT).export} helpLabel="export 도움말" />
            <AnalysisPanelSection
              title={t('simulation2.vtk.outputSection')}
              description={t('simulation2.vtk.outputSectionDescription')}
              bodyClassName={exportButtonGridClass}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={!renderedModel}
                onClick={() => sidebarDownload.show('field:png')}
              >
                <Download className="mr-1 h-3.5 w-3.5" />
                PNG
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={!renderedModel}
                onClick={handleExportScalarCsv}
              >
                <Download className="mr-1 h-3.5 w-3.5" />
                Scalar CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={!pointProbe}
                onClick={handleExportProbeCsv}
              >
                <Download className="mr-1 h-3.5 w-3.5" />
                Probe CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={lineProfileSamples.length === 0}
                onClick={handleExportLineProfileCsv}
              >
                <Download className="mr-1 h-3.5 w-3.5" />
                Line CSV
              </Button>
            </AnalysisPanelSection>
          </AnalysisLegacyContent>
        </AnalysisWorkspace>
      </div>
          </VisualizationDownloadAvailabilityProvider>
        );

        if (toolsPortalElement) {
          return createPortal(toolPanel, toolsPortalElement);
        }

        return preferExternalTools || !isViewerUiVisible ? null : toolPanel;
      })()}

      {isViewerUiVisible && (customFieldError || cache.metadataError || cache.currentEntry?.status === 'error' || cache.pieceResponseError || supplementalFieldContentError || renderError) && (
        <div className="border-b p-3">
          {customFieldError ? (
            <p role="alert" className="text-xs text-destructive">{customFieldError}</p>
          ) : cache.metadataError ? (
            <div className="flex flex-wrap items-center gap-2" role="alert">
              <ApiErrorNotice error={cache.metadataError} showDetails compact />
              <Button type="button" variant="outline" size="sm" className="min-h-11"
                disabled={cache.metadataPending}
                onClick={() => void refreshVisualization(resultId)}>목록 다시 확인</Button>
            </div>
          ) : cache.pieceResponseError ? (
            <p role="alert" className="text-xs text-destructive">
              {cache.pieceResponseError.message}
            </p>
          ) : cache.currentEntry?.status === 'error' ? (
            <div className="flex flex-wrap items-center gap-2" role="alert">
              <ApiErrorNotice error={cache.currentEntry.error} showDetails compact />
              <p className="text-xs text-muted-foreground">선택한 timestep 데이터를 불러오지 못했습니다. 다시 시도해 주세요.</p>
              <Button type="button" variant="outline" size="sm" className="min-h-11"
                onClick={() => { cache.retryCurrentTimestep(); supplementalFieldCache.retryCurrentTimestep(); }}>
                다시 시도
              </Button>
            </div>
          ) : supplementalFieldContentError ? (
            <ApiErrorNotice error={supplementalFieldContentError} showDetails compact />
          ) : (
            <p role="alert" className="text-xs text-destructive">{renderError}</p>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1">
        <div className="relative isolate h-full min-h-0 overflow-hidden">
          <div
            ref={containerRef}
            role="img"
            tabIndex={-1}
            aria-label={`${t('simulation2.vtk.viewerLabel')}: ${fieldName}`}
            aria-describedby={scalarBarDescriptionId}
            aria-busy={isViewerDataPending}
            aria-keyshortcuts={isProfileInteractionActive && isMobilePresentation === false
              ? '1 2'
              : undefined}
            data-vtk-field-state={isCurrentTimestepRendering
              ? 'rendering'
              : isInitialGridVisible
                ? 'ground-plane'
                : isViewerDataPending
                ? 'loading'
                : renderedModel
                  ? 'ready'
                  : 'empty'}
            data-vtk-grid-dimensions={isInitialGridVisible
              ? initialGrid?.dimensions.join('x')
              : undefined}
            data-vtk-rendered-timestep={renderedTimestep ?? undefined}
            data-vtk-rendered-scalar={renderedModel?.scalarName ?? undefined}
            data-vtk-scalar-range-min={renderedModel?.scalarRange?.[0] ?? undefined}
            data-vtk-scalar-range-max={renderedModel?.scalarRange?.[1] ?? undefined}
            data-vtk-analysis-tool={activeAnalysisTool}
            data-vtk-probe-preview={isProbePointerInside && pointProbePreview ? 'visible' : 'hidden'}
            data-vtk-profile-stage={profileInteractionStage}
            data-vtk-profile-line-state={profileLineState}
            className={cn(
              'relative z-0 h-full w-full overflow-hidden',
              fillContainer ? 'min-h-0' : 'min-h-[420px]',
              isPointerAnalysisToolActive ? 'cursor-crosshair' : 'cursor-default',
            )}
            style={{ backgroundColor: viewerBackgroundColor }}
            onClick={handleViewerClick}
            onDoubleClickCapture={requestLockedViewPlane}
            onPointerCancelCapture={() => {
              requestLockedViewPlane();
              handleViewerPointerLeave();
            }}
            onPointerDownCapture={handleViewerPointerDown}
            onPointerEnter={handleViewerPointerMove}
            onPointerLeave={handleViewerPointerLeave}
            onPointerMoveCapture={event => {
              requestLockedViewPlane();
              handleViewerPointerMove(event);
            }}
            onPointerUpCapture={handleViewerPointerUp}
            onWheelCapture={handleViewerWheel}
          />
          <span id={scalarBarDescriptionId} className="sr-only">
            {scalarBarDescription}
          </span>
          {isMobilePresentation === false ? (
            <VtkProbeCursorPreview
              ref={probeCursorPreviewRef}
              visible={
                isProbeInteractionActive
                && isProbePointerInside
                && pointProbePreview !== null
              }
              coordinate={pointProbePreview ? formatCoordinate(pointProbePreview.coordinate) : '—'}
              scalarName={pointProbePreview?.scalarName ?? 'scalar'}
              scalarValue={formatAnalysisNumber(pointProbePreview?.scalarValue)}
            />
          ) : null}
          {isMobilePresentation === false ? (
            <VtkProfileCursorGuide
              ref={profileCursorGuideRef}
              visible={isProfileInteractionActive && isProfilePointerInside && renderedModel !== null}
              stage={profileCursorGuideStage}
              startLabel={t('simulation2.vtk.profileGuideStart')}
              endLabel={t('simulation2.vtk.profileGuideEnd')}
              restartLabel={t('simulation2.vtk.profileGuideRestart')}
            />
          ) : null}
          {renderedModel?.interfaceOverlay && <InterfaceOverlayLegend overlay={renderedModel.interfaceOverlay} />}
          {isViewerUiVisible && scalarBarTicks.length > 0 && (
            <VtkScalarBarInteractionOverlay
              descriptionId={scalarBarInteractionDescriptionId}
              fieldName={activeScalarName}
              layout={responsiveScalarBarLayout}
              moveLabel={t('simulation2.vtk.scalarBarMove')}
              resizeLabels={{
                left: t('simulation2.vtk.scalarBarResizeLeft'),
                right: t('simulation2.vtk.scalarBarResizeRight'),
                top: t('simulation2.vtk.scalarBarResizeTop'),
                bottom: t('simulation2.vtk.scalarBarResizeBottom'),
              }}
              instructions={t('simulation2.vtk.scalarBarInteractionInstructions')}
              fixedHorizontal={!!isMobilePresentation}
              onLayoutChange={setScalarBarLayout}
            />
          )}
          {captureError && <p role="alert" className="absolute left-4 right-4 top-4 z-30 rounded bg-white p-2 text-xs text-slate-900">{captureError}</p>}
          {isViewerUiVisible && <ResultScaleBar bar={physicalScale} elementRef={scaleBarElementRef} />}
          {cameraAxes.length > 0 && (
            <CameraAxisOverlay
              axes={cameraAxes}
              compact={!!isMobilePresentation}
              physicalTimeLabel={renderedModel
                ? isMobilePresentation
                  ? `${formatPhysicalTimeLabel(displayedPhysicalTime, true)}${physicalTimeCatalog.stale ? ' *' : ''}`
                  : `${t('simulation2.vtk.statusPhysicalTime')} ${formatPhysicalTimeLabel(displayedPhysicalTime)}${physicalTimeCatalog.stale ? ' *' : ''}`
                : null}
              physicalTimeTitle={renderedModel
                ? `${formatPhysicalTimeTitle(displayedPhysicalTime)}${physicalTimeCatalog.stale ? ` · ${t('simulation2.vtk.physicalTimeStale')}` : ''}`
                : null}
            />
          )}
          {isMobilePresentation !== undefined && (
            <div className={cn('absolute z-20 flex flex-col items-end gap-2', isMobilePresentation ? 'right-1 top-1' : 'right-2 top-2', !isViewerUiVisible && 'hidden')}>
              <div className="flex items-center gap-1">
                {showAnalysisShortcuts && <LineProfileShortcut controller={analysis} isMobile={isMobilePresentation} />}
                {isViewerUiVisible && scalarBarTicks.length > 0 && (
                  <VtkScalarBarSettingsPanel
                    compact={isMobilePresentation}
                    automaticColor={getScalarBarFontColor(viewerBackgroundColor)}
                    settings={isMobilePresentation ? mobileScalarBarTextSettings : scalarBarTextSettings}
                    onSettingsChange={isMobilePresentation ? setMobileScalarBarTextSettings : setScalarBarTextSettings}
                  />
                )}
                <CameraMouseInteractionControls
                  compact={!!isMobilePresentation}
                  lock2dView={lock2dView}
                  mode={mouseInteractionMode}
                  onModeChange={handleMouseInteractionModeChange}
                />
              </div>
              {isMobilePresentation === false && showAnalysisShortcuts && <AnalysisShortcuts controller={analysis} expanded={areAnalysisShortcutsExpanded} onExpandedChange={setAreAnalysisShortcutsExpanded} />}
            </div>
          )}
          <VtkTimestepLoadingOverlay
            visible={isViewerUiVisible && isViewerDataPending}
            label={externalLoadingLabel ?? (isCurrentTimestepRendering
              ? timestepRenderingLabel
              : timestepLoadingLabel)}
          />
        </div>
      </div>
      {showViewerChrome && isViewerUiVisible && !statusPortalElement ? viewerStatusNode : null}
    </div>
  );
}
