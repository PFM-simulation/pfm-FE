export const CUSTOM_VTK_COLOR_MAP_ID = 'custom';
export const DEFAULT_VTK_COLOR_MAP_ID = 'dark-linear';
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
}

export interface VtkColorLegendRow {
  position: number;
  color: string;
  value: number;
  valueLabel: string;
  meaning: string;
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

export const VTK_COLOR_MAP_TEMPLATES: VtkColorMapDefinition[] = [
  {
    id: DEFAULT_VTK_COLOR_MAP_ID,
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
  if (abs >= 1000 || abs < 0.001) {
    return value.toExponential(2);
  }

  const digits = abs < 1 ? 4 : 3;
  return value.toFixed(digits).replace(/\.?0+$/, '');
}

export function getColorLegendRows(
  colorMap: VtkColorMapDefinition,
  scalarRange: [number, number] | null,
): VtkColorLegendRow[] {
  if (!scalarRange) return [];

  const [min, max] = scalarRange;
  const span = max - min;
  return colorMap.stops.map(stop => {
    const value = min + span * stop.position;
    return {
      position: stop.position,
      color: stop.color,
      value,
      valueLabel: formatScalarValue(value),
      meaning: stop.label ?? `${Math.round(stop.position * 100)}%`,
    };
  });
}

export function buildColorMapGradient(colorMap: VtkColorMapDefinition): string {
  const stops = colorMap.stops
    .map(stop => `${stop.color} ${Math.round(stop.position * 100)}%`)
    .join(', ');
  return `linear-gradient(90deg, ${stops})`;
}
