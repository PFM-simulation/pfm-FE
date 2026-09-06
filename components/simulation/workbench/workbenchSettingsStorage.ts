'use client';

import type { WorkbenchTab } from './types';
import { DEFAULT_UI_PREFERENCES, normalizeUIPreferences, type UIPreferences } from './preferences/uiPreferences';
import {
  DEFAULT_VTK_CACHE_COMPRESSION_MODE,
  DEFAULT_VTK_CACHE_RETENTION_POLICY,
  DEFAULT_VTK_CACHE_STRATEGY,
  DEFAULT_VTK_INDEXED_DB_CACHE_SIZE_GIB,
  VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB,
  normalizeVtkCacheCompressionMode,
  normalizeVtkCacheRetentionPolicy,
  normalizeVtkCacheStrategy,
  type VtkCacheCompressionMode,
  type VtkCacheRetentionPolicy,
  type VtkCacheStrategy,
  type VtkIndexedDbCacheSizeGiB,
} from '@/components/simulation/viewer/vtkCachePreferences';
import {
  DEFAULT_VTK_GEOMETRY_DETAIL,
  DEFAULT_VTK_RENDERING_BACKEND_PREFERENCE,
  DEFAULT_VTK_RENDER_RESOLUTION_SCALE,
  normalizeVtkGeometryDetail,
  normalizeVtkRenderingBackendPreference,
  normalizeVtkRenderResolutionScale,
  type VtkGeometryDetail,
  type VtkRenderingBackendPreference,
  type VtkRenderResolutionScale,
} from '@/components/simulation/viewer/vtkRenderingPreferences';

export const WORKBENCH_SHORTCUT_KEYS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
] as const;

export type WorkbenchShortcutKey = (typeof WORKBENCH_SHORTCUT_KEYS)[number];
export type WorkbenchShortcutBindings = Record<WorkbenchTab, WorkbenchShortcutKey | null>;

export interface WorkbenchSettings {
  uiPreferences: UIPreferences;
  keyboardShortcutsEnabled: boolean;
  shortcutBindings: WorkbenchShortcutBindings;
  vtkCacheCompressionMode: VtkCacheCompressionMode;
  vtkCacheRetentionPolicy: VtkCacheRetentionPolicy;
  vtkCacheStrategy: VtkCacheStrategy;
  vtkGeometryDetail: VtkGeometryDetail;
  vtkIndexedDbCacheSizeGiB: VtkIndexedDbCacheSizeGiB;
  vtkRenderingBackend: VtkRenderingBackendPreference;
  vtkRenderResolutionScale: VtkRenderResolutionScale;
}

interface WorkbenchSettingsPayload extends WorkbenchSettings {
  version: 7;
}

export const WORKBENCH_SETTINGS_STORAGE_KEY = 'pfm-workbench-settings-v1';

const DEFAULT_SHORTCUT_BINDINGS: WorkbenchShortcutBindings = {
  chat: '1',
  parameters: '2',
  results: '3',
  nodeMonitoring: '4',
};

export const DEFAULT_WORKBENCH_SETTINGS: Readonly<WorkbenchSettings> = {
  uiPreferences: { ...DEFAULT_UI_PREFERENCES },
  keyboardShortcutsEnabled: true,
  shortcutBindings: DEFAULT_SHORTCUT_BINDINGS,
  vtkCacheCompressionMode: DEFAULT_VTK_CACHE_COMPRESSION_MODE,
  vtkCacheRetentionPolicy: DEFAULT_VTK_CACHE_RETENTION_POLICY,
  vtkCacheStrategy: DEFAULT_VTK_CACHE_STRATEGY,
  vtkGeometryDetail: DEFAULT_VTK_GEOMETRY_DETAIL,
  vtkIndexedDbCacheSizeGiB: DEFAULT_VTK_INDEXED_DB_CACHE_SIZE_GIB,
  vtkRenderingBackend: DEFAULT_VTK_RENDERING_BACKEND_PREFERENCE,
  vtkRenderResolutionScale: DEFAULT_VTK_RENDER_RESOLUTION_SCALE,
};

function createDefaultWorkbenchSettings(): WorkbenchSettings {
  return {
    ...DEFAULT_WORKBENCH_SETTINGS,
    shortcutBindings: { ...DEFAULT_SHORTCUT_BINDINGS },
    uiPreferences: { ...DEFAULT_UI_PREFERENCES },
  };
}

function isShortcutKey(value: unknown): value is WorkbenchShortcutKey {
  return typeof value === 'string'
    && WORKBENCH_SHORTCUT_KEYS.some(shortcutKey => shortcutKey === value);
}

function isVtkIndexedDbCacheSizeGiB(value: unknown): value is VtkIndexedDbCacheSizeGiB {
  return typeof value === 'number'
    && VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB.some(sizeGiB => sizeGiB === value);
}

function normalizeShortcutBindings(value: unknown): WorkbenchShortcutBindings {
  const defaults = createDefaultWorkbenchSettings().shortcutBindings;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults;

  const candidate = value as Partial<Record<WorkbenchTab, unknown>>;
  const usedKeys = new Set<WorkbenchShortcutKey>();
  const normalized = {} as WorkbenchShortcutBindings;
  (Object.keys(defaults) as WorkbenchTab[]).forEach(action => {
    const shortcutKey = candidate[action];
    if (shortcutKey === null) {
      normalized[action] = null;
      return;
    }
    if (isShortcutKey(shortcutKey) && !usedKeys.has(shortcutKey)) {
      normalized[action] = shortcutKey;
      usedKeys.add(shortcutKey);
      return;
    }

    const defaultKey = defaults[action];
    normalized[action] = defaultKey !== null && !usedKeys.has(defaultKey)
      ? defaultKey
      : null;
    if (normalized[action] !== null) usedKeys.add(normalized[action]);
  });

  return normalized;
}

/** Reads browser-profile workbench settings and safely falls back from malformed storage. */
export function readWorkbenchSettings(): WorkbenchSettings {
  const fallback = createDefaultWorkbenchSettings();
  if (typeof window === 'undefined') return fallback;

  try {
    const serialized = window.localStorage.getItem(WORKBENCH_SETTINGS_STORAGE_KEY);
    if (!serialized) return fallback;

    const parsed: unknown = JSON.parse(serialized);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;

    const candidate = parsed as Partial<WorkbenchSettings> & { version?: unknown };
    if (
      candidate.version !== 1
      && candidate.version !== 2
      && candidate.version !== 3
      && candidate.version !== 4
      && candidate.version !== 5
      && candidate.version !== 6
      && candidate.version !== 7
    ) {
      return fallback;
    }

    return {
      uiPreferences: normalizeUIPreferences(candidate.version === 7 ? candidate.uiPreferences : undefined),
      keyboardShortcutsEnabled: typeof candidate.keyboardShortcutsEnabled === 'boolean'
        ? candidate.keyboardShortcutsEnabled
        : fallback.keyboardShortcutsEnabled,
      shortcutBindings: normalizeShortcutBindings(candidate.shortcutBindings),
      vtkCacheCompressionMode: candidate.version >= 6
        ? normalizeVtkCacheCompressionMode(candidate.vtkCacheCompressionMode)
        : DEFAULT_VTK_CACHE_COMPRESSION_MODE,
      vtkCacheRetentionPolicy: candidate.version === 3
        || candidate.version === 4
        || candidate.version === 5
        || candidate.version >= 6
        ? normalizeVtkCacheRetentionPolicy(candidate.vtkCacheRetentionPolicy)
        : DEFAULT_VTK_CACHE_RETENTION_POLICY,
      vtkCacheStrategy: candidate.version === 2
        || candidate.version === 3
        || candidate.version === 4
        || candidate.version === 5
        || candidate.version >= 6
        ? normalizeVtkCacheStrategy(candidate.vtkCacheStrategy)
        : DEFAULT_VTK_CACHE_STRATEGY,
      vtkGeometryDetail: candidate.version >= 4
        ? normalizeVtkGeometryDetail(candidate.vtkGeometryDetail)
        : DEFAULT_VTK_GEOMETRY_DETAIL,
      vtkIndexedDbCacheSizeGiB: candidate.version >= 5
        && isVtkIndexedDbCacheSizeGiB(candidate.vtkIndexedDbCacheSizeGiB)
        ? candidate.vtkIndexedDbCacheSizeGiB
        : DEFAULT_VTK_INDEXED_DB_CACHE_SIZE_GIB,
      vtkRenderingBackend: candidate.version >= 4
        ? normalizeVtkRenderingBackendPreference(candidate.vtkRenderingBackend)
        : DEFAULT_VTK_RENDERING_BACKEND_PREFERENCE,
      vtkRenderResolutionScale: candidate.version >= 4
        ? normalizeVtkRenderResolutionScale(candidate.vtkRenderResolutionScale)
        : DEFAULT_VTK_RENDER_RESOLUTION_SCALE,
    };
  } catch {
    return fallback;
  }
}

/** Writes settings only to the current browser profile. */
export function writeWorkbenchSettings(settings: WorkbenchSettings): void {
  if (typeof window === 'undefined') return;

  const payload: WorkbenchSettingsPayload = {
    version: 7,
    ...settings,
    shortcutBindings: { ...settings.shortcutBindings },
  };

  try {
    window.localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Browser privacy and quota restrictions must not prevent in-memory settings from working.
  }
}
