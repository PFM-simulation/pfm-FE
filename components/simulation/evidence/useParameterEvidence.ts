'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getParameterEvidence, type ParameterEvidenceResponse } from '@/lib/api/parameterEvidence';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

interface EvidenceRequest { sessionId: string; messageId: string; epoch: number }

/** Fence metadata by account, session and request; reopening always rechecks the saved binding. */
export function useParameterEvidence(sessionId: string | null, reveal: () => void) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [request, setRequest] = useState<EvidenceRequest | null>(null);
  const [data, setData] = useState<ParameterEvidenceResponse | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const active = useRef<EvidenceRequest | null>(null);
  const abort = useRef<AbortController | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const current = !!request && request.sessionId === sessionId && request.epoch === epoch;
  const restoreFocus = useCallback(() => { if (opener.current?.isConnected) opener.current.focus(); }, []);
  const close = useCallback(() => {
    active.current = null;
    abort.current?.abort();
    setRequest(null); setData(null); setError(false); setLoading(false);
    restoreFocus();
  }, [restoreFocus]);
  useEffect(() => {
    close();
    return () => { active.current = null; abort.current?.abort(); };
  }, [sessionId, epoch, close]);
  const read = useCallback(async (next: EvidenceRequest) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    active.current = next;
    setRequest(next); setData(null); setError(false); setLoading(true);
    const stillCurrent = () => active.current === next && !controller.signal.aborted && getAuthSessionEpoch() === next.epoch;
    try {
      const response = await getParameterEvidence(next.sessionId, next.messageId, controller.signal);
      if (stillCurrent()) setData(response);
    } catch { if (stillCurrent()) setError(true); }
    finally { if (stillCurrent()) setLoading(false); }
  }, []);
  const open = useCallback((messageId: string) => {
    if (!sessionId) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    reveal();
    void read({ sessionId, messageId, epoch: getAuthSessionEpoch() });
  }, [sessionId, reveal, read]);
  const refresh = useCallback(() => { if (current && request) void read({ ...request }); }, [current, request, read]);
  return { isOpen: current, request: current ? request : null, data: current ? data : null,
    loading: current && loading, error: current && error, open, close, refresh, restoreFocus };
}

export const ParameterEvidenceContext = createContext<ReturnType<typeof useParameterEvidence> | null>(null);
export function useParameterEvidenceContext() { return useContext(ParameterEvidenceContext); }
