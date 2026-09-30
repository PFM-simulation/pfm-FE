/** Shared browser-profile key; transport encoding is independent of legacy cache compression. */
export const WORKBENCH_SETTINGS_STORAGE_KEY = 'pfm-workbench-settings-v1';
let runtimeGzip: boolean | undefined;

/** Apply accepted settings immediately, including when browser storage rejects writes. */
export function setVisualizationTransferGzip(enabled: boolean): void {
  runtimeGzip = enabled;
}

/** Read before provider hydration; malformed or legacy settings default to server gzip. */
export function getVisualizationTransferGzip(): boolean {
  if (runtimeGzip !== undefined) return runtimeGzip;
  if (typeof window === 'undefined') return true;
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(WORKBENCH_SETTINGS_STORAGE_KEY) ?? 'null');
    if (stored && typeof stored === 'object' && !Array.isArray(stored) && 'version' in stored
      && stored.version === 9 && 'vtkTransferGzip' in stored
      && typeof stored.vtkTransferGzip === 'boolean') {
      return stored.vtkTransferGzip;
    }
  } catch { /* Storage unavailable: compressed transport is the safe default. */ }
  return true;
}
