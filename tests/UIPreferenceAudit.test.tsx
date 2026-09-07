import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { GlobalUITooltip } from '@/components/ui/GlobalUITooltip';
import { useWorkbenchSettingsState } from '@/components/simulation/workbench/useWorkbenchSettings';
import { readWorkbenchSize, writeWorkbenchSize } from '@/components/simulation/workbench/workbenchLayoutStorage';
import { createUITokens } from '@/components/simulation/workbench/preferences/uiScale';
import { DEFAULT_UI_PREFERENCES } from '@/components/simulation/workbench/preferences/uiPreferences';

afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); });

it('reset and import take priority over dragged panel widths, even when setting values are unchanged', () => {
  const { result } = renderHook(useWorkbenchSettingsState);
  writeWorkbenchSize('contextWidth', 470);
  writeWorkbenchSize('sidebarWidth', 410);
  writeWorkbenchSize('jobLogHeight', 510);
  act(() => result.current.resetUIPreferences());
  expect(readWorkbenchSize('contextWidth')).toBeNull();
  expect(readWorkbenchSize('sidebarWidth')).toBeNull();
  expect(readWorkbenchSize('jobLogHeight')).toBe(510);
  writeWorkbenchSize('contextWidth', 470);
  act(() => result.current.importUIPreferences({
    format: 'pfm-ui-preferences', version: 2, language: 'ko', ui: { ...DEFAULT_UI_PREFERENCES },
    keyboardShortcutsEnabled: true, shortcutBindings: result.current.settings.shortcutBindings,
  }));
  expect(readWorkbenchSize('contextWidth')).toBe(330);
  writeWorkbenchSize('contextWidth', 470);
  act(() => result.current.setUIPreference('rightPanelWidth', 330));
  expect(readWorkbenchSize('contextWidth')).toBe(330);
});

it('native titles obey tooltip delay/disable and are restored when leaving', () => {
  vi.useFakeTimers();
  const surface = (enabled: boolean) => <><GlobalUITooltip enabled={enabled} delay={500} />
    <button title="Native guidance">Control</button></>;
  const view = render(surface(true));
  const target = screen.getByRole('button');
  fireEvent.pointerOver(target);
  expect(target.hasAttribute('title')).toBe(false);
  act(() => vi.advanceTimersByTime(499));
  expect(screen.queryByRole('tooltip')).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole('tooltip').textContent).toBe('Native guidance');
  fireEvent.pointerOut(target);
  expect(target.title).toBe('Native guidance');
  view.rerender(surface(false));
  fireEvent.pointerOver(target);
  act(() => vi.advanceTimersByTime(1000));
  expect(target.hasAttribute('title')).toBe(false);
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.pointerOut(target);
  expect(target.title).toBe('Native guidance');
});

it('compact header, font and density tokens have separate visible effects', () => {
  const viewport = { width: 1920, height: 1080, availableWidth: 1920, availableHeight: 1080, devicePixelRatio: 1, coarsePointer: false };
  const base = createUITokens({ ...DEFAULT_UI_PREFERENCES, scale: 1 }, viewport);
  const changed = createUITokens({ ...DEFAULT_UI_PREFERENCES, scale: 1, headerCompact: true, uiFontSize: 20, density: 'comfortable', largeControls: true }, viewport);
  expect(base['--header-height']).toBe('48px');
  expect(changed['--header-height']).toBe('40px');
  expect(changed['--font-size-ui']).toBe('20px');
  expect(changed['--spacing-sm']).toBe('9.6px');
  expect(changed['--click-target']).toBe('44px');
});

it('does not restore stale native help after a control changes state while hovered', () => {
  vi.useFakeTimers();
  const surface = (title: string) => <><GlobalUITooltip enabled delay={500} /><button title={title}>Run status</button></>;
  const view = render(surface('Running'));
  const target = screen.getByRole('button');
  fireEvent.pointerOver(target);
  view.rerender(surface('Completed'));
  fireEvent.pointerOut(target);
  expect(target.title).toBe('Completed');
});
