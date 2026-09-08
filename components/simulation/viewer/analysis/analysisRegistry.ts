import { Palette, SlidersHorizontal, Crosshair, Slice, Filter, Mountain, ChartColumn, Sigma, Calculator, FunctionSquare, MoveUpRight, Network, ChartLine, Download, ScanLine, Clock3 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { AnalysisCategory, AnalysisConfig, AnalysisType, LegacyAnalysisType } from './analysisTypes';

export interface AnalysisToolDefinition {
  type: AnalysisType;
  category: AnalysisCategory;
  name: string;
  description: string;
  icon: LucideIcon;
  shortcut?: boolean;
  legacy?: LegacyAnalysisType;
  singleton?: boolean;
  createDefaultConfig: (model: VtkRectilinearPointCloud | null, field: string) => AnalysisConfig;
}
export const ANALYSIS_CATEGORIES: Record<AnalysisCategory, string> = {
  display: '표현 / 표시', spatial: '공간 분석', quantitative: '정량 분석', field: '필드 연산', structure: '구조 분석', temporal: '시간 분석', output: '출력',
};

/** Defaults refer to loaded arrays only; adding a tool never requests another field from the API. */
export function createDefaultAnalysisConfig(model: VtkRectilinearPointCloud | null, field: string): AnalysisConfig {
  const range = model?.scalarArrays.find(array => array.name === field)?.range ?? [0, 1];
  const axis = (model?.coordinateAxes.findIndex(values => values.length > (model.dataMode === 'cell' ? 2 : 1)) ?? 0) as 0 | 1 | 2;
  const resolvedAxis = axis < 0 ? 0 : axis;
  return { min: range[0], max: range[1], bins: 32, axis: resolvedAxis, position: model ? (model.bounds[resolvedAxis * 2] + model.bounds[resolvedAxis * 2 + 1]) / 2 : 0,
    isoValues: String((range[0] + range[1]) / 2), expression: '', outputName: 'derived', coordinate: null, component: 'magnitude', metric: 'mean', regionId: 0 };
}
type Entry = Omit<AnalysisToolDefinition, 'createDefaultConfig'>;
const entries: Entry[] = [
  { type: 'colorMap', category: 'display', name: '컬러맵', description: '현재 화면 field의 색상 매핑을 조절합니다. 기본 화면의 공용 설정입니다.', icon: Palette, legacy: 'colorMap', singleton: true },
  { type: 'range', category: 'display', name: '범위', description: '데이터를 제거하지 않고 기본 화면의 색상 범위만 조절합니다.', icon: SlidersHorizontal, legacy: 'range', singleton: true },
  { type: 'probe', category: 'display', name: '프로브', description: '카드를 선택하고 캔버스를 클릭하면 가장 가까운 데이터 위치의 좌표와 값을 읽습니다.', icon: Crosshair, shortcut: true },
  { type: 'slice', category: 'spatial', name: 'Slice', description: '지정 좌표에 가장 가까운 격자 평면의 단면을 추출합니다.', icon: Slice, shortcut: true },
  { type: 'threshold', category: 'spatial', name: 'Threshold', description: '지정한 field 값 범위에 해당하는 포인트/셀 중심만 추출합니다.', icon: Filter, shortcut: true },
  { type: 'contour', category: 'spatial', name: 'Contour / Iso-surface', description: '2D 등치선 또는 3D 등치면을 선형 보간해 생성합니다. 셀 데이터는 중심 간 보간입니다.', icon: Mountain, shortcut: true },
  { type: 'profile', category: 'spatial', name: '프로파일', description: '기존 선분 샘플링·해상도·다중 계열 분석을 사용합니다. 캔버스 입력은 한 프로파일에서 수행합니다.', icon: ScanLine, shortcut: true, legacy: 'profile', singleton: true },
  { type: 'histogram', category: 'quantitative', name: 'Histogram', description: 'field 값을 구간별 빈도로 집계합니다.', icon: ChartColumn },
  { type: 'statistics', category: 'quantitative', name: 'Statistics', description: '최솟값, 최댓값, 평균, 중앙값, 표준편차 및 사분위수를 계산합니다.', icon: Sigma },
  { type: 'integrate', category: 'quantitative', name: 'Integrate', description: '단순 합·평균과 격자 면적/체적 가중 적분을 구분합니다. 샘플링 데이터는 적분하지 않습니다.', icon: FunctionSquare },
  { type: 'stats', category: 'quantitative', name: '기존 ROI / 다중 계열', description: '기존 ROI, 히스토그램 및 다중 계열 분석을 유지합니다.', icon: Sigma, legacy: 'stats', singleton: true },
  { type: 'calculator', category: 'field', name: 'Calculator / Derived Field', description: '로드된 field로 제한된 수학식을 계산합니다. 생성된 field를 다른 분석 카드에서 사용할 수 있습니다.', icon: Calculator },
  { type: 'gradient', category: 'field', name: 'Gradient', description: '격자 좌표 간 유한차분으로 공간 변화량의 크기 또는 성분을 구합니다.', icon: MoveUpRight },
  { type: 'connectivity', category: 'structure', name: 'Connectivity', description: '범위 내 포인트/셀의 면 인접 연결 영역을 구합니다. 대각선은 연결하지 않습니다.', icon: Network },
  { type: 'timePlot', category: 'temporal', name: 'Time Plot', description: '이 카드가 활성인 동안 방문한 timestep의 평균/최소/최댓값을 기록합니다. 추가 I/O 없이 최근 100개 timestep을 유지합니다.', icon: ChartLine },
  { type: 'time', category: 'temporal', name: '기존 시간 / 질량 분석', description: '기존 시간 범위·상분율·질량 검사를 유지합니다. 선택 범위를 불러오는 기존 기능입니다.', icon: Clock3, legacy: 'time', singleton: true },
  { type: 'export', category: 'output', name: 'Export', description: '기존 화면 PNG, scalar·프로브·프로파일 CSV를 저장합니다. 각 새 분석 카드에서도 CSV/JSON을 제공합니다.', icon: Download, legacy: 'export', singleton: true },
];
export const analysisToolRegistry: Record<AnalysisType, AnalysisToolDefinition> = Object.fromEntries(
  entries.map(entry => [entry.type, { ...entry, createDefaultConfig: createDefaultAnalysisConfig }]),
) as Record<AnalysisType, AnalysisToolDefinition>;
export const analysisTools = Object.values(analysisToolRegistry);
