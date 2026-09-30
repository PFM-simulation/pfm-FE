import { ApiError } from '@/lib/apiClient';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

export const VTK_AUTOMATIC_NEIGHBOR_LIMIT = 4;
type Attempt = 'attempted' | 'succeeded' | 'failed' | 'cancelled';
interface FieldAttempts { entries: Map<number, Attempt>; paused: boolean }
const isAbort = (error: unknown): boolean => typeof error === 'object' && error !== null
  && 'name' in error && error.name === 'AbortError';
const fields = new Map<string, FieldAttempts>();
const activeFields = new Map<string, number>();
const scopeKey = (resultId: string, field: string): string => JSON.stringify([getAuthSessionEpoch(), resultId, field]);
let automaticActive = false;
let automaticReservations = 0;
let authorizationBlocked = false;
interface WaitingLoad { signal: AbortSignal; start: () => void; cancel: () => void }
const waiting: WaitingLoad[] = [];
function fieldState(resultId: string, field: string): FieldAttempts {
  const key = scopeKey(resultId, field);
  const value = fields.get(key) ?? { entries: new Map<number, Attempt>(), paused: false };
  fields.delete(key); fields.set(key, value);
  const inactive = [...fields.keys()].filter(item => !activeFields.has(item));
  for (const item of inactive.slice(0, Math.max(0, inactive.length - 8))) if (item !== key) fields.delete(item);
  return value;
}
/** Attempt history survives selection changes and payload eviction; demand bypasses it. */
export const vtkBackgroundLoadPolicy = {
  retain(resultId: string, field: string): () => void {
    const key = scopeKey(resultId, field);
    activeFields.set(key, (activeFields.get(key) ?? 0) + 1);
    return () => {
      const count = (activeFields.get(key) ?? 1) - 1;
      if (count > 0) activeFields.set(key, count); else activeFields.delete(key);
    };
  },
  canStart(resultId: string, field: string, timestep: number): boolean {
    const state = fieldState(resultId, field);
    const attempt = state.entries.get(timestep);
    return !authorizationBlocked && !state.paused
      && (attempt === undefined || attempt === 'cancelled');
  },
  start(resultId: string, field: string, timestep: number): boolean {
    if (!this.canStart(resultId, field, timestep)) return false;
    fieldState(resultId, field).entries.set(timestep, 'attempted'); return true;
  },
  finish(resultId: string, field: string, timestep: number, error?: unknown): void {
    const state = fieldState(resultId, field);
    state.entries.set(timestep, error === undefined ? 'succeeded'
      : isAbort(error) ? 'cancelled' : 'failed');
    if (error && !isAbort(error)) state.paused = true;
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) authorizationBlocked = true;
  },
  canContinue(resultId: string, field: string): boolean {
    return !authorizationBlocked && !fieldState(resultId, field).paused;
  },
  cached(resultId: string, field: string, timestep: number): void {
    fieldState(resultId, field).entries.set(timestep, 'succeeded');
  },
  changed(resultId: string, field: string, timesteps: readonly number[]): void {
    const state = fieldState(resultId, field);
    for (const timestep of timesteps) state.entries.delete(timestep);
    // Unknown field events never call this and cannot reset failed XML downloads.
  },
  demandSucceeded(resultId: string, field: string, timestep: number): void {
    const state = fieldState(resultId, field);
    state.paused = false; state.entries.set(timestep, 'succeeded');
  },
  reconcile(resultId: string, field: string, catalog: readonly number[]): void {
    const state = fieldState(resultId, field);
    const keys = new Set(catalog);
    for (const key of state.entries.keys()) if (!keys.has(key)) state.entries.delete(key);
  },
};
subscribeAuthSessionChanged(() => { automaticReservations = 0; authorizationBlocked = false; fields.clear(); activeFields.clear(); [...waiting].forEach(item => item.cancel()); });

/** Count provider-local queued work too, before it reaches the shared transport gate. */
export function reserveAutomaticContent(): () => void {
  if (authorizationBlocked || automaticReservations >= (automaticActive ? 5 : 4)) throw backgroundSuppressedError();
  const epoch = getAuthSessionEpoch();
  automaticReservations += 1;
  return () => { if (epoch === getAuthSessionEpoch()) automaticReservations = Math.max(0, automaticReservations - 1); };
}

/** A tab-wide automatic-content permit, independent of provider/pane count. */
export async function runAutomaticContent<T>(signal: AbortSignal, load: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  if (automaticActive) {
    if (waiting.length >= 4) throw backgroundSuppressedError();
    await new Promise<void>((resolve, reject) => {
      const item: WaitingLoad = { signal, start: () => {
        signal.removeEventListener('abort', item.cancel); resolve();
      }, cancel: () => {
        const index = waiting.indexOf(item);
        if (index >= 0) waiting.splice(index, 1);
        signal.removeEventListener('abort', item.cancel);
        reject(signal.reason ?? new DOMException('Session changed', 'AbortError'));
      } };
      waiting.push(item); signal.addEventListener('abort', item.cancel, { once: true });
    });
  } else automaticActive = true;
  try { signal.throwIfAborted(); return await load(); }
  finally {
    const next = waiting.shift();
    if (next) next.start(); else automaticActive = false;
  }
}

export function backgroundSuppressedError(): ApiError {
  return new ApiError(429, { error: { code: 'BACKGROUND_LOAD_SUPPRESSED',
    message: '자동 선행 로딩을 중단했습니다. 필요한 항목은 선택하여 다시 불러올 수 있습니다.', details: { retryable: false } } });
}
