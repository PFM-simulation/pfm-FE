'use client';

import { WORKBENCH_SETTINGS_STORAGE_KEY, setVisualizationTransferGzip } from '@/lib/api/visualizationTransferSettings';
export { WORKBENCH_SETTINGS_STORAGE_KEY } from '@/lib/api/visualizationTransferSettings';

import { DEFAULT_SHORTCUT_BINDINGS, normalizeShortcutBindings, type WorkbenchShortcutBindings } from './workbenchShortcuts';
export { WORKBENCH_SHORTCUT_KEYS, type WorkbenchShortcutKey, type WorkbenchShortcutBindings } from './workbenchShortcuts';
import { DEFAULT_UI_PREFERENCES, normalizeUIPreferences, type UIPreferences } from './preferences/uiPreferences';
import {
  DEFAULT_VTK_CACHE_RETENTION_POLICY,
  DEFAULT_VTK_CACHE_STRATEGY,
  DEFAULT_VTK_INDEXED_DB_CACHE_SIZE_GIB,
  VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB,
  normalizeVtkCacheRetentionPolicy,
  normalizeVtkCacheStrategy,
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

export interface WorkbenchSettings {
  uiPreferences: UIPreferences;
  keyboardShortcutsEnabled: boolean;
  shortcutBindings: WorkbenchShortcutBindings;
  vtkTransferGzip: boolean;
  vtkCacheRetentionPolicy: VtkCacheRetentionPolicy;
  vtkCacheStrategy: VtkCacheStrategy;
  vtkGeometryDetail: VtkGeometryDetail;
  vtkIndexedDbCacheSizeGiB: VtkIndexedDbCacheSizeGiB;
  vtkRenderingBackend: VtkRenderingBackendPreference;
  vtkRenderResolutionScale: VtkRenderResolutionScale;
}

interface WorkbenchSettingsPayload extends WorkbenchSettings {
  version: 9;
}

export const DEFAULT_WORKBENCH_SETTINGS: Readonly<WorkbenchSettings> = {
  uiPreferences: { ...DEFAULT_UI_PREFERENCES },
  keyboardShortcutsEnabled: true,
  shortcutBindings: DEFAULT_SHORTCUT_BINDINGS,
  vtkTransferGzip: true,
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

function isVtkIndexedDbCacheSizeGiB(value: unknown): value is VtkIndexedDbCacheSizeGiB {
  return typeof value === 'number'
    && VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB.some(sizeGiB => sizeGiB === value);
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
      && candidate.version !== 8
      && candidate.version !== 9
    ) {
      return fallback;
    }

    return {
      uiPreferences: normalizeUIPreferences(candidate.version >= 7 ? candidate.uiPreferences : undefined),
      keyboardShortcutsEnabled: typeof candidate.keyboardShortcutsEnabled === 'boolean'
        ? candidate.keyboardShortcutsEnabled
        : fallback.keyboardShortcutsEnabled,
      shortcutBindings: normalizeShortcutBindings(candidate.shortcutBindings),
      // Older compression levels controlled disk storage, not the server wire format.
      vtkTransferGzip: candidate.version === 9 && typeof candidate.vtkTransferGzip === 'boolean'
        ? candidate.vtkTransferGzip
        : true,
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
  setVisualizationTransferGzip(settings.vtkTransferGzip);
  if (typeof window === 'undefined') return;

  const payload: WorkbenchSettingsPayload = {
    version: 9,
    ...settings,
    shortcutBindings: { ...settings.shortcutBindings },
  };

  try {
    window.localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Browser privacy and quota restrictions must not prevent in-memory settings from working.
  }
}
