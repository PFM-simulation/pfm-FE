import type { UIPreferences } from './uiPreferences';

export interface UIViewport {
  width: number;
  height: number;
  availableWidth: number;
  availableHeight: number;
  devicePixelRatio: number;
  coarsePointer: boolean;
}

const AUTO_SCALE_POINTS = [
  { width: 1280, height: 720, scale: 0.88 },
  { width: 1366, height: 768, scale: 0.9 },
  { width: 1440, height: 900, scale: 0.95 },
  { width: 1920, height: 1080, scale: 1 },
  { width: 2560, height: 1440, scale: 1.08 },
  { width: 3840, height: 2160, scale: 1.2 },
] as const;

function interpolateAutoScale(size: number, axis: 'width' | 'height'): number {
  if (size <= AUTO_SCALE_POINTS[0][axis]) return AUTO_SCALE_POINTS[0].scale;
  for (let index = 1; index < AUTO_SCALE_POINTS.length; index += 1) {
    const previous = AUTO_SCALE_POINTS[index - 1];
    const next = AUTO_SCALE_POINTS[index];
    if (size <= next[axis]) return previous.scale + (next.scale - previous.scale) * (size - previous[axis]) / (next[axis] - previous[axis]);
  }
  return AUTO_SCALE_POINTS[AUTO_SCALE_POINTS.length - 1].scale;
}

/** The more constrained viewport dimension wins; CSS pixels already include browser/OS zoom. */
export function calculateAutoUIScale(viewport: UIViewport): number {
  const width = Math.min(viewport.width, viewport.availableWidth || viewport.width);
  const height = Math.min(viewport.height, viewport.availableHeight || viewport.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 1;
  if (width < 768 || (width <= 932 && height <= 536)) return 1;
  return Math.round(Math.min(interpolateAutoScale(width, 'width'), interpolateAutoScale(height, 'height')) * 100) / 100;
}

export function getEffectiveUIScale(preferences: UIPreferences, viewport: UIViewport): number {
  return preferences.scale === 'auto' ? calculateAutoUIScale(viewport) : preferences.scale;
}

/** Pure token mapping keeps scale (size) separate from density (spacing). */
export function createUITokens(preferences: UIPreferences, viewport: UIViewport): Record<string, string> {
  const scale = getEffectiveUIScale(preferences, viewport);
  const density = { compact: 0.8, default: 1, comfortable: 1.2 }[preferences.density];
  const fontSize = preferences.uiFontSize * (preferences.largerText ? 1.15 : 1);
  const target = viewport.coarsePointer || preferences.largeControls ? 44 : 32;
  // Keep fractional CSS pixels: rounding/fixed font floors distorted width-to-height ratios.
  const controlHeight = Math.max(target, 40 * scale);
  const renderedFontSize = Math.max(11, fontSize * scale);
  const smallFontSize = Math.max(10, (fontSize - 2) * scale);
  const fontStacks = {
    system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
    pretendard: 'Pretendard, system-ui, Arial, sans-serif', arial: 'Arial, system-ui, sans-serif',
  };
  const monoStacks = {
    system: 'ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace',
    consolas: 'Consolas, "Liberation Mono", monospace', courier: '"Courier New", Courier, monospace',
  };
  return {
    '--ui-scale': String(scale), '--ui-density': String(density),
    '--ui-text-factor': String(fontSize / 14), '--font-size-ui': `${renderedFontSize}px`,
    '--font-size-small': `${smallFontSize}px`,
    '--control-height': `${controlHeight}px`, '--button-height': `${controlHeight}px`,
    '--input-height': `${controlHeight}px`, '--select-height': `${controlHeight}px`, '--click-target': `${target}px`,
    '--toolbar-button-size': `${controlHeight}px`, '--header-height': `${Math.max(controlHeight, 48 * scale)}px`,
    '--menu-item-height': `${Math.max(target, 36 * scale)}px`,
    '--icon-size': `${preferences.iconSize * scale}px`,
    '--tab-height': `${Math.max(controlHeight, (preferences.tabSize === 'tall' ? 48 : 40) * scale)}px`,
    '--sidebar-item-height': `${Math.max(target, 36 * scale)}px`,
    '--spacing-xs': `${4 * scale * density}px`, '--spacing-sm': `${8 * scale * density}px`,
    '--spacing-md': `${16 * scale * density}px`, '--spacing-lg': `${24 * scale * density}px`,
    '--pfm-control-height': `${controlHeight}px`, '--pfm-touch-target': `${Math.max(44, controlHeight)}px`,
    '--pfm-font-sans': fontStacks[preferences.uiFont], '--ui-font': fontStacks[preferences.uiFont],
    '--ui-mono-font': monoStacks[preferences.monoFont], '--ui-mono-size': `${Math.max(10, preferences.monoFontSize * scale)}px`,
    '--pfm-font-size-lg': `${renderedFontSize + 2 * scale}px`, '--pfm-font-size-md': `${renderedFontSize}px`,
    '--pfm-font-size-base': `${renderedFontSize}px`, '--pfm-font-size-sm': `${Math.max(10, (fontSize - 1) * scale)}px`,
    '--pfm-font-size-xs': `${smallFontSize}px`, '--pfm-font-size-2xs': `${Math.max(10, (fontSize - 3) * scale)}px`,
    '--pfm-radius-shell': `${16 * scale}px`, '--pfm-radius-panel': `${12 * scale}px`, '--pfm-radius-control': `${8 * scale}px`,
    '--pfm-focus-ring-width': preferences.enhancedFocus ? '3px' : '2px',
    '--pfm-transition': preferences.motion === 'normal' ? '180ms ease' : '0ms',
  };
}
