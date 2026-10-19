import { ApiError, apiRequest } from '../apiClient';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '../authSessionEvents';

interface ManifestFlight {
  key: string;
  path: string;
  low: boolean;
  controller: AbortController;
  consumers: number;
  started: boolean;
  promise: Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
}

const flights = new Map<string, ManifestFlight>();
const queue: ManifestFlight[] = [];
const cancelledUntil = new Map<string, number>();
let active = 0;
let activePrefetch = 0;
let congested = false;

function busyError(): ApiError {
  return new ApiError(503, { error: { code: 'VISUALIZATION_QUEUE_FULL',
    message: '시각화 요청이 혼잡합니다. 잠시 후 다시 시도해 주세요.', details: { retryable: false } } });
}

/** A session-scoped tab scheduler; completed responses are not cached here. */
function drain(): void {
  while (active < (congested ? 1 : 2)) {
    const index = queue.findIndex(item => !item.low || (!congested && activePrefetch < 1));
    if (index < 0) return;
    const flight = queue.splice(index, 1)[0];
    if (flight.controller.signal.aborted) { flight.reject(flight.controller.signal.reason); continue; }
    flight.started = true;
    const startedLow = flight.low;
    active += 1;
    if (startedLow) activePrefetch += 1;
    void apiRequest<unknown>(flight.path, {
      signal: flight.controller.signal, priority: flight.low ? 'low' : 'high',
    }).then(flight.resolve, error => {
      if (error instanceof ApiError && error.status === 503 && error.code === 'MANIFEST_CAPACITY_EXCEEDED') {
        congested = true;
        for (const pending of [...queue]) {
          if (!pending.low) continue;
          queue.splice(queue.indexOf(pending), 1);
          pending.reject(busyError());
        }
      }
      flight.reject(error);
    }).finally(() => {
      active -= 1;
      if (startedLow) activePrefetch -= 1;
      drain();
    });
  }
}

subscribeAuthSessionChanged(() => {
  congested = false;
  for (const flight of flights.values()) {
    flight.controller.abort(new DOMException('Session changed', 'AbortError'));
    flight.reject(flight.controller.signal.reason);
  }
  queue.length = 0;
  flights.clear();
  cancelledUntil.clear();
});

/** Sharing is subscriber-aware: one caller's cancellation cannot abort another caller. */
export function requestVisualizationManifest(
  path: string,
  options: { signal?: AbortSignal; priority?: 'high' | 'low' | 'auto' } = {},
): Promise<unknown> {
  if (options.signal?.aborted) return Promise.reject(options.signal.reason);
  const key = JSON.stringify([getAuthSessionEpoch(), path]);
  for (const [cancelledKey, expires] of cancelledUntil) {
    if (expires <= Date.now()) cancelledUntil.delete(cancelledKey);
  }
  // A cancelled prefetch must not make an explicit field selection look like server overload.
  // Keep the short background cooldown; renewed demand still obeys queue/concurrency bounds.
  if (cancelledUntil.has(key)) {
    if (options.priority === 'low') return Promise.reject(busyError());
    cancelledUntil.delete(key);
  }
  let flight = flights.get(key);
  if (flight?.controller.signal.aborted) {
    flights.delete(key);
    flight = undefined;
  }
  if (!flight) {
    if (congested && options.priority === 'low') return Promise.reject(busyError());
    if (queue.length >= 4) {
      const obsolete = queue.findIndex(item => item.low);
      if (obsolete < 0) return Promise.reject(busyError());
      queue.splice(obsolete, 1)[0].reject(busyError());
    }
    let resolve!: ManifestFlight['resolve'];
    let reject!: ManifestFlight['reject'];
    const promise = new Promise<unknown>((accept, fail) => { resolve = accept; reject = fail; });
    flight = { key, path, low: options.priority === 'low', controller: new AbortController(),
      consumers: 0, started: false, promise, resolve, reject };
    const owned = flight;
    flights.set(key, flight);
    void promise.finally(() => { if (flights.get(key) === owned) flights.delete(key); }).catch(() => {});
    queue.push(flight);
  } else if (options.priority !== 'low') {
    flight.low = false;
  }
  queue.sort((left, right) => Number(left.low) - Number(right.low));
  const owned = flight;
  owned.consumers += 1;
  const result = new Promise<unknown>((resolve, reject) => {
    let settled = false;
    const finish = (error: boolean, value: unknown) => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener('abort', abort);
      owned.consumers -= 1;
      if (!owned.consumers && error && options.signal?.aborted) {
        if (cancelledUntil.size >= 256) cancelledUntil.delete(cancelledUntil.keys().next().value!);
        cancelledUntil.set(key, Date.now() + 2000);
        owned.controller.abort(options.signal.reason);
        if (!owned.started) {
          const index = queue.indexOf(owned);
          if (index >= 0) queue.splice(index, 1);
          owned.reject(options.signal.reason);
        }
      }
      if (error) reject(value); else resolve(value);
    };
    const abort = () => finish(true, options.signal?.reason);
    options.signal?.addEventListener('abort', abort, { once: true });
    owned.promise.then(value => finish(false, value), error => finish(true, error));
  });
  drain();
  return result;
}
