import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { VtkExportRequest } from './vtkDownloadTypes';

interface ExportWorkerInput {
  model: VtkRectilinearPointCloud;
  request: VtkExportRequest;
  timestep: number;
  baseline: Record<string, number | null> | null;
  format: 'csv' | 'json';
}

interface ExportWorkerResult {
  blob: Blob;
  baseline: Record<string, number | null>;
}

/** Captures startup failures even while the caller is still loading the first model. */
export class VtkExportWorkerClient {
  private failure: Error | null = null;
  private rejectPending: ((reason: unknown) => void) | null = null;

  constructor(private readonly worker: Worker, private readonly signal: AbortSignal) {
    worker.onerror = this.fail;
    worker.onmessageerror = this.fail;
    signal.addEventListener('abort', this.abort, { once: true });
    if (signal.aborted) this.abort();
  }

  private fail = (): void => {
    this.failure = new Error('다운로드 분석 작업에 실패했습니다.');
    this.rejectPending?.(this.failure);
    this.worker.terminate();
  };

  private abort = (): void => {
    this.rejectPending?.(this.signal.reason ?? new DOMException('Cancelled', 'AbortError'));
    this.worker.terminate();
  };

  calculate(input: ExportWorkerInput): Promise<ExportWorkerResult> {
    this.signal.throwIfAborted();
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      const finish = (): void => {
        this.worker.onmessage = null;
        this.rejectPending = null;
      };
      this.rejectPending = reason => { finish(); reject(reason); };
      this.worker.onmessage = (event: MessageEvent<ExportWorkerResult & { error?: string }>) => {
        finish();
        if (event.data.error) reject(new Error(event.data.error));
        else resolve(event.data);
      };
      try { this.worker.postMessage(input); }
      catch (error) { finish(); reject(error); }
    });
  }

  dispose(): void {
    this.abort();
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.onmessageerror = null;
    this.signal.removeEventListener('abort', this.abort);
  }
}
