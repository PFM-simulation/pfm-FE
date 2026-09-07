import { PREFERENCE_CATEGORIES, PREFERENCE_FIELDS, matchesPreferenceSearch, type PreferenceCategory, type PreferenceLabel } from './preferenceMetadata';
import type { UIPreferences } from './uiPreferences';

interface PreferenceSection {
  key: string;
  label: PreferenceLabel;
  fields: Array<keyof UIPreferences>;
  extra?: 'visualization' | 'language' | 'shortcuts' | 'transfer' | 'preview' | 'toast';
  keywords?: string[];
}

/** Visible sections reuse existing preferences; there are no placeholder controls. */
export const PREFERENCE_SECTIONS: Record<PreferenceCategory, PreferenceSection[]> = {
  visualization: [{ key: 'viewer', label: ['뷰어 설정', 'Viewer settings'], fields: [], extra: 'visualization', keywords: ['vtk', 'WebGL', 'WebGPU', '캐시', '압축', '해상도', '품질', 'cache', 'rendering'] }],
  general: [
    { key: 'language', label: ['표시 언어', 'Language'], fields: [], extra: 'language', keywords: ['language', '언어'] },
    { key: 'hints', label: ['사용 안내', 'Hints'], fields: ['tooltipsEnabled', 'tooltipDelay'] },
  ],
  appearance: [
    { key: 'interface', label: ['인터페이스', 'Interface'], fields: ['theme', 'accent', 'scale', 'density', 'iconSize'], extra: 'preview' },
    { key: 'typography', label: ['글꼴', 'Typography'], fields: ['uiFont', 'uiFontSize', 'monoFont', 'monoFontSize'], keywords: ['font', 'text'] },
    { key: 'motion', label: ['동작', 'Motion'], fields: ['motion'] },
  ],
  layout: [
    { key: 'panels', label: ['패널', 'Panels'], fields: ['sidebarWidth', 'rightPanelWidth'] },
    { key: 'navigation', label: ['탐색 영역', 'Navigation'], fields: ['headerCompact', 'tabSize', 'sidebarLabels'] },
  ],
  keyboard: [
    { key: 'shortcuts', label: ['단축키', 'Shortcuts'], fields: [], extra: 'shortcuts', keywords: ['shortcut', 'binding', 'conflict', '단축키', '충돌', 'Alt', '로그', 'log', '채팅', 'chat', '분석', 'analysis', '프로브', '프로파일', 'UI'] },
    { key: 'mouse', label: ['마우스', 'Mouse'], fields: ['ctrlWheelZoom'] },
  ],
  notifications: [
    { key: 'delivery', label: ['위치와 표시 시간', 'Position and duration'], fields: ['toastPosition', 'toastDuration'], extra: 'toast' },
    { key: 'visibility', label: ['알림 표시', 'Visibility'], fields: ['showInfoToasts', 'showErrorToasts'] },
  ],
  accessibility: [
    { key: 'readability', label: ['읽기 편한 화면', 'Readability'], fields: ['highContrast', 'largerText', 'forceLabels'] },
    { key: 'interaction', label: ['조작과 동작', 'Interaction and motion'], fields: ['enhancedFocus', 'largeControls', 'motion'] },
  ],
  advanced: [
    { key: 'diagnostics', label: ['UI 진단', 'UI diagnostics'], fields: ['developerInfo', 'layoutBounds'] },
    { key: 'transfer', label: ['설정 관리', 'Manage preferences'], fields: [], extra: 'transfer', keywords: ['reset', 'import', 'export', '초기화', '가져오기', '내보내기', 'JSON'] },
  ],
};

export function matchesPreferenceSection(query: string, category: PreferenceCategory, section: PreferenceSection): boolean {
  const definition = PREFERENCE_CATEGORIES.find(item => item.key === category)!;
  return matchesPreferenceSearch(query, [category, ...definition.label,
    section.key, ...section.label, ...(section.keywords ?? [])]);
}

export function matchesPreferenceField(query: string, key: keyof UIPreferences): boolean {
  const field = PREFERENCE_FIELDS.find(item => item.key === key)!;
  return matchesPreferenceSearch(query, [field.key, ...field.label, ...(field.hint ?? [])]);
}

/** Filter categories by labels, descriptions and existing feature keywords. */
export function filterPreferenceCategories(query: string) {
  return PREFERENCE_CATEGORIES.filter(category =>
    matchesPreferenceSearch(query, [category.key, ...category.label, ...category.description])
    || PREFERENCE_SECTIONS[category.key].some(section => matchesPreferenceSection(query, category.key, section)
      || section.fields.some(key => matchesPreferenceField(query, key))));
}
