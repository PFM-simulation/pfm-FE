/** Browser-only UI choices. Scientific, transport and viewer processing settings never enter this model. */
export interface UIPreferences {
  /** Applies only to the IDE; public pages always use light. */
  theme: 'light' | 'system' | 'dark';
  accent: 'blue' | 'violet' | 'teal' | 'rose';
  scale: 'auto' | number;
  density: 'compact' | 'default' | 'comfortable';
  uiFont: 'system' | 'pretendard' | 'arial';
  uiFontSize: number;
  monoFont: 'system' | 'consolas' | 'courier';
  monoFontSize: number;
  iconSize: number;
  motion: 'normal' | 'reduced' | 'off';
  sidebarWidth: number;
  rightPanelWidth: number;
  headerCompact: boolean;
  tabSize: 'default' | 'tall';
  sidebarLabels: boolean;
  tooltipsEnabled: boolean;
  tooltipDelay: number;
  toastDuration: number;
  toastPosition: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  showInfoToasts: boolean;
  showErrorToasts: boolean;
  highContrast: boolean;
  enhancedFocus: boolean;
  largeControls: boolean;
  largerText: boolean;
  forceLabels: boolean;
  ctrlWheelZoom: boolean;
  developerInfo: boolean;
  layoutBounds: boolean;
}

export const DEFAULT_UI_PREFERENCES: Readonly<UIPreferences> = {
  theme: 'light', accent: 'blue', scale: 'auto', density: 'default',
  uiFont: 'system', uiFontSize: 14, monoFont: 'system', monoFontSize: 12,
  iconSize: 18, motion: 'normal', sidebarWidth: 336, rightPanelWidth: 330,
  headerCompact: false, tabSize: 'default', sidebarLabels: true,
  tooltipsEnabled: true, tooltipDelay: 500, toastDuration: 5000,
  toastPosition: 'bottom-right', showInfoToasts: true, showErrorToasts: true,
  highContrast: false, enhancedFocus: false, largeControls: false,
  largerText: false, forceLabels: false, ctrlWheelZoom: false,
  developerInfo: false, layoutBounds: false,
};

export const UI_NUMBER_RANGES = {
  scale: [0.8, 1.5, 0.05], uiFontSize: [12, 20, 1], monoFontSize: [11, 20, 1],
  iconSize: [14, 26, 1], sidebarWidth: [240, 512, 8], rightPanelWidth: [260, 480, 10],
  tooltipDelay: [0, 2000, 100], toastDuration: [2000, 15000, 1000],
} as const;

export const UI_CHOICES = {
  theme: ['light', 'system', 'dark'], accent: ['blue', 'violet', 'teal', 'rose'],
  density: ['compact', 'default', 'comfortable'], uiFont: ['system', 'pretendard', 'arial'],
  monoFont: ['system', 'consolas', 'courier'], motion: ['normal', 'reduced', 'off'],
  tabSize: ['default', 'tall'], toastPosition: ['top-right', 'top-left', 'bottom-right', 'bottom-left'],
} as const;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Used by storage recovery and strict import validation with the same constraints. */
export function isUIPreferenceValue<Key extends keyof UIPreferences>(
  key: Key, value: unknown,
): value is UIPreferences[Key] {
  if (key === 'scale' && value === 'auto') return true;
  if (key in UI_NUMBER_RANGES) {
    const [minimum, maximum] = UI_NUMBER_RANGES[key as keyof typeof UI_NUMBER_RANGES];
    return typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum;
  }
  if (key in UI_CHOICES) {
    const choices: readonly string[] = UI_CHOICES[key as keyof typeof UI_CHOICES];
    return typeof value === 'string' && choices.includes(value);
  }
  return typeof value === 'boolean';
}

/** Invalid persisted fields fall back individually without discarding other valid preferences. */
export function normalizeUIPreferences(value: unknown): UIPreferences {
  const normalized = { ...DEFAULT_UI_PREFERENCES };
  if (!isRecord(value)) return normalized;
  function normalizeField<Key extends keyof UIPreferences>(key: Key): void {
    const candidate = value && isRecord(value) ? value[key] : undefined;
    if (isUIPreferenceValue(key, candidate)) normalized[key] = candidate;
  }
  (Object.keys(normalized) as Array<keyof UIPreferences>).forEach(normalizeField);
  return normalized;
}
