import { expect, it } from 'vitest';
import { getResponsiveLayout } from '@/components/simulation/workbench/preferences/responsiveLayout';
import { createUITokens } from '@/components/simulation/workbench/preferences/uiScale';
import { DEFAULT_UI_PREFERENCES } from '@/components/simulation/workbench/preferences/uiPreferences';
import { DEFAULT_VTK_COLOR_LEGEND_LAYOUT, getMobileColorLegendLayout, getResponsiveColorLegendLayout } from '@/components/simulation/viewer/vtkColorMaps';

it.each([
  [320,568,'small-mobile'], [360,640,'small-mobile'], [375,667,'mobile'], [390,844,'mobile'],
  [412,915,'mobile'], [430,932,'mobile'], [600,900,'large-mobile'], [768,1024,'tablet'],
  [932,430,'large-mobile'], [1024,768,'compact'], [1280,720,'compact'], [1366,768,'compact'], [1920,1080,'desktop'],
] as const)('classifies %s × %s without turning laptops into phone navigation', (width, height, layout) => {
  expect(getResponsiveLayout(width, height)).toBe(layout);
  const tokens = createUITokens(DEFAULT_UI_PREFERENCES, { width, height, availableWidth: width, availableHeight: height, devicePixelRatio: 1, coarsePointer: width <= 768 });
  expect(parseFloat(tokens['--font-size-title'])).toBeGreaterThan(parseFloat(tokens['--font-size-control']));
  if (width < 768) {
    expect(tokens['--control-height']).toBe('34px');
    expect(tokens['--input-height']).toBe('36px');
    expect(tokens['--click-target']).toBe('44px');
    expect(tokens['--avatar-size']).toBe('28px');
    expect(tokens['--ui-bottom-navigation-height']).not.toBe('0px');
  }
  if (layout === 'compact' || layout === 'desktop') expect(tokens['--ui-bottom-navigation-height']).toBe('0px');
});

it.each([320, 360, 430, 768, 1366, 1920])('reserves the legend settings button at %s px', width => {
  const layout = getResponsiveColorLegendLayout(DEFAULT_VTK_COLOR_LEGEND_LAYOUT, { width, height: 400, rasterScale: 1 });
  expect((layout.left + layout.width) * width + 52).toBeLessThanOrEqual(width + .01);
  expect(layout.width * width).toBeCloseTo(Math.min(112, Math.max(72, width * 0.1)) * 0.66);
});

it.each([320, 360, 390, 430, 600])('uses 66% of the previous horizontal legend width at %s px', width => {
  const layout = getMobileColorLegendLayout({ width, height: 640, rasterScale: 1 });
  expect(layout.width * width).toBeCloseTo(Math.min(260, Math.max(100, width - 104)) * 0.66);
});
