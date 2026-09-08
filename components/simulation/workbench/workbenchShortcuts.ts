import type { WorkbenchTab } from './types';

export const WORKBENCH_SHORTCUT_KEYS = [
  '1', '2', '3', '4', '5', '6', '7', '8', '9',
  'Shift+1', 'Shift+2', 'Shift+3', 'Shift+4', 'Shift+5', 'Shift+6', 'Shift+7', 'Shift+8', 'Shift+9',
  'A', 'C', 'L', 'U',
] as const;
export type WorkbenchShortcutKey = (typeof WORKBENCH_SHORTCUT_KEYS)[number];
export type WorkbenchShortcutAction = WorkbenchTab | 'floatingChat' | 'jobLog' | 'viewerUi'
  | 'analysisShortcuts' | 'analysisColorMap' | 'analysisRange' | 'analysisProbe'
  | 'analysisProfile' | 'analysisStatistics' | 'analysisTime' | 'analysisExport';
export type WorkbenchShortcutBindings = Record<WorkbenchShortcutAction, WorkbenchShortcutKey | null>;

export const WORKBENCH_SHORTCUT_ACTIONS: ReadonlyArray<{
  key: WorkbenchShortcutAction; group: 'tabs' | 'panels' | 'analysis';
  ko: string; en: string; defaultKey: WorkbenchShortcutKey;
}> = [
  { key: 'chat', group: 'tabs', ko: '채팅 / 파라미터', en: 'Chat / Parameters', defaultKey: '1' },
  { key: 'parameters', group: 'tabs', ko: '파라미터 (모바일)', en: 'Parameters (mobile)', defaultKey: '2' },
  { key: 'results', group: 'tabs', ko: '실행', en: 'Run', defaultKey: '3' },
  { key: 'nodeMonitoring', group: 'tabs', ko: '컴퓨팅 자원', en: 'Computing resources', defaultKey: '4' },
  { key: 'floatingChat', group: 'panels', ko: '채팅 팝업 열기 / 닫기', en: 'Toggle floating chat', defaultKey: 'C' },
  { key: 'jobLog', group: 'panels', ko: '작업 로그 펼치기 / 접기', en: 'Toggle job log', defaultKey: 'L' },
  { key: 'viewerUi', group: 'panels', ko: '시각화 UI 켜기 / 끄기', en: 'Toggle viewer UI', defaultKey: 'U' },
  { key: 'analysisShortcuts', group: 'panels', ko: '분석 바로가기 펼치기 / 접기', en: 'Toggle analysis shortcuts', defaultKey: 'A' },
  { key: 'analysisColorMap', group: 'analysis', ko: '컬러맵', en: 'Color map', defaultKey: 'Shift+1' },
  { key: 'analysisRange', group: 'analysis', ko: '범위', en: 'Range', defaultKey: 'Shift+2' },
  { key: 'analysisProbe', group: 'analysis', ko: '프로브', en: 'Probe', defaultKey: 'Shift+3' },
  { key: 'analysisProfile', group: 'analysis', ko: '프로파일', en: 'Profile', defaultKey: 'Shift+4' },
  { key: 'analysisStatistics', group: 'analysis', ko: '통계', en: 'Statistics', defaultKey: 'Shift+5' },
  { key: 'analysisTime', group: 'analysis', ko: '시간 분석', en: 'Time analysis', defaultKey: 'Shift+6' },
  { key: 'analysisExport', group: 'analysis', ko: '내보내기 도구 열기', en: 'Open export tool', defaultKey: 'Shift+7' },
];

export const DEFAULT_SHORTCUT_BINDINGS = Object.fromEntries(
  WORKBENCH_SHORTCUT_ACTIONS.map(action => [action.key, action.defaultKey]),
) as WorkbenchShortcutBindings;

export function isWorkbenchShortcutKey(value: unknown): value is WorkbenchShortcutKey {
  return typeof value === 'string' && WORKBENCH_SHORTCUT_KEYS.some(key => key === value);
}

/** Preserve explicit assignments/unbindings first, then fill newly introduced actions without collisions. */
export function normalizeShortcutBindings(value: unknown): WorkbenchShortcutBindings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_SHORTCUT_BINDINGS };
  const candidate = value as Partial<Record<WorkbenchShortcutAction, unknown>>;
  const result = {} as WorkbenchShortcutBindings;
  const used = new Set<WorkbenchShortcutKey>();
  for (const { key } of WORKBENCH_SHORTCUT_ACTIONS) {
    const binding = candidate[key];
    if (binding === null) result[key] = null;
    else if (isWorkbenchShortcutKey(binding) && !used.has(binding)) {
      result[key] = binding;
      used.add(binding);
    }
  }
  for (const { key, defaultKey } of WORKBENCH_SHORTCUT_ACTIONS) {
    if (Object.hasOwn(result, key)) continue;
    result[key] = used.has(defaultKey) ? null : defaultKey;
    if (result[key]) used.add(defaultKey);
  }
  return result;
}

/** Physical key codes preserve Alt+letter/Shift+digit bindings with Korean input and shifted symbols. */
export function getWorkbenchShortcutKey(event: KeyboardEvent): WorkbenchShortcutKey | null {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.getModifierState('AltGraph')) return null;
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
  const letter = /^Key([A-Z])$/.exec(event.code)?.[1];
  const key = digit ?? letter ?? event.key.toUpperCase();
  const binding = `${event.shiftKey ? 'Shift+' : ''}${key}`;
  return isWorkbenchShortcutKey(binding) ? binding : null;
}
