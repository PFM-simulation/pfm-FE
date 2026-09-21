import { DOWNLOAD_CHUNK_BYTES, type DownloadChunkWriter } from '@/lib/downloads/chunks';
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

  /** Acknowledge each chunk only after its sink write completes; at most one is in flight. */
  stream(input: ExportWorkerInput, write: DownloadChunkWriter): Promise<Pick<ExportWorkerResult, 'baseline'>> {
    this.signal.throwIfAborted();
    if (this.failure) return Promise.reject(this.failure);
    if (this.rejectPending) return Promise.reject(new Error('다운로드 계산이 이미 진행 중입니다.'));
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (): void => { settled = true; this.worker.onmessage = null; this.rejectPending = null; };
      const fail = (error: unknown): void => { finish(); this.worker.terminate(); reject(error); };
      this.rejectPending = fail;
      this.worker.onmessage = async (event: MessageEvent<{ chunk?: Uint8Array<ArrayBuffer>; done?: boolean; baseline?: Record<string, number | null>; error?: string }>) => {
        try {
          if (event.data.error) throw new Error(event.data.error);
          if (event.data.chunk) {
            if (event.data.chunk.byteLength > DOWNLOAD_CHUNK_BYTES) throw new Error('다운로드 청크 크기가 올바르지 않습니다.');
            await write(event.data.chunk);
            if (settled) return;
            this.signal.throwIfAborted();
            this.worker.postMessage({ ack: true });
          } else if (event.data.done && event.data.baseline) {
            finish(); resolve({ baseline: event.data.baseline });
          } else throw new Error('다운로드 분석 응답이 올바르지 않습니다.');
        } catch (error) { if (!settled) fail(error); }
      };
      try { this.worker.postMessage({ ...input, stream: true }); }
      catch (error) { fail(error); }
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
