'use client';

export const WORKBENCH_LAYOUT_STORAGE_KEY = 'pfm-workbench-layout-v1';
export const WORKBENCH_PANEL_WIDTHS_CHANGED = 'pfm-panel-widths-changed';
const SIZE_BOUNDS = {
  sidebarWidth: [160, 4000], contextWidth: [160, 4000], jobLogHeight: [100, 2000],
  chatPanePercent: [0, 100], splitColumnPercent: [0, 100], splitRowPercent: [0, 100],
  floatingChatWidth: [100, 4000], floatingChatHeight: [100, 4000],
} as const;
export type WorkbenchSizeKey = keyof typeof SIZE_BOUNDS;
type WorkbenchSizes = Partial<Record<WorkbenchSizeKey, number>>;

function isValidSize(key: WorkbenchSizeKey, value: unknown): value is number {
  const [min, max] = SIZE_BOUNDS[key];
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

/** Only layout dimensions are admitted; resource IDs and workflow data never enter this store. */
function readSizes(): WorkbenchSizes {
  if (typeof window === 'undefined') return {};
  try {
    const value = JSON.parse(localStorage.getItem(WORKBENCH_LAYOUT_STORAGE_KEY) ?? 'null');
    if (value?.version !== 1 || !value.sizes || typeof value.sizes !== 'object') return {};
    return Object.fromEntries((Object.keys(SIZE_BOUNDS) as WorkbenchSizeKey[])
      .filter(key => isValidSize(key, value.sizes[key])).map(key => [key, value.sizes[key]]));
  } catch { return {}; }
}

export function readWorkbenchSize(key: WorkbenchSizeKey): number | null {
  return readSizes()[key] ?? null;
}

export function writeWorkbenchSize(key: WorkbenchSizeKey, value: number): void {
  if (typeof window === 'undefined' || !isValidSize(key, value)) return;
  try {
    localStorage.setItem(WORKBENCH_LAYOUT_STORAGE_KEY, JSON.stringify({ version: 1, sizes: { ...readSizes(), [key]: value } }));
  } catch { /* Layout remains usable when browser persistence is unavailable. */ }
}

/** Settings reset only panel-width overrides; split ratios, log and chat sizes remain user-owned. */
export function resetWorkbenchPanelWidths(): void {
  if (typeof window === 'undefined') return;
  const sizes = readSizes();
  delete sizes.sidebarWidth;
  delete sizes.contextWidth;
  try {
    localStorage.setItem(WORKBENCH_LAYOUT_STORAGE_KEY, JSON.stringify({ version: 1, sizes }));
  } catch { /* Preferences remain usable when storage is blocked. */ }
  window.dispatchEvent(new Event(WORKBENCH_PANEL_WIDTHS_CHANGED));
}
