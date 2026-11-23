export interface VtkTimestepLoadingState {
  currentTimestep: number | null;
  currentEntryStatus: 'loading' | 'ready' | 'error' | null;
  renderedTimestep: number | null;
  supplementalContentPending: boolean;
  hasViewerDataError: boolean;
}

export function shouldShowVtkTimestepLoadingOverlay({
  currentTimestep,
  currentEntryStatus,
  renderedTimestep,
  supplementalContentPending,
  hasViewerDataError,
}: VtkTimestepLoadingState): boolean {
  if (currentEntryStatus === 'loading' || supplementalContentPending) return true;

  return currentTimestep !== null
    && renderedTimestep !== currentTimestep
    && currentEntryStatus !== 'error'
    && !hasViewerDataError;
}

interface VtkTimestepLoadingOverlayProps {
  visible: boolean;
  label: string;
}

/** Announces pending output without covering the frame that is still rendered. */
export function VtkTimestepLoadingOverlay({
  visible,
  label,
}: VtkTimestepLoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="pointer-events-none absolute left-1/2 top-3 z-30 max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded bg-slate-950/75 px-2 py-1 text-center text-xs text-white"
      role="status"
      aria-atomic="true"
      aria-live="polite"
    >
      {label}
    </div>
  );
}
