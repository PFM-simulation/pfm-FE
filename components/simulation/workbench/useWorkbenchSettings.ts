'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { WorkbenchTab } from './types';
import type {
  VtkCacheCompressionMode,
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
  settings: WorkbenchSettings;
  setKeyboardShortcutsEnabled: (enabled: boolean) => void;
  setShortcutBinding: (action: WorkbenchTab, shortcutKey: WorkbenchShortcutKey | null) => void;
  setVtkCacheCompressionMode: (mode: VtkCacheCompressionMode) => void;
  setVtkCacheRetentionPolicy: (policy: VtkCacheRetentionPolicy) => void;
  setVtkCacheStrategy: (strategy: VtkCacheStrategy) => void;
  setVtkGeometryDetail: (detail: VtkGeometryDetail) => void;
  setVtkIndexedDbCacheSizeGiB: (sizeGiB: VtkIndexedDbCacheSizeGiB) => void;
  setVtkRenderingBackend: (backend: VtkRenderingBackendPreference) => void;
  setVtkRenderResolutionScale: (scale: VtkRenderResolutionScale) => void;
}

/** Owns the in-memory view of browser-local workbench settings and persists accepted edits. */
export function useWorkbenchSettings(): WorkbenchSettingsController {
  const [settings, setSettings] = useState<WorkbenchSettings>(createInitialSettings);
  const settingsRef = useRef(settings);

  useEffect(() => {
    const storedSettings = readWorkbenchSettings();
    settingsRef.current = storedSettings;
    setSettings(storedSettings);
  }, []);

  const updateSettings = useCallback((
    updater: (current: WorkbenchSettings) => WorkbenchSettings,
  ) => {
    const next = updater(settingsRef.current);
    settingsRef.current = next;
    setSettings(next);
    writeWorkbenchSettings(next);
  }, []);

  const setKeyboardShortcutsEnabled = useCallback((enabled: boolean) => {
    updateSettings(current => ({
      ...current,
      keyboardShortcutsEnabled: enabled,
    }));
  }, [updateSettings]);

  const setShortcutBinding = useCallback((
    action: WorkbenchTab,
    shortcutKey: WorkbenchShortcutKey | null,
  ) => {
    updateSettings(current => {
      const shortcutBindings = { ...current.shortcutBindings };
      (Object.keys(shortcutBindings) as WorkbenchTab[]).forEach(existingAction => {
        if (existingAction !== action && shortcutBindings[existingAction] === shortcutKey) {
          shortcutBindings[existingAction] = null;
        }
      });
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

  const setVtkCacheCompressionMode = useCallback((mode: VtkCacheCompressionMode) => {
    updateSettings(current => ({
      ...current,
      vtkCacheCompressionMode: mode,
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
    settings,
    setKeyboardShortcutsEnabled,
    setShortcutBinding,
    setVtkCacheCompressionMode,
    setVtkCacheRetentionPolicy,
    setVtkCacheStrategy,
    setVtkGeometryDetail,
    setVtkIndexedDbCacheSizeGiB,
    setVtkRenderingBackend,
    setVtkRenderResolutionScale,
  };
}
