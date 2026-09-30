import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_UI_PREFERENCES, normalizeUIPreferences } from '@/components/simulation/workbench/preferences/uiPreferences';
import { calculateAutoUIScale, createUITokens, type UIViewport } from '@/components/simulation/workbench/preferences/uiScale';
import { parseUIPreferences, serializeUIPreferences } from '@/components/simulation/workbench/preferences/uiPreferenceTransfer';
import { DEFAULT_WORKBENCH_SETTINGS, readWorkbenchSettings, WORKBENCH_SETTINGS_STORAGE_KEY } from '@/components/simulation/workbench/workbenchSettingsStorage';
import { useWorkbenchSettings, useWorkbenchSettingsState, useOptionalUIPreferences } from '@/components/simulation/workbench/useWorkbenchSettings';
import { LanguageProvider, useLanguage } from '@/components/providers/LanguageProvider';
import { useContext } from 'react';
import { MotionConfigContext } from 'framer-motion';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';
import { WorkbenchSettingsPage, WorkbenchSettingsDialog } from '@/components/simulation/workbench/WorkbenchSettingsDialog';
import { Button } from '@/components/ui/button';

const navigation = vi.hoisted(() => ({ pathname: '/simulation2' }));
vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));

beforeEach(() => { navigation.pathname = '/simulation2'; });

const makeViewport = (width: number, height: number, devicePixelRatio = 1): UIViewport => ({
  width, height, availableWidth: width, availableHeight: height, devicePixelRatio, coarsePointer: false,
});
const exportData = () => ({ language: 'ko' as const, ui: { ...DEFAULT_UI_PREFERENCES },
  keyboardShortcutsEnabled: true, shortcutBindings: { ...DEFAULT_WORKBENCH_SETTINGS.shortcutBindings } });

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.documentElement.removeAttribute('style');
  document.documentElement.className = '';
  for (const name of Object.keys(document.documentElement.dataset)) delete document.documentElement.dataset[name];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('UI preference migration and transfer boundary', () => {
  it.each([1, 2, 3, 4, 5, 6])('reads legacy version %s without losing valid viewer preferences', version => {
    window.localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify({
      ...DEFAULT_WORKBENCH_SETTINGS, version, vtkIndexedDbCacheSizeGiB: 8, vtkRenderResolutionScale: 0.5,
    }));
    const settings = readWorkbenchSettings();
    expect(settings.uiPreferences).toEqual(DEFAULT_UI_PREFERENCES);
    if (version >= 5) expect(settings.vtkIndexedDbCacheSizeGiB).toBe(8);
    if (version >= 4) expect(settings.vtkRenderResolutionScale).toBe(0.5);
  });

  it('recovers malformed fields individually and unknown storage versions safely', () => {
    expect(normalizeUIPreferences({ theme: 'dark', scale: -1, monoFont: 'url(https://bad)', uiFontSize: null }))
      .toEqual({ ...DEFAULT_UI_PREFERENCES, theme: 'dark' });
    window.localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, '{bad');
    expect(readWorkbenchSettings().uiPreferences).toEqual(DEFAULT_UI_PREFERENCES);
    window.localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, '{"version":999}');
    expect(readWorkbenchSettings().uiPreferences).toEqual(DEFAULT_UI_PREFERENCES);
  });

  it('roundtrips only the allowlisted UI fields', () => {
    const serialized = serializeUIPreferences({ ...exportData(), ui: { ...DEFAULT_UI_PREFERENCES, scale: 1.25 } });
    expect(parseUIPreferences(serialized).ui.scale).toBe(1.25);
    expect(serialized).not.toMatch(/vtk|token|server|simulationId|jobId|apiKey/i);
  });

  it.each(['{', JSON.stringify({ version: 99 }), 'x'.repeat(32_769)])('rejects an invalid transfer file', serialized => {
    expect(() => parseUIPreferences(serialized)).toThrow();
  });

  it('rejects unknown data, invalid values and duplicate shortcuts before applying anything', () => {
    const valid = JSON.parse(serializeUIPreferences(exportData()));
    expect(() => parseUIPreferences(JSON.stringify({ ...valid, token: 'unrelated' }))).toThrow();
    expect(() => parseUIPreferences(JSON.stringify({ ...valid, ui: { ...valid.ui, scale: 3 } }))).toThrow();
    expect(() => parseUIPreferences(JSON.stringify({ ...valid, shortcutBindings: { ...valid.shortcutBindings, results: '1' } }))).toThrow();
  });

  it('reset and import preserve renderer settings and unrelated browser data', async () => {
    window.localStorage.setItem('unrelated-test-data', 'keep');
    const { result } = renderHook(useWorkbenchSettingsState);
    await waitFor(() => expect(result.current.isReady).toBe(true));
    act(() => {
      result.current.setVtkIndexedDbCacheSizeGiB(8);
      result.current.setUIPreference('scale', 1.5);
      result.current.setUIPreference('theme', 'dark');
    });
    act(() => result.current.resetUIPreferences());
    expect(result.current.settings.vtkIndexedDbCacheSizeGiB).toBe(8);
    expect(result.current.settings.uiPreferences.theme).toBe('light');
    act(() => result.current.importUIPreferences(parseUIPreferences(serializeUIPreferences(exportData()))));
    expect(result.current.settings.vtkIndexedDbCacheSizeGiB).toBe(8);
    expect(window.localStorage.getItem('unrelated-test-data')).toBe('keep');
    expect(JSON.parse(window.localStorage.getItem(WORKBENCH_SETTINGS_STORAGE_KEY)!).version).toBe(9);
  });

  it('keeps in-memory controls usable if localStorage rejects writes', async () => {
    const { result } = renderHook(useWorkbenchSettingsState);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    act(() => result.current.setUIPreference('theme', 'dark'));
    expect(result.current.settings.uiPreferences.theme).toBe('dark');
  });
});

describe('light default and IDE-only theme policy', () => {
  function mockSystemTheme(dark: boolean) {
    const darkQuery = Object.assign(new EventTarget(), { matches: dark });
    const coarseQuery = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', vi.fn((query: string) => query === '(prefers-color-scheme: dark)' ? darkQuery : coarseQuery));
    return darkQuery;
  }

  function storeTheme(theme: 'light' | 'system' | 'dark') {
    window.localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify({
      ...DEFAULT_WORKBENCH_SETTINGS, version: 7, uiPreferences: { ...DEFAULT_UI_PREFERENCES, theme },
    }));
  }

  it('starts light on a dark OS and recovers missing or invalid themes as light', () => {
    mockSystemTheme(true);
    render(<UIPreferencesProvider><WorkbenchSettingsPage /></UIPreferencesProvider>);
    fireEvent.click(screen.getByRole('button', { name: '모양' }));
    expect(screen.getByRole('combobox', { name: 'IDE 테마' }).textContent).toBe('밝게');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(normalizeUIPreferences({}).theme).toBe('light');
    expect(normalizeUIPreferences({ theme: 'invalid' }).theme).toBe('light');
  });

  it.each([
    { theme: 'dark' as const, width: 1440 }, { theme: 'system' as const, width: 1440 },
    { theme: 'dark' as const, width: 390 }, { theme: 'system' as const, width: 390 },
  ])('limits saved $theme to the IDE at width $width across navigation and reload', ({ theme, width }) => {
    vi.stubGlobal('innerWidth', width);
    mockSystemTheme(true);
    storeTheme(theme);
    navigation.pathname = '/';
    const surface = <UIPreferencesProvider><span>Page</span></UIPreferencesProvider>;
    const view = render(surface);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');

    navigation.pathname = '/simulation2';
    view.rerender(<UIPreferencesProvider><span>IDE</span></UIPreferencesProvider>);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');

    for (const pathname of ['/', '/research', '/pfm_chat/login', '/simulation2/experiments', '/simulation2/feedback-sheet']) {
      navigation.pathname = pathname;
      view.rerender(<UIPreferencesProvider><span>{pathname}</span></UIPreferencesProvider>);
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(document.documentElement.style.colorScheme).toBe('light');
    }
    expect(JSON.parse(window.localStorage.getItem(WORKBENCH_SETTINGS_STORAGE_KEY)!).uiPreferences.theme).toBe(theme);
    view.unmount();
    navigation.pathname = '/simulation2';
    render(surface);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('follows live OS changes only when system is explicitly selected in the IDE', async () => {
    const media = mockSystemTheme(true);
    function Controls() {
      const { setUIPreference } = useWorkbenchSettings();
      return <><Button onClick={() => setUIPreference('theme', 'system')}>System</Button>
        <Button onClick={() => setUIPreference('theme', 'light')}>Light</Button></>;
    }
    render(<UIPreferencesProvider><Controls /></UIPreferencesProvider>);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'System' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    act(() => { media.matches = false; media.dispatchEvent(new Event('change')); });
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(false));
    act(() => { media.matches = true; media.dispatchEvent(new Event('change')); });
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});

describe('simulation-only preferences', () => {
  function ScopeProbe() {
    const preferences = useOptionalUIPreferences();
    const motion = useContext(MotionConfigContext);
    return <><pre data-testid="effective-preferences">{JSON.stringify(preferences)}</pre>
      <span data-testid="effective-motion">{motion.reducedMotion}</span>
      <Button title="Help">Help</Button></>;
  }

  it('restores public DOM, motion, notifications and native tooltips on exit and reapplies saved IDE settings on return', () => {
    const saved = { ...DEFAULT_UI_PREFERENCES, scale: 1.5 as const, theme: 'dark' as const,
      accent: 'rose' as const, motion: 'off' as const, tooltipsEnabled: false, highContrast: true,
      enhancedFocus: true, headerCompact: true, layoutBounds: true, developerInfo: true,
      showInfoToasts: false, showErrorToasts: false };
    localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify({ ...DEFAULT_WORKBENCH_SETTINGS, version: 8, uiPreferences: saved }));
    document.documentElement.style.setProperty('--unrelated-token', '17px');
    document.documentElement.style.setProperty('--ui-scale', '1.02');
    const view = render(<UIPreferencesProvider><ScopeProbe /></UIPreferencesProvider>);
    expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('1.5');
    expect(screen.getByTestId('effective-motion').textContent).toBe('always');
    expect(screen.getByRole('button', { name: 'Help' }).hasAttribute('title')).toBe(false);
    for (const pathname of ['/', '/introduction', '/research/pfm', '/simulation2/experiments']) {
      navigation.pathname = pathname;
      view.rerender(<UIPreferencesProvider><ScopeProbe /></UIPreferencesProvider>);
      expect(document.documentElement.dataset.uiPreferences).toBeUndefined();
      expect(document.documentElement.dataset.uiAccent).toBeUndefined();
      expect(document.documentElement.dataset.uiMotion).toBeUndefined();
      expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('1.02');
      expect(document.documentElement.style.getPropertyValue('--ui-font')).toBe('');
      expect(document.documentElement.style.getPropertyValue('--unrelated-token')).toBe('17px');
      expect(JSON.parse(screen.getByTestId('effective-preferences').textContent!)).toEqual(DEFAULT_UI_PREFERENCES);
      expect(screen.getByTestId('effective-motion').textContent).toBe('user');
      expect(screen.queryByLabelText('UI debug information')).toBeNull();
      expect(screen.getByRole('button', { name: 'Help' }).getAttribute('title')).toBe('Help');
    }
    navigation.pathname = '/simulation2';
    view.rerender(<UIPreferencesProvider><ScopeProbe /></UIPreferencesProvider>);
    expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('1.5');
    expect(JSON.parse(screen.getByTestId('effective-preferences').textContent!)).toEqual(saved);
    expect(document.documentElement.dataset.uiAccent).toBe('rose');
  });

  it('does not apply stored IDE preferences when entering a public page directly', () => {
    navigation.pathname = '/';
    localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify({ ...DEFAULT_WORKBENCH_SETTINGS, version: 8,
      uiPreferences: { ...DEFAULT_UI_PREFERENCES, scale: 1.5, motion: 'off', developerInfo: true } }));
    render(<UIPreferencesProvider><ScopeProbe /></UIPreferencesProvider>);
    expect(document.documentElement.dataset.uiPreferences).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('');
    expect(screen.getByTestId('effective-motion').textContent).toBe('user');
    expect(screen.queryByLabelText('UI debug information')).toBeNull();
  });

  it('keeps language edits, imports and resets in the current page scope', () => {
    function LanguageControls() {
      const { language, setLanguage } = useLanguage();
      return <><span data-testid="language">{language}</span><button onClick={() => setLanguage('en')}>English</button>
        <button onClick={() => setLanguage('ko')}>Korean</button></>;
    }
    localStorage.setItem('app-language', 'ko');
    const surface = <LanguageProvider><LanguageControls /></LanguageProvider>;
    const view = render(surface);
    fireEvent.click(screen.getByText('English'));
    expect(localStorage.getItem('app-language')).toBe('ko');
    expect(localStorage.getItem('pfm-simulation-language')).toBe('en');
    navigation.pathname = '/research';
    view.rerender(<LanguageProvider><LanguageControls /></LanguageProvider>);
    expect(screen.getByTestId('language').textContent).toBe('ko');
    expect(document.documentElement.lang).toBe('ko');
    fireEvent.click(screen.getByText('English'));
    navigation.pathname = '/simulation2';
    view.rerender(<LanguageProvider><LanguageControls /></LanguageProvider>);
    expect(screen.getByTestId('language').textContent).toBe('en');
    fireEvent.click(screen.getByText('Korean'));
    expect(localStorage.getItem('app-language')).toBe('en');
    expect(localStorage.getItem('pfm-simulation-language')).toBe('ko');
    view.unmount();
    render(surface);
    expect(screen.getByTestId('language').textContent).toBe('ko');
  });
});

describe('responsive control sizes', () => {
  it.each([[1280, 720, 0.88], [1366, 768, 0.9], [1440, 900, 0.95], [1920, 1080, 1], [2560, 1440, 1.08], [3840, 2160, 1.2]])(
    'reserves workspace with Auto at %s × %s (scale %s)', (width, height, expectedScale) => {
      const viewport = makeViewport(width, height);
      const scale = calculateAutoUIScale(viewport);
      const tokens = createUITokens({ ...DEFAULT_UI_PREFERENCES }, viewport);
      expect(scale).toBe(expectedScale);
      expect(parseFloat(tokens['--control-height'])).toBeCloseTo((width <= 1366 ? 34 : 40) * expectedScale);
      expect(parseFloat(tokens['--font-size-ui'])).toBeCloseTo(14 * expectedScale);
      expect(parseFloat(tokens['--font-size-small'])).toBeCloseTo(12 * expectedScale);
      if (height <= 768) {
        expect(parseFloat(tokens['--toolbar-button-size'])).toBeLessThanOrEqual(36);
        expect(parseFloat(tokens['--header-height'])).toBeLessThanOrEqual(44);
      }
    });
  it.each([0.88, 0.9, 0.95, 1.08, 1.2])('keeps chrome proportions at scale %s, including rem-based widths', (scale) => {
    const viewport = makeViewport(1920, 1080);
    const base = createUITokens({ ...DEFAULT_UI_PREFERENCES, scale: 1 }, viewport);
    const scaled = createUITokens({ ...DEFAULT_UI_PREFERENCES, scale }, viewport);
    // Root rem lengths, control heights, text, icons, gaps and corners must follow the same ratio.
    expect(Number(scaled['--ui-scale']) * Number(scaled['--ui-text-factor'])).toBeCloseTo(scale);
    for (const key of ['--control-height', '--icon-size', '--font-size-ui', '--font-size-small', '--ui-mono-size',
      '--spacing-xs', '--spacing-sm', '--spacing-md', '--spacing-lg', '--header-height', '--tab-height',
      '--pfm-font-size-sm', '--pfm-radius-shell', '--pfm-radius-panel', '--pfm-radius-control']) {
      expect(parseFloat(scaled[key]) / parseFloat(base[key]), key).toBeCloseTo(scale);
    }
  });

  it('retains readable text at the smallest manual font and scale', () => {
    const tokens = createUITokens({ ...DEFAULT_UI_PREFERENCES, scale: 0.8, uiFontSize: 12, monoFontSize: 11 }, makeViewport(1280, 720));
    expect(parseFloat(tokens['--font-size-ui'])).toBeGreaterThanOrEqual(11);
    expect(parseFloat(tokens['--font-size-small'])).toBeGreaterThanOrEqual(10);
    expect(parseFloat(tokens['--ui-mono-size'])).toBeGreaterThanOrEqual(10);
  });

  it('distinguishes density, manual scale, browser zoom and touch targets', () => {
    const viewport = makeViewport(1366, 768, 2);
    const compact = createUITokens({ ...DEFAULT_UI_PREFERENCES, scale: 1.25, density: 'compact' }, viewport);
    const comfortable = createUITokens({ ...DEFAULT_UI_PREFERENCES, scale: 1.25, density: 'comfortable' }, viewport);
    expect(compact['--font-size-ui']).toBe(comfortable['--font-size-ui']);
    expect(compact['--control-height']).toBe(comfortable['--control-height']);
    expect(parseFloat(compact['--spacing-md'])).toBeLessThan(parseFloat(comfortable['--spacing-md']));
    expect(compact['--ui-scale']).toBe('1.25');
    expect(calculateAutoUIScale(makeViewport(390, 844, 3))).toBe(1);
    expect(calculateAutoUIScale(makeViewport(932, 430, 3))).toBe(1);
    const touch = createUITokens({ ...DEFAULT_UI_PREFERENCES, scale: 0.8, density: 'compact' }, { ...viewport, coarsePointer: true });
    expect(parseFloat(touch['--click-target'])).toBeGreaterThanOrEqual(44);
    expect(parseFloat(touch['--control-height'])).toBeLessThan(44);
  });

  it('uses the constrained height and visible viewport without multiplying DPR', () => {
    expect(calculateAutoUIScale(makeViewport(2560, 720))).toBe(0.88);
    expect(calculateAutoUIScale({ ...makeViewport(2560, 1440), availableHeight: 768 })).toBe(0.9);
    expect(calculateAutoUIScale(makeViewport(1366, 768, 2))).toBe(calculateAutoUIScale(makeViewport(1366, 768, 1)));
  });
});

describe('preferences interaction and shared state', () => {
  it('opens the desktop dialog and replaces only the selected category content', async () => {
    const view = render(<UIPreferencesProvider><WorkbenchSettingsDialog /></UIPreferencesProvider>);
    fireEvent.click(screen.getByRole('button', { name: '환경설정' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: '표시 언어' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'UI 배율' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '모양' }));
    expect(screen.getByRole('button', { name: '모양' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('combobox', { name: 'UI 배율' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: '표시 언어' })).toBeNull();
    expect(screen.getByRole('heading', { name: '글꼴', level: 3 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    view.unmount();
  });

  it('filters navigation, highlights results, and preserves edited values when navigating back', () => {
    const view = render(<UIPreferencesProvider><WorkbenchSettingsPage /></UIPreferencesProvider>);
    const body = view.container.querySelector('.preferences-body')!;
    expect(body.getAttribute('data-mobile-detail')).toBe('false');
    fireEvent.change(screen.getByRole('textbox', { name: '설정 검색' }), { target: { value: 'scale' } });
    expect(screen.queryByRole('button', { name: '레이아웃' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '모양' }));
    expect(body.getAttribute('data-mobile-detail')).toBe('true');
    expect(view.container.querySelector('[data-preference-key="scale"]')?.getAttribute('data-search-match')).toBe('true');
    expect(view.container.querySelector('[data-preference-key="accent"]')?.getAttribute('data-search-match')).toBeNull();
    const scale = screen.getByRole('spinbutton', { name: '직접 지정 (%)' });
    fireEvent.change(scale, { target: { value: '90' } });
    fireEvent.blur(scale);
    fireEvent.click(screen.getByRole('button', { name: '카테고리 목록' }));
    expect(body.getAttribute('data-mobile-detail')).toBe('false');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '모양' }));
    fireEvent.click(screen.getByRole('button', { name: '검색 지우기' }));
    fireEvent.click(screen.getByRole('button', { name: '일반' }));
    fireEvent.click(screen.getByRole('button', { name: '모양' }));
    expect(screen.getByRole('spinbutton', { name: '직접 지정 (%)' }).getAttribute('value')).toBe('90');
    fireEvent.change(screen.getByRole('textbox', { name: '설정 검색' }), { target: { value: 'no-such-setting' } });
    expect(screen.getByRole('status').textContent).toBe('일치하는 설정이 없습니다.');
    expect(screen.queryByRole('combobox', { name: 'UI 배율' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '검색 지우기' }));
    expect(screen.getByRole('button', { name: '모양' }).getAttribute('aria-current')).toBe('page');
  });

  it('applies global tokens, restores them after remount, and shares one settings snapshot', async () => {
    function Controls() {
      const first = useWorkbenchSettings();
      const second = useWorkbenchSettings();
      return <><Button onClick={() => first.setUIPreference('scale', 1.25)}>Scale</Button>
        <Button onClick={() => first.setUIPreference('theme', 'dark')}>Theme</Button><output>{String(second.settings.uiPreferences.scale)}</output></>;
    }
    const view = render(<UIPreferencesProvider><Controls /></UIPreferencesProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Scale' }));
    fireEvent.click(screen.getByRole('button', { name: 'Theme' }));
    expect(screen.getByRole('status').textContent).toBe('1.25');
    expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('1.25');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    view.unmount();
    render(<UIPreferencesProvider><Controls /></UIPreferencesProvider>);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('1.25'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
