import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkbenchSettingsContext, useWorkbenchSettingsState } from '@/components/simulation/workbench/useWorkbenchSettings';
import { useWorkbenchKeyboardShortcuts } from '@/components/simulation/workbench/useWorkbenchKeyboardShortcuts';
import { DEFAULT_SHORTCUT_BINDINGS, getWorkbenchShortcutKey, normalizeShortcutBindings } from '@/components/simulation/workbench/workbenchShortcuts';
import { readWorkbenchSettings, WORKBENCH_SETTINGS_STORAGE_KEY } from '@/components/simulation/workbench/workbenchSettingsStorage';
import { parseUIPreferences, serializeUIPreferences } from '@/components/simulation/workbench/preferences/uiPreferenceTransfer';
import { DEFAULT_UI_PREFERENCES } from '@/components/simulation/workbench/preferences/uiPreferences';
import { ShortcutSettings } from '@/components/simulation/workbench/preferences/ShortcutSettings';

afterEach(() => { cleanup(); localStorage.clear(); });

describe('workbench convenience shortcuts', () => {
  it('migrates legacy bindings and UI settings without losing custom assignments or unbindings', () => {
    localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify({
      version: 7, shortcutBindings: { chat: '9', parameters: null, results: '1', nodeMonitoring: '4' },
      uiPreferences: { ...DEFAULT_UI_PREFERENCES, theme: 'dark' },
    }));
    const settings = readWorkbenchSettings();
    expect(settings.shortcutBindings).toEqual({ ...DEFAULT_SHORTCUT_BINDINGS, chat: '9', parameters: null, results: '1' });
    expect(settings.uiPreferences.theme).toBe('dark');
    const migrated = normalizeShortcutBindings({ chat: 'C' });
    expect(migrated.chat).toBe('C');
    expect(migrated.floatingChat).toBeNull();
    expect(new Set(Object.values(DEFAULT_SHORTCUT_BINDINGS)).size).toBe(15);
  });

  it('imports legacy exports and roundtrips all new shortcuts while rejecting invalid versions', () => {
    const serialized = serializeUIPreferences({ language: 'ko', ui: DEFAULT_UI_PREFERENCES,
      keyboardShortcutsEnabled: true, shortcutBindings: DEFAULT_SHORTCUT_BINDINGS });
    expect(parseUIPreferences(serialized).shortcutBindings).toEqual(DEFAULT_SHORTCUT_BINDINGS);
    const legacy = { ...JSON.parse(serialized), version: 1,
      shortcutBindings: { chat: '1', parameters: '2', results: '3', nodeMonitoring: '4' } };
    expect(parseUIPreferences(JSON.stringify(legacy)).shortcutBindings).toEqual(DEFAULT_SHORTCUT_BINDINGS);
    expect(() => parseUIPreferences(JSON.stringify({ ...legacy, version: '1' }))).toThrow();
  });

  it('supports physical keys with Korean input and shifted digits without accepting Ctrl/AltGraph', () => {
    expect(getWorkbenchShortcutKey(new KeyboardEvent('keydown', { key: 'ㅊ', code: 'KeyC', altKey: true }))).toBe('C');
    expect(getWorkbenchShortcutKey(new KeyboardEvent('keydown', { key: '!', code: 'Digit1', altKey: true, shiftKey: true }))).toBe('Shift+1');
    expect(getWorkbenchShortcutKey(new KeyboardEvent('keydown', { key: 'c', altKey: true, ctrlKey: true }))).toBeNull();
    const altGraph = new KeyboardEvent('keydown', { key: 'c', altKey: true });
    vi.spyOn(altGraph, 'getModifierState').mockImplementation(key => key === 'AltGraph');
    expect(getWorkbenchShortcutKey(altGraph)).toBeNull();
  });

  it('rejects duplicate assignments and persists remapping, disabling and resetting', () => {
    const { result } = renderHook(useWorkbenchSettingsState);
    act(() => result.current.setShortcutBinding('floatingChat', '1'));
    expect(result.current.settings.shortcutBindings.floatingChat).toBe('C');
    act(() => result.current.setShortcutBinding('floatingChat', '9'));
    act(() => result.current.setShortcutBinding('analysisProbe', null));
    act(() => result.current.setKeyboardShortcutsEnabled(false));
    expect(readWorkbenchSettings().shortcutBindings.floatingChat).toBe('9');
    expect(readWorkbenchSettings().shortcutBindings.analysisProbe).toBeNull();
    expect(readWorkbenchSettings().keyboardShortcutsEnabled).toBe(false);
    act(() => result.current.resetShortcuts());
    expect(result.current.settings.shortcutBindings).toEqual(DEFAULT_SHORTCUT_BINDINGS);
  });

  it('routes only to enabled owners and ignores typing, composition, repeats and modal/settings surfaces', () => {
    const chat = vi.fn(); const selected = vi.fn(); const hidden = vi.fn();
    function Listener({ enabled, onProbe }: { enabled: boolean; onProbe: () => void }) {
      useWorkbenchKeyboardShortcuts({ enabled, handlers: { analysisProbe: onProbe } });
      return null;
    }
    function Page() {
      useWorkbenchKeyboardShortcuts({ enabled: true, handlers: { floatingChat: chat } });
      return <><input aria-label="input" /><textarea aria-label="textarea" /><div contentEditable data-testid="editable" />
        <Listener enabled onProbe={selected} /><Listener enabled={false} onProbe={hidden} /></>;
    }
    function Harness({ blocked = false }: { blocked?: boolean }) {
      const controller = useWorkbenchSettingsState();
      return <WorkbenchSettingsContext.Provider value={controller}><Page />
        {blocked && <div role="dialog" aria-modal="true" data-state="open" />}
      </WorkbenchSettingsContext.Provider>;
    }
    const view = render(<Harness />);
    const chatKey = { altKey: true, code: 'KeyC', key: 'ㅊ' };
    fireEvent.keyDown(window, chatKey);
    fireEvent.keyDown(window, { altKey: true, shiftKey: true, code: 'Digit3', key: '#' });
    expect(chat).toHaveBeenCalledTimes(1);
    expect(selected).toHaveBeenCalledTimes(1);
    expect(hidden).not.toHaveBeenCalled();
    for (const target of [screen.getByLabelText('input'), screen.getByLabelText('textarea'), screen.getByTestId('editable')]) {
      fireEvent.keyDown(target, chatKey);
    }
    for (const flags of [{ repeat: true }, { isComposing: true }, { ctrlKey: true }, { metaKey: true }]) {
      fireEvent.keyDown(window, { ...chatKey, ...flags });
    }
    view.rerender(<Harness blocked />);
    fireEvent.keyDown(window, chatKey);
    expect(chat).toHaveBeenCalledTimes(1);
    view.rerender(<Harness />);
    const mobileSettings = document.createElement('section');
    mobileSettings.className = 'preferences-page';
    mobileSettings.dataset.uiPreferencesSurface = 'true';
    document.body.append(mobileSettings);
    fireEvent.keyDown(window, chatKey);
    mobileSettings.remove();
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('hides the temporarily unavailable viewer UI action while preserving its binding', () => {
    function Harness() {
      const controller = useWorkbenchSettingsState();
      return <WorkbenchSettingsContext.Provider value={controller}><ShortcutSettings /></WorkbenchSettingsContext.Provider>;
    }
    render(<Harness />);
    expect(screen.getAllByRole('combobox')).toHaveLength(14);
    expect(document.getElementById('preferences-shortcut-viewerUi')).toBeNull();
    expect(normalizeShortcutBindings({ viewerUi: '9' }).viewerUi).toBe('9');
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(3);
    fireEvent.click(screen.getByRole('switch'));
    expect(screen.getAllByRole('combobox').every(control => control.hasAttribute('disabled'))).toBe(true);
  });
});
