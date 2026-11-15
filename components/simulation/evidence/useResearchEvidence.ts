'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getResearchEvidence, type ResearchEvidenceResponse } from '@/lib/api/researchEvidence';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

/** Each open reads the message-bound record and discards stale account/session responses. */
export function useResearchEvidence(sessionId: string, messageId: string, refreshKey = '') {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [data, setData] = useState<ResearchEvidenceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [owner, setOwner] = useState<{ sessionId: string; messageId: string; epoch: number } | null>(null);
  const active = useRef<AbortController | null>(null);
  const opened = useRef(false);
  const identity = useRef({ sessionId, messageId, epoch }); identity.current = { sessionId, messageId, epoch };
  const close = useCallback(() => { opened.current = false; active.current?.abort(); setOwner(null); setData(null); setLoading(false); setError(false); }, []);
  useEffect(() => { close(); return () => active.current?.abort(); }, [sessionId, messageId, epoch, close]);
  const load = useCallback(async () => {
    opened.current = true;
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    const current = () => !controller.signal.aborted && getAuthSessionEpoch() === epoch && identity.current.sessionId === sessionId && identity.current.messageId === messageId;
    setOwner({ sessionId, messageId, epoch }); setData(null); setLoading(true); setError(false);
    try { const result = await getResearchEvidence(sessionId, messageId, controller.signal); if (current()) setData(result); }
    catch { if (current()) setError(true); }
    finally { if (current()) setLoading(false); }
  }, [sessionId, messageId, epoch]);
  useEffect(() => { if (opened.current) void load(); }, [refreshKey, load]);
  const visible = owner?.sessionId === sessionId && owner?.messageId === messageId && owner?.epoch === epoch;
  return { data: visible ? data : null, loading: visible && loading, error: visible && error, load, close };
}
