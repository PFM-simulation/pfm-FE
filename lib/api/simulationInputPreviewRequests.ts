import { ApiError, getPfmApiBaseUrl } from '../apiClient';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '../authSessionEvents';
import type { SimulationInputPreviewBody, SimulationInputPreviewResponse } from './simulations';

const requests = new Map<string, Promise<SimulationInputPreviewResponse>>();
const MAX_REQUESTS = 32;

subscribeAuthSessionChanged(() => requests.clear());

/**
 * Automatic previews share in-flight work and retain deterministic 422 errors.
 * A changed payload, explicit refresh revision or login session starts a new
 * attempt. Successful responses and transient failures are never cached.
 */
export function requestAutomaticInputPreview(
  body: SimulationInputPreviewBody,
  refreshRevision: number,
  send: () => Promise<SimulationInputPreviewResponse>,
): Promise<SimulationInputPreviewResponse> {
  // Server requests must never share private data between account contexts.
  if (typeof window === 'undefined') return send();

  const key = JSON.stringify([getAuthSessionEpoch(), getPfmApiBaseUrl(), refreshRevision, body]);
  const existing = requests.get(key);
  if (existing) return existing;

  const pending: Promise<SimulationInputPreviewResponse> = send().then(
    response => {
      if (requests.get(key) === pending) requests.delete(key);
      return response;
    },
    (error: unknown) => {
      if (!(error instanceof ApiError && error.status === 422) && requests.get(key) === pending) {
        requests.delete(key);
      }
      throw error;
    },
  );
  requests.set(key, pending);
  if (requests.size > MAX_REQUESTS) requests.delete(requests.keys().next().value!);
  return pending;
}
