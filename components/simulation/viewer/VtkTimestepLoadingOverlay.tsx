import { Loader2 } from 'lucide-react';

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

export function VtkTimestepLoadingOverlay({
  visible,
  label,
}: VtkTimestepLoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px]"
      role="status"
      aria-atomic="true"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 rounded-[var(--pfm-radius-control,8px)] border border-white/15 bg-slate-950/85 px-4 py-3 text-sm font-medium text-white shadow-lg">
        <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
}
