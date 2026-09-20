import { subscribeResultEvents, type ResultEvent, type ResultOutputsEventData } from '@/lib/api/resourceEvents';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import type { WebSocketSubscription } from '@/lib/api/websocket';
import { getPhysicalTimeCatalogStore } from './physicalTimeCatalogStore';

export interface OutputChanges { changed: number[]; removed: number[] }
interface Listener {
  refresh: (changes: OutputChanges) => Promise<void>;
  onError: (error: unknown) => void;
}

/** Fixed-window batching with one running refresh and one accumulated follow-up, never polling. */
export class ResultOutputUpdateCoordinator {
  private listeners = new Set<Listener>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private dirty = false;
  private closed = false;
  private lastStart = -Infinity;
  private seen = new Set<number>();
  private files = new Map<number, string>();
  private individualFiles = new Map<string, { timestep: number; fingerprint: string }>();
  private changed = new Set<number>();
  private removed = new Set<number>();
  constructor(private readonly invalidateTimes: () => void) {}
  add(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  get size(): number { return this.listeners.size; }
  resetConnection(): void { this.seen.clear(); this.dirty = true; this.schedule(); }
  reportError(error: unknown): void { this.listeners.forEach(listener => listener.onError(error)); }

  receive(event: ResultEvent, field: string): void {
    if (this.closed || event.type === 'heartbeat') return;
    if (event.type === 'error') { this.reportError(event.data); return; }
    if (event.channel !== 'outputs' || this.seen.has(event.sequence)) return;
    if (!event.data.filesByField[field]) return;
    this.seen.add(event.sequence);
    if (this.seen.size > 256) this.seen.delete(this.seen.values().next().value!);
    this.collect(event.data, field);
    this.dirty = true;
    this.schedule();
  }
  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null; this.listeners.clear();
  }
  private collect(data: ResultOutputsEventData, field: string): void {
    const page = data.filesByField[field];
    if (!page) return;
    const grouped = new Map<number, string[]>();
    for (const file of page.items) {
      if (file.timestep === null) continue;
      const values = grouped.get(file.timestep) ?? [];
      const fingerprint = JSON.stringify([file.fileId, file.name, file.type, file.fieldName, file.timestep, file.sizeBytes]);
      const previous = this.individualFiles.get(file.fileId);
      if (previous && previous.fingerprint !== fingerprint) {
        this.changed.add(previous.timestep); this.changed.add(file.timestep);
      }
      this.individualFiles.set(file.fileId, { timestep: file.timestep, fingerprint });
      values.push(fingerprint);
      grouped.set(file.timestep, values);
    }
    // Only a complete page set can establish deletion or a stable multi-piece fingerprint.
    const complete = page.page === 1 && !page.hasNext && page.items.length === page.total;
    if (!complete) return;
    const ids = new Set(page.items.map(file => file.fileId));
    for (const [id, previous] of this.individualFiles) if (!ids.has(id)) {
      this.changed.add(previous.timestep); this.individualFiles.delete(id);
    }
    const next = new Map([...grouped].map(([key, values]) => [key, JSON.stringify(values.sort())]));
    for (const [key, fingerprint] of next) {
      if (this.files.has(key) && this.files.get(key) !== fingerprint) this.changed.add(key);
      this.removed.delete(key);
    }
    for (const key of this.files.keys()) if (!next.has(key)) { this.removed.add(key); this.changed.delete(key); }
    this.files = next;
  }
  private schedule(): void {
    if (this.closed || this.running || this.timer || !this.dirty) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, Math.max(250, this.lastStart + 1000 - Date.now()));
  }
  private async flush(): Promise<void> {
    if (this.closed || !this.dirty) return;
    this.running = true; this.dirty = false; this.lastStart = Date.now();
    const changes = { changed: [...this.changed], removed: [...this.removed] };
    this.changed.clear(); this.removed.clear();
    // Result events cannot rule out a same-size PVD time edit; retain field revalidation.
    this.invalidateTimes();
    await Promise.allSettled([...this.listeners].map(listener => listener.refresh(changes)));
    this.running = false;
    this.schedule();
  }
}

const shared = new Map<string, { coordinator: ResultOutputUpdateCoordinator; socket: WebSocketSubscription }>();
/** One Result/field subscription is shared by all panes in the authenticated tab. */
export function subscribeCoordinatedResultOutputs(resultId: string, field: string, listener: Listener): () => void {
  const key = JSON.stringify([getAuthSessionEpoch(), resultId, field]);
  let owned = shared.get(key);
  if (!owned) {
    const coordinator = new ResultOutputUpdateCoordinator(() => getPhysicalTimeCatalogStore(resultId, field).revalidate());
    const socket = subscribeResultEvents(resultId, {
      channels: ['outputs'], fields: [field],
      onEvent: event => coordinator.receive(event, field),
      onError: error => coordinator.reportError(error),
      onConnectionStateChange: snapshot => { if (snapshot.state === 'open') coordinator.resetConnection(); },
    });
    owned = { coordinator, socket }; shared.set(key, owned);
  }
  const resource = owned;
  const remove = resource.coordinator.add(listener);
  return () => {
    remove();
    if (!resource.coordinator.size) {
      resource.coordinator.close(); resource.socket.cleanup();
      if (shared.get(key) === resource) shared.delete(key);
    }
  };
}
subscribeAuthSessionChanged(() => {
  shared.forEach(({ coordinator, socket }) => { coordinator.close(); socket.cleanup(); });
  shared.clear();
});
