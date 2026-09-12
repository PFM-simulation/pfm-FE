import type { DownloadRange } from '../downloads/downloadTypes';
import type { IntegratedChartProcessor } from './IntegratedChartSession';
import { INTEGRATED_CHART_MAX_BYTES, INTEGRATED_CHART_MAX_CELLS, type IntegratedChartView, type IntegratedTableInfo, type IntegratedXAxis } from './IntegratedChartTypes';

export interface CachedIntegratedRange {
  processor: IntegratedChartProcessor;
  table: IntegratedTableInfo;
  byteSize: number;
  view: { x: IntegratedXAxis; y: number[]; charts: IntegratedChartView[] } | null;
}

/** One owner/session's completed ranges. Eviction releases the Worker and its parsed numeric data. */
export class IntegratedChartCache {
  private entries = new Map<string, CachedIntegratedRange>();

  private key(snapshotId: string, range: DownloadRange): string {
    return JSON.stringify([snapshotId, range.from, range.to]);
  }

  get(snapshotId: string, range: DownloadRange): CachedIntegratedRange | undefined {
    const key = this.key(snapshotId, range);
    const entry = this.entries.get(key);
    if (entry) { this.entries.delete(key); this.entries.set(key, entry); }
    return entry;
  }

  owns(processor: IntegratedChartProcessor): boolean {
    return [...this.entries.values()].some(entry => entry.processor === processor);
  }

  /** Call only after every requested timestep has downloaded and parsed successfully. */
  store(snapshotId: string, range: DownloadRange, entry: CachedIntegratedRange): void {
    if (entry.byteSize > INTEGRATED_CHART_MAX_BYTES || entry.table.rowCount * entry.table.columns.length > INTEGRATED_CHART_MAX_CELLS) {
      throw new Error('그래프 캐시 한도를 초과했습니다. 더 작은 timestep 범위를 선택해 주세요.');
    }
    const key = this.key(snapshotId, range);
    const previous = this.entries.get(key);
    if (previous) this.remove(previous.processor);
    this.entries.set(key, entry);
    // Keep at most three Workers and the equivalent of one maximum-sized numeric table in cache.
    while (this.exceedsBudget()) this.remove(this.entries.values().next().value!.processor);
  }

  private exceedsBudget(): boolean {
    let bytes = 0, cells = 0;
    for (const entry of this.entries.values()) {
      bytes += entry.byteSize;
      cells += entry.table.rowCount * entry.table.columns.length;
    }
    return this.entries.size > 3 || bytes > INTEGRATED_CHART_MAX_BYTES || cells > INTEGRATED_CHART_MAX_CELLS;
  }

  remove(processor: IntegratedChartProcessor): void {
    for (const [key, entry] of this.entries) {
      if (entry.processor !== processor) continue;
      this.entries.delete(key); processor.dispose();
    }
  }

  clear(): void {
    for (const entry of this.entries.values()) entry.processor.dispose();
    this.entries.clear();
  }
}
