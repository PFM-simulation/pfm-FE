'use client';

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { ReferenceSelection } from '@/lib/api/parameterEvidence';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

/** Selection belongs to one composer/session, never to hidden chat history. */
export function useReviewedReferenceSelection(sessionId: string | null, enabled: boolean) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [state, setState] = useState<{ sessionId: string | null; epoch: number; selection: ReferenceSelection } | null>(null);
  const selection = enabled && state?.sessionId === sessionId && state.epoch === epoch ? state.selection : null;
  useEffect(() => { setState(null); }, [sessionId, epoch, enabled]);
  const select = useCallback((next: ReferenceSelection | null) => {
    setState(next && enabled ? { sessionId, epoch: getAuthSessionEpoch(), selection: { ...next } } : null);
  }, [sessionId, enabled]);
  // A late acknowledgment cannot clear a newer selection or another session.
  const accepted = useCallback((sent: ReferenceSelection | null) => {
    setState(previous => previous?.selection === sent ? null : previous);
  }, []);
  return { selection, enabled, select, accepted };
}

export const ReviewedReferenceContext = createContext<ReturnType<typeof useReviewedReferenceSelection> | null>(null);
export function useReviewedReferenceContext() { return useContext(ReviewedReferenceContext); }
