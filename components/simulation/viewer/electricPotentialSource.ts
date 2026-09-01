import { isAmbiguousCreateError, normalizeApiError } from '@/lib/api/errors';
import { subscribeResultEvents } from '@/lib/api/resourceEvents';
import { WebSocketClientError } from '@/lib/api/websocket';
import {
  getDohyenDerivedOutputContent,
  getDohyenDerivedOutputState,
  requestDohyenDerivedOutput,
  type DohyenDerivedOutputState,
} from '@/lib/api/resultDerivedOutputs';
import type {
  GetResultFieldTimestepContentParams,
  ResultFieldTimestepContentResponse,
} from '@/lib/api/results';

export const ELECTRIC_POTENTIAL_WIRE_FIELD = 'ElectricPotential_V';
export const ELECTRIC_POTENTIAL_SOURCE_FIELD = 'iP1';

export const ELECTRIC_POTENTIAL_FIELD = ELECTRIC_POTENTIAL_WIRE_FIELD;

export class ElectricPotentialContentReadinessError extends Error {
  readonly code = 'CONFLICT';

  readonly status = 409;

  readonly details = {
    retryable: true,
    actionGuide: 'Electric-potential files are still being published. Use Refresh to retry this timestep.',
  };

  constructor() {
    super('Electric-potential content did not become readable within the readiness window.');
    this.name = 'ElectricPotentialContentReadinessError';
  }
}

export function isElectricPotentialField(fieldName: string | null | undefined): boolean {
  return fieldName === ELECTRIC_POTENTIAL_FIELD;
}

export function getElectricPotentialMetadataField(
  fieldsAvailable: string[],
): string | null {
  return fieldsAvailable.includes(ELECTRIC_POTENTIAL_SOURCE_FIELD)
    ? ELECTRIC_POTENTIAL_SOURCE_FIELD
    : null;
}

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The request was aborted.', 'AbortError');
  }

  const error = new Error('The request was aborted.');
  error.name = 'AbortError';
  return error;
}

function createFailedAnalysisError(state: DohyenDerivedOutputState): Error {
  const error = new Error(state.errorMessage || 'ElectricPotential analysis failed.');
  error.name = state.errorCode || 'ElectricPotentialAnalysisError';
  return error;
}

type ElectricPotentialRequestParams = Pick<
  GetResultFieldTimestepContentParams,
  'priority' | 'signal'
>;

async function waitForCompletedAnalysis(
  resultId: string,
  outputTimestep: number,
  initialState: DohyenDerivedOutputState,
  params: ElectricPotentialRequestParams,
): Promise<DohyenDerivedOutputState> {
  if (initialState.status === 'failed') throw createFailedAnalysisError(initialState);
  if (initialState.status === 'completed') return initialState;
  if (params.signal?.aborted) throw createAbortError();

  return new Promise<DohyenDerivedOutputState>((resolve, reject) => {
    let settled = false;
    let subscription: ReturnType<typeof subscribeResultEvents> | null = null;

    const cleanup = () => {
      params.signal?.removeEventListener('abort', handleAbort);
      subscription?.cleanup();
      subscription = null;
    };
    const settle = (
      outcome: { state: DohyenDerivedOutputState } | { error: unknown },
    ) => {
      if (settled) return;
      settled = true;
      cleanup();
      if ('error' in outcome) {
        reject(outcome.error);
      } else {
        resolve(outcome.state);
      }
    };
    const handleAbort = () => settle({ error: createAbortError() });

    params.signal?.addEventListener('abort', handleAbort, { once: true });

    try {
      subscription = subscribeResultEvents(resultId, {
        channels: ['derived_outputs'],
        outputTimesteps: [outputTimestep],
        onEvent: event => {
          if (event.type === 'error') {
            // The transport correlates this public error with the following
            // close code. It may refresh auth or reconnect; only terminal
            // transport onError settles this operation.
            return;
          }
          if (
            event.type !== 'snapshot'
            && event.type !== 'updated'
          ) return;
          if (event.channel !== 'derived_outputs') return;

          const state = event.data.items.find(
            item => item.outputTimestep === outputTimestep,
          );
          if (!state || state.status === 'queued' || state.status === 'running') return;
          if (state.status === 'failed') {
            settle({ error: createFailedAnalysisError(state) });
            return;
          }
          settle({ state });
        },
        onError: error => {
          if (!error.retryable) settle({ error });
        },
        onConnectionStateChange: snapshot => {
          if (snapshot.state !== 'closed') return;
          settle({
            error: new WebSocketClientError(
              'WEBSOCKET_CONNECTION_ERROR',
              'The electric-potential update stream closed before the analysis completed.',
              true,
            ),
          });
        },
      });
    } catch (error) {
      settle({ error });
    }
  });
}

/**
 * Explicit user action boundary for starting (or reusing) a Dohyen conversion.
 * Viewer content reads must never call this function implicitly.
 */
export async function runElectricPotentialAnalysis(
  resultId: string,
  outputTimestep: number,
  params: ElectricPotentialRequestParams = {},
): Promise<DohyenDerivedOutputState> {
  let state: DohyenDerivedOutputState | null = null;
  try {
    const existingState = await getDohyenDerivedOutputState(resultId, outputTimestep, params);
    if (existingState.status !== 'failed') state = existingState;
  } catch (error) {
    const normalized = normalizeApiError(error);
    if (normalized.status !== 404 && normalized.code !== 'NOT_FOUND') throw error;
  }

  if (state) {
    return waitForCompletedAnalysis(resultId, outputTimestep, state, params);
  }

  try {
    state = await requestDohyenDerivedOutput(resultId, outputTimestep, params);
  } catch (error) {
    if (!isAmbiguousCreateError(error)) throw error;

    try {
      state = await getDohyenDerivedOutputState(resultId, outputTimestep, params);
    } catch {
      throw error;
    }
  }

  return waitForCompletedAnalysis(resultId, outputTimestep, state, params);
}

/**
 * Read-only viewer source. A missing analysis is intentionally surfaced instead
 * of creating one; creation belongs exclusively to the conversion button.
 */
export async function loadElectricPotentialContent(
  resultId: string,
  outputTimestep: number,
  params: GetResultFieldTimestepContentParams = {},
): Promise<ResultFieldTimestepContentResponse> {
  const requestParams = {
    priority: params.priority,
    signal: params.signal,
  };
  const initialState = await getDohyenDerivedOutputState(
    resultId,
    outputTimestep,
    requestParams,
  );
  await waitForCompletedAnalysis(resultId, outputTimestep, initialState, requestParams);

  try {
    return await getDohyenDerivedOutputContent(resultId, outputTimestep, {
      ...params,
      includePieces: true,
    });
  } catch (error) {
    const normalized = normalizeApiError(error);
    if (normalized.status === 409 && normalized.code === 'CONFLICT') {
      throw new ElectricPotentialContentReadinessError();
    }
    throw error;
  }
}
