import type { DownloadChunkWriter } from '@/lib/downloads/chunks';
import type { BinaryDownload } from '@/lib/api/http';
import type { IntegratedDataTimestepPage } from '@/lib/api/integratedData';

export interface DownloadCatalog {
  timesteps: number[];
  label: string;
  integrated?: IntegratedDataTimestepPage;
}
export interface DownloadRange { from: number; to: number; interval?: number }
/** Deployment opt-in after API-to-Lab interval support is confirmed. */
export const CSV_INTERVAL_ENABLED = process.env.NEXT_PUBLIC_CSV_TIMESTEP_INTERVAL_ENABLED === 'true';

export function isDownloadInterval(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 2147483647;
}

/** CSV-only settings must not change other formats in a shared range group. */
export function rangeForSource(source: Pick<DownloadSource, 'singleTimestep' | 'supportsCsvInterval'>, range: DownloadRange): DownloadRange {
  if (source.singleTimestep) return { from: range.from, to: range.from };
  return source.supportsCsvInterval ? { ...range } : { from: range.from, to: range.to };
}

export function csvIntervalSuffix(range: DownloadRange): string {
  return range.interval !== undefined && range.interval > 1 ? `_interval_${range.interval}` : '';
}
export interface DownloadSource {
  id: string;
  /** Sources with the same actual timestep catalog share one range; omitted means source-specific. */
  rangeKey?: string;
  supportsCsvInterval?: boolean;
  /** This source always exports the selected start timestep, even in a mixed batch. */
  singleTimestep?: boolean;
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
  const interval = range.interval === undefined ? 1 : range.interval;
  if (!isDownloadInterval(interval)) throw new Error('타임스탭 간격은 1~2147483647 사이의 정수여야 합니다.');
  if (range.from > range.to || !timesteps.includes(range.from) || !timesteps.includes(range.to)) {
    throw new Error('목록에 있는 시작·종료 timestep을 올바른 순서로 선택해 주세요.');
  }
  return [...new Set(timesteps.filter(step => step >= range.from && step <= range.to && (step - range.from) % interval === 0))];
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
