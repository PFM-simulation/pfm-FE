'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronFirst,
  ChevronLast,
  Check,
  Crosshair,
  Download,
  HelpCircle,
  LineChart,
  Loader2,
  Lock,
  Maximize,
  Palette,
  Plus,
  RefreshCcw,
  RotateCcw,
  Sigma,
  SkipBack,
  SkipForward,
  Trash2,
  Unlock,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { CustomFieldSelector } from '@/components/simulation/viewer/CustomFieldSelector';
import { Button, type ButtonProps } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { isActiveJobStatus, type JobStatus } from '@/lib/api/jobs';
import { cn } from '@/lib/utils';

import { VtkViewerToolbar } from './VtkViewerToolbar';
import { ProfileResolutionControl } from './ProfileResolutionControl';
import { VtkScalarBarInteractionOverlay } from './VtkScalarBarInteractionOverlay';
import {
  VtkTimestepLoadingOverlay,
  shouldShowVtkTimestepLoadingOverlay,
} from './VtkTimestepLoadingOverlay';
import {
  useVtkTimestepCache,
} from './useVtkTimestepCache';
import {
  useVtkSupplementalFieldCache,
} from './useVtkSupplementalFieldCache';
import { useVtkTimestepLoadFailureNotification } from './useVtkTimestepLoadFailureNotification';
import {
  buildCsv,
  buildPointProbeResult,
  buildScalarPointCsv,
  computeHistogram,
  computeMassCheck,
  computePhaseFractions,
  computeRoiStatistics,
  createRenderableScalarRange,
  findNearestPointId,
  getPointCoordinate,
  getGridIndexBounds,
  getVtkLineProfileSamplingMethod,
  getScalarArray,
  mergeScalarRanges,
  sampleLineProfile,
  type CachedVtkModel,
  type ScalarRangeMode,
  type VtkHistogramResult,
  type VtkLineProfileSample,
  type VtkMassCheckResult,
  type VtkPhaseFractionRow,
  type VtkPointProbeResult,
  type VtkRoiRange,
  type VtkSummaryStatistics,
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
  VTK_COLOR_MAP_TEMPLATES,
  buildCustomColorMap,
  getColorLegendTicks,
  getColorMapTemplate,
  resolveElectricPotentialColorMapTransition,
  toVtkScalarBarBox,
  type VtkColorMapDefinition,
  type VtkColorLegendLayout,
  type VtkColorStopInput,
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
  parseTimestepJumpSizeInput,
} from './vtkTimestepInput';
import { detachStaleFieldActors } from './vtkFieldTransition';
import {
  installVtkViewerInteractionController,
  type VtkTouchGestureInteractor,
} from './vtkMobileGestureController';
import {
  buildVtkGroundPlaneDefinition,
  getVtkGridViewAxes,
  resolveVtkGridViewPlane,
  type VtkGridConfiguration,
  type VtkGridViewPlane,
} from './vtkGridPlaceholder';

const TIMESTEP_COMMIT_DEBOUNCE_MS = 450;
const DEFAULT_VTK_TIMESTEP_JUMP_SIZE = 5;
const WHITE_VIEWER_BACKGROUND_RGBA: [number, number, number, number] = [1, 1, 1, 1];
const DEFAULT_VIEWER_BACKGROUND_COLOR = '#ffffff';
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
      'Lock 2D View를 켜면 확대/이동은 유지하고 회전은 x-z 평면의 Y축 기준 회전으로 제한합니다.',
    ],
    note: 'Manual range는 Min이 Max보다 작아야 적용됩니다.',
  },
  probe: {
    title: 'Probe 사용법',
    description: '뷰어에서 클릭한 위치와 가장 가까운 좌표의 값을 확인합니다.',
    steps: [
      '뷰어 canvas를 클릭하면 x-z 평면 기준으로 가장 가까운 내부 point를 찾습니다.',
      '화면에는 x/y/z 좌표, i/j/k grid 좌표와 선택 scalar 값을 표시합니다.',
      '같은 point에 포함된 다른 scalar 배열 값도 함께 표시됩니다.',
      'Probe CSV 버튼으로 마지막 probe 결과를 내려받을 수 있습니다.',
    ],
  },
  profile: {
    title: 'Profile 사용법',
    description: '두 지점 사이의 scalar 변화를 선 형태로 샘플링합니다.',
    steps: [
      'Line Profile Mode를 켠 뒤 뷰어에서 시작점과 끝점을 차례로 클릭합니다.',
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
    description: '캐시된 timestep window에서 시간 방향 지표를 계산합니다.',
    steps: [
      'Phase fraction은 현재 field가 0~1 범위 phase 값으로 판단될 때 평균 fraction을 표시합니다.',
      'Mass check는 캐시된 timestep의 point-average 변화를 비교합니다.',
      '뷰어 상단에는 결과에 기록된 물리 시간을 표시합니다.',
      'threshold % 값은 Mass check 상태 판단에 사용하는 허용 오차입니다.',
      'Phase CSV와 Mass CSV로 각 시계열 계산 결과를 내려받을 수 있습니다.',
    ],
    note: '이 도구는 브라우저에 설정된 timestep cache window만 사용하며 전체 timestep을 새로 요청하지 않습니다.',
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
      'Lock 2D View keeps zoom and pan, and limits rotation around the Y-axis on the x-z plane.',
    ],
    note: 'Manual range is applied only when Min is less than Max.',
  },
  probe: {
    title: 'How to use Probe',
    description: 'Inspect the value at the coordinate nearest to the point clicked in the viewer.',
    steps: [
      'Click the viewer canvas to find the nearest internal point on the x-z plane.',
      'The panel shows x/y/z coordinates, i/j/k grid coordinates, and the selected scalar value.',
      'Values from other scalar arrays at the same point are shown together.',
      'Use Probe CSV to download the latest probe result.',
    ],
  },
  profile: {
    title: 'How to use Profile',
    description: 'Samples scalar changes between two points as a line profile.',
    steps: [
      'Enable Line Profile Mode, then click the start and end points in the viewer.',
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
    description: 'Calculates time-direction metrics from the cached timestep window.',
    steps: [
      'Phase fraction is shown when the current field appears to be a phase value in the 0 to 1 range.',
      'Mass check compares point-average changes across cached timesteps.',
      'The viewer header shows the physical time recorded with the result.',
      'The threshold % value is the tolerance used for Mass check status.',
      'Use Phase CSV and Mass CSV to download each time-series result.',
    ],
    note: 'This tool uses only the timestep cache window configured in this browser and does not request every timestep.',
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
  resultId: string;
  jobStatus: JobStatus | null;
  fieldName: string;
  initialGrid?: VtkGridConfiguration | null;
  initialTimestep?: number | null;
  fieldsAvailable: string[];
  externalLoadingLabel?: string | null;
  onFieldChange: (fieldName: string) => void;
  onFirstTimestepLoaded?: () => void;
  onCurrentTimestepChange?: (timestep: number | null) => void;
  onCurrentTimestepRendered?: (timestep: number) => void;
  onExternalLoadingError?: () => void;
  preferExternalTools?: boolean;
  toolsPortalElement?: HTMLElement | null;
  timestepControlsPortalElement?: HTMLElement | null;
  statusPortalElement?: HTMLElement | null;
  viewerChromePortalElement?: HTMLElement | null;
  showViewerChrome?: boolean;
  fillContainer?: boolean;
}

interface EditableVtkColorStop extends VtkColorStopInput {
  id: string;
}

interface VtkScene {
  genericRenderWindow: VtkGenericRenderWindowInstance;
  mapper: VtkMapperInstance;
  actor: VtkActorInstance;
  initialGridMapper: VtkMapperInstance;
  initialGridActor: VtkActorInstance;
  profileLineMapper: VtkMapperInstance;
  profileLineActor: VtkActorInstance;
  scalarBarActor: VtkScalarBarActorInstance;
  runtime: VtkRuntime;
  actorAdded: boolean;
  initialGridActorAdded: boolean;
  profileLineActorAdded: boolean;
  scalarBarActorAdded: boolean;
}

interface VtkDeletable {
  delete?: () => void;
}

interface VtkRenderWindowInstance {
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
  getSize?: () => [number, number];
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
}

interface VtkCameraInstance {
  getFocalPoint: () => [number, number, number];
  getPosition: () => [number, number, number];
  getViewUp: () => [number, number, number];
  orthogonalizeViewUp: () => void;
  setFocalPoint: (x: number, y: number, z: number) => boolean;
  setParallelProjection?: (parallelProjection: boolean) => boolean;
  setParallelScale?: (parallelScale: number) => boolean;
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
  setLookupTable: (lookupTable: VtkColorTransferFunctionInstance) => void;
  setScalarVisibility: (visible: boolean) => void;
  setScalarModeToUsePointData: () => void;
  setScalarRange: (min: number, max: number) => void;
  setUseLookupTableScalarRange: (useLookupTableScalarRange: boolean) => void;
}

interface VtkColorTransferFunctionInstance extends VtkDeletable {
  addRGBPoint: (x: number, r: number, g: number, b: number) => number;
}

interface VtkActorProperty {
  setAmbient?: (ambient: number) => boolean | void;
  setColor?: (red: number, green: number, blue: number) => boolean | void;
  setDiffuse?: (diffuse: number) => boolean | void;
  setEdgeVisibility?: (visible: boolean) => boolean | void;
  setLineWidth?: (width: number) => boolean | void;
  setOpacity?: (opacity: number) => boolean | void;
  setPointSize?: (size: number) => void;
  setRepresentationToPoints?: () => void;
  setRepresentationToSurface?: () => void;
  setRepresentationToWireframe?: () => void;
}

interface VtkActorInstance extends VtkPropInstance {
  setMapper: (mapper: VtkMapperInstance) => void;
  getProperty: () => VtkActorProperty;
}

interface VtkScalarBarTickHelper {
  getLastTickBounds: () => [number, number];
  setTicks: (ticks: number[]) => void;
  setTickStrings: (tickStrings: string[]) => void;
}

interface VtkScalarBarLayoutHelper {
  getAxisTextStyle: () => Record<string, unknown>;
  getBoxSizeByReference: () => [number, number];
  getTickTextStyle: () => Record<string, unknown>;
  recomputeBarSegments: (textSizes: unknown) => void;
  setAxisTitlePixelOffset: (offset: number) => void;
  setBoxPosition: (position: [number, number]) => void;
  setTickLabelPixelOffset: (offset: number) => void;
  setTopTitle: (topTitle: boolean) => void;
  updateTextureAtlas: () => unknown;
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
    ]).then(([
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
    ]) => ({
      vtkActor: getDefaultExport(actorModule) as unknown as VtkFactory<VtkActorInstance>,
      vtkColorTransferFunction: getDefaultExport(colorTransferFunctionModule) as unknown as VtkFactory<VtkColorTransferFunctionInstance>,
      vtkScalarBarActor: getDefaultExport(scalarBarActorModule) as unknown as VtkFactory<VtkScalarBarActorInstance>,
      vtkDataArray: getDefaultExport(dataArrayModule) as unknown as VtkFactory<unknown>,
      vtkGenericRenderWindow: getDefaultExport(genericRenderWindowModule) as unknown as VtkFactory<VtkGenericRenderWindowInstance>,
      vtkMapper: getDefaultExport(mapperModule) as unknown as VtkFactory<VtkMapperInstance>,
      vtkPlaneSource: getDefaultExport(planeSourceModule) as unknown as VtkFactory<VtkPlaneSourceInstance>,
      vtkPoints: getDefaultExport(pointsModule) as unknown as VtkFactory<VtkPointsInstance>,
      vtkPolyData: getDefaultExport(polyDataModule) as unknown as VtkFactory<VtkPolyDataInstance>,
    }));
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

function getTimestepSliderPosition(timesteps: number[], value: number | null): number {
  if (timesteps.length === 0) return 0;
  if (timesteps.length === 1) return 0;

  const nearestTimestep = findNearestTimestep(timesteps, value);
  const timestepIndex = nearestTimestep === null
    ? 0
    : timesteps.indexOf(nearestTimestep);

  return Math.max(0, timestepIndex);
}

function getTimestepAtSliderPosition(
  timesteps: number[],
  position: number | null,
): number | null {
  if (position === null || timesteps.length === 0) return null;

  const timestepIndex = Math.min(
    timesteps.length - 1,
    Math.max(0, Math.round(position)),
  );

  return timesteps[timestepIndex] ?? null;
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
      name: model.scalarName,
      values: model.scalars,
      numberOfComponents: 1,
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
  property.setAmbient?.(1);
  property.setDiffuse?.(0);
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

function createProfileLinePolyData(
  start: [number, number, number],
  end: [number, number, number],
  style: VtkProfileLineStyle,
  runtime: VtkRuntime,
): VtkPolyDataInstance | null {
  const distance = Math.hypot(
    end[0] - start[0],
    end[1] - start[1],
    end[2] - start[2],
  );
  if (distance <= Number.EPSILON) return null;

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

  const polyData = runtime.vtkPolyData.newInstance();
  const points = runtime.vtkPoints.newInstance();
  points.setData(new Float32Array(pointValues), 3);
  polyData.setPoints(points);
  polyData.getLines().setData(new Uint32Array(lineCellValues));

  return polyData;
}

function toFiniteVector3(values: number[] | null | undefined): [number, number, number] | null {
  if (!values || values.length < 3) return null;
  const vector: [number, number, number] = [values[0], values[1], values[2]];

  return vector.every(value => Number.isFinite(value)) ? vector : null;
}

function getCanvasDisplayPosition(
  event: React.MouseEvent<HTMLDivElement>,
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
  event: React.MouseEvent<HTMLDivElement>,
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
  event: React.MouseEvent<HTMLDivElement>,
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
}

function createLookupTable(
  runtime: VtkRuntime,
  colorMap: VtkColorMapDefinition,
  scalarRange: [number, number],
): VtkColorTransferFunctionInstance {
  const lookupTable = runtime.vtkColorTransferFunction.newInstance();
  const [min, max] = scalarRange;
  const scalarSpan = max - min;

  colorMap.stops.forEach(stop => {
    const scalarValue = min + scalarSpan * stop.position;
    lookupTable.addRGBPoint(scalarValue, stop.rgb[0], stop.rgb[1], stop.rgb[2]);
  });

  return lookupTable;
}

function generateScalarBarTicks(helper: VtkScalarBarTickHelper) {
  const ticks = getColorLegendTicks(helper.getLastTickBounds());
  helper.setTicks(ticks.map(tick => tick.value));
  helper.setTickStrings(ticks.map(tick => tick.valueLabel));
}

function getScalarBarFontColor(backgroundColor: string): 'black' | 'white' {
  const [red, green, blue] = parseHexColorToNormalizedRgb(backgroundColor, [1, 1, 1]);
  const luminance = (0.2126 * red) + (0.7152 * green) + (0.0722 * blue);
  return luminance >= 0.58 ? 'black' : 'white';
}

function applyScalarBarTextStyle(
  scalarBarActor: VtkScalarBarActorInstance,
  backgroundColor: string,
) {
  const fontColor = getScalarBarFontColor(backgroundColor);
  scalarBarActor.setAxisTextStyle({
    fontColor,
    fontFamily: 'sans-serif',
    fontSize: 13,
    fontStyle: 'normal',
  });
  scalarBarActor.setTickTextStyle({
    fontColor,
    fontFamily: 'monospace',
    fontSize: 11,
    fontStyle: 'normal',
  });
}

function applyScalarBarLayout(
  scalarBarActor: VtkScalarBarActorInstance,
  layout: VtkColorLegendLayout,
) {
  const scalarBarBox = toVtkScalarBarBox(layout);
  scalarBarActor.setBoxPosition(scalarBarBox.position);
  scalarBarActor.setBoxSize(scalarBarBox.size);
}

function createScalarBarAutoLayout(scalarBarActor: VtkScalarBarActorInstance) {
  return (helper: VtkScalarBarLayoutHelper) => {
    Object.assign(helper.getAxisTextStyle(), scalarBarActor.getAxisTextStyle());
    Object.assign(helper.getTickTextStyle(), scalarBarActor.getTickTextStyle());
    helper.setTopTitle(false);
    helper.setAxisTitlePixelOffset(scalarBarActor.getAxisTitlePixelOffset());
    helper.setTickLabelPixelOffset(scalarBarActor.getTickLabelPixelOffset());
    helper.setBoxPosition(scalarBarActor.getBoxPosition());

    const boxSize = scalarBarActor.getBoxSize();
    const helperBoxSize = helper.getBoxSizeByReference();
    helperBoxSize[0] = boxSize[0];
    helperBoxSize[1] = boxSize[1];

    const textSizes = helper.updateTextureAtlas();
    helper.recomputeBarSegments(textSizes);
  };
}

function configureScalarBarActor(
  scalarBarActor: VtkScalarBarActorInstance,
  backgroundColor: string,
  layout: VtkColorLegendLayout,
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
  applyScalarBarTextStyle(scalarBarActor, backgroundColor);
  scalarBarActor.setVisibility(false);
}

function applyColorMapToScene(
  scene: VtkScene,
  model: VtkRectilinearPointCloud,
  colorMap: VtkColorMapDefinition,
  activeLookupTableRef: React.MutableRefObject<VtkColorTransferFunctionInstance | null>,
  scalarRangeOverride?: [number, number] | null,
) {
  const scalarRange = createRenderableScalarRange(scalarRangeOverride ?? model.scalarRange);
  if (!model.scalars || !scalarRange) {
    scene.scalarBarActor.setVisibility(false);
    activeLookupTableRef.current?.delete?.();
    activeLookupTableRef.current = null;
    scene.mapper.setScalarVisibility(false);
    return;
  }

  const lookupTable = createLookupTable(scene.runtime, colorMap, scalarRange);
  const previousLookupTable = activeLookupTableRef.current;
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
  scene.scalarBarActor.setAxisLabel(model.scalarName ?? 'Scalar');
  scene.scalarBarActor.setVisibility(true);
  previousLookupTable?.delete?.();
}

function isValidBounds(bounds: [number, number, number, number, number, number]): boolean {
  return bounds.every(value => Number.isFinite(value))
    && bounds[0] <= bounds[1]
    && bounds[2] <= bounds[3]
    && bounds[4] <= bounds[5];
}

function setCameraToViewPlane(
  bounds: [number, number, number, number, number, number],
  camera: VtkCameraInstance,
  viewPlane: VtkGridViewPlane,
) {
  const center: [number, number, number] = [
    (bounds[0] + bounds[1]) / 2,
    (bounds[2] + bounds[3]) / 2,
    (bounds[4] + bounds[5]) / 2,
  ];
  const spans = [
    Math.max(bounds[1] - bounds[0], 1),
    Math.max(bounds[3] - bounds[2], 1),
    Math.max(bounds[5] - bounds[4], 1),
  ];
  const { normalAxis, verticalAxis } = getVtkGridViewAxes(viewPlane);
  const cameraDistance = Math.max(...spans) * 2;
  const cameraPosition: [number, number, number] = [...center];
  const viewUp: [number, number, number] = [0, 0, 0];
  cameraPosition[normalAxis] += cameraDistance;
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
) {
  const renderer = genericRenderWindow.getRenderer();
  const bounds = renderer.computeVisiblePropBounds();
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
  const focalPoint = camera.getFocalPoint();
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
  const { normalAxis } = getVtkGridViewAxes(viewPlane);
  const viewUp = normalizeViewUpForPlane(camera.getViewUp(), viewPlane);
  const cameraPosition: [number, number, number] = [...focalPoint];
  cameraPosition[normalAxis] += cameraDistance;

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

function formatTimestepWindow(window: number[]): string {
  if (window.length === 0) return '-';
  return `${window[0]}-${window[window.length - 1]}`;
}

function formatCacheByteSize(byteSize: number): string {
  if (!Number.isFinite(byteSize) || byteSize <= 0) return '0 B';
  if (byteSize < 1024) return `${Math.trunc(byteSize)} B`;
  if (byteSize < 1024 * 1024) return `${(byteSize / 1024).toFixed(1)} KiB`;
  if (byteSize < 1024 * 1024 * 1024) {
    return `${(byteSize / (1024 * 1024)).toFixed(1)} MiB`;
  }
  return `${(byteSize / (1024 * 1024 * 1024)).toFixed(1)} GiB`;
}

function formatCacheHitRate(hits: number, misses: number): string {
  const total = hits + misses;
  if (total === 0) return '0%';
  return `${Math.round((hits / total) * 100)}%`;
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

function formatPhysicalTimeLabel(metadata: VtkPhysicalTimeMetadata | null | undefined): string {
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

function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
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

function buildStatsCsv(label: string, stats: VtkSummaryStatistics | null): string {
  return buildCsv([
    ['metric', 'value'],
    ['label', label],
    ['count', stats?.count],
    ['invalid_count', stats?.invalidCount],
    ['min', stats?.min],
    ['max', stats?.max],
    ['mean', stats?.mean],
    ['standard_deviation', stats?.standardDeviation],
    ['sum', stats?.sum],
  ]);
}

function buildProbeCsv(probe: VtkPointProbeResult): string {
  return buildCsv([
    ['metric', 'value'],
    ['timestep', probe.timestep],
    ['point_id', probe.pointId],
    ['i', probe.gridIndex[0]],
    ['j', probe.gridIndex[1]],
    ['k', probe.gridIndex[2]],
    ['x', probe.coordinate[0]],
    ['y', probe.coordinate[1]],
    ['z', probe.coordinate[2]],
    ['selected_scalar', probe.scalarName],
    ['selected_value', probe.scalarValue],
    ...probe.values.map(value => [value.name, value.value] as [string, number | null]),
  ]);
}

function buildLineProfileCsv(samples: VtkLineProfileSample[]): string {
  return buildCsv([
    [
      'sample_index',
      'sampling_pattern',
      'sampling_method',
      'cell_segment_index',
      'support_point_ids',
      'nearest_point_id',
      'distance',
      'value',
      'i',
      'j',
      'k',
      'x',
      'y',
      'z',
    ],
    ...samples.map(sample => [
      sample.sampleIndex,
      sample.samplingPattern,
      sample.samplingMethod,
      sample.cellSegmentIndex,
      sample.supportPointIds.join('|'),
      sample.pointId,
      sample.distance,
      sample.value,
      sample.gridIndex[0],
      sample.gridIndex[1],
      sample.gridIndex[2],
      sample.coordinate[0],
      sample.coordinate[1],
      sample.coordinate[2],
    ]),
  ]);
}

function buildHistogramCsv(histogram: VtkHistogramResult): string {
  return buildCsv([
    ['bin_min', 'bin_max', 'count'],
    ...histogram.bins.map(bin => [bin.min, bin.max, bin.count]),
  ]);
}

function buildPhaseFractionCsv(rows: VtkPhaseFractionRow[]): string {
  return buildCsv([
    ['timestep', 'field', 'fraction', 'point_count'],
    ...rows.map(row => [row.timestep, row.fieldName, row.fraction, row.pointCount]),
  ]);
}

function buildMassCheckCsv(result: VtkMassCheckResult): string {
  return buildCsv([
    ['timestep', 'mean', 'difference', 'relative_error_percent'],
    ...result.rows.map(row => [
      row.timestep,
      row.mean,
      row.difference,
      row.relativeErrorPercent,
    ]),
  ]);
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
    <div className="grid grid-cols-2 gap-1 text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center justify-between gap-2 rounded border px-2 py-1">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-mono">{formatAnalysisNumber(value as number | null | undefined)}</span>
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
const ANALYSIS_CHART_HEIGHT = 128;
const ANALYSIS_CHART_PADDING = {
  top: 12,
  right: 10,
  bottom: 28,
  left: 38,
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

  return (
    <div className="relative rounded border bg-muted/10 px-2 py-2">
      <svg
        className="h-32 w-full cursor-crosshair"
        viewBox={`0 0 ${ANALYSIS_CHART_WIDTH} ${ANALYSIS_CHART_HEIGHT}`}
        preserveAspectRatio="none"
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
          className="text-muted-foreground"
        />
        <line
          x1={ANALYSIS_CHART_PADDING.left}
          y1={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
          x2={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
          y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
          stroke="currentColor"
          strokeWidth="0.8"
          className="text-muted-foreground"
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
                className="text-border"
              />
              <text
                x={ANALYSIS_CHART_PADDING.left - 4}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[8px]"
              >
                {formatAnalysisNumber(value)}
              </text>
            </g>
          );
        })}
        <text
          x={ANALYSIS_CHART_PADDING.left}
          y={ANALYSIS_CHART_HEIGHT - 8}
          className="fill-muted-foreground text-[8px]"
        >
          {plotRows[0]?.x}
        </text>
        <text
          x={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
          y={ANALYSIS_CHART_HEIGHT - 8}
          textAnchor="end"
          className="fill-muted-foreground text-[8px]"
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
            {plotRows.map(row => (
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
          <>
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
            <circle
              cx={hoveredRow.plotX}
              cy={hoveredRow.plotY}
              r="3.8"
              vectorEffect="non-scaling-stroke"
              className="fill-primary stroke-background"
              strokeWidth="1.2"
            />
          </>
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
      <div className="mt-1 grid grid-cols-1 gap-1 text-xs leading-4 text-muted-foreground sm:grid-cols-2">
        <span>x: {xAxisLabel}</span>
        <span className="sm:text-right">y: {yAxisLabel}</span>
      </div>
    </div>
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

  return (
    <div className="relative rounded border bg-muted/10 px-2 py-2">
      <svg
        className="h-32 w-full cursor-crosshair"
        viewBox={`0 0 ${ANALYSIS_CHART_WIDTH} ${ANALYSIS_CHART_HEIGHT}`}
        preserveAspectRatio="none"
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
          className="text-muted-foreground"
        />
        <line
          x1={ANALYSIS_CHART_PADDING.left}
          y1={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
          x2={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
          y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
          stroke="currentColor"
          strokeWidth="0.8"
          className="text-muted-foreground"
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
                className="text-border"
              />
              <text
                x={ANALYSIS_CHART_PADDING.left - 4}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[8px]"
              >
                {formatAnalysisNumber(value)}
              </text>
            </g>
          );
        })}
        <text
          x={ANALYSIS_CHART_PADDING.left}
          y={ANALYSIS_CHART_HEIGHT - 8}
          className="fill-muted-foreground text-[8px]"
        >
          {formatAnalysisNumber(xMin)}
        </text>
        <text
          x={ANALYSIS_CHART_WIDTH - ANALYSIS_CHART_PADDING.right}
          y={ANALYSIS_CHART_HEIGHT - 8}
          textAnchor="end"
          className="fill-muted-foreground text-[8px]"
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
              {item.rows.map(row => (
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
          <>
            <line
              x1={hoveredRow.plotX}
              y1={ANALYSIS_CHART_PADDING.top}
              x2={hoveredRow.plotX}
              y2={ANALYSIS_CHART_HEIGHT - ANALYSIS_CHART_PADDING.bottom}
              stroke={hoveredRow.color}
              strokeWidth="0.8"
              vectorEffect="non-scaling-stroke"
            />
            <circle
              cx={hoveredRow.plotX}
              cy={hoveredRow.plotY}
              r="3.8"
              vectorEffect="non-scaling-stroke"
              fill={hoveredRow.color}
              className="stroke-background"
              strokeWidth="1.2"
            />
          </>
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
      <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
        {series.map(item => (
          <span key={item.id} className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-1 gap-1 text-xs leading-4 text-muted-foreground sm:grid-cols-2">
        <span>x: {xAxisLabel}</span>
        <span className="sm:text-right">y: {yAxisLabel}</span>
      </div>
    </div>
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
      <div className="flex h-20 items-center justify-center rounded border text-center text-xs text-muted-foreground">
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
      <div className={`${maxHeightClassName} overflow-auto rounded border`}>
        <table className="w-full min-w-[340px] text-xs">
          <thead className="sticky top-0 bg-background text-muted-foreground">
            <tr className="border-b">
              <th className="px-2 py-1 text-left font-medium">x: {xAxisLabel}</th>
              <th className="px-2 py-1 text-right font-medium">y: {yAxisLabel}</th>
              {detailHeader ? (
                <th className="px-2 py-1 text-left font-medium">{detailHeader}</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id} className="border-b last:border-0">
                <td className="px-2 py-1 font-mono">{row.x}</td>
                <td className="px-2 py-1 text-right font-mono">{row.y}</td>
                {detailHeader ? (
                  <td className="px-2 py-1 text-muted-foreground">{row.detail ?? '-'}</td>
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
      <div className="flex h-20 items-center justify-center rounded border text-center text-xs text-muted-foreground">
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
      <div className={`${maxHeightClassName} overflow-auto rounded border`}>
        <table className="w-full min-w-[420px] text-xs">
          <thead className="sticky top-0 bg-background text-muted-foreground">
            <tr className="border-b">
              <th className="px-2 py-1 text-left font-medium">series</th>
              <th className="px-2 py-1 text-left font-medium">x: {xAxisLabel}</th>
              <th className="px-2 py-1 text-right font-medium">y: {yAxisLabel}</th>
              {detailHeader ? (
                <th className="px-2 py-1 text-left font-medium">{detailHeader}</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {visibleSeries.flatMap(item => item.rows.map(row => (
              <tr key={`${item.id}-${row.id}`} className="border-b last:border-0">
                <td className="px-2 py-1">
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} />
                    <span className="truncate">{item.label}</span>
                  </span>
                </td>
                <td className="px-2 py-1 font-mono">{row.x}</td>
                <td className="px-2 py-1 text-right font-mono">{row.y}</td>
                {detailHeader ? (
                  <td className="px-2 py-1 text-muted-foreground">{row.detail ?? '-'}</td>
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

function ToolHelpButton({
  helpId,
  label,
  onOpen,
}: {
  helpId: VtkToolHelpId;
  label: string;
  onOpen: (helpId: VtkToolHelpId) => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-8 w-8 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
      title={`${label} 도움말`}
      aria-label={`${label} 도움말`}
      onClick={() => onOpen(helpId)}
    >
      <HelpCircle className="h-3.5 w-3.5" />
    </Button>
  );
}

function AnalysisToolHeader({
  helpId,
  label,
  onOpen,
}: {
  helpId: VtkToolHelpId;
  label: string;
  onOpen: (helpId: VtkToolHelpId) => void;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--pfm-border,#d9e2ec)] pb-2">
      <span className="text-sm font-semibold text-[var(--pfm-text,#132238)]">{label}</span>
      <ToolHelpButton helpId={helpId} label={label} onOpen={onOpen} />
    </div>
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
        'h-9 min-w-9 gap-1.5 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs leading-none max-sm:h-11 max-sm:min-w-11 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11',
        className,
      )}
      title={title}
      aria-label={iconOnly ? `${label}: ${title}` : title}
      aria-pressed={ariaPressed}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="flex h-5 shrink-0 items-center justify-center">{icon}</span>
      {!iconOnly && <span className="hidden max-w-20 truncate min-[1100px]:inline">{label}</span>}
    </Button>
  );
}

function CameraAxisOverlay({ axes }: { axes: VtkCameraAxisOverlayVector[] }) {
  const center = 38;
  const axisLength = 26;
  const dotRadius = 4;
  const sortedAxes = [...axes].sort((left, right) => right.depth - left.depth);

  return (
    <div
      className="pointer-events-none absolute left-2 top-2 z-20 rounded-[var(--pfm-radius-control,8px)] border border-white/15 bg-slate-950/70 p-1 text-white/90 shadow-sm backdrop-blur"
      aria-hidden="true"
      title="현재 카메라 기준 X/Y/Z 축 방향"
    >
      <svg width="76" height="76" viewBox="0 0 76 76" className="block">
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
              <circle cx={endX} cy={endY} r="4" fill={axis.color} />
              <text
                x={labelX}
                y={labelY}
                fill={axis.color}
                fontSize="10"
                fontWeight="700"
                dominantBaseline="middle"
                textAnchor="middle"
              >
                {axis.axis}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function VtkToolHelpDialog({
  helpId,
  onOpenChange,
}: {
  helpId: VtkToolHelpId | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { language } = useOptionalLanguage();
  const helpContent = helpId
    ? (language === 'en' ? VTK_TOOL_HELP_CONTENT_EN : VTK_TOOL_HELP_CONTENT)[helpId]
    : null;

  return (
    <Dialog open={helpId !== null} onOpenChange={onOpenChange}>
      {helpContent ? (
        <DialogContent className="max-h-[86vh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{helpContent.title}</DialogTitle>
            <DialogDescription>{helpContent.description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm leading-6">
            <ol className="list-decimal space-y-2 pl-5">
              {helpContent.steps.map(step => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {helpContent.note ? (
              <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {helpContent.note}
              </p>
            ) : null}
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

export interface VtkGridPlaceholderProps {
  grid: VtkGridConfiguration;
  ariaLabel?: string;
  className?: string;
}

/**
 * Lightweight vtk.js ground plane used while the first result timestep is not
 * yet available. It does not contain backend result geometry or scalar data.
 */
export function VtkGridPlaceholder({
  grid,
  ariaLabel = 'Configured simulation grid',
  className,
}: VtkGridPlaceholderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gridKey = `${grid.dimensions.join('x')}:${grid.spacing.join('x')}`;

  useEffect(() => {
    let cancelled = false;
    let cleanupScene: (() => void) | null = null;
    const viewPlane: VtkGridViewPlane = 'xz';

    void loadVtkRuntime().then(runtime => {
      const container = containerRef.current;
      if (cancelled || !container) return;

      const genericRenderWindow = runtime.vtkGenericRenderWindow.newInstance({
        background: WHITE_VIEWER_BACKGROUND_RGBA,
      });
      genericRenderWindow.setContainer(container);
      const uninstallViewerInteractions = installVtkViewerInteractionController(
        genericRenderWindow.getInteractor(),
        container,
      );
      genericRenderWindow.resize();

      const mapper = runtime.vtkMapper.newInstance();
      const actor = runtime.vtkActor.newInstance();
      const groundPlaneSource = createInitialGroundPlaneSource(runtime);
      mapper.setInputConnection(groundPlaneSource.getOutputPort());
      mapper.setScalarVisibility(false);
      actor.setMapper(mapper);
      applyInitialGroundPlaneStyle(actor);

      const renderer = genericRenderWindow.getRenderer();
      renderer.addActor(actor);
      orientCameraToViewPlane(genericRenderWindow, viewPlane);
      genericRenderWindow.getRenderWindow().render();

      const resizeObserver = typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            genericRenderWindow.resize();
            orientCameraToViewPlane(genericRenderWindow, viewPlane);
            genericRenderWindow.getRenderWindow().render();
          })
        : null;
      resizeObserver?.observe(container);

      cleanupScene = () => {
        resizeObserver?.disconnect();
        renderer.removeActor(actor);
        uninstallViewerInteractions();
        groundPlaneSource.delete?.();
        actor.delete?.();
        mapper.delete?.();
        genericRenderWindow.delete?.();
      };
    }).catch(() => {
      // The full result viewer reports renderer failures once a result exists.
      // This pre-result surface remains an inert empty canvas on load failure.
    });

    return () => {
      cancelled = true;
      cleanupScene?.();
    };
  }, [grid, gridKey]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      data-vtk-field-state="ground-plane"
      data-vtk-grid-dimensions={grid.dimensions.join('x')}
      data-vtk-grid-view-plane="xz"
      className={cn('h-full min-h-[320px] w-full overflow-hidden bg-white', className)}
    />
  );
}

export function VtkResultViewer({
  resultId,
  jobStatus,
  fieldName,
  initialGrid = null,
  initialTimestep = null,
  fieldsAvailable,
  externalLoadingLabel = null,
  onFieldChange,
  onFirstTimestepLoaded,
  onCurrentTimestepChange,
  onCurrentTimestepRendered,
  onExternalLoadingError,
  preferExternalTools = false,
  toolsPortalElement = null,
  timestepControlsPortalElement = null,
  statusPortalElement = null,
  viewerChromePortalElement,
  showViewerChrome = true,
  fillContainer = false,
}: VtkResultViewerProps) {
  const { t } = useOptionalLanguage();
  const formControlIdPrefix = useId();
  const scalarBarDescriptionId = `${formControlIdPrefix}-scalar-bar-description`;
  const scalarBarInteractionDescriptionId = `${formControlIdPrefix}-scalar-bar-interaction-description`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<VtkScene | null>(null);
  const activePolyDataRef = useRef<VtkPolyDataInstance | null>(null);
  const activeInitialGroundPlaneSourceRef = useRef<VtkPlaneSourceInstance | null>(null);
  const activeProfileLinePolyDataRef = useRef<VtkPolyDataInstance | null>(null);
  const activeLookupTableRef = useRef<VtkColorTransferFunctionInstance | null>(null);
  const hasFittedCurrentResultCameraRef = useRef(false);
  const renderedResultIdsRef = useRef<Set<string>>(new Set());
  const resultIdRef = useRef(resultId);
  const initialGridRef = useRef(initialGrid);
  const viewPlaneRef = useRef<VtkGridViewPlane>(
    initialGrid ? resolveVtkGridViewPlane(initialGrid) : 'xz',
  );
  const hasNotifiedFirstTimestepLoadedRef = useRef(false);
  const onCurrentTimestepChangeRef = useRef(onCurrentTimestepChange);
  const onCurrentTimestepRenderedRef = useRef(onCurrentTimestepRendered);
  const onExternalLoadingErrorRef = useRef(onExternalLoadingError);
  // window.setTimeout 으로 등록하고 window.clearTimeout 으로 해제하므로 브라우저 타이머 id (number).
  const timestepCommitDebounceRef = useRef<number | null>(null);
  const viewerBackgroundColorRef = useRef(DEFAULT_VIEWER_BACKGROUND_COLOR);
  const selectedRenderModeRef = useRef<VtkRenderMode>(DEFAULT_VTK_RENDER_MODE);
  const cameraAxisFrameRef = useRef<number | null>(null);
  const scalarBarLayoutRef = useRef(DEFAULT_VTK_COLOR_LEGEND_LAYOUT);
  const [draftTimestep, setDraftTimestep] = useState<number | null>(null);
  const [timestepInputDraft, setTimestepInputDraft] = useState('');
  const [timestepInputError, setTimestepInputError] = useState<string | null>(null);
  const [timestepJumpSizeDraft, setTimestepJumpSizeDraft] = useState(String(DEFAULT_VTK_TIMESTEP_JUMP_SIZE));
  const [timestepJumpSize, setTimestepJumpSize] = useState(DEFAULT_VTK_TIMESTEP_JUMP_SIZE);
  const [timestepJumpSizeError, setTimestepJumpSizeError] = useState<string | null>(null);
  const [cameraAxes, setCameraAxes] = useState<VtkCameraAxisOverlayVector[]>([]);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderedModel, setRenderedModel] = useState<VtkRectilinearPointCloud | null>(null);
  const [renderedTimestep, setRenderedTimestep] = useState<number | null>(null);
  const [isInitialGridVisible, setIsInitialGridVisible] = useState(() => initialGrid !== null);
  const [sceneReady, setSceneReady] = useState(false);
  const [selectedRenderMode, setSelectedRenderMode] = useState<VtkRenderMode>(DEFAULT_VTK_RENDER_MODE);
  const [viewerBackgroundColor, setViewerBackgroundColor] = useState(DEFAULT_VIEWER_BACKGROUND_COLOR);
  const [activeToolHelp, setActiveToolHelp] = useState<VtkToolHelpId | null>(null);
  const [selectedColorMapId, setSelectedColorMapId] = useState(DEFAULT_VTK_COLOR_MAP_ID);
  const [scalarBarLayout, setScalarBarLayout] = useState(DEFAULT_VTK_COLOR_LEGEND_LAYOUT);
  const [customColorStops, setCustomColorStops] = useState<EditableVtkColorStop[]>(() => (
    createDefaultEditableColorStops()
  ));
  const [scalarRangeMode, setScalarRangeMode] = useState<ScalarRangeMode>('auto-current');
  const [manualRangeDraft, setManualRangeDraft] = useState({ min: '', max: '' });
  const [manualScalarRange, setManualScalarRange] = useState<[number, number] | null>(null);
  const [rangeValidationError, setRangeValidationError] = useState<string | null>(null);
  const [lock2dView, setLock2dView] = useState(true);
  const [selectedPointId, setSelectedPointId] = useState<number | null>(null);
  const [lineProfileMode, setLineProfileMode] = useState(false);
  const [lineStartPointId, setLineStartPointId] = useState<number | null>(null);
  const [lineEndPointId, setLineEndPointId] = useState<number | null>(null);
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
  const [analysisSeriesColors, setAnalysisSeriesColors] = useState<Record<string, string>>({});
  const nextCustomStopIdRef = useRef(DEFAULT_CUSTOM_COLOR_STOPS.length);
  const selectedColorMapIdRef = useRef(DEFAULT_VTK_COLOR_MAP_ID);
  const previousColorMapFieldRef = useRef<string | null>(null);
  const colorMapBeforeElectricPotentialRef = useRef(DEFAULT_VTK_COLOR_MAP_ID);
  const { toast } = useToast();
  initialGridRef.current = initialGrid;
  resultIdRef.current = resultId;
  if (initialGrid) viewPlaneRef.current = resolveVtkGridViewPlane(initialGrid);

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
    onCurrentTimestepRenderedRef.current = onCurrentTimestepRendered;
  }, [onCurrentTimestepRendered]);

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
    initialTimestep,
    metadataFieldName: electricPotentialMetadataField,
    enabled: cacheFieldName !== null && electricPotentialMetadataField !== null,
    currentOnly: isElectricPotentialField(cacheFieldName),
    metadataStreamingEnabled: isActiveJobStatus(jobStatus),
  });
  const { prefetchBufferedTimesteps, setCurrentTimestep, timesteps } = cache;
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

  const buildViewerModel = useCallback((
    data: Parameters<typeof buildRectilinearPointCloud>[0],
    timestep: number | null,
  ) => {
    const baseModel = buildRectilinearPointCloud(data);
    if (!customFieldSpec) return baseModel;

    const supplementalModels = supplementalFieldNames.map(field => {
      const supplementalContent = getSupplementalFieldContent(field, timestep);
      if (!supplementalContent) {
        throw new Error(t('simulation2.vtk.customFieldLoading').replace('{field}', field));
      }
      return buildRectilinearPointCloud(supplementalContent);
    });

    return buildCustomFieldPointCloud(baseModel, supplementalModels, customFieldSpec);
  }, [customFieldSpec, getSupplementalFieldContent, supplementalFieldNames, t]);

  const cachedAnalysisModels = useMemo<CachedVtkModel[]>(() => (
    cache.cachedContents
      .map(entry => {
        try {
          return {
            timestep: entry.timestep,
            model: buildViewerModel(entry.data, entry.timestep),
          };
        } catch {
          return null;
        }
      })
      .filter((entry): entry is CachedVtkModel => entry !== null)
  ), [buildViewerModel, cache.cachedContents]);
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
  const currentSliderPosition = getTimestepSliderPosition(
    cache.timesteps,
    currentSliderTimestep,
  );
  const timestepSliderMax = Math.max(1, cache.timesteps.length - 1);
  const hasTimesteps = cache.timesteps.length > 0;
  const canNavigateTimeline = cache.timesteps.length > 1;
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
  const timestepJumpSizeMessages = useMemo(() => ({
    invalid: t('simulation2.vtk.timestepJumpSizeInvalid'),
    required: t('simulation2.vtk.timestepJumpSizeRequired'),
  }), [t]);
  const sortedCustomColorStops = useMemo(
    () => sortEditableColorStops(customColorStops),
    [customColorStops],
  );
  const customColorMapResult = useMemo(
    () => buildCustomColorMap(customColorStops),
    [customColorStops],
  );
  const activeColorMap = useMemo(() => {
    if (selectedColorMapId !== CUSTOM_VTK_COLOR_MAP_ID) {
      return getColorMapTemplate(selectedColorMapId);
    }

    return customColorMapResult.colorMap ?? getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID);
  }, [customColorMapResult.colorMap, selectedColorMapId]);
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
  const timestepLoadingLabel = t('simulation2.vtk.loadingTimestep')
    .replace('{timestep}', String(cache.currentTimestep ?? ''));
  useEffect(() => {
    if (!externalLoadingLabel || !hasViewerDataError) return;
    onExternalLoadingErrorRef.current?.();
  }, [externalLoadingLabel, hasViewerDataError]);
  const customAnalysisSeries = useMemo(() => {
    if (!customFieldSpec || customFieldSpec.referencedFields.length < 2) return [];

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
  const cachedGlobalScalarRange = useMemo(
    () => mergeScalarRanges(cachedAnalysisModels, activeScalarName),
    [activeScalarName, cachedAnalysisModels],
  );
  const appliedScalarRange = useMemo<[number, number] | null>(() => {
    if (scalarRangeMode === 'manual') {
      return manualScalarRange ?? activeScalarArray?.range ?? null;
    }
    if (scalarRangeMode === 'cached-global') {
      return cachedGlobalScalarRange ?? activeScalarArray?.range ?? null;
    }
    return activeScalarArray?.range ?? null;
  }, [activeScalarArray?.range, cachedGlobalScalarRange, manualScalarRange, scalarRangeMode]);
  const scalarBarTicks = useMemo(
    () => getColorLegendTicks(createRenderableScalarRange(appliedScalarRange)),
    [appliedScalarRange],
  );
  const scalarBarDescription = scalarBarTicks.length > 0
    ? `${t('simulation2.vtk.colorMap')}: ${activeColorMap.name}. ${activeScalarName}. ${scalarBarTicks
      .map(tick => `${Math.round(tick.position * 100)}% ${tick.valueLabel}`)
      .join(', ')}`
    : `${t('simulation2.vtk.colorMap')}: ${activeColorMap.name}. ${t('simulation2.vtk.scalarRangePending')}`;
  const histogramBinCount = parsePositiveInteger(histogramBinCountDraft, 32, 1, 128);
  const histogram = useMemo(
    () => computeHistogram(renderedModel, activeScalarName, appliedScalarRange, histogramBinCount),
    [activeScalarName, appliedScalarRange, histogramBinCount, renderedModel],
  );
  const histogramSeries = useMemo<AnalysisSeriesValueTableSeries[]>(() => (
    customAnalysisSeries.map(series => {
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
  ), [customAnalysisSeries, histogramBinCount, renderedModel]);
  const gridIndexBounds = useMemo(
    () => getGridIndexBounds(renderedModel),
    [renderedModel],
  );
  const roiRange = useMemo(
    () => parseRoiRange(roiDraft),
    [roiDraft],
  );
  const roiStatistics = useMemo(
    () => computeRoiStatistics(renderedModel, activeScalarName, roiRange),
    [activeScalarName, renderedModel, roiRange],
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
    () => computePhaseFractions(cachedAnalysisModels, activeScalarName),
    [activeScalarName, cachedAnalysisModels],
  );
  const phaseFractionSeries = useMemo<AnalysisSeriesValueTableSeries[]>(() => (
    customAnalysisSeries.map(series => {
      const result = computePhaseFractions(cachedAnalysisModels, series.scalarName);
      const rows = result.rows.map(row => ({
        id: `${series.id}-${row.timestep}`,
        x: formatAnalysisNumber(row.timestep),
        y: formatAnalysisNumber(row.fraction),
        xValue: row.timestep,
        yValue: row.fraction,
      }));

      return { ...series, rows };
    })
  ), [cachedAnalysisModels, customAnalysisSeries]);
  const massThreshold = Math.max(0, parseFiniteNumber(massThresholdDraft) ?? 1);
  const massCheck = useMemo(
    () => computeMassCheck(
      cachedAnalysisModels,
      activeScalarName,
      cache.currentTimestep,
      massThreshold,
    ),
    [activeScalarName, cache.currentTimestep, cachedAnalysisModels, massThreshold],
  );
  const massCheckSeries = useMemo<AnalysisSeriesValueTableSeries[]>(() => (
    customAnalysisSeries.map(series => {
      const result = computeMassCheck(
        cachedAnalysisModels,
        series.scalarName,
        cache.currentTimestep,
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
  ), [cache.currentTimestep, cachedAnalysisModels, customAnalysisSeries, massThreshold]);
  const baseExportName = useMemo(() => (
    `pfm_${safeFilenameSegment(customFieldSpec?.scalarName ?? fieldName)}_timestep_${safeFilenameSegment(cache.currentTimestep)}`
  ), [cache.currentTimestep, customFieldSpec?.scalarName, fieldName]);
  const analysisScopeLabel = renderedModel?.sampled
    ? `${t('simulation2.vtk.analysisScopeSamplePrefix')} ${renderedModel.pointCount.toLocaleString()} ${t('simulation2.vtk.analysisScopeSampleSuffix')}`
    : t('simulation2.vtk.analysisScopeLoaded');
  const shouldUseExternalToolLayout = preferExternalTools || !!toolsPortalElement;
  const toolSectionClass = shouldUseExternalToolLayout
    ? 'pfm-vtk-tool-surface space-y-4 text-xs text-[var(--pfm-text,#132238)]'
    : 'pfm-vtk-tool-surface grid gap-4 border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-4 py-4 text-xs text-[var(--pfm-text,#132238)] max-md:px-3 lg:grid-cols-[220px_minmax(0,1fr)]';
  const customColorStopClass = 'space-y-2 rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-2.5';
  const analysisSectionClass = shouldUseExternalToolLayout
    ? 'pfm-vtk-tool-surface space-y-4 text-xs text-[var(--pfm-text,#132238)]'
    : 'pfm-vtk-tool-surface border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-4 py-4 text-xs text-[var(--pfm-text,#132238)] max-md:px-3';
  const analysisTabsListClass = shouldUseExternalToolLayout
    ? 'grid h-auto w-full grid-cols-3'
    : 'grid h-auto w-full grid-cols-3 lg:grid-cols-7';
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
    if (!scene) {
      setCameraAxes([]);
      return;
    }

    const camera = scene.genericRenderWindow.getRenderer().getActiveCamera();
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
    setRenderedModel(null);
    setRenderedTimestep(null);
    setRenderError(null);

    const scene = sceneRef.current;
    scene?.scalarBarActor.setVisibility(false);
    const detachedActors = detachStaleFieldActors(scene);
    if (scene && !detachedActors) {
      scene.genericRenderWindow.getRenderWindow().render();
    }
  }, []);

  const handleViewerFieldChange = useCallback((nextFieldName: string) => {
    if (nextFieldName === fieldName) return;

    markRenderedFieldStale();
    onFieldChange(nextFieldName);
  }, [fieldName, markRenderedFieldStale, onFieldChange]);

  const commitTimestep = useCallback((value: number | null) => {
    if (timestepCommitDebounceRef.current !== null) {
      window.clearTimeout(timestepCommitDebounceRef.current);
      timestepCommitDebounceRef.current = null;
    }

    const timestep = findNearestTimestep(timesteps, value);
    if (timestep === null) return;
    setCurrentTimestep(timestep);
    setDraftTimestep(timestep);
  }, [setCurrentTimestep, timesteps]);

  const commitTimestepDebounced = useCallback((value: number | null) => {
    if (timestepCommitDebounceRef.current !== null) {
      window.clearTimeout(timestepCommitDebounceRef.current);
    }

    timestepCommitDebounceRef.current = window.setTimeout(() => {
      commitTimestep(value);
    }, TIMESTEP_COMMIT_DEBOUNCE_MS);
  }, [commitTimestep]);

  useEffect(() => {
    setDraftTimestep(cache.currentTimestep);
    setTimestepInputDraft(cache.currentTimestep === null ? '' : String(cache.currentTimestep));
    setTimestepInputError(null);
  }, [cache.currentTimestep]);

  useEffect(() => {
    onCurrentTimestepChangeRef.current?.(cache.currentTimestep);
  }, [cache.currentTimestep]);

  useEffect(() => {
    markRenderedFieldStale();
  }, [fieldName, markRenderedFieldStale, resultId]);

  useEffect(() => {
    hasNotifiedFirstTimestepLoadedRef.current = false;
  }, [fieldName, resultId]);

  useEffect(() => {
    hasFittedCurrentResultCameraRef.current = false;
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
    if (draftTimestep === null || draftTimestep === cache.currentTimestep) {
      if (timestepCommitDebounceRef.current !== null) {
        window.clearTimeout(timestepCommitDebounceRef.current);
        timestepCommitDebounceRef.current = null;
      }
      return;
    }
    commitTimestepDebounced(draftTimestep);
  }, [cache.currentTimestep, commitTimestepDebounced, draftTimestep]);

  useEffect(() => () => {
    if (timestepCommitDebounceRef.current !== null) {
      window.clearTimeout(timestepCommitDebounceRef.current);
      timestepCommitDebounceRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let cleanupScene: (() => void) | null = null;

    setSceneReady(false);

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
        });
        genericRenderWindow.setContainer(container);
        const uninstallViewerInteractions = installVtkViewerInteractionController(
          genericRenderWindow.getInteractor(),
          container,
        );
        genericRenderWindow.resize();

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

        const scalarBarActor = runtime.vtkScalarBarActor.newInstance();
        configureScalarBarActor(
          scalarBarActor,
          viewerBackgroundColorRef.current,
          scalarBarLayoutRef.current,
        );

        const renderer = genericRenderWindow.getRenderer();
        renderer.addActor(scalarBarActor);

        sceneRef.current = {
          genericRenderWindow,
          mapper,
          actor,
          initialGridMapper,
          initialGridActor,
          profileLineMapper,
          profileLineActor,
          scalarBarActor,
          runtime,
          actorAdded: false,
          initialGridActorAdded: false,
          profileLineActorAdded: false,
          scalarBarActorAdded: true,
        };

        const resizeObserver = typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              genericRenderWindow.resize();
              if (
                sceneRef.current?.initialGridActorAdded
                && !renderedResultIdsRef.current.has(resultIdRef.current)
              ) {
                orientCameraToViewPlane(genericRenderWindow, viewPlaneRef.current);
                genericRenderWindow.getRenderWindow().render();
                scheduleCameraAxesUpdate();
              }
            })
          : null;
        resizeObserver?.observe(container);

        cleanupScene = () => {
          resizeObserver?.disconnect();
          if (sceneRef.current?.actorAdded) {
            renderer.removeActor(actor);
          }
          if (sceneRef.current?.initialGridActorAdded) {
            renderer.removeActor(initialGridActor);
          }
          if (sceneRef.current?.profileLineActorAdded) {
            renderer.removeActor(profileLineActor);
          }
          if (sceneRef.current?.scalarBarActorAdded) {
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
          scalarBarActor.delete?.();
          activeLookupTableRef.current?.delete?.();
          activeLookupTableRef.current = null;
          uninstallViewerInteractions();
          profileLineActor.delete?.();
          profileLineMapper.delete?.();
          initialGridActor.delete?.();
          initialGridMapper.delete?.();
          actor.delete?.();
          mapper.delete?.();
          genericRenderWindow.delete?.();
          sceneRef.current = null;
          hasFittedCurrentResultCameraRef.current = false;
          setCameraAxes([]);
          setSceneReady(false);
        };

        setSceneReady(true);
        scheduleCameraAxesUpdate();
      })
      .catch(error => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'VTK.js renderer failed to load.';
        setRenderError(message);
        setSceneReady(false);
      });

    return () => {
      cancelled = true;
      cleanupScene?.();
    };
  }, [scheduleCameraAxesUpdate]);

  useEffect(() => {
    viewerBackgroundColorRef.current = viewerBackgroundColor;

    const scene = sceneRef.current;
    if (!sceneReady || !scene) return;

    scene.genericRenderWindow.getRenderer().setBackground(
      ...parseHexColorToNormalizedRgb(viewerBackgroundColor, [1, 1, 1]),
      1,
    );
    applyScalarBarTextStyle(scene.scalarBarActor, viewerBackgroundColor);
    scene.genericRenderWindow.getRenderWindow().render();
  }, [sceneReady, viewerBackgroundColor]);

  useEffect(() => {
    scalarBarLayoutRef.current = scalarBarLayout;

    const scene = sceneRef.current;
    if (!sceneReady || !scene) return;

    applyScalarBarLayout(scene.scalarBarActor, scalarBarLayout);
    scene.genericRenderWindow.getRenderWindow().render();
  }, [scalarBarLayout, sceneReady]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!sceneReady || !scene) return;

    const renderer = scene.genericRenderWindow.getRenderer();
    if (!initialGrid || renderedResultIdsRef.current.has(resultId)) {
      if (scene.initialGridActorAdded) {
        renderer.removeActor(scene.initialGridActor);
        scene.initialGridActorAdded = false;
      }
      activeInitialGroundPlaneSourceRef.current?.delete?.();
      activeInitialGroundPlaneSourceRef.current = null;
      setIsInitialGridVisible(false);
      scene.genericRenderWindow.getRenderWindow().render();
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
    scene.genericRenderWindow.getRenderWindow().render();
    scheduleCameraAxesUpdate();
  }, [initialGrid, resultId, sceneReady, scheduleCameraAxesUpdate]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!sceneReady || !scene || !cache.currentContent) return;
    if (isCustomCurrentContentPending) return;

    try {
      const model = buildViewerModel(cache.currentContent, cache.currentTimestep);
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
        orientCameraToViewPlane(scene.genericRenderWindow, viewPlaneRef.current);
      } else if (lock2dView) {
        constrainCameraToViewPlaneAxis(renderer, viewPlaneRef.current);
      }
      applyRenderModeToActor(scene.actor, selectedRenderModeRef.current, model);
      scene.genericRenderWindow.getRenderWindow().render();
      if (shouldFitCurrentResultCamera) {
        hasFittedCurrentResultCameraRef.current = true;
      }
      renderedResultIdsRef.current.add(resultId);
      setIsInitialGridVisible(false);
      scheduleCameraAxesUpdate();
      setRenderedModel(model);
      setRenderedTimestep(cache.currentTimestep);
      setRenderError(null);
      if (cache.currentTimestep !== null) {
        onCurrentTimestepRenderedRef.current?.(cache.currentTimestep);
      }
      prefetchBufferedTimesteps();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'VTK 데이터를 렌더링하지 못했습니다.';
      setRenderError(message);
    }
  }, [
    buildViewerModel,
    cache.currentContent,
    cache.currentTimestep,
    isCustomCurrentContentPending,
    lock2dView,
    prefetchBufferedTimesteps,
    resultId,
    sceneReady,
    scheduleCameraAxesUpdate,
  ]);

  useEffect(() => {
    selectedRenderModeRef.current = selectedRenderMode;

    const scene = sceneRef.current;
    if (!sceneReady || !scene) return;

    const activePolyData = activePolyDataRef.current;
    if (activePolyData && renderedModel) {
      applyRenderModeToPolyData(activePolyData, selectedRenderMode, renderedModel);
    }
    applyRenderModeToActor(scene.actor, selectedRenderMode, renderedModel);
    scene.genericRenderWindow.getRenderWindow().render();
    scheduleCameraAxesUpdate();
  }, [renderedModel, sceneReady, scheduleCameraAxesUpdate, selectedRenderMode]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!sceneReady || !scene || !renderedModel) return;

    applyColorMapToScene(scene, renderedModel, activeColorMap, activeLookupTableRef, appliedScalarRange);
    scene.genericRenderWindow.getRenderWindow().render();
    scheduleCameraAxesUpdate();
  }, [activeColorMap, appliedScalarRange, renderedModel, sceneReady, scheduleCameraAxesUpdate]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!sceneReady || !scene) return;

    if (!lineProfileMode || !lineStartCoordinate || !lineEndCoordinate) {
      removeProfileLineFromScene(scene);
      activeProfileLinePolyDataRef.current?.delete?.();
      activeProfileLinePolyDataRef.current = null;
      scene.genericRenderWindow.getRenderWindow().render();
      scheduleCameraAxesUpdate();
      return;
    }

    const polyData = createProfileLinePolyData(
      lineStartCoordinate,
      lineEndCoordinate,
      profileLineStyle,
      scene.runtime,
    );
    activeProfileLinePolyDataRef.current?.delete?.();
    activeProfileLinePolyDataRef.current = polyData;

    if (!polyData) {
      removeProfileLineFromScene(scene);
      scene.genericRenderWindow.getRenderWindow().render();
      scheduleCameraAxesUpdate();
      return;
    }

    scene.profileLineMapper.setInputData(polyData);
    scene.profileLineMapper.setScalarVisibility(false);
    applyProfileLineStyleToActor(scene.profileLineActor, profileLineColor);

    if (!scene.profileLineActorAdded) {
      scene.genericRenderWindow.getRenderer().addActor(scene.profileLineActor);
      scene.profileLineActorAdded = true;
    }

    scene.genericRenderWindow.getRenderWindow().render();
    scheduleCameraAxesUpdate();
  }, [
    lineEndCoordinate,
    lineProfileMode,
    lineStartCoordinate,
    profileLineColor,
    profileLineStyle,
    scheduleCameraAxesUpdate,
    sceneReady,
  ]);

  const applyCurrentViewPlane = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    orientCameraToViewPlane(scene.genericRenderWindow, viewPlaneRef.current);
    scene.genericRenderWindow.getRenderWindow().render();
    scheduleCameraAxesUpdate();
  }, [scheduleCameraAxesUpdate]);

  const applyLockedViewPlaneAxis = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    constrainCameraToViewPlaneAxis(
      scene.genericRenderWindow.getRenderer(),
      viewPlaneRef.current,
    );
    scene.genericRenderWindow.getRenderWindow().render();
    scheduleCameraAxesUpdate();
  }, [scheduleCameraAxesUpdate]);

  const requestLockedViewPlane = useCallback(() => {
    window.requestAnimationFrame(() => {
      if (lock2dView) {
        applyLockedViewPlaneAxis();
      } else {
        updateCameraAxes();
      }
    });
  }, [applyLockedViewPlaneAxis, lock2dView, updateCameraAxes]);

  const handleLock2dViewChange = useCallback((checked: boolean) => {
    setLock2dView(checked);
    if (!checked) return;

    window.requestAnimationFrame(applyLockedViewPlaneAxis);
  }, [applyLockedViewPlaneAxis]);

  const handleTimelineMove = useCallback((delta: number) => {
    const timestep = moveTimestepByIndex(cache.timesteps, cache.currentTimestep, delta);
    if (timestep !== null) commitTimestep(timestep);
  }, [
    cache.currentTimestep,
    cache.timesteps,
    commitTimestep,
  ]);

  const handleTimestepJumpSizeCommit = useCallback(() => {
    const result = parseTimestepJumpSizeInput(
      timestepJumpSizeDraft,
      timestepJumpSizeMessages,
    );
    if (result.error || result.step === null) {
      setTimestepJumpSizeError(result.error);
      return null;
    }

    setTimestepJumpSizeError(null);
    setTimestepJumpSizeDraft(String(result.step));
    setTimestepJumpSize(result.step);
    return result.step;
  }, [
    timestepJumpSizeDraft,
    timestepJumpSizeMessages,
  ]);

  const handleTimelineJump = useCallback((direction: -1 | 1) => {
    const step = handleTimestepJumpSizeCommit();
    if (step === null) return;

    const timestep = moveTimestepByIndex(
      cache.timesteps,
      cache.currentTimestep,
      direction * step,
    );
    if (timestep !== null) commitTimestep(timestep);
  }, [cache.currentTimestep, cache.timesteps, commitTimestep, handleTimestepJumpSizeCommit]);

  const timestepSkipControlsNode = (
    <div className={cn(
      'flex min-w-0 items-center gap-2',
      !timestepControlsPortalElement
        && 'rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-2',
    )}>
        <span className="min-w-0 truncate text-xs font-medium text-[var(--pfm-text-muted,#5d6b7c)]">
          {t('simulation2.vtk.timestepJumpSize')}
        </span>
        <Input
          id={`${formControlIdPrefix}-timestep-jump-size-sidebar`}
          name="timestepJumpSizeSidebar"
          type="number"
          min={1}
          step={1}
          value={timestepJumpSizeDraft}
          aria-label={t('simulation2.vtk.timestepJumpSize')}
          aria-invalid={timestepJumpSizeError ? true : undefined}
          aria-describedby={timestepJumpSizeError ? `${formControlIdPrefix}-timestep-jump-size-error-sidebar` : undefined}
          title={timestepJumpSizeError ?? t('simulation2.vtk.timestepJumpSize')}
          inputMode="numeric"
          className="h-9 w-16 shrink-0 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs font-mono [@media(pointer:coarse)]:h-11"
          disabled={!hasTimesteps}
          onChange={event => {
            setTimestepJumpSizeDraft(event.target.value);
            if (timestepJumpSizeError) setTimestepJumpSizeError(null);
          }}
          onBlur={() => {
            handleTimestepJumpSizeCommit();
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleTimestepJumpSizeCommit();
            }
          }}
        />
        <LabeledToolbarButton
          id={`${formControlIdPrefix}-jump-backward-sidebar`}
          icon={<ChevronFirst className="h-4 w-4" />}
          label={t('simulation2.vtk.previous')}
          iconOnly
          title={t('simulation2.vtk.jumpBackward').replace('{step}', String(timestepJumpSize))}
          disabled={!canMoveToPreviousTimestep}
          onClick={() => handleTimelineJump(-1)}
        />
        <LabeledToolbarButton
          id={`${formControlIdPrefix}-jump-forward-sidebar`}
          icon={<ChevronLast className="h-4 w-4" />}
          label={t('simulation2.vtk.next')}
          iconOnly
          title={t('simulation2.vtk.jumpForward').replace('{step}', String(timestepJumpSize))}
          disabled={!canMoveToNextTimestep}
          onClick={() => handleTimelineJump(1)}
        />
        {timestepJumpSizeError && (
          <span
            id={`${formControlIdPrefix}-timestep-jump-size-error-sidebar`}
            role="alert"
            className="min-w-0 truncate text-xs font-medium text-destructive"
          >
            {timestepJumpSizeError}
          </span>
        )}
    </div>
  );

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
    viewPlaneRef.current = initialGridRef.current
      ? resolveVtkGridViewPlane(initialGridRef.current)
      : 'xz';
    applyCurrentViewPlane();
  }, [applyCurrentViewPlane]);

  const handleFitCamera = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    // Fit preserves the current view direction. Reset is the separate action
    // that restores the configured default plane and camera orientation.
    fitCameraToScreen(scene.genericRenderWindow.getRenderer());
    scene.genericRenderWindow.getRenderWindow().render();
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

  const handleViewerClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (event.shiftKey) return;

    const container = containerRef.current;
    const scene = sceneRef.current;
    if (!container || !renderedModel) return;
    const world = scene
      ? projectPointerToCurrentViewPlane(
        event,
        scene,
        renderedModel,
        container,
        viewPlaneRef.current,
      )
      : projectPointerToViewPlaneBounds(
        event,
        renderedModel.bounds,
        container,
        viewPlaneRef.current,
      );
    if (!world) return;
    const nearest = findNearestPointId(renderedModel, world);
    if (!nearest) return;

    setSelectedPointId(nearest.pointId);
    if (!lineProfileMode) return;

    setLineStartPointId(currentStart => {
      if (currentStart === null || lineEndPointId !== null) {
        setLineEndPointId(null);
        return nearest.pointId;
      }
      setLineEndPointId(nearest.pointId);
      return currentStart;
    });
  }, [lineEndPointId, lineProfileMode, renderedModel]);

  const handleDownloadPng = useCallback(async () => {
    const scene = sceneRef.current;
    if (scene) {
      try {
        const capturedImages = scene.genericRenderWindow
          .getRenderWindow()
          .captureImages?.('image/png', { resetCamera: false }) ?? [];
        const firstCapture = capturedImages[0];
        if (firstCapture) {
          const imageUrl = await firstCapture;
          const link = document.createElement('a');
          link.href = imageUrl;
          link.download = `${baseExportName}.png`;
          link.click();
          return;
        }
      } catch {
        // Fall back to the browser canvas below.
      }
      scene.genericRenderWindow.getRenderWindow().render();
    }

    const canvas = containerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${baseExportName}.png`;
    link.click();
  }, [baseExportName]);

  const handleExportScalarCsv = useCallback(() => {
    if (!renderedModel) return;
    downloadTextFile(`${baseExportName}_points.csv`, buildScalarPointCsv(renderedModel, activeScalarName));
  }, [activeScalarName, baseExportName, renderedModel]);

  const handleExportProbeCsv = useCallback(() => {
    if (!pointProbe) return;
    downloadTextFile(`${baseExportName}_point_probe.csv`, buildProbeCsv(pointProbe));
  }, [baseExportName, pointProbe]);

  const handleExportLineProfileCsv = useCallback(() => {
    if (lineProfileSamples.length === 0) return;
    downloadTextFile(`${baseExportName}_line_profile.csv`, buildLineProfileCsv(lineProfileSamples));
  }, [baseExportName, lineProfileSamples]);

  const handleExportRoiStatsCsv = useCallback(() => {
    downloadTextFile(
      `${baseExportName}_roi_statistics.csv`,
      buildStatsCsv(`${activeScalarName ?? 'scalar'} ROI`, roiStatistics),
    );
  }, [activeScalarName, baseExportName, roiStatistics]);

  const handleExportHistogramCsv = useCallback(() => {
    if (!histogram) return;
    downloadTextFile(`${baseExportName}_histogram.csv`, buildHistogramCsv(histogram));
  }, [baseExportName, histogram]);

  const handleExportPhaseFractionCsv = useCallback(() => {
    if (phaseFraction.rows.length === 0) return;
    downloadTextFile('pfm_phase_fraction_cached.csv', buildPhaseFractionCsv(phaseFraction.rows));
  }, [phaseFraction.rows]);

  const handleExportMassCheckCsv = useCallback(() => {
    if (!massCheck) return;
    downloadTextFile('pfm_mass_check_cached.csv', buildMassCheckCsv(massCheck));
  }, [massCheck]);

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

  const viewerStatusNode = (
    <div
      className={cn(
        'text-xs text-[var(--pfm-text-muted,#5d6b7c)]',
        statusPortalElement
          ? 'grid gap-1.5 break-words leading-5'
          : 'flex min-h-8 flex-nowrap items-center gap-4 overflow-x-auto overscroll-x-contain border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-3 py-1.5 [scrollbar-width:thin] max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-1 max-sm:overflow-x-hidden [@media(max-height:536px)]:hidden',
      )}
      data-testid="vtk-viewer-status"
    >
      <span>
        {t('simulation2.vtk.statusTimestep')} {cache.currentTimestep ?? '-'}
        {' · '}
        {cache.totalTimesteps || 0} {t('simulation2.vtk.statusTimestepCount')}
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
        <span title={formatPhysicalTimeTitle(renderedModel.physicalTime)}>
          {t('simulation2.vtk.statusPhysicalTime')} {formatPhysicalTimeLabel(renderedModel.physicalTime)}
        </span>
      )}
      <span>
        {t('simulation2.vtk.statusCache')} {formatTimestepWindow(cache.cacheWindow)}
        {' · '}
        {t('simulation2.vtk.statusLoaded')} {cache.cachedTimesteps.length}/{cache.cacheWindow.length}
      </span>
      <span
        data-testid="vtk-cache-metrics"
        title={[
          `${t('simulation2.vtk.statusCacheEntries')} ${cache.requestCacheStats.persistentEntryCount}`,
          `${t('simulation2.vtk.statusCacheCleanupTarget')} ${formatCacheByteSize(cache.requestCacheStats.cleanupTargetByteSize)}`,
          `${t('simulation2.vtk.statusCachePrefetchHits')} ${cache.requestCacheStats.prefetchHits}`,
          `${t('simulation2.vtk.statusCachePrefetchMisses')} ${cache.requestCacheStats.prefetchMisses}`,
          `${t('simulation2.vtk.statusCacheInFlightHits')} ${cache.requestCacheStats.inFlightHits}`,
          `${t('simulation2.vtk.statusCacheEvictions')} ${cache.requestCacheStats.evictions}`,
        ].join(' · ')}
      >
        {t('simulation2.vtk.statusCacheMemory')}{' '}
        {cache.requestCacheStats.persistentAvailable
          ? `${formatCacheByteSize(cache.requestCacheStats.persistentByteSize)}/${formatCacheByteSize(cache.requestCacheStats.persistentMaxByteSize)}`
          : t('simulation2.vtk.statusCacheUnavailable')}
        {' · '}
        {t('simulation2.vtk.statusCacheHits')} {cache.requestCacheStats.hits}
        {' / '}
        {t('simulation2.vtk.statusCacheMisses')} {cache.requestCacheStats.misses}
        {' '}
        ({formatCacheHitRate(cache.requestCacheStats.hits, cache.requestCacheStats.misses)})
      </span>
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

  const viewerChromeNode = showViewerChrome ? (
    <>
      <VtkViewerToolbar
        ariaLabel={t('simulation2.vtk.viewerControls')}
        showAdvancedLabel={t('simulation2.vtk.showAdvancedControls')}
        hideAdvancedLabel={t('simulation2.vtk.hideAdvancedControls')}
      >
        {({ advancedControlClassName, controlIds, mobileAdvancedExpanded, mobileDisclosure }) => (
          <>
            {!shouldUseExternalToolLayout && (
              <CustomFieldSelector
                selectedField={fieldName}
                fieldsAvailable={fieldsAvailable}
                className="max-xl:shrink-0"
                triggerClassName="h-9 w-[168px] shrink-0 rounded-[var(--pfm-radius-control,8px)] text-xs max-sm:h-11 [@media(pointer:coarse)]:h-11"
                inputClassName="h-9 max-sm:h-11 [@media(pointer:coarse)]:h-11"
                compact
                onFieldChange={handleViewerFieldChange}
              />
            )}

            {mobileDisclosure}

            <div
              id={controlIds.settings}
              className={cn(
                'max-sm:flex max-sm:w-full max-sm:flex-wrap max-sm:items-center max-sm:gap-2 sm:contents',
                advancedControlClassName,
              )}
            >
              <Select
                name="renderMode"
                value={selectedRenderMode}
                onValueChange={value => setSelectedRenderMode(value as VtkRenderMode)}
              >
                <SelectTrigger
                  id={`${formControlIdPrefix}-render-mode`}
                  className="h-9 w-[104px] shrink-0 rounded-[var(--pfm-radius-control,8px)] text-xs max-sm:h-11 [@media(pointer:coarse)]:h-11"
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

              <label
                htmlFor={`${formControlIdPrefix}-background-color`}
                className="flex h-9 shrink-0 items-center gap-1 rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-1 text-xs max-sm:h-11 [@media(pointer:coarse)]:h-11"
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
              className={cn(
                'flex min-w-[360px] flex-1 flex-nowrap items-center gap-1.5 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-1',
                mobileAdvancedExpanded
                  ? 'max-sm:w-full max-sm:basis-full max-sm:min-w-0 max-sm:flex-wrap [@media(max-height:600px)_and_(orientation:landscape)]:w-full [@media(max-height:600px)_and_(orientation:landscape)]:basis-full [@media(max-height:600px)_and_(orientation:landscape)]:!min-w-0 [@media(max-height:600px)_and_(orientation:landscape)]:flex-wrap'
                : 'max-sm:min-w-0 max-sm:flex-1 max-sm:flex-nowrap [@media(max-height:600px)_and_(orientation:landscape)]:!min-w-0 [@media(max-height:600px)_and_(orientation:landscape)]:flex-1 [@media(max-height:600px)_and_(orientation:landscape)]:flex-nowrap',
              )}
            >
              {!timestepControlsPortalElement && timestepSkipControlsNode}
              <Slider
                id={`${formControlIdPrefix}-timestep`}
                name="timestep"
                aria-label={t('simulation2.viewerControl.timestep')}
                className="pfm-vtk-timestep-slider min-w-[96px] flex-1 basis-[140px] max-sm:h-11 max-sm:min-w-0 max-sm:basis-0 [@media(pointer:coarse)]:h-11 [@media(max-height:600px)_and_(orientation:landscape)]:h-11 [@media(max-height:600px)_and_(orientation:landscape)]:!min-w-0 [@media(max-height:600px)_and_(orientation:landscape)]:basis-0"
                min={0}
                max={timestepSliderMax}
                step={1}
                value={[currentSliderPosition]}
                valueText={String(currentSliderTimestep ?? 0)}
                disabled={!canNavigateTimeline}
                onValueChange={value => setDraftTimestep(
                  getTimestepAtSliderPosition(cache.timesteps, value[0] ?? null),
                )}
                onValueCommit={value => commitTimestepDebounced(
                  getTimestepAtSliderPosition(cache.timesteps, value[0] ?? null),
                )}
              />
              <div
                id={controlIds.directTimestep}
                className={cn('flex items-center gap-1', advancedControlClassName)}
              >
                <Input
                  id={`${formControlIdPrefix}-timestep-input`}
                  name="timestepInput"
                  value={timestepInputDraft}
                  aria-label={t('simulation2.vtk.directTimestepInput')}
                  aria-invalid={timestepInputError ? true : undefined}
                  aria-describedby={timestepInputError ? `${formControlIdPrefix}-timestep-input-error` : undefined}
                  title={directTimestepInputHint}
                  inputMode="numeric"
                  min={0}
                  max={directTimestepMax ?? undefined}
                  placeholder={directTimestepMax === null ? '0' : `0-${directTimestepMax}`}
                  className="h-9 w-20 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs font-mono max-sm:h-11 [@media(pointer:coarse)]:h-11"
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

            <div
              id={controlIds.camera}
              className={cn(
                'flex shrink-0 flex-nowrap items-center gap-1 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-1 max-sm:w-full max-sm:flex-wrap',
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
                title={t('simulation2.vtk.refreshMetadata')}
                onClick={() => {
                  cache.retryCurrentTimestep();
                  supplementalFieldCache.retryCurrentTimestep();
                  void cache.refreshMetadata();
                }}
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
          </>
        )}
      </VtkViewerToolbar>

      {!statusPortalElement && viewerStatusNode}
    </>
  ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)]">
      {viewerChromeNode
        ? viewerChromePortalElement
          ? createPortal(viewerChromeNode, viewerChromePortalElement)
          : viewerChromePortalElement === null
            ? null
            : viewerChromeNode
        : null}

      {showViewerChrome && timestepControlsPortalElement
        ? createPortal(timestepSkipControlsNode, timestepControlsPortalElement)
        : null}

      {showViewerChrome && statusPortalElement
        ? createPortal(viewerStatusNode, statusPortalElement)
        : null}

      {showViewerChrome && (() => {
        const colorMapToolPanel = (
      <div className={toolSectionClass}>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${formControlIdPrefix}-color-map`} className="flex items-center gap-1.5 text-xs">
              <Palette className="h-3.5 w-3.5" />
              {t('simulation2.vtk.colorMap')}
            </Label>
            <ToolHelpButton helpId="colorMap" label={t('simulation2.vtk.colorMap')} onOpen={setActiveToolHelp} />
          </div>
          <Select name="colorMap" value={selectedColorMapId} onValueChange={setSelectedColorMapId}>
            <SelectTrigger id={`${formControlIdPrefix}-color-map`} className="h-8 text-xs">
              <SelectValue placeholder={t('simulation2.vtk.colorMap')} />
            </SelectTrigger>
            <SelectContent>
              {VTK_COLOR_MAP_TEMPLATES.map(colorMap => (
                <SelectItem key={colorMap.id} value={colorMap.id}>
                  {colorMap.name}
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM_VTK_COLOR_MAP_ID}>{t('simulation2.vtk.custom')}</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs leading-4 text-muted-foreground">{activeColorMap.description}</p>
        </div>

        <div className="min-w-0 space-y-1.5">
          {selectedColorMapId === CUSTOM_VTK_COLOR_MAP_ID ? (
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
          ) : (
            <div className="flex h-full min-h-[76px] items-center text-xs leading-4 text-muted-foreground">
              {t('simulation2.vtk.templateMapping')}
            </div>
          )}
        </div>

      </div>
        );

        const toolPanel = (
          <>
      <div className={analysisSectionClass}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium">
            <Sigma className="h-3.5 w-3.5" />
            {t('simulation2.vtk.analysisTools')}
          </div>
          <span className="text-xs text-muted-foreground">{analysisScopeLabel}</span>
        </div>

        {hasCustomMultiSeriesAnalysis ? (
          <div className="mb-3 rounded-md border bg-background/70 p-2">
            <div className="mb-2 text-xs font-medium text-muted-foreground">{t('simulation2.vtk.graphSeriesColors')}</div>
            <div className="grid gap-2">
              {customAnalysisSeries.map(series => (
                <label
                  key={series.id}
                  htmlFor={`${formControlIdPrefix}-analysis-series-${series.id}`}
                  className="grid grid-cols-[32px_minmax(0,1fr)] items-center gap-2 text-xs"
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

        <Tabs defaultValue="colorMap" className="w-full">
          <TabsList className={analysisTabsListClass}>
            <TabsTrigger value="colorMap" className="min-h-9 px-2 py-1.5 text-xs">{t('simulation2.vtk.tabColorMap')}</TabsTrigger>
            <TabsTrigger value="range" className="min-h-9 px-2 py-1.5 text-xs">{t('simulation2.vtk.tabRange')}</TabsTrigger>
            <TabsTrigger value="probe" className="min-h-9 px-2 py-1.5 text-xs">{t('simulation2.vtk.tabProbe')}</TabsTrigger>
            <TabsTrigger value="profile" className="min-h-9 px-2 py-1.5 text-xs">{t('simulation2.vtk.tabProfile')}</TabsTrigger>
            <TabsTrigger value="stats" className="min-h-9 px-2 py-1.5 text-xs">{t('simulation2.vtk.tabStats')}</TabsTrigger>
            <TabsTrigger value="time" className="min-h-9 px-2 py-1.5 text-xs">{t('simulation2.vtk.tabTime')}</TabsTrigger>
            <TabsTrigger value="export" className="min-h-9 px-2 py-1.5 text-xs">{t('simulation2.vtk.tabExport')}</TabsTrigger>
          </TabsList>

          <TabsContent value="colorMap" className="mt-3">
            {colorMapToolPanel}
          </TabsContent>

          <TabsContent value="range" className="mt-3">
            <AnalysisToolHeader helpId="range" label={t('simulation2.vtk.tabRange')} onOpen={setActiveToolHelp} />
            <div className={rangeTabLayoutClass}>
              <div className={rangeInputLayoutClass}>
                <div className="space-y-1">
                  <Label htmlFor={`${formControlIdPrefix}-range-mode`} className="text-xs">
                    {t('simulation2.vtk.rangeMode')}
                  </Label>
                  <Select
                    name="scalarRangeMode"
                    value={scalarRangeMode}
                    onValueChange={value => {
                      setScalarRangeMode(value as ScalarRangeMode);
                      setRangeValidationError(null);
                    }}
                  >
                    <SelectTrigger id={`${formControlIdPrefix}-range-mode`} className="h-8 text-xs">
                      <SelectValue placeholder={t('simulation2.vtk.rangeMode')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto-current">{t('simulation2.vtk.rangeAutoCurrent')}</SelectItem>
                      <SelectItem value="cached-global">{t('simulation2.vtk.rangeCachedGlobal')}</SelectItem>
                      <SelectItem value="manual">{t('simulation2.vtk.rangeManual')}</SelectItem>
                    </SelectContent>
                  </Select>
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
                  <Button type="button" size="sm" className="h-8 text-xs" onClick={handleApplyManualRange}>
                    {t('simulation2.viewerControl.apply')}
                  </Button>
                </div>
                {rangeValidationError ? (
                  <p id={`${formControlIdPrefix}-range-error`} role="alert" className="sm:col-span-3 text-xs text-destructive">{rangeValidationError}</p>
                ) : null}
              </div>

              <div className="grid gap-1 text-xs">
                <div className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                  <span className="text-muted-foreground">{t('simulation2.vtk.rangeCurrent')}</span>
                  <span className="font-mono">
                    {formatAnalysisNumber(activeScalarArray?.range?.[0])}
                    {' - '}
                    {formatAnalysisNumber(activeScalarArray?.range?.[1])}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                  <span className="text-muted-foreground">{t('simulation2.vtk.rangeCachedGlobal')}</span>
                  <span className="font-mono">
                    {formatAnalysisNumber(cachedGlobalScalarRange?.[0])}
                    {' - '}
                    {formatAnalysisNumber(cachedGlobalScalarRange?.[1])}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                  <span className="text-muted-foreground">{t('simulation2.vtk.rangeApplied')}</span>
                  <span className="font-mono">
                    {formatAnalysisNumber(appliedScalarRange?.[0])}
                    {' - '}
                    {formatAnalysisNumber(appliedScalarRange?.[1])}
                  </span>
                </div>
                <label htmlFor={`${formControlIdPrefix}-lock-2d`} className={cn(
                  'flex items-center justify-between gap-3 rounded border px-2 py-1.5 transition-colors motion-reduce:transition-none',
                  lock2dView ? 'border-slate-700 bg-slate-900 text-white' : 'text-muted-foreground',
                )}>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-xs font-medium">{t('simulation2.vtk.lock2d')}</span>
                    <span className={cn(
                      'text-xs',
                      lock2dView ? 'text-slate-200' : 'text-muted-foreground',
                    )}>
                      {lock2dView ? t('simulation2.vtk.lock2dStatusOn') : t('simulation2.vtk.lock2dStatusOff')}
                    </span>
                  </span>
                  <Switch
                    id={`${formControlIdPrefix}-lock-2d`}
                    name="lock2dView"
                    checked={lock2dView}
                    onCheckedChange={handleLock2dViewChange}
                  />
                </label>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="probe" className="mt-3">
            <AnalysisToolHeader helpId="probe" label={t('simulation2.vtk.tabProbe')} onOpen={setActiveToolHelp} />
            <div className={shouldUseExternalToolLayout ? 'space-y-3' : 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]'}>
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Crosshair className="h-3.5 w-3.5" />
                  {t('simulation2.vtk.probeInstruction')}
                </div>
                {pointProbe ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="space-y-1 rounded border p-2">
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">x,y,z</span>
                        <span className="text-right font-mono">{formatCoordinate(pointProbe.coordinate)}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">i,j,k</span>
                        <span className="font-mono">{pointProbe.gridIndex.join(', ')}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">{pointProbe.scalarName ?? 'scalar'}</span>
                        <span className="font-mono">{formatAnalysisNumber(pointProbe.scalarValue)}</span>
                      </div>
                    </div>
                    <div className="max-h-32 overflow-auto rounded border">
                      <table className="w-full text-xs">
                        <tbody>
                          {pointProbe.values.map(value => (
                            <tr key={value.name} className="border-b last:border-0">
                              <td className="px-2 py-1 text-muted-foreground">{value.name}</td>
                              <td className="px-2 py-1 text-right font-mono">{formatAnalysisNumber(value.value)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="rounded border px-3 py-6 text-center text-xs text-muted-foreground">
                    {t('simulation2.vtk.probeEmpty')}
                  </div>
                )}
              </div>
              <div className="flex items-start justify-end">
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
              </div>
            </div>
          </TabsContent>

          <TabsContent value="profile" className="mt-3">
            <AnalysisToolHeader helpId="profile" label={t('simulation2.vtk.tabProfile')} onOpen={setActiveToolHelp} />
            <div className={shouldUseExternalToolLayout ? 'space-y-3' : 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]'}>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={`${formControlIdPrefix}-line-profile-mode`} className="flex items-center gap-2">
                    <Switch
                      id={`${formControlIdPrefix}-line-profile-mode`}
                      name="lineProfileMode"
                      checked={lineProfileMode}
                      onCheckedChange={setLineProfileMode}
                    />
                    <span>{t('simulation2.vtk.profileMode')}</span>
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setLineStartPointId(null);
                      setLineEndPointId(null);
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
                    <span className="block text-right font-mono">{formatCoordinate(lineStartCoordinate)}</span>
                  </div>
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">end x,y,z</span>
                    <span className="block text-right font-mono">{formatCoordinate(lineEndCoordinate)}</span>
                  </div>
                </div>
              </div>
              <div className="space-y-2">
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={lineProfileSamples.length === 0}
                  onClick={handleExportLineProfileCsv}
                >
                  <LineChart className="mr-1 h-3.5 w-3.5" />
                  Profile CSV
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="stats" className="mt-3">
            <AnalysisToolHeader helpId="stats" label={t('simulation2.vtk.tabStats')} onOpen={setActiveToolHelp} />
            <div className={twoColumnAnalysisClass}>
              <div className="space-y-2">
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={!histogram}
                  onClick={handleExportHistogramCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  Histogram CSV
                </Button>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {(['i', 'j', 'k'] as const).map(axis => (
                    <React.Fragment key={axis}>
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
                        className="h-8 px-2 text-xs"
                        disabled={!gridIndexBounds}
                        onClick={() => {
                          if (gridIndexBounds) setRoiDraft(rangeToDraft(gridIndexBounds));
                        }}
                      >
                        {axis.toUpperCase()}
                      </Button>
                    </React.Fragment>
                  ))}
                </div>
                <StatisticsGrid stats={roiStatistics} />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={!roiStatistics}
                  onClick={handleExportRoiStatsCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  ROI CSV
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="time" className="mt-3">
            <AnalysisToolHeader helpId="time" label={t('simulation2.vtk.tabTime')} onOpen={setActiveToolHelp} />
            <div className={twoColumnAnalysisClass}>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Phase fraction</span>
                  <span className="text-xs text-muted-foreground">cached only</span>
                </div>
                {hasCustomMultiSeriesAnalysis ? (
                  <AnalysisMultiSeriesValueTable
                    series={phaseFractionSeries}
                    emptyLabel={t('simulation2.vtk.phaseFractionEmpty')}
                    xAxisLabel="cached timestep"
                    yAxisLabel={t('simulation2.vtk.phaseFractionYAxis')}
                    chartKind="line"
                    maxHeightClassName="max-h-32"
                  />
                ) : (
                  <TimeSeriesValueTable
                    rows={phaseFraction.rows}
                    getValue={row => row.fraction}
                    emptyLabel={phaseFraction.reason ?? t('simulation2.vtk.phaseFractionEmpty')}
                    xAxisLabel="cached timestep"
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={phaseFraction.rows.length === 0}
                  onClick={handleExportPhaseFractionCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  Phase CSV
                </Button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Mass check</span>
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
                </div>
                {hasCustomMultiSeriesAnalysis ? (
                  <AnalysisMultiSeriesValueTable
                    series={massCheckSeries}
                    emptyLabel={t('simulation2.vtk.massCheckEmpty')}
                    xAxisLabel="cached timestep"
                    yAxisLabel={t('simulation2.vtk.massCheckYAxis')}
                    chartKind="line"
                    maxHeightClassName="max-h-32"
                  />
                ) : (
                  <TimeSeriesValueTable
                    rows={massCheck?.rows ?? []}
                    getValue={row => row.mean}
                    emptyLabel={t('simulation2.vtk.massCheckEmpty')}
                    xAxisLabel="cached timestep"
                    yAxisLabel={t('simulation2.vtk.massCheckYAxis')}
                  />
                )}
                <div className="grid grid-cols-2 gap-1 text-xs">
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">status</span>
                    <span className="float-right font-medium">{massCheck?.status ?? 'unavailable'}</span>
                  </div>
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">error</span>
                    <span className="float-right font-mono">
                      {formatAnalysisNumber(massCheck?.relativeErrorPercent)}%
                    </span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{t('simulation2.vtk.massCheckDescription')}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={!massCheck}
                  onClick={handleExportMassCheckCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  Mass CSV
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="export" className="mt-3">
            <AnalysisToolHeader helpId="export" label={t('simulation2.vtk.tabExport')} onOpen={setActiveToolHelp} />
            <div className={exportButtonGridClass}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={!renderedModel}
                onClick={handleDownloadPng}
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
            </div>
          </TabsContent>
        </Tabs>
      </div>
          </>
        );

        if (toolsPortalElement) {
          return createPortal(toolPanel, toolsPortalElement);
        }

        return preferExternalTools ? null : toolPanel;
      })()}

      <VtkToolHelpDialog
        helpId={activeToolHelp}
        onOpenChange={open => {
          if (!open) setActiveToolHelp(null);
        }}
      />

      {(customFieldError || cache.metadataError || cache.currentEntry?.status === 'error' || cache.pieceResponseError || supplementalFieldContentError || renderError) && (
        <div className="border-b p-3">
          {customFieldError ? (
            <p role="alert" className="text-xs text-destructive">{customFieldError}</p>
          ) : cache.metadataError ? (
            <ApiErrorNotice error={cache.metadataError} showDetails compact />
          ) : cache.pieceResponseError ? (
            <p role="alert" className="text-xs text-destructive">
              {cache.pieceResponseError.message}
            </p>
          ) : cache.currentEntry?.status === 'error' ? (
            <ApiErrorNotice error={cache.currentEntry.error} showDetails compact />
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
            aria-label={`${t('simulation2.vtk.viewerLabel')}: ${fieldName}`}
            aria-describedby={scalarBarDescriptionId}
            aria-busy={isViewerDataPending}
            data-vtk-field-state={isInitialGridVisible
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
            className={cn(
              'relative z-0 h-full w-full overflow-hidden',
              fillContainer ? 'min-h-0' : 'min-h-[420px]',
              lineProfileMode ? 'cursor-crosshair' : 'cursor-default',
            )}
            style={{ backgroundColor: viewerBackgroundColor }}
            onClick={handleViewerClick}
            onDoubleClickCapture={requestLockedViewPlane}
            onPointerCancelCapture={requestLockedViewPlane}
            onPointerMoveCapture={requestLockedViewPlane}
            onPointerUpCapture={requestLockedViewPlane}
            onWheelCapture={requestLockedViewPlane}
          />
          <span id={scalarBarDescriptionId} className="sr-only">
            {scalarBarDescription}
          </span>
          {scalarBarTicks.length > 0 && (
            <VtkScalarBarInteractionOverlay
              descriptionId={scalarBarInteractionDescriptionId}
              fieldName={activeScalarName}
              layout={scalarBarLayout}
              moveLabel={t('simulation2.vtk.scalarBarMove')}
              resizeLabels={{
                left: t('simulation2.vtk.scalarBarResizeLeft'),
                right: t('simulation2.vtk.scalarBarResizeRight'),
                top: t('simulation2.vtk.scalarBarResizeTop'),
                bottom: t('simulation2.vtk.scalarBarResizeBottom'),
              }}
              instructions={t('simulation2.vtk.scalarBarInteractionInstructions')}
              onLayoutChange={setScalarBarLayout}
            />
          )}
          {cameraAxes.length > 0 && (
            <CameraAxisOverlay axes={cameraAxes} />
          )}
          <VtkTimestepLoadingOverlay
            visible={isViewerDataPending && !isInitialGridVisible}
            label={externalLoadingLabel ?? timestepLoadingLabel}
          />
        </div>
      </div>
    </div>
  );
}
