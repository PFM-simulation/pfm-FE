import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import { buildRectilinearPointCloud, type VtkRectilinearPointCloud } from './vtkRectilinearPointCloud';

type Entry = { data: ResultFieldTimestepContentResponse; maxPoints: number; model: VtkRectilinearPointCloud; bytes: number };
type Request = {
  data: ResultFieldTimestepContentResponse;
  maxPoints: number;
  priority: 'current' | 'background';
  promise: Promise<VtkRectilinearPointCloud>;
  resolve: (model: VtkRectilinearPointCloud) => void;
  reject: (error: Error) => void;
};

/** One worker per viewer/player, bounded decoded LRU, and no unbounded background work queue. */
export class VtkModelPreparation {
  private entries: Entry[] = [];
  private worker: Worker | null = null;
  private active: Request | null = null;
  private queue: Request[] = [];

  get(data: ResultFieldTimestepContentResponse, maxPoints: number): VtkRectilinearPointCloud | null {
    const index = this.entries.findIndex(entry => entry.data === data && entry.maxPoints === maxPoints);
    if (index < 0) return null;
    const [entry] = this.entries.splice(index, 1);
    this.entries.push(entry);
    return entry.model;
  }

  prepare(data: ResultFieldTimestepContentResponse, maxPoints: number, priority: 'current' | 'background' = 'background'): Promise<VtkRectilinearPointCloud> {
    if (priority === 'current') {
      this.queue = this.queue.filter(request => {
        if (request.priority !== 'current' || (request.data === data && request.maxPoints === maxPoints)) return true;
        request.reject(new DOMException('Selection changed', 'AbortError'));
        return false;
      });
    }
    const cached = this.get(data, maxPoints);
    if (cached) return Promise.resolve(cached);
    const existing = [this.active, ...this.queue].find(request => request?.data === data && request.maxPoints === maxPoints);
    if (existing) {
      if (priority === 'current') {
        existing.priority = priority;
        this.queue.sort((left, right) => Number(right.priority === 'current') - Number(left.priority === 'current'));
        if (existing !== this.active && this.active) this.cancelActive();
        this.runNext();
      }
      return existing.promise;
    }
    let resolve!: Request['resolve'];
    let reject!: Request['reject'];
    const promise = new Promise<VtkRectilinearPointCloud>((accept, fail) => { resolve = accept; reject = fail; });
    const request = { data, maxPoints, priority, promise, resolve, reject };
    if (priority === 'current') {
      this.queue.unshift(request);
      if (this.active) this.cancelActive();
    } else {
      if (this.queue.length >= 8) return Promise.reject(new DOMException('Model queue full', 'AbortError'));
      this.queue.push(request);
    }
    this.runNext();
    return promise;
  }

  private cancelActive(): void {
    this.worker?.terminate();
    this.worker = null;
    this.active?.reject(new DOMException('Model preparation superseded', 'AbortError'));
    this.active = null;
  }

  private runNext(): void {
    if (this.active || !this.queue.length) return;
    const request = this.queue.shift()!;
    this.active = request;
    const finish = (model?: VtkRectilinearPointCloud, error?: Error) => {
      if (this.active !== request) return;
      this.active = null;
      if (model) {
        const arrays = [model.points, model.scalars, model.gridIndices, model.surfaceCells, ...model.scalarArrays.map(array => array.values)];
        const buffers = new Set(arrays.filter(array => array !== null).map(array => array!.buffer));
        // Include retained XML strings as well as decoded arrays in the memory limit.
        const bytes = [...buffers].reduce((sum, buffer) => sum + buffer.byteLength, 0)
          + model.coordinateAxes.reduce((sum, axis) => sum + axis.length * 32, 0)
          + 2 * (request.data.content.length + (request.data.piece_files ?? []).reduce((sum, piece) => sum + piece.content.length, 0));
        this.entries.push({ data: request.data, maxPoints: request.maxPoints, model, bytes });
        let totalBytes = this.entries.reduce((sum, entry) => sum + entry.bytes, 0);
        while (this.entries.length > 32 || totalBytes > 128 * 1024 * 1024) {
          totalBytes -= this.entries.shift()!.bytes;
        }
        request.resolve(model);
      } else request.reject(error ?? new Error('VTK 모델을 준비하지 못했습니다.'));
      this.runNext();
    };
    // Older embedded browsers retain the existing parser as a compatibility fallback.
    if (typeof Worker === 'undefined') {
      Promise.resolve().then(() => buildRectilinearPointCloud(request.data, request.maxPoints))
        .then(model => finish(model), error => finish(undefined, error));
      return;
    }
    try {
      this.worker ??= new Worker(new URL('./vtkModel.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event: MessageEvent<{ model?: VtkRectilinearPointCloud; error?: string }>) => {
        finish(event.data.model, event.data.error ? new Error(event.data.error) : undefined);
      };
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = null;
        finish(undefined, new Error('VTK 모델 준비 Worker를 실행하지 못했습니다.'));
      };
      this.worker.postMessage({ data: request.data, maxPoints: request.maxPoints });
    } catch (error) {
      finish(undefined, error instanceof Error ? error : new Error(String(error)));
    }
  }

  /** Stop pending computations and release decoded data when the owning context closes. */
  dispose(): void {
    this.cancelActive();
    for (const request of this.queue) request.reject(new DOMException('Viewer closed', 'AbortError'));
    this.queue = [];
    this.entries = [];
  }
}
