export type VisualizationSplitMode = 'single' | 'split-2' | 'split-4';

export interface VisualizationSplitModeOption {
  value: VisualizationSplitMode;
  label: string;
  shortLabel: string;
  title: string;
}

export const VISUALIZATION_SPLIT_MODE_OPTIONS: VisualizationSplitModeOption[] = [
  {
    value: 'single',
    label: '1분할',
    shortLabel: '1',
    title: '단일 시각화 보기',
  },
  {
    value: 'split-2',
    label: '2분할',
    shortLabel: '2',
    title: '좌우 2분할 보기',
  },
  {
    value: 'split-4',
    label: '4분할',
    shortLabel: '4',
    title: '2 x 2 4분할 보기',
  },
];

const VISUALIZATION_SPLIT_PANE_LABELS: Record<VisualizationSplitMode, string[]> = {
  single: ['전체'],
  'split-2': ['좌측', '우측'],
  'split-4': ['좌상단', '우상단', '좌하단', '우하단'],
};

export function getVisualizationPaneLabels(mode: VisualizationSplitMode): string[] {
  return VISUALIZATION_SPLIT_PANE_LABELS[mode];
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
