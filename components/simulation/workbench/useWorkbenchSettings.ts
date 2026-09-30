'use client';

import { setVisualizationTransferGzip } from '@/lib/api/visualizationTransferSettings';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_UI_PREFERENCES, isUIPreferenceValue, type UIPreferences } from './preferences/uiPreferences';
import type { UIPreferenceExport } from './preferences/uiPreferenceTransfer';
import { resetWorkbenchPanelWidths, writeWorkbenchSize, WORKBENCH_PANEL_WIDTHS_CHANGED } from './workbenchLayoutStorage';

import type { WorkbenchShortcutAction } from './workbenchShortcuts';
import type {
  VtkCacheRetentionPolicy,
  VtkCacheStrategy,
  VtkIndexedDbCacheSizeGiB,
} from '@/components/simulation/viewer/vtkCachePreferences';
import type {
  VtkGeometryDetail,
  VtkRenderingBackendPreference,
  VtkRenderResolutionScale,
} from '@/components/simulation/viewer/vtkRenderingPreferences';
import {
  DEFAULT_WORKBENCH_SETTINGS,
  readWorkbenchSettings,
  writeWorkbenchSettings,
  WORKBENCH_SETTINGS_STORAGE_KEY,
  type WorkbenchSettings,
  type WorkbenchShortcutKey,
} from './workbenchSettingsStorage';

function createInitialSettings(): WorkbenchSettings {
  return {
    ...DEFAULT_WORKBENCH_SETTINGS,
    shortcutBindings: { ...DEFAULT_WORKBENCH_SETTINGS.shortcutBindings },
  };
}

export interface WorkbenchSettingsController {
  isReady: boolean;
  settings: WorkbenchSettings;
  setUIPreference: <Key extends keyof UIPreferences>(key: Key, value: UIPreferences[Key]) => void;
  resetUIPreferences: () => void;
  importUIPreferences: (preferences: UIPreferenceExport) => void;
  resetShortcuts: () => void;
  setKeyboardShortcutsEnabled: (enabled: boolean) => void;
  setShortcutBinding: (action: WorkbenchShortcutAction, shortcutKey: WorkbenchShortcutKey | null) => void;
  setVtkTransferGzip: (enabled: boolean) => void;
  setVtkCacheRetentionPolicy: (policy: VtkCacheRetentionPolicy) => void;
  setVtkCacheStrategy: (strategy: VtkCacheStrategy) => void;
  setVtkGeometryDetail: (detail: VtkGeometryDetail) => void;
  setVtkIndexedDbCacheSizeGiB: (sizeGiB: VtkIndexedDbCacheSizeGiB) => void;
  setVtkRenderingBackend: (backend: VtkRenderingBackendPreference) => void;
  setVtkRenderResolutionScale: (scale: VtkRenderResolutionScale) => void;
}

/** Owns the in-memory view of browser-local workbench settings and persists accepted edits. */
export function useWorkbenchSettingsState(): WorkbenchSettingsController {
  const [settings, setSettings] = useState<WorkbenchSettings>(createInitialSettings);
  const [isReady, setIsReady] = useState(false);
  const settingsRef = useRef(settings);

  useEffect(() => {
    const storedSettings = readWorkbenchSettings();
    setVisualizationTransferGzip(storedSettings.vtkTransferGzip);
    settingsRef.current = storedSettings;
    setSettings(storedSettings);
    setIsReady(true);
    const syncStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== WORKBENCH_SETTINGS_STORAGE_KEY) return;
      const next = readWorkbenchSettings();
      setVisualizationTransferGzip(next.vtkTransferGzip);
      settingsRef.current = next;
      setSettings(next);
    };
    window.addEventListener('storage', syncStorage);
    return () => window.removeEventListener('storage', syncStorage);
  }, []);

  const updateSettings = useCallback((updater: (current: WorkbenchSettings) => WorkbenchSettings) => {
    const next = updater(settingsRef.current);
    settingsRef.current = next;
    setSettings(next);
    writeWorkbenchSettings(next);
  }, []);

  const setUIPreference = useCallback(<Key extends keyof UIPreferences>(key: Key, value: UIPreferences[Key]) => {
    if (!isUIPreferenceValue(key, value)) return;
    if (key === 'sidebarWidth' || key === 'rightPanelWidth') {
      writeWorkbenchSize(key === 'sidebarWidth' ? 'sidebarWidth' : 'contextWidth', value as number);
      window.dispatchEvent(new Event(WORKBENCH_PANEL_WIDTHS_CHANGED));
    }
    updateSettings(current => ({ ...current, uiPreferences: { ...current.uiPreferences, [key]: value } }));
  }, [updateSettings]);

  const resetShortcuts = useCallback(() => {
    updateSettings(current => ({ ...current, keyboardShortcutsEnabled: true,
      shortcutBindings: { ...DEFAULT_WORKBENCH_SETTINGS.shortcutBindings } }));
  }, [updateSettings]);

  const resetUIPreferences = useCallback(() => {
    resetWorkbenchPanelWidths();
    updateSettings(current => ({ ...current, uiPreferences: { ...DEFAULT_UI_PREFERENCES },
      keyboardShortcutsEnabled: true, shortcutBindings: { ...DEFAULT_WORKBENCH_SETTINGS.shortcutBindings } }));
  }, [updateSettings]);

  const importUIPreferences = useCallback((preferences: UIPreferenceExport) => {
    writeWorkbenchSize('sidebarWidth', preferences.ui.sidebarWidth);
    writeWorkbenchSize('contextWidth', preferences.ui.rightPanelWidth);
    window.dispatchEvent(new Event(WORKBENCH_PANEL_WIDTHS_CHANGED));
    updateSettings(current => ({ ...current, uiPreferences: { ...preferences.ui },
      keyboardShortcutsEnabled: preferences.keyboardShortcutsEnabled,
      shortcutBindings: { ...preferences.shortcutBindings } }));
  }, [updateSettings]);

  const setKeyboardShortcutsEnabled = useCallback((enabled: boolean) => {
    updateSettings(current => ({
      ...current,
      keyboardShortcutsEnabled: enabled,
    }));
  }, [updateSettings]);

  const setShortcutBinding = useCallback((
    action: WorkbenchShortcutAction,
    shortcutKey: WorkbenchShortcutKey | null,
  ) => {
    updateSettings(current => {
      const shortcutBindings = { ...current.shortcutBindings };
      if (shortcutKey !== null && Object.entries(shortcutBindings).some(
        ([existingAction, binding]) => existingAction !== action && binding === shortcutKey,
      )) return current;
      shortcutBindings[action] = shortcutKey;

      return {
        ...current,
        shortcutBindings,
      };
    });
  }, [updateSettings]);

  const setVtkIndexedDbCacheSizeGiB = useCallback((sizeGiB: VtkIndexedDbCacheSizeGiB) => {
    updateSettings(current => ({
      ...current,
      vtkIndexedDbCacheSizeGiB: sizeGiB,
    }));
  }, [updateSettings]);

  const setVtkTransferGzip = useCallback((enabled: boolean) => {
    updateSettings(current => ({
      ...current,
      vtkTransferGzip: enabled,
    }));
  }, [updateSettings]);

  const setVtkCacheStrategy = useCallback((strategy: VtkCacheStrategy) => {
    updateSettings(current => ({
      ...current,
      vtkCacheStrategy: strategy,
    }));
  }, [updateSettings]);

  const setVtkCacheRetentionPolicy = useCallback((policy: VtkCacheRetentionPolicy) => {
    updateSettings(current => ({
      ...current,
      vtkCacheRetentionPolicy: policy,
    }));
  }, [updateSettings]);

  const setVtkRenderingBackend = useCallback((backend: VtkRenderingBackendPreference) => {
    updateSettings(current => ({
      ...current,
      vtkRenderingBackend: backend,
    }));
  }, [updateSettings]);

  const setVtkGeometryDetail = useCallback((detail: VtkGeometryDetail) => {
    updateSettings(current => ({
      ...current,
      vtkGeometryDetail: detail,
    }));
  }, [updateSettings]);

  const setVtkRenderResolutionScale = useCallback((scale: VtkRenderResolutionScale) => {
    updateSettings(current => ({
      ...current,
      vtkRenderResolutionScale: scale,
    }));
  }, [updateSettings]);

  return {
    isReady,
    setUIPreference,
    resetUIPreferences,
    importUIPreferences,
    resetShortcuts,
    settings,
    setKeyboardShortcutsEnabled,
    setShortcutBinding,
    setVtkTransferGzip,
    setVtkCacheRetentionPolicy,
    setVtkCacheStrategy,
    setVtkGeometryDetail,
    setVtkIndexedDbCacheSizeGiB,
    setVtkRenderingBackend,
    setVtkRenderResolutionScale,
  };
}

export const WorkbenchSettingsContext = createContext<WorkbenchSettingsController | null>(null);

/** All consumers share the provider's snapshot; this hook never creates another storage owner. */
export function useWorkbenchSettings(): WorkbenchSettingsController {
  const controller = useContext(WorkbenchSettingsContext);
  if (!controller) throw new Error('useWorkbenchSettings requires UIPreferencesProvider');
  return controller;
}

export function useOptionalUIPreferences(): UIPreferences {
  return useContext(WorkbenchSettingsContext)?.settings.uiPreferences ?? DEFAULT_UI_PREFERENCES;
}
