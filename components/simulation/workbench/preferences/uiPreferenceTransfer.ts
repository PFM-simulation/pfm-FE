import { DEFAULT_UI_PREFERENCES, isRecord, isUIPreferenceValue, normalizeUIPreferences, type UIPreferences } from './uiPreferences';
import { WORKBENCH_SHORTCUT_KEYS, WORKBENCH_SHORTCUT_ACTIONS, normalizeShortcutBindings, type WorkbenchShortcutBindings } from '../workbenchShortcuts';

export interface UIPreferenceExport {
  format: 'pfm-ui-preferences';
  version: 2;
  language: 'ko' | 'en';
  ui: UIPreferences;
  keyboardShortcutsEnabled: boolean;
  shortcutBindings: WorkbenchShortcutBindings;
}

const TRANSFER_KEYS = ['format', 'version', 'language', 'ui', 'keyboardShortcutsEnabled', 'shortcutBindings'];
const LEGACY_SHORTCUT_ACTIONS = ['chat', 'parameters', 'results', 'nodeMonitoring'] as const;
const SHORTCUT_ACTIONS = WORKBENCH_SHORTCUT_ACTIONS.map(action => action.key);

/** Builds an allowlisted file, never serializing the workbench store or browser storage wholesale. */
export function serializeUIPreferences(value: Omit<UIPreferenceExport, 'format' | 'version'>): string {
  return JSON.stringify({
    format: 'pfm-ui-preferences', version: 2, language: value.language,
    ui: normalizeUIPreferences(value.ui), keyboardShortcutsEnabled: value.keyboardShortcutsEnabled,
    shortcutBindings: Object.fromEntries(SHORTCUT_ACTIONS.map(action => [action, value.shortcutBindings[action]])),
  }, null, 2);
}

/** Rejects the whole import before mutation when any field, version or shortcut is invalid. */
export function parseUIPreferences(serialized: string): UIPreferenceExport {
  if (serialized.length > 32_768) throw new Error('preferences.invalidFile');
  let candidate: unknown;
  try { candidate = JSON.parse(serialized); } catch { throw new Error('preferences.invalidFile'); }
  if (!isRecord(candidate) || Object.keys(candidate).length !== TRANSFER_KEYS.length
    || Object.keys(candidate).some(key => !TRANSFER_KEYS.includes(key))
    || candidate.format !== 'pfm-ui-preferences' || (candidate.version !== 1 && candidate.version !== 2)
    || !['ko', 'en'].includes(String(candidate.language))
    || typeof candidate.keyboardShortcutsEnabled !== 'boolean'
    || !isRecord(candidate.ui) || !isRecord(candidate.shortcutBindings)) {
    throw new Error('preferences.invalidFile');
  }
  const ui = candidate.ui;
  const fields = Object.keys(DEFAULT_UI_PREFERENCES) as Array<keyof UIPreferences>;
  if (Object.keys(ui).length !== fields.length || fields.some(key => !isUIPreferenceValue(key, ui[key]))) {
    throw new Error('preferences.invalidFile');
  }
  const bindings = candidate.shortcutBindings;
  const actions = candidate.version === 1 ? LEGACY_SHORTCUT_ACTIONS : SHORTCUT_ACTIONS;
  const assigned = new Set<string>();
  if (Object.keys(bindings).length !== actions.length) throw new Error('preferences.invalidFile');
  for (const action of actions) {
    const key = bindings[action];
    if (key === null) continue;
    if (typeof key !== 'string' || !WORKBENCH_SHORTCUT_KEYS.some(allowed => allowed === key) || assigned.has(key)) {
      throw new Error('preferences.invalidFile');
    }
    assigned.add(key);
  }
  return { ...candidate, version: 2, shortcutBindings: normalizeShortcutBindings(bindings) } as unknown as UIPreferenceExport;
}
