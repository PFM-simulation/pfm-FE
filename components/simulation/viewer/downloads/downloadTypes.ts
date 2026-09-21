import type { DownloadChunkWriter } from '@/lib/downloads/chunks';
import type { BinaryDownload } from '@/lib/api/http';
import type { IntegratedDataTimestepPage } from '@/lib/api/integratedData';

export interface DownloadCatalog {
  timesteps: number[];
  label: string;
  integrated?: IntegratedDataTimestepPage;
}
export interface DownloadRange { from: number; to: number }
export interface DownloadSource {
  id: string;
  /** Sources with the same actual timestep catalog share one range; omitted means source-specific. */
  rangeKey?: string;
  label: string;
  description: string;
  /** Frozen input readiness; omitted means selectable, not a guarantee that remote I/O succeeds. */
  unavailableReason?: string;
  /** Incremental CSV writer. Other formats retain their bounded legacy preparation. */
  stream?: {
    filename: (range: DownloadRange) => string;
    write: (catalog: DownloadCatalog, range: DownloadRange, signal: AbortSignal, progress: (message: string) => void, write: DownloadChunkWriter) => Promise<void>;
  };
  loadCatalog: (signal: AbortSignal) => Promise<DownloadCatalog>;
  download: (catalog: DownloadCatalog, range: DownloadRange, signal: AbortSignal, progress: (message: string) => void) => Promise<BinaryDownload>;
}

/** Inclusive selection over actual labels, never array indices or inferred contiguous steps. */
export function selectDownloadTimesteps(timesteps: number[], range: DownloadRange): number[] {
  if (range.from > range.to || !timesteps.includes(range.from) || !timesteps.includes(range.to)) {
    throw new Error('목록에 있는 시작·종료 timestep을 올바른 순서로 선택해 주세요.');
  }
  return timesteps.filter(step => step >= range.from && step <= range.to);
}

/** Publish only a fully prepared artifact, then release its object URL. */
export function saveDownload(file: BinaryDownload): void {
  const url = URL.createObjectURL(file.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
