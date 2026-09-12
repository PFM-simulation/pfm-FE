import type { IntegratedChartView, IntegratedTableInfo, IntegratedXAxis } from './IntegratedChartTypes';

export interface IntegratedChartProcessor {
  append: (blob: Blob, contentType: string, timestep: number, signal: AbortSignal) => Promise<IntegratedTableInfo>;
  plot: (xColumn: IntegratedXAxis, yColumns: number[]) => Promise<IntegratedChartView[]>;
  dispose: () => void;
}

/** Own one CSV in a dedicated Worker; dispose rejects outstanding work and releases all numeric data. */
export class IntegratedChartSession implements IntegratedChartProcessor {
  private worker = new Worker(new URL('./integratedChart.worker.ts', import.meta.url), { type: 'module' });
  private nextId = 0;
  private disposed = false;
  private pending = new Map<number, { resolve: (result: unknown) => void; reject: (error: unknown) => void; timer: ReturnType<typeof setTimeout> }>();

  constructor() {
    this.worker.onmessage = event => {
      const pending = this.pending.get(event.data.id);
      if (!pending) return;
      clearTimeout(pending.timer); this.pending.delete(event.data.id);
      if (event.data.error) pending.reject(new Error(event.data.error)); else pending.resolve(event.data.result);
    };
    this.worker.onerror = () => this.dispose(new Error('CSV 그래프 계산에 실패했습니다. 데이터를 다시 불러와 주세요.'));
  }

  private request<T>(message: object): Promise<T> {
    if (this.disposed) return Promise.reject(new DOMException('Cancelled', 'AbortError'));
    const id = ++this.nextId;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => this.dispose(new DOMException('CSV processing timed out', 'TimeoutError')), 60_000);
      this.pending.set(id, { resolve: result => resolve(result as T), reject, timer });
      try { this.worker.postMessage({ ...message, id }); }
      catch (error) { this.dispose(error); }
    });
  }

  async append(blob: Blob, contentType: string, timestep: number, signal: AbortSignal): Promise<IntegratedTableInfo> {
    const abort = () => this.dispose(signal.reason);
    signal.throwIfAborted(); signal.addEventListener('abort', abort, { once: true });
    try {
      const charset = /(?:^|;)\s*charset\s*=\s*"?([^;"\s]+)/i.exec(contentType)?.[1] ?? 'utf-8';
      return await this.request<IntegratedTableInfo>({ kind: 'append', blob, charset, timestep });
    } finally { signal.removeEventListener('abort', abort); }
  }

  plot(xColumn: IntegratedXAxis, yColumns: number[]): Promise<IntegratedChartView[]> {
    return this.request<IntegratedChartView[]>({ kind: 'plot', xColumn, yColumns });
  }

  dispose(reason: unknown = new DOMException('Cancelled', 'AbortError')): void {
    this.disposed = true; this.worker.terminate();
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(reason); }
    this.pending.clear();
  }
}
