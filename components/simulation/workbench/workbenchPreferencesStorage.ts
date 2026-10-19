'use client';

export const WORKBENCH_DISCLOSURE_KEYS = {
  leftSidebar: 'layout.left-sidebar',
  mobileLeftSidebar: 'layout.mobile-left-sidebar',
  mobileRightSidebar: 'layout.mobile-right-sidebar',
  analysisShortcuts: 'viewer.analysis-shortcuts',
  parameterNavigation: 'parameters.navigation',
  rightSidebar: 'layout.right-sidebar',
  jobLogPanel: 'panel.job-log',
  chatProgress: 'context.chat.progress',
  importedResult: 'context.result.imported-info',
  inputPreview: 'context.chat.input-preview',
  resultList: 'context.results.result-list',
  visualizationResult: 'context.visualization.result',
  visualizationInputPreview: 'context.visualization.input-preview',
  visualizationTools: 'context.visualization.tools',
} as const;

export type WorkbenchDisclosureKey = (
  typeof WORKBENCH_DISCLOSURE_KEYS
)[keyof typeof WORKBENCH_DISCLOSURE_KEYS];

interface WorkbenchPreferencesPayload {
  version: 1;
  disclosures: Partial<Record<WorkbenchDisclosureKey, boolean>>;
}

const WORKBENCH_PREFERENCES_STORAGE_KEY = 'pfm-workbench-preferences-v1';

function readPreferencesPayload(): WorkbenchPreferencesPayload {
  const fallback: WorkbenchPreferencesPayload = {
    version: 1,
    disclosures: {},
  };

  if (typeof window === 'undefined') return fallback;

  try {
    const serialized = window.localStorage.getItem(WORKBENCH_PREFERENCES_STORAGE_KEY);
    if (!serialized) return fallback;

    const parsed: unknown = JSON.parse(serialized);
    if (!parsed || typeof parsed !== 'object') return fallback;

    const candidate = parsed as Partial<WorkbenchPreferencesPayload>;
    if (
      candidate.version !== 1
      || !candidate.disclosures
      || typeof candidate.disclosures !== 'object'
      || Array.isArray(candidate.disclosures)
    ) {
      return fallback;
    }

    const disclosures: Partial<Record<WorkbenchDisclosureKey, boolean>> = {};
    Object.values(WORKBENCH_DISCLOSURE_KEYS).forEach(key => {
      const value = candidate.disclosures?.[key];
      if (typeof value === 'boolean') disclosures[key] = value;
    });

    return {
      version: 1,
      disclosures,
    };
  } catch {
    return fallback;
  }
}

/** Reads one browser-local workbench disclosure preference without exposing storage details to UI components. */
export function readWorkbenchDisclosurePreference(
  key: WorkbenchDisclosureKey,
): boolean | null {
  const value = readPreferencesPayload().disclosures[key];
  return typeof value === 'boolean' ? value : null;
}

/** Persists one structural workbench disclosure preference while retaining unrelated preferences. */
export function writeWorkbenchDisclosurePreference(
  key: WorkbenchDisclosureKey,
  isOpen: boolean,
): void {
  if (typeof window === 'undefined') return;

  const current = readPreferencesPayload();
  const next: WorkbenchPreferencesPayload = {
    version: 1,
    disclosures: {
      ...current.disclosures,
      [key]: isOpen,
    },
  };

  try {
    window.localStorage.setItem(WORKBENCH_PREFERENCES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Browser privacy/quota restrictions must not prevent the workbench from operating.
  }
}
