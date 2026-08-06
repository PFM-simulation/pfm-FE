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

export const ELECTRIC_POTENTIAL_FIELD = 'ElectricPotential';
export const ELECTRIC_POTENTIAL_WIRE_FIELD = 'ElectricPotential_V';
export const ELECTRIC_POTENTIAL_POLL_MS = 2_000;

export function isElectricPotentialField(fieldName: string | null | undefined): boolean {
  return fieldName === ELECTRIC_POTENTIAL_FIELD;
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

async function getOrCreateAnalysis(
  resultId: string,
  outputTimestep: number,
): Promise<DohyenDerivedOutputState> {
  try {
    const existingState = await getDohyenDerivedOutputState(resultId, outputTimestep);
    if (existingState.status !== 'failed') return existingState;
  } catch (error) {
    if (normalizeApiError(error).status !== 404) throw error;
  }

  try {
    return await requestDohyenDerivedOutput(resultId, outputTimestep);
  } catch (error) {
    if (!isAmbiguousCreateError(error)) throw error;

    try {
      return await getDohyenDerivedOutputState(resultId, outputTimestep);
    } catch {
      throw error;
    }
  }
}

export async function loadElectricPotentialContent(
  resultId: string,
  outputTimestep: number,
  params: GetResultFieldTimestepContentParams = {},
): Promise<ResultFieldTimestepContentResponse> {
  let state = await getOrCreateAnalysis(resultId, outputTimestep);

  while (state.status === 'queued' || state.status === 'running') {
    await waitForPoll(params.signal);
    state = await getDohyenDerivedOutputState(resultId, outputTimestep);
  }

  if (state.status === 'failed') throw createFailedAnalysisError(state);

  return getDohyenDerivedOutputContent(resultId, outputTimestep, {
    ...params,
    includePieces: true,
  });
}
