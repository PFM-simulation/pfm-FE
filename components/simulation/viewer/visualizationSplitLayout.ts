export type VisualizationSplitMode = 'single' | 'split-2' | 'split-4';

export type VisualizationSplitCapabilities = Record<VisualizationSplitMode, boolean>;

export const DEFAULT_VISUALIZATION_SPLIT_CAPABILITIES: VisualizationSplitCapabilities = {
  single: true,
  'split-2': true,
  'split-4': true,
};

export const VISUALIZATION_SPLIT_HANDLE_SIZE_PX = 10;

export const MIN_VISUALIZATION_PANE_WIDTH_PX = 240;
export const MIN_VISUALIZATION_PANE_HEIGHT_PX = 160;

export interface VisualizationSplitModeOption {
  value: VisualizationSplitMode;
  label: string;
  shortLabel: string;
  title: string;
  labelKey: string;
  titleKey: string;
}

export const VISUALIZATION_SPLIT_MODE_OPTIONS: VisualizationSplitModeOption[] = [
  {
    value: 'single',
    label: '1 split',
    shortLabel: '1',
    title: 'Single visualization view',
    labelKey: 'simulation2.visualization.split.single',
    titleKey: 'simulation2.visualization.split.singleTitle',
  },
  {
    value: 'split-2',
    label: '2 split',
    shortLabel: '2',
    title: 'Side-by-side split view',
    labelKey: 'simulation2.visualization.split.two',
    titleKey: 'simulation2.visualization.split.twoTitle',
  },
  {
    value: 'split-4',
    label: '4 split',
    shortLabel: '4',
    title: '2 x 2 split view',
    labelKey: 'simulation2.visualization.split.four',
    titleKey: 'simulation2.visualization.split.fourTitle',
  },
];

const VISUALIZATION_SPLIT_PANE_LABELS: Record<VisualizationSplitMode, string[]> = {
  single: ['All'],
  'split-2': ['Left', 'Right'],
  'split-4': ['Top left', 'Top right', 'Bottom left', 'Bottom right'],
};

const VISUALIZATION_SPLIT_PANE_LABEL_KEYS: Record<VisualizationSplitMode, string[]> = {
  single: ['simulation2.visualization.pane.all'],
  'split-2': ['simulation2.visualization.pane.left', 'simulation2.visualization.pane.right'],
  'split-4': [
    'simulation2.visualization.pane.topLeft',
    'simulation2.visualization.pane.topRight',
    'simulation2.visualization.pane.bottomLeft',
    'simulation2.visualization.pane.bottomRight',
  ],
};

export function getVisualizationPaneLabels(
  mode: VisualizationSplitMode,
  translate?: (key: string) => string,
): string[] {
  if (!translate) {
    return VISUALIZATION_SPLIT_PANE_LABELS[mode];
  }

  return VISUALIZATION_SPLIT_PANE_LABEL_KEYS[mode].map(key => translate(key));
}

export function getVisualizationPaneCount(mode: VisualizationSplitMode): number {
  return getVisualizationPaneLabels(mode).length;
}

export function clampVisualizationPaneIndex(
  mode: VisualizationSplitMode,
  paneIndex: number,
): number {
  const paneCount = getVisualizationPaneCount(mode);
  if (!Number.isFinite(paneIndex)) return 0;
  return Math.min(Math.max(Math.trunc(paneIndex), 0), paneCount - 1);
}

export function clampSplitPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.min(Math.max(Math.round(value), 20), 80);
}

function clampSplitPercentForContainer(
  value: number,
  containerSize: number,
  minimumPaneSize: number,
): number {
  if (!Number.isFinite(containerSize) || containerSize <= 0) {
    return clampSplitPercent(value);
  }

  const minimumContainerSize = (minimumPaneSize * 2) + VISUALIZATION_SPLIT_HANDLE_SIZE_PX;
  if (containerSize < minimumContainerSize) return 50;

  const nextValue = Number.isFinite(value) ? value : 50;
  const minimumPercent = (minimumPaneSize / containerSize) * 100;
  const maximumPercent = (
    (containerSize - VISUALIZATION_SPLIT_HANDLE_SIZE_PX - minimumPaneSize) / containerSize
  ) * 100;

  return Math.min(Math.max(nextValue, minimumPercent), maximumPercent);
}

export function clampVisualizationColumnSplitPercent(value: number, containerWidth: number): number {
  return clampSplitPercentForContainer(value, containerWidth, MIN_VISUALIZATION_PANE_WIDTH_PX);
}

export function clampVisualizationRowSplitPercent(value: number, containerHeight: number): number {
  return clampSplitPercentForContainer(value, containerHeight, MIN_VISUALIZATION_PANE_HEIGHT_PX);
}

export function getVisualizationSplitCapabilities(
  containerWidth: number,
  containerHeight: number,
): VisualizationSplitCapabilities {
  const width = Number.isFinite(containerWidth) ? Math.max(0, containerWidth) : 0;
  const height = Number.isFinite(containerHeight) ? Math.max(0, containerHeight) : 0;
  const splitWidth = (MIN_VISUALIZATION_PANE_WIDTH_PX * 2) + VISUALIZATION_SPLIT_HANDLE_SIZE_PX;
  const splitFourHeight = (MIN_VISUALIZATION_PANE_HEIGHT_PX * 2) + VISUALIZATION_SPLIT_HANDLE_SIZE_PX;

  return {
    single: true,
    'split-2': width >= splitWidth && height >= MIN_VISUALIZATION_PANE_HEIGHT_PX,
    'split-4': width >= splitWidth && height >= splitFourHeight,
  };
}

export function getSupportedVisualizationSplitMode(
  requestedMode: VisualizationSplitMode,
  capabilities: VisualizationSplitCapabilities,
): VisualizationSplitMode {
  if (capabilities[requestedMode]) return requestedMode;
  if (requestedMode === 'split-4' && capabilities['split-2']) return 'split-2';
  return 'single';
}
