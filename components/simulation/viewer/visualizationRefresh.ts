import { getAuthSessionEpoch } from '@/lib/authSessionEvents';

type RefreshListener = () => Promise<unknown>;
const listeners = new Map<string, Set<RefreshListener>>();
const pending = new Map<string, Promise<void>>();

/** Result-scoped manual refresh joins field discovery and every mounted pane. */
export function subscribeVisualizationRefresh(resultId: string, listener: RefreshListener): () => void {
  const group = listeners.get(resultId) ?? new Set<RefreshListener>();
  group.add(listener);
  listeners.set(resultId, group);
  return () => {
    group.delete(listener);
    if (!group.size && listeners.get(resultId) === group) listeners.delete(resultId);
  };
}

export function refreshVisualization(resultId: string): Promise<void> {
  const key = JSON.stringify([getAuthSessionEpoch(), resultId]);
  const existing = pending.get(key);
  if (existing) return existing;
  // Owners expose their own errors and retain usable data on partial failure.
  const request = Promise.allSettled([...listeners.get(resultId) ?? []].map(listener =>
    Promise.resolve().then(listener))).then(() => undefined);
  pending.set(key, request);
  void request.finally(() => { if (pending.get(key) === request) pending.delete(key); });
  return request;
}
