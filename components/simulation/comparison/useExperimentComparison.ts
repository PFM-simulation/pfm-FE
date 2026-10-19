'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { compareExperimentResults, type ResultComparison, type ResultComparisonRequest } from '@/lib/api/resultComparison';

/** A response belongs to its exact A/B selection; cancellation never publishes stale evidence. */
export function useExperimentComparison(request: ResultComparisonRequest | null, initialResult: ResultComparison | null = null, calculate?: (request: ResultComparisonRequest, signal: AbortSignal) => Promise<ResultComparison>) {
  const key = JSON.stringify(request);
  const active = useRef<AbortController | null>(null);
  const [state, setState] = useState<{ key: string; result: ResultComparison | null; loading: boolean; error: string | null }>({ key, result: initialResult, loading: false, error: null });
  useEffect(() => {
    active.current?.abort();
    setState(current => current.key === key ? current : { key, result: null, loading: false, error: null });
    return () => active.current?.abort();
  }, [key]);
  const run = useCallback(async () => {
    if (!request) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState({ key, result: null, loading: true, error: null });
    try {
      const result = calculate ? await calculate(request, controller.signal) : await compareExperimentResults(request, { signal: controller.signal });
      if (!controller.signal.aborted) setState({ key, result, loading: false, error: null });
    } catch (error) {
      if (!controller.signal.aborted) setState({ key, result: null, loading: false, error: error instanceof Error ? error.message : '선택한 원본을 다시 확인해 주세요.' });
    }
  }, [key, request, calculate]);
  const cancel = () => { active.current?.abort(); setState({ key, result: null, loading: false, error: null }); };
  return { ...(state.key === key ? state : { result: null, loading: false, error: null }), run, cancel };
}
