import { isAmbiguousCreateError, normalizeApiError } from '@/lib/api/errors';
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
export const ELECTRIC_POTENTIAL_POLL_MS = 2_000;
// Derived analysis has no documented SLA. Stop client-side waiting after about
// five minutes and let the user explicitly resume the existing operation.
export const ELECTRIC_POTENTIAL_ANALYSIS_MAX_POLLS = 150;
// No backend publication SLA is exposed. Bound only the post-completion
// readiness window (about 60 seconds); a user-triggered Refresh starts a new GET-only attempt.
export const ELECTRIC_POTENTIAL_CONTENT_READINESS_MAX_POLLS = 30;

export const ELECTRIC_POTENTIAL_FIELD = ELECTRIC_POTENTIAL_WIRE_FIELD;

export class ElectricPotentialAnalysisPollingError extends Error {
  readonly code = 'CONFLICT';

  readonly status = 409;

  readonly details = {
    retryable: true,
    actionGuide: 'Electric-potential analysis is still running. Retry to resume waiting for the existing operation.',
  };

  constructor() {
    super('Electric-potential analysis did not reach a terminal state within the polling window.');
    this.name = 'ElectricPotentialAnalysisPollingError';
  }
}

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

function waitForPoll(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(createAbortError());

  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      signal?.removeEventListener('abort', handleAbort);
      resolve();
    }, ELECTRIC_POTENTIAL_POLL_MS);
    const handleAbort = () => {
      window.clearTimeout(timeoutId);
      reject(createAbortError());
    };

    signal?.addEventListener('abort', handleAbort, { once: true });
  });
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
  let state = initialState;
  let pollCount = 0;

  while (state.status === 'queued' || state.status === 'running') {
    if (pollCount >= ELECTRIC_POTENTIAL_ANALYSIS_MAX_POLLS) {
      throw new ElectricPotentialAnalysisPollingError();
    }
    pollCount += 1;
    await waitForPoll(params.signal);
    state = await getDohyenDerivedOutputState(resultId, outputTimestep, params);
  }

  if (state.status === 'failed') throw createFailedAnalysisError(state);
  return state;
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

  // The lifecycle may report completed shortly before the PVTR/VTR artifact is
  // readable. The backend contract represents that transient state as 409
  // CONFLICT, so keep polling instead of presenting it as a terminal failure.
  let conflictPolls = 0;
  while (true) {
    try {
      return await getDohyenDerivedOutputContent(resultId, outputTimestep, {
        ...params,
        includePieces: true,
      });
    } catch (error) {
      const normalized = normalizeApiError(error);
      if (normalized.status !== 409 || normalized.code !== 'CONFLICT') throw error;
      while (true) {
        if (conflictPolls >= ELECTRIC_POTENTIAL_CONTENT_READINESS_MAX_POLLS) {
          throw new ElectricPotentialContentReadinessError();
        }
        conflictPolls += 1;

        await waitForPoll(params.signal);
        const state = await getDohyenDerivedOutputState(
          resultId,
          outputTimestep,
          requestParams,
        );
        if (state.status === 'failed') throw createFailedAnalysisError(state);
        if (state.status === 'completed') break;
      }
    }
  }
}
