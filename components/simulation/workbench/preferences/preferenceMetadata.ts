import type { UIPreferences } from './uiPreferences';

export type PreferenceCategory = 'visualization' | 'general' | 'appearance' | 'layout' | 'keyboard' | 'notifications' | 'accessibility' | 'advanced';
export type PreferenceLabel = readonly [korean: string, english: string];
export interface PreferenceField {
  key: keyof UIPreferences;
  label: PreferenceLabel;
  category: PreferenceCategory;
  hint?: PreferenceLabel;
}

export const PREFERENCE_CATEGORIES: Array<{ key: PreferenceCategory; label: PreferenceLabel; description: PreferenceLabel }> = [
  { key: 'visualization', label: ['시각화 설정', 'Visualization settings'], description: ['렌더링 품질, 해상도와 캐시', 'Rendering quality, resolution and cache'] },
  { key: 'general', label: ['일반', 'General'], description: ['언어와 사용 안내', 'Language and hints'] },
  { key: 'appearance', label: ['모양', 'Appearance'], description: ['테마, 배율, 글꼴과 여백', 'Theme, scale, fonts and spacing'] },
  { key: 'layout', label: ['레이아웃', 'Layout'], description: ['패널과 탐색 영역', 'Panels and navigation'] },
  { key: 'keyboard', label: ['키보드 및 마우스', 'Keyboard & mouse'], description: ['단축키와 UI 확대', 'Shortcuts and UI zoom'] },
  { key: 'notifications', label: ['알림', 'Notifications'], description: ['앱 내부 알림의 위치와 표시 시간', 'In-app toast position and duration'] },
  { key: 'accessibility', label: ['접근성', 'Accessibility'], description: ['대비, 포커스와 편안한 조작', 'Contrast, focus and easier controls'] },
  { key: 'advanced', label: ['고급', 'Advanced'], description: ['UI 진단, 가져오기와 내보내기', 'UI diagnostics, import and export'] },
];

export const PREFERENCE_FIELDS: PreferenceField[] = [
  { key: 'tooltipsEnabled', category: 'general', label: ['도움말 툴팁 표시', 'Show tooltips'] },
  { key: 'tooltipDelay', category: 'general', label: ['툴팁 지연 시간 (ms)', 'Tooltip delay (ms)'] },
  { key: 'theme', category: 'appearance', label: ['IDE 테마', 'IDE theme'], hint: ['기본값은 라이트입니다. 시스템·다크 테마는 IDE에만 적용되며, 홍보 사이트는 항상 라이트로 표시됩니다.', 'Light is the default. System and dark themes apply only to the IDE; public pages always stay light.'] },
  { key: 'accent', category: 'appearance', label: ['강조 색상', 'Accent color'] },
  { key: 'scale', category: 'appearance', label: ['UI 배율', 'UI scale'], hint: ['Auto는 화면 공간에 맞추고, 직접 지정한 값은 우선 적용됩니다.', 'Auto adapts to available space; a manual value takes priority.'] },
  { key: 'density', category: 'appearance', label: ['정보 밀도', 'UI density'], hint: ['배율을 유지하면서 여백과 행 간격을 조절합니다.', 'Adjust spacing and row gaps independently of scale.'] },
  { key: 'uiFont', category: 'appearance', label: ['UI 글꼴', 'UI font'] },
  { key: 'uiFontSize', category: 'appearance', label: ['UI 글자 크기 (px)', 'UI font size (px)'] },
  { key: 'monoFont', category: 'appearance', label: ['고정폭 글꼴', 'Monospace font'] },
  { key: 'monoFontSize', category: 'appearance', label: ['고정폭 글자 크기 (px)', 'Monospace font size (px)'] },
  { key: 'iconSize', category: 'appearance', label: ['아이콘 크기 (px)', 'Icon size (px)'] },
  { key: 'motion', category: 'appearance', label: ['애니메이션', 'Animation'], hint: ['운영체제의 동작 줄이기 설정도 따릅니다.', 'Your system reduced motion preference is also respected.'] },
  { key: 'sidebarWidth', category: 'layout', label: ['Workspace 너비 (px)', 'Sidebar width (px)'] },
  { key: 'rightPanelWidth', category: 'layout', label: ['오른쪽 패널 너비 (px)', 'Right panel width (px)'] },
  { key: 'sidebarLabels', category: 'layout', label: ['Workspace 버튼에 이름 표시', 'Sidebar icon + label'] },
  { key: 'headerCompact', category: 'layout', label: ['간결한 헤더', 'Compact header'] },
  { key: 'tabSize', category: 'layout', label: ['탭 높이', 'Tab height'] },
  { key: 'ctrlWheelZoom', category: 'keyboard', label: ['Ctrl + 마우스 휠로 UI 확대', 'Ctrl + mouse wheel UI zoom'], hint: ['작업영역의 버튼과 도구 모음에서 사용합니다.', 'Available over workbench controls and toolbars.'] },
  { key: 'toastPosition', category: 'notifications', label: ['알림 위치', 'Toast position'] },
  { key: 'toastDuration', category: 'notifications', label: ['알림 표시 시간 (ms)', 'Toast duration (ms)'] },
  { key: 'showInfoToasts', category: 'notifications', label: ['일반 알림 표시', 'Show standard toasts'] },
  { key: 'showErrorToasts', category: 'notifications', label: ['오류 알림 표시', 'Show error toasts'] },
  { key: 'highContrast', category: 'accessibility', label: ['높은 대비', 'High contrast'] },
  { key: 'enhancedFocus', category: 'accessibility', label: ['키보드 포커스 강조', 'Enhanced focus ring'] },
  { key: 'largeControls', category: 'accessibility', label: ['큰 클릭 영역', 'Large controls'] },
  { key: 'largerText', category: 'accessibility', label: ['더 큰 글자', 'Larger text'] },
  { key: 'forceLabels', category: 'accessibility', label: ['탐색 아이콘 이름 항상 표시', 'Always show navigation labels'] },
  { key: 'developerInfo', category: 'advanced', label: ['UI 디버그 정보', 'UI debug information'] },
  { key: 'layoutBounds', category: 'advanced', label: ['UI 레이아웃 경계 표시', 'Show UI layout bounds'] },
];

export const PREFERENCE_OPTION_LABELS: Record<string, PreferenceLabel> = {
  system: ['시스템 기본값', 'System'], light: ['밝게', 'Light'], dark: ['어둡게', 'Dark'],
  blue: ['블루', 'Blue'], violet: ['바이올렛', 'Violet'], teal: ['틸', 'Teal'], rose: ['로즈', 'Rose'],
  compact: ['촘촘하게', 'Compact'], default: ['기본', 'Default'], comfortable: ['여유롭게', 'Comfortable'],
  pretendard: ['Pretendard', 'Pretendard'], arial: ['Arial', 'Arial'], consolas: ['Consolas', 'Consolas'], courier: ['Courier New', 'Courier New'],
  normal: ['일반', 'Normal'], reduced: ['동작 줄이기', 'Reduced motion'], off: ['끄기', 'Off'], tall: ['높게', 'Tall'],
  'top-right': ['오른쪽 위', 'Top right'], 'top-left': ['왼쪽 위', 'Top left'],
  'bottom-right': ['오른쪽 아래', 'Bottom right'], 'bottom-left': ['왼쪽 아래', 'Bottom left'],
};

/** Small metadata filter covers both languages and canonical setting names. */
export function matchesPreferenceSearch(query: string, text: readonly string[]): boolean {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const searchable = text.join(' ').toLocaleLowerCase();
  return words.every(word => searchable.includes(word));
}
