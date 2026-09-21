'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, getApiRetryDecision } from '@/lib/apiClient';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

export interface JobRefreshFeedback {
  jobId: string | null;
  lastSuccessAt: number | null;
  isRefreshing: boolean;
  error: string | null;
  retryAt: number;
  retryReady: boolean;
}
const INITIAL: JobRefreshFeedback = { jobId: null, lastSuccessAt: null, isRefreshing: false, error: null, retryAt: 0, retryReady: true };

interface JobRefreshFeedbackController {
  state: JobRefreshFeedback;
  begin: (jobId: string) => AbortSignal | null;
  fail: (error: unknown, signal: AbortSignal) => void;
  success: (signal: AbortSignal) => void;
  finish: (signal: AbortSignal) => void;
  cancel: () => void;
  reset: () => void;
  allowManual: () => boolean;
  defer: (jobId: string, refresh: () => void) => boolean;
}

/** Read feedback is independent of Job execution state. At most one recovery follows a failed read. */
export function useJobRefreshFeedback(): JobRefreshFeedbackController {
  const [state, setState] = useState<JobRefreshFeedback>(INITIAL);
  const [now, setNow] = useState(Date.now);
  const recoveryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const control = useRef({ jobId: null as string | null, failures: 0, retryAt: 0, permanent: false,
    controller: null as AbortController | null, failed: false });

  const cancel = useCallback(() => {
    if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
    recoveryTimer.current = null;
    control.current.controller?.abort();
    control.current.controller = null;
    setState(previous => ({ ...previous, isRefreshing: false }));
  }, []);
  const reset = useCallback(() => {
    cancel();
    control.current = { jobId: null, failures: 0, retryAt: 0, permanent: false, controller: null, failed: false };
    setState(INITIAL);
  }, [cancel]);
  useEffect(() => {
    const unsubscribe = subscribeAuthSessionChanged(reset);
    return () => {
      unsubscribe(); control.current.controller?.abort();
      if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
    };
  }, [reset]);
  useEffect(() => {
    if (state.retryAt <= Date.now()) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(state.retryAt - Date.now(), 60_000));
    return () => clearTimeout(timer);
  }, [state.retryAt, now]);

  const begin = useCallback((jobId: string): AbortSignal | null => {
    const current = control.current;
    if (current.controller) return null;
    if (current.jobId !== jobId) {
      current.jobId = jobId; current.failures = 0; current.retryAt = 0; current.permanent = false;
    }
    if (current.permanent || current.failures >= 2 || Date.now() < current.retryAt) return null;
    current.failed = false;
    current.controller = new AbortController();
    setState(previous => ({ ...(previous.jobId === jobId ? previous : INITIAL), jobId, isRefreshing: true }));
    return current.controller.signal;
  }, []);

  const fail = useCallback((error: unknown, signal: AbortSignal) => {
    const current = control.current;
    if (signal.aborted || signal !== current.controller?.signal
      || (typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError')) return;
    if (!current.failed) current.failures += 1;
    current.failed = true;
    current.permanent ||= !getApiRetryDecision(error).retryable
      || (error instanceof ApiError && [401, 403, 404, 409, 422].includes(error.status));
    const serverAt = error instanceof ApiError ? error.retryAfterAt ?? Date.now() + (error.retryAfterMs ?? 0) : 0;
    current.retryAt = Math.max(current.retryAt, serverAt, Date.now() + 5_000);
    setState(previous => ({ ...previous, error: '상태를 갱신하지 못했습니다. 마지막으로 확인한 상태를 표시합니다.', retryAt: current.retryAt }));
  }, []);

  const success = useCallback((signal: AbortSignal) => {
    if (signal.aborted || signal !== control.current.controller?.signal) return;
    setState(previous => ({ ...previous, lastSuccessAt: Date.now() }));
  }, []);
  const finish = useCallback((signal: AbortSignal) => {
    const current = control.current;
    if (signal !== current.controller?.signal) return;
    current.controller = null;
    if (!current.failed) { current.failures = 0; current.retryAt = 0; current.permanent = false; }
    setState(previous => ({ ...previous, isRefreshing: false,
      ...(!current.failed ? { error: null, retryAt: 0 } : {}) }));
  }, []);
  const allowManual = useCallback((): boolean => {
    const current = control.current;
    if (current.controller || Date.now() < current.retryAt) return false;
    current.failures = 0; current.permanent = false;
    return true;
  }, []);

  /** Coalesce cooldown signals into one trailing recovery, without a recurring poll. */
  const defer = useCallback((jobId: string, refresh: () => void): boolean => {
    const current = control.current;
    if (current.jobId !== jobId) return false;
    if (current.permanent || current.failures >= 2) return true;
    const remaining = current.retryAt - Date.now();
    if (remaining <= 0) return false;
    if (!recoveryTimer.current) {
      recoveryTimer.current = setTimeout(() => {
        recoveryTimer.current = null;
        refresh();
      }, Math.min(remaining, 60_000));
    }
    return true;
  }, []);

  return { state: { ...state, retryReady: !state.isRefreshing && state.retryAt <= Math.max(now, Date.now()) },
    begin, fail, success, finish, cancel, reset, allowManual, defer };
}
