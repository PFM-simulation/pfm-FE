import { normalizeApiError } from './api/errors';

const MANUAL_REFETCH_ONLY_ERROR_CODES = new Set([
  'CMS_PAGINATION_INCOMPLETE',
  'FEEDBACK_PAGINATION_INCOMPLETE',
]);

function isManualRefetchOnlyError(error: unknown): boolean {
  return !!error && MANUAL_REFETCH_ONLY_ERROR_CODES.has(normalizeApiError(error).code);
}

export function shouldRefetchCompleteCollectionOnWindowFocus(
  query: { state: { error: unknown } },
): boolean {
  return !isManualRefetchOnlyError(query.state.error);
}

/** Mutable collection policy that avoids automatically repeating bounded full traversals. */
export function getCompleteCollectionQueryOptions(cachedError: unknown) {
  return {
    staleTime: 0,
    refetchOnWindowFocus: shouldRefetchCompleteCollectionOnWindowFocus,
    refetchOnReconnect: shouldRefetchCompleteCollectionOnWindowFocus,
    refetchOnMount: shouldRefetchCompleteCollectionOnWindowFocus,
    retryOnMount: !isManualRefetchOnlyError(cachedError),
  } as const;
}
