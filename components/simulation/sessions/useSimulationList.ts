'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

import {
  listSimulations,
  type SimulationSummary,
} from '@/lib/api/simulations';
import { ApiError } from '@/lib/apiClient';
import {
  SIMULATION_LIST_FETCH_SIZE,
  SIMULATION_LIST_MAX_FETCH_PAGES,
  SIMULATION_LIST_PAGE_SIZE,
} from './simulationListConstants';

export {
  SIMULATION_LIST_FETCH_SIZE,
  SIMULATION_LIST_PAGE_SIZE,
} from './simulationListConstants';

interface UseSimulationListOptions {
  refreshKey?: number;
}

interface UseSimulationListResult {
  items: SimulationSummary[] | null;
  allItems: SimulationSummary[];
  visible: SimulationSummary[];
  error: string | null;
  loading: boolean;
  page: number;
  safePage: number;
  totalPages: number;
  showPagination: boolean;
  setPage: Dispatch<SetStateAction<number>>;
  refresh: () => Promise<void>;
}

interface SimulationListRequest {
  controller: AbortController;
  request: Promise<SimulationSummary[]>;
}

async function listAllSimulations(signal: AbortSignal): Promise<SimulationSummary[]> {
  // 응답 total 까지 서버 page 를 순회한다. 첫 페이지만 읽으면 101번째 이후 시뮬레이션이
  // 사이드바에서 조용히 사라져 사용자가 오래된 실험에 접근할 수 없다.
  const collected: SimulationSummary[] = [];
  for (let nextPage = 1; nextPage <= SIMULATION_LIST_MAX_FETCH_PAGES; nextPage += 1) {
    const data = await listSimulations({
      page: nextPage,
      size: SIMULATION_LIST_FETCH_SIZE,
    }, { signal });
    collected.push(...data.items);
    if (collected.length >= data.total || data.items.length === 0) break;
  }
  return collected;
}

export function useSimulationList({
  refreshKey,
}: UseSimulationListOptions = {}): UseSimulationListResult {
  const [items, setItems] = useState<SimulationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const requestSeqRef = useRef(0);
  const effectGenerationRef = useRef(0);
  const activeRequestKeyRef = useRef<string | null>(null);
  const listRequestsByKeyRef = useRef(
    new Map<string, SimulationListRequest>(),
  );

  const loadSimulations = useCallback(async (inFlightKey?: string) => {
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    setLoading(true);
    setError(null);

    try {
      const requestKey = inFlightKey ?? `refresh:${requestSeq}`;
      const previousRequestKey = activeRequestKeyRef.current;
      if (previousRequestKey && previousRequestKey !== requestKey) {
        listRequestsByKeyRef.current.get(previousRequestKey)?.controller.abort();
      }
      activeRequestKeyRef.current = requestKey;

      let inFlight = listRequestsByKeyRef.current.get(requestKey);

      if (!inFlight || inFlight.controller.signal.aborted) {
        const controller = new AbortController();
        const request = listAllSimulations(controller.signal);
        inFlight = { controller, request };
        listRequestsByKeyRef.current.set(requestKey, inFlight);

        const clearRequest = () => {
          if (listRequestsByKeyRef.current.get(requestKey)?.request === request) {
            listRequestsByKeyRef.current.delete(requestKey);
          }
          if (activeRequestKeyRef.current === requestKey) {
            activeRequestKeyRef.current = null;
          }
        };
        void request.then(clearRequest, clearRequest);
      }

      const collected = await inFlight.request;
      if (requestSeqRef.current !== requestSeq) return;
      setItems(collected);
      setPage(1);
    } catch (err) {
      if (requestSeqRef.current !== requestSeq) return;
      const message = err instanceof ApiError
        ? err.message
        : '시뮬레이션 목록을 불러오지 못했습니다.';
      setError(message);
    } finally {
      if (requestSeqRef.current === requestSeq) {
        setLoading(false);
      }
    }
  }, []);

  const refresh = useCallback(
    () => loadSimulations(),
    [loadSimulations],
  );

  useEffect(() => {
    const effectGeneration = effectGenerationRef.current + 1;
    effectGenerationRef.current = effectGeneration;
    const requestsByKey = listRequestsByKeyRef.current;
    // Keep StrictMode's replay on one request without merging a later invalidation.
    void loadSimulations(`effect:${refreshKey ?? 0}`);

    return () => {
      requestSeqRef.current += 1;
      void Promise.resolve().then(() => {
        if (effectGenerationRef.current !== effectGeneration) return;
        const activeRequestKey = activeRequestKeyRef.current;
        if (!activeRequestKey) return;
        requestsByKey.get(activeRequestKey)?.controller.abort();
        activeRequestKeyRef.current = null;
      });
    };
  }, [loadSimulations, refreshKey]);

  const allItems = useMemo(() => items ?? [], [items]);
  const totalPages = Math.max(1, Math.ceil(allItems.length / SIMULATION_LIST_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = useMemo(
    () => allItems.slice(
      (safePage - 1) * SIMULATION_LIST_PAGE_SIZE,
      safePage * SIMULATION_LIST_PAGE_SIZE,
    ),
    [allItems, safePage],
  );
  const showPagination = allItems.length > SIMULATION_LIST_PAGE_SIZE;

  return {
    items,
    allItems,
    visible,
    error,
    loading,
    page,
    safePage,
    totalPages,
    showPagination,
    setPage,
    refresh,
  };
}
