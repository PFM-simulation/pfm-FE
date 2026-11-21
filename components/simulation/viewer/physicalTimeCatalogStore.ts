import { getResultCheckpointGeneration } from './vtkCheckpointGeneration';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

export interface PhysicalTimeValue {
  physicalTime: number | null;
  physicalTimeUnit?: 's' | 'ms' | 'us' | 'ns' | null;
}
interface TimeEntry {
  value?: PhysicalTimeValue;
  seconds: number | null;
  needsLoad: boolean;
  error?: unknown;
}
export interface PhysicalTimeSnapshot {
  entries: Array<{ timestep: number; physicalTime: number }>;
  status: 'loading' | 'ready';
  completedTimesteps: number;
  totalTimesteps: number;
  unavailableTimesteps: number;
  stale: boolean;
  values: Array<{ timestep: number; value: PhysicalTimeValue }>;
}
type Loader = (timestep: number, signal: AbortSignal) => Promise<PhysicalTimeValue>;

/** Retains successful times across UI lifetimes; invalidation never discards the last valid value. */
export class PhysicalTimeCatalogStore {
  private entries = new Map<number, TimeEntry>();
  private listeners = new Set<() => void>();
  private consumers = new Map<symbol, { loader: Loader; only?: number }>();
  private controller: AbortController | null = null;
  private catalog: number[] = [];
  private generation = 0;
  private stopped = false;
  private pendingRevalidation = false;
  private disposed = false;
  private current: number | null = null;
  private lastAttempted: number | null = null;
  private snapshot: PhysicalTimeSnapshot = { entries: [], status: 'ready', completedTimesteps: 0,
    totalTimesteps: 0, unavailableTimesteps: 0, stale: false, values: [] };
  getSnapshot = (): PhysicalTimeSnapshot => this.snapshot;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  get active(): boolean { return this.consumers.size > 0; }
  getGeneration(): number { return this.generation; }
  /** Coalesce events during a pass so a slow manifest can finish before the next pass. */
  revalidate(): void {
    if (this.controller && !this.stopped) {
      this.pendingRevalidation = true; this.emit();
    } else this.invalidate();
  }

  setCatalog(timesteps: number[]): void {
    this.catalog = [...new Set(timesteps)].sort((left, right) => left - right);
    const keys = new Set(this.catalog);
    for (const key of this.entries.keys()) if (!keys.has(key)) this.entries.delete(key);
    for (const key of keys) if (!this.entries.has(key)) this.entries.set(key, { seconds: null, needsLoad: true });
    this.emit(); this.pump();
  }
  prioritize(timestep: number | null): void {
    if (this.current !== timestep) this.lastAttempted = null;
    this.current = timestep;
  }
  activate(loader: Loader, only?: number): () => void {
    const consumer = Symbol();
    this.consumers.set(consumer, { loader, only }); this.emit(); this.pump();
    return () => {
      this.consumers.delete(consumer);
      // React StrictMode may immediately reacquire this same subscription.
      queueMicrotask(() => { if (!this.active) this.controller?.abort(); });
    };
  }

  /** Unknown time-only updates must revalidate the field even when file sizes are unchanged. */
  invalidate(timesteps?: readonly number[]): void {
    if (this.disposed) return;
    this.generation += 1; this.stopped = false;
    const selected = timesteps ? new Set(timesteps) : null;
    for (const [key, entry] of this.entries) if (!selected || selected.has(key)) {
      entry.needsLoad = true; entry.error = undefined;
    }
    this.emit(); this.pump();
  }
  accept(timestep: number, value: PhysicalTimeValue, generation: number): void {
    if (this.disposed || generation !== this.generation) return;
    if (!this.entries.has(timestep) && this.catalog.length && !this.catalog.includes(timestep)) return;
    const factors = { s: 1, ms: 0.001, us: 0.000001, ns: 0.000000001 };
    const factor = value.physicalTimeUnit ? factors[value.physicalTimeUnit] : undefined;
    this.entries.set(timestep, { value, needsLoad: false,
      seconds: value.physicalTime !== null && factor !== undefined ? value.physicalTime * factor : null });
    this.emit();
  }
  dispose(): void {
    this.disposed = true; this.controller?.abort();
    this.entries.clear(); this.catalog = []; this.emit(); this.consumers.clear();
  }
  private emit(): void {
    const values = this.catalog.map(key => [key, this.entries.get(key)] as const);
    this.snapshot = {
      values: values.flatMap(([timestep, entry]) => entry?.value ? [{ timestep, value: entry.value }] : []),
      entries: values.flatMap(([timestep, entry]) => entry?.seconds !== null && entry?.seconds !== undefined
        ? [{ timestep, physicalTime: entry.seconds }] : []),
      status: !this.stopped && values.some(([key, entry]) => entry?.needsLoad && (!this.active || this.canLoad(key))) ? 'loading' : 'ready',
      totalTimesteps: this.catalog.length,
      completedTimesteps: values.filter(([, entry]) => entry?.value !== undefined || entry?.error !== undefined).length,
      unavailableTimesteps: values.filter(([, entry]) => entry?.seconds === null).length,
      stale: values.some(([, entry]) => !!entry?.value && (this.pendingRevalidation || entry.needsLoad || !!entry.error)),
    };
    this.listeners.forEach(listener => listener());
  }
  private canLoad(key: number): boolean {
    return [...this.consumers.values()].some(item => item.only === undefined || item.only === key);
  }
  private pump(): void {
    if (this.disposed || this.controller || !this.active || this.stopped) return;
    const controller = new AbortController(); this.controller = controller;
    void (async () => {
      while (!controller.signal.aborted && !this.stopped) {
        const lastIndex = this.lastAttempted === null ? -1 : this.catalog.indexOf(this.lastAttempted);
        const ordered = lastIndex >= 0
          ? [...this.catalog.slice(lastIndex + 1), ...this.catalog.slice(0, lastIndex + 1)]
          : this.current === null ? this.catalog : [this.current, ...this.catalog.filter(key => key !== this.current)];
        const key = ordered.find(key => this.entries.get(key)?.needsLoad && this.canLoad(key));
        if (key === undefined) break;
        this.lastAttempted = key;
        const generation = this.generation;
        try {
          const consumer = [...this.consumers.values()].find(item => item.only === undefined || item.only === key)!;
          const value = await consumer.loader(key, controller.signal);
          if (!controller.signal.aborted) this.accept(key, value, generation);
        } catch (error) {
          if (controller.signal.aborted) break;
          if (generation !== this.generation) continue;
          const entry = this.entries.get(key);
          if (entry) entry.error = error;
          this.stopped = true; this.emit();
        }
      }
    })().finally(() => {
      this.controller = null; this.emit();
      if (this.pendingRevalidation) {
        this.pendingRevalidation = false;
        // A failed pass stays stopped; another event/manual request may resume it.
        if (!this.stopped && !this.disposed) { this.lastAttempted = null; this.invalidate(); return; }
      }
      if (this.active && !this.stopped && this.catalog.some(key => this.entries.get(key)?.needsLoad && this.canLoad(key))) this.pump();
    });
  }
}

const stores = new Map<string, PhysicalTimeCatalogStore>();
export function getPhysicalTimeCatalogStore(resultId: string, field: string, epoch = getAuthSessionEpoch()): PhysicalTimeCatalogStore {
  const key = JSON.stringify([epoch, resultId, field, getResultCheckpointGeneration(resultId)]);
  const store = stores.get(key) ?? new PhysicalTimeCatalogStore();
  stores.delete(key); stores.set(key, store);
  const inactive = [...stores].filter(([, item]) => !item.active);
  for (const [oldKey, oldStore] of inactive.slice(0, Math.max(0, inactive.length - 8))) {
    if (oldStore === store) continue;
    oldStore.dispose(); stores.delete(oldKey);
  }
  return store;
}
subscribeAuthSessionChanged(() => { stores.forEach(store => store.dispose()); stores.clear(); });
