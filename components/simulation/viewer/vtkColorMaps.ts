export const CUSTOM_VTK_COLOR_MAP_ID = 'custom';
export const DEFAULT_VTK_COLOR_MAP_ID = 'fast';
export const ELECTRIC_POTENTIAL_VTK_COLOR_MAP_ID = 'cool-warm';

export interface ElectricPotentialColorMapTransition {
  nextColorMapId: string | null;
  colorMapBeforeElectricPotential: string;
}

export function resolveElectricPotentialColorMapTransition(
  wasElectricPotential: boolean,
  isElectricPotential: boolean,
  selectedColorMapId: string,
  colorMapBeforeElectricPotential: string,
): ElectricPotentialColorMapTransition {
  if (!wasElectricPotential && isElectricPotential) {
    return {
      nextColorMapId: ELECTRIC_POTENTIAL_VTK_COLOR_MAP_ID,
      colorMapBeforeElectricPotential: selectedColorMapId,
    };
  }

  if (wasElectricPotential && !isElectricPotential) {
    return {
      nextColorMapId: colorMapBeforeElectricPotential,
      colorMapBeforeElectricPotential,
    };
  }

  return {
    nextColorMapId: null,
    colorMapBeforeElectricPotential,
  };
}

export interface VtkColorStop {
  position: number;
  color: string;
  rgb: [number, number, number];
  label?: string;
}

export interface VtkColorMapDefinition {
  id: string;
  name: string;
  description: string;
  stops: VtkColorStop[];
  colorSpace?: 'rgb' | 'lab';
}

export interface VtkColorLegendTick {
  position: number;
  value: number;
  valueLabel: string;
}

export interface VtkColorLegendLayout {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface VtkColorLegendResizeEdges {
  left?: boolean;
  right?: boolean;
  top?: boolean;
  bottom?: boolean;
}

export interface VtkScalarBarBox {
  position: [number, number];
  size: [number, number];
}

export interface VtkColorLegendViewport {
  width: number;
  height: number;
  rasterScale: number;
}

export interface VtkScalarBarTextMetrics {
  axisFontSize: number;
  tickFontSize: number;
}

export interface VtkScalarBarTextSettings {
  fieldNameFontColor: string | null;
  fieldNameFontSize: number;
  valueFontColor: string | null;
  valueFontSize: number;
}

export interface VtkColorStopInput {
  position: number;
  color: string;
  label?: string;
}

export interface BuildColorMapResult {
  colorMap: VtkColorMapDefinition | null;
  error: string | null;
}

export const VTK_COLOR_LEGEND_TICK_INTERVAL = 0.1;
export const VTK_PHASE_ID_LEGEND_TICK_INTERVAL = 0.2;

/** Phase/grain identifiers are labels, so their colors cannot follow a frame's scalar minimum. */
export function isVtkPhaseIdField(fieldName: string | null | undefined): boolean {
  return /^(iP1|iPH1)$/i.test(fieldName ?? '');
}

export function getVtkPhaseIdDisplayRange(range: [number, number] | null): [number, number] | null {
  if (!range || !Number.isFinite(range[0]) || !Number.isFinite(range[1])) return null;
  return [Math.min(1, Math.floor(range[0])), Math.max(2, Math.ceil(range[1]))];
}
export const VTK_SCALAR_BAR_FONT_SIZE_MIN = 8;
export const VTK_SCALAR_BAR_FONT_SIZE_MAX = 32;
export const DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS: VtkScalarBarTextSettings = {
  fieldNameFontColor: null,
  fieldNameFontSize: 13,
  valueFontColor: null,
  valueFontSize: 11,
};
const VTK_COLOR_LEGEND_WIDTH_SCALE = 0.66;

export const DEFAULT_VTK_COLOR_LEGEND_LAYOUT: VtkColorLegendLayout = {
  left: 0.86 + 0.1 * (1 - VTK_COLOR_LEGEND_WIDTH_SCALE),
  top: 0.12,
  width: 0.1 * VTK_COLOR_LEGEND_WIDTH_SCALE,
  height: 0.72,
};

const VTK_COLOR_LEGEND_MARGIN = 0.02;
const VTK_COLOR_LEGEND_MIN_WIDTH = 0.02;
const VTK_COLOR_LEGEND_MIN_HEIGHT = 0.36;
const VTK_COLOR_LEGEND_VERTICAL_GAP = 0.01;
const VTK_COLOR_LEGEND_MIN_WIDTH_PX = 72 * VTK_COLOR_LEGEND_WIDTH_SCALE;
const VTK_COLOR_LEGEND_MAX_WIDTH_PX = 112 * VTK_COLOR_LEGEND_WIDTH_SCALE;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function clampColorLegendLayout(
  layout: VtkColorLegendLayout,
): VtkColorLegendLayout {
  const maxWidth = 1 - (VTK_COLOR_LEGEND_MARGIN * 2);
  const maxHeight = 1 - (VTK_COLOR_LEGEND_MARGIN * 2);
  const requestedWidth = clamp(
    Number.isFinite(layout.width) ? layout.width : DEFAULT_VTK_COLOR_LEGEND_LAYOUT.width,
    VTK_COLOR_LEGEND_MIN_WIDTH,
    maxWidth,
  );
  const height = clamp(
    Number.isFinite(layout.height) ? layout.height : DEFAULT_VTK_COLOR_LEGEND_LAYOUT.height,
    VTK_COLOR_LEGEND_MIN_HEIGHT,
    maxHeight,
  );
  const width = Math.min(requestedWidth, height - VTK_COLOR_LEGEND_VERTICAL_GAP);

  return {
    left: clamp(
      Number.isFinite(layout.left) ? layout.left : DEFAULT_VTK_COLOR_LEGEND_LAYOUT.left,
      VTK_COLOR_LEGEND_MARGIN,
      1 - VTK_COLOR_LEGEND_MARGIN - width,
    ),
    top: clamp(
      Number.isFinite(layout.top) ? layout.top : DEFAULT_VTK_COLOR_LEGEND_LAYOUT.top,
      VTK_COLOR_LEGEND_MARGIN,
      1 - VTK_COLOR_LEGEND_MARGIN - height,
    ),
    width,
    height,
  };
}

/** Keeps the legend readable without letting normalized width become oversized on wide canvases. */
export function getResponsiveColorLegendLayout(
  layout: VtkColorLegendLayout,
  viewport: VtkColorLegendViewport | null,
): VtkColorLegendLayout {
  const clampedLayout = clampColorLegendLayout(layout);
  if (!viewport || viewport.width <= 0 || viewport.height <= 0) return clampedLayout;

  // Reserve the right-hand settings hit target inside the canvas, including narrow phones.
  const right = Math.min(clampedLayout.left + clampedLayout.width, 1 - 64 / viewport.width);
  const widthPixels = clamp(
    clampedLayout.width * viewport.width,
    VTK_COLOR_LEGEND_MIN_WIDTH_PX,
    VTK_COLOR_LEGEND_MAX_WIDTH_PX,
  );
  const width = widthPixels / viewport.width;

  return clampColorLegendLayout({
    ...clampedLayout,
    left: right - width,
    width,
  });
}

/** Converts stable CSS-pixel typography into the active VTK raster resolution. */
export function getResponsiveScalarBarTextMetrics(
  viewport: VtkColorLegendViewport | null,
  settings: VtkScalarBarTextSettings = DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS,
): VtkScalarBarTextMetrics {
  const viewportScale = viewport
    ? clamp(Math.min(viewport.width / 960, viewport.height / 640), 0.9, 1.15)
    : 1;
  const rasterScale = viewport ? clamp(viewport.rasterScale, 0.5, 4) : 1;

  return {
    axisFontSize: Math.round(clamp(
      settings.fieldNameFontSize * viewportScale,
      VTK_SCALAR_BAR_FONT_SIZE_MIN,
      VTK_SCALAR_BAR_FONT_SIZE_MAX,
    ) * rasterScale),
    tickFontSize: Math.round(clamp(
      settings.valueFontSize * viewportScale,
      VTK_SCALAR_BAR_FONT_SIZE_MIN,
      VTK_SCALAR_BAR_FONT_SIZE_MAX,
    ) * rasterScale),
  };
}

export function moveColorLegendLayout(
  layout: VtkColorLegendLayout,
  deltaX: number,
  deltaY: number,
): VtkColorLegendLayout {
  return clampColorLegendLayout({
    ...layout,
    left: layout.left + deltaX,
    top: layout.top + deltaY,
  });
}

export function resizeColorLegendLayout(
  layout: VtkColorLegendLayout,
  deltaWidth: number,
  deltaHeight: number,
): VtkColorLegendLayout {
  return resizeColorLegendLayoutFromEdges(
    layout,
    { right: true, bottom: true },
    deltaWidth,
    deltaHeight,
  );
}

export function resizeColorLegendLayoutFromEdges(
  layout: VtkColorLegendLayout,
  edges: VtkColorLegendResizeEdges,
  deltaX: number,
  deltaY: number,
): VtkColorLegendLayout {
  const start = clampColorLegendLayout(layout);
  let left = start.left;
  let right = start.left + start.width;
  let top = start.top;
  let bottom = start.top + start.height;

  if (edges.left && !edges.right) {
    left = clamp(left + deltaX, VTK_COLOR_LEGEND_MARGIN, right - VTK_COLOR_LEGEND_MIN_WIDTH);
  } else if (edges.right && !edges.left) {
    right = clamp(
      right + deltaX,
      left + VTK_COLOR_LEGEND_MIN_WIDTH,
      1 - VTK_COLOR_LEGEND_MARGIN,
    );
  }

  if (edges.top && !edges.bottom) {
    top = clamp(top + deltaY, VTK_COLOR_LEGEND_MARGIN, bottom - VTK_COLOR_LEGEND_MIN_HEIGHT);
  } else if (edges.bottom && !edges.top) {
    bottom = clamp(
      bottom + deltaY,
      top + VTK_COLOR_LEGEND_MIN_HEIGHT,
      1 - VTK_COLOR_LEGEND_MARGIN,
    );
  }

  const hasHorizontalEdge = Boolean(edges.left || edges.right);
  const hasVerticalEdge = Boolean(edges.top || edges.bottom);
  let width = right - left;
  let height = bottom - top;

  if (!hasHorizontalEdge && hasVerticalEdge && width >= height) {
    const requiredHeight = width + VTK_COLOR_LEGEND_VERTICAL_GAP;
    if (edges.top) {
      top = bottom - requiredHeight;
    } else {
      bottom = top + requiredHeight;
    }
    height = requiredHeight;
  } else if (hasHorizontalEdge && width >= height) {
    const allowedWidth = Math.max(
      VTK_COLOR_LEGEND_MIN_WIDTH,
      height - VTK_COLOR_LEGEND_VERTICAL_GAP,
    );
    if (edges.left) {
      left = right - allowedWidth;
    } else {
      right = left + allowedWidth;
    }
    width = allowedWidth;
  }

  return {
    left,
    top,
    width,
    height,
  };
}

export function toVtkScalarBarBox(layout: VtkColorLegendLayout): VtkScalarBarBox {
  const clampedLayout = clampColorLegendLayout(layout);

  return {
    position: [
      (clampedLayout.left * 2) - 1,
      1 - ((clampedLayout.top + clampedLayout.height) * 2),
    ],
    size: [clampedLayout.width * 2, clampedLayout.height * 2],
  };
}

function createStop(
  position: number,
  color: string,
  label?: string,
): VtkColorStop {
  return {
    position,
    color,
    rgb: hexToRgb01(color),
    label,
  };
}

function createRgbStop(position: number, rgb: [number, number, number]): VtkColorStop {
  const color = `#${rgb.map(channel => Math.round(channel * 255).toString(16).padStart(2, '0')).join('')}`;
  return { position, color, rgb };
}

export const VTK_COLOR_MAP_TEMPLATES: VtkColorMapDefinition[] = [
  {
    id: DEFAULT_VTK_COLOR_MAP_ID,
    name: 'Fast (ParaView)',
    description: 'ParaView 6.2 기본 Fast 컬러맵입니다.',
    colorSpace: 'lab',
    // ParaView v6.2.0 Remoting/Views/ColorMaps.json, "Fast" RGBPoints.
    // Keep the original floating-point channels for the VTK transfer function.
    stops: [
      createRgbStop(0, [0.05639999999999999, 0.05639999999999999, 0.47]),
      createRgbStop(0.17159223942480895, [0.24300000000000013, 0.4603500000000004, 0.81]),
      createRgbStop(0.2984914818394138, [0.3568143826543521, 0.7450246485363142, 0.954367702893722]),
      createRgbStop(0.4321287371255907, [0.6882, 0.93, 0.9179099999999999]),
      createRgbStop(0.5, [0.8994959551205902, 0.944646394975174, 0.7686567142818399]),
      createRgbStop(0.5882260353170073, [0.957107977357604, 0.8338185108985666, 0.5089156299842102]),
      createRgbStop(0.7061412605695164, [0.9275207599610714, 0.6214389091739178, 0.31535705838676426]),
      createRgbStop(0.8476395308725272, [0.8, 0.3520000000000001, 0.15999999999999998]),
      createRgbStop(1, [0.59, 0.07670000000000013, 0.11947499999999994]),
    ],
  },
  {
    id: 'dark-linear',
    name: 'Dark to bright',
    description: '낮은 값은 어둡게, 높은 값은 밝게 표시합니다.',
    stops: [
      createStop(0, '#050505', '최소 / 0에 가까움'),
      createStop(0.25, '#1f3b82', '낮음'),
      createStop(0.5, '#1aa6b7', '중간'),
      createStop(0.75, '#f2c94c', '높음'),
      createStop(1, '#ffffff', '최대'),
    ],
  },
  {
    id: 'viridis',
    name: 'Viridis',
    description: '연속 scalar를 균형 있게 보여주는 과학 시각화용 팔레트입니다.',
    stops: [
      createStop(0, '#440154', '최소'),
      createStop(0.25, '#3b528b', '낮음'),
      createStop(0.5, '#21918c', '중간'),
      createStop(0.75, '#5ec962', '높음'),
      createStop(1, '#fde725', '최대'),
    ],
  },
  {
    id: 'cool-warm',
    name: 'Cool warm',
    description: '낮은 값과 높은 값을 차갑고 따뜻한 색으로 구분합니다.',
    stops: [
      createStop(0, '#2c7bb6', '최소'),
      createStop(0.5, '#ffffbf', '중간'),
      createStop(1, '#d7191c', '최대'),
    ],
  },
  {
    id: 'thermal',
    name: 'Thermal',
    description: '열 분포처럼 낮은 값은 어둡게, 높은 값은 노랑/흰색으로 표시합니다.',
    stops: [
      createStop(0, '#000004', '최소 / 0에 가까움'),
      createStop(0.33, '#781c6d', '낮음'),
      createStop(0.66, '#ed6925', '높음'),
      createStop(1, '#fcffa4', '최대'),
    ],
  },
  {
    id: 'gray',
    name: 'Gray scale',
    description: '어두운 회색부터 흰색까지 단조 증가하는 팔레트입니다.',
    stops: [
      createStop(0, '#000000', '최소 / 0에 가까움'),
      createStop(0.5, '#808080', '중간'),
      createStop(1, '#ffffff', '최대'),
    ],
  },
];

export const DEFAULT_CUSTOM_COLOR_STOPS: VtkColorStopInput[] = [
  { position: 0, color: '#050505', label: '최소 / 0에 가까움' },
  { position: 0.5, color: '#00bcd4', label: '중간' },
  { position: 1, color: '#ffffff', label: '최대' },
];

export function getColorMapTemplate(id: string): VtkColorMapDefinition {
  return VTK_COLOR_MAP_TEMPLATES.find(template => template.id === id)
    ?? VTK_COLOR_MAP_TEMPLATES[0];
}

export function hexToRgb01(hex: string): [number, number, number] {
  const normalized = hex.trim();
  const match = normalized.match(/^#?([0-9a-fA-F]{6})$/);
  if (!match) {
    throw new Error(`Invalid color: ${hex}`);
  }

  const value = match[1];
  return [
    parseInt(value.slice(0, 2), 16) / 255,
    parseInt(value.slice(2, 4), 16) / 255,
    parseInt(value.slice(4, 6), 16) / 255,
  ];
}

function normalizeHexColor(hex: string): string {
  const trimmed = hex.trim();
  const match = trimmed.match(/^#?([0-9a-fA-F]{6})$/);
  if (!match) {
    throw new Error(`색상은 #RRGGBB 형식이어야 합니다: ${hex}`);
  }
  return `#${match[1].toLowerCase()}`;
}

function createStopFromInput(stop: VtkColorStopInput): VtkColorStop {
  const position = Number(stop.position);
  if (!Number.isFinite(position) || position < 0 || position > 1) {
    throw new Error('색상 스톱 위치는 0과 100% 사이여야 합니다.');
  }

  const color = normalizeHexColor(stop.color);
  return createStop(position, color, stop.label);
}

function ensureEndpointStops(stops: VtkColorStop[]): VtkColorStop[] {
  const sortedStops = [...stops].sort((left, right) => left.position - right.position);
  const next = [...sortedStops];
  const first = next[0];
  const last = next[next.length - 1];

  if (first.position > 0) {
    next.unshift(createStop(0, first.color, first.label));
  }
  if (last.position < 1) {
    next.push(createStop(1, last.color, last.label));
  }

  return next;
}

export function buildCustomColorMap(stopsInput: VtkColorStopInput[]): BuildColorMapResult {
  if (stopsInput.length < 2) {
    return {
      colorMap: null,
      error: '사용자 컬러맵은 최소 2개 이상의 색상 스톱이 필요합니다.',
    };
  }

  try {
    const stops = stopsInput.map(createStopFromInput);
    const uniquePositions = new Set(stops.map(stop => stop.position));
    if (uniquePositions.size !== stops.length) {
      return {
        colorMap: null,
        error: '사용자 컬러맵의 위치 값은 중복될 수 없습니다.',
      };
    }

    return {
      colorMap: {
        id: CUSTOM_VTK_COLOR_MAP_ID,
        name: 'User palette',
        description: '팔레트에서 조정한 색상 스톱입니다.',
        stops: ensureEndpointStops(stops),
      },
      error: null,
    };
  } catch (error) {
    return {
      colorMap: null,
      error: error instanceof Error ? error.message : '사용자 컬러맵을 만들지 못했습니다.',
    };
  }
}

export function formatScalarValue(value: number): string {
  if (!Number.isFinite(value)) return '-';
  if (value === 0) return '0';

  const abs = Math.abs(value);
  if (abs >= 1_000_000 || abs < 0.01) {
    return value.toExponential(2);
  }

  const roundingOffset = Math.sign(value) * Number.EPSILON;
  const roundedValue = Math.round((value + roundingOffset) * 100) / 100;
  return roundedValue.toFixed(2).replace(/\.?0+$/, '');
}

export function getColorLegendTicks(
  scalarRange: [number, number] | null,
  tickCount = 11,
): VtkColorLegendTick[] {
  if (!scalarRange) return [];

  const [min, max] = scalarRange;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) return [];

  const span = max - min;
  const segmentCount = Math.max(1, Math.round(tickCount) - 1);

  return Array.from({ length: segmentCount + 1 }, (_, index) => {
    const position = index / segmentCount;
    const value = min + span * position;
    return {
      position,
      value,
      valueLabel: formatScalarValue(value),
    };
  });
}

/** Keep phase labels on absolute fifths instead of dividing each frame's span into ten parts. */
export function getVtkPhaseIdLegendTicks(range: [number, number] | null): VtkColorLegendTick[] {
  if (!range || !Number.isFinite(range[0]) || !Number.isFinite(range[1]) || range[0] >= range[1]) return [];

  const [min, max] = range;
  const steps = Math.round((max - min) / VTK_PHASE_ID_LEGEND_TICK_INTERVAL);

  return Array.from({ length: steps + 1 }, (_, index) => {
    const value = Math.round((min + index * VTK_PHASE_ID_LEGEND_TICK_INTERVAL) * 10) / 10;
    return { position: (value - min) / (max - min), value, valueLabel: formatScalarValue(value) };
  });
}

/** Fixed phone legend: short horizontal strip with room for tick labels. */
export function getMobileColorLegendLayout(viewport: VtkColorLegendViewport | null): VtkColorLegendLayout {
  const width = viewport?.width || 320;
  const height = viewport?.height || 400;
  const barWidth = Math.min(260, Math.max(100, width - 104)) * VTK_COLOR_LEGEND_WIDTH_SCALE;
  return { left: 36 / width, top: Math.max(.1, 1 - 64 / height), width: barWidth / width, height: 30 / height };
}
