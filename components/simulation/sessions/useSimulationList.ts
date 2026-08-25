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
  type SimulationStatus,
  type SimulationSummary,
} from '@/lib/api/simulations';
import { ApiError } from '@/lib/apiClient';
import {
  SIMULATION_LIST_FETCH_SIZE,
  SIMULATION_LIST_PAGE_SIZE,
} from './simulationListConstants';

export {
  SIMULATION_LIST_FETCH_SIZE,
  SIMULATION_LIST_PAGE_SIZE,
} from './simulationListConstants';

interface UseSimulationListOptions {
  refreshKey?: number;
  status?: SimulationStatus;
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

const SIMULATION_LIST_SNAPSHOT_MAX_ATTEMPTS = 3;

async function listAllSimulations(
  signal: AbortSignal,
  status?: SimulationStatus,
): Promise<SimulationSummary[]> {
  // Offset pages are ordered by mutable updatedAt. A row moving between page
  // reads can otherwise duplicate one ID and omit another while still reaching
  // `total`. Publish only a complete, duplicate-free pass; bounded restarts
  // preserve the previous UI snapshot if the collection remains unstable.
  for (let attempt = 0; attempt < SIMULATION_LIST_SNAPSHOT_MAX_ATTEMPTS; attempt += 1) {
    const collectedById = new Map<string, SimulationSummary>();
    let expectedTotal: number | null = null;
    let nextPage = 1;
    let inconsistent = false;

    while (true) {
      const data = await listSimulations({
        status,
        page: nextPage,
        size: SIMULATION_LIST_FETCH_SIZE,
      }, { signal });
      if (status && data.items.some(simulation => simulation.status !== status)) {
        throw new Error('Filtered simulation list response contains an unexpected status.');
      }
      if (expectedTotal === null) {
        expectedTotal = data.total;
      } else if (data.total !== expectedTotal) {
        inconsistent = true;
        break;
      }

      data.items.forEach(simulation => {
        if (collectedById.has(simulation.simulationId)) inconsistent = true;
        collectedById.set(simulation.simulationId, simulation);
      });
      if (inconsistent) break;
      if (collectedById.size === expectedTotal) {
        return Array.from(collectedById.values());
      }
      if (data.items.length === 0 || data.items.length < SIMULATION_LIST_FETCH_SIZE) {
        inconsistent = true;
        break;
      }
      nextPage += 1;
    }

    if (!inconsistent && collectedById.size === expectedTotal) {
      return Array.from(collectedById.values());
    }
  }

  throw new Error('시뮬레이션 목록이 변경 중입니다. 잠시 후 다시 시도해 주세요.');
}

export function useSimulationList({
  refreshKey,
  status,
}: UseSimulationListOptions = {}): UseSimulationListResult {
  const [items, setItems] = useState<SimulationSummary[] | null>(null);
  const [itemsRequestKey, setItemsRequestKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const requestSeqRef = useRef(0);
  const effectGenerationRef = useRef(0);
  const activeRequestKeyRef = useRef<string | null>(null);
  const listRequestsByKeyRef = useRef(
    new Map<string, SimulationListRequest>(),
  );
  const statusRequestKey = status ?? 'all';

  const loadSimulations = useCallback(async (inFlightKey?: string) => {
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    setLoading(true);
    setError(null);

    try {
      const requestKey = `${statusRequestKey}:${inFlightKey ?? `refresh:${requestSeq}`}`;
      const previousRequestKey = activeRequestKeyRef.current;
      if (previousRequestKey && previousRequestKey !== requestKey) {
        listRequestsByKeyRef.current.get(previousRequestKey)?.controller.abort();
      }
      activeRequestKeyRef.current = requestKey;

      let inFlight = listRequestsByKeyRef.current.get(requestKey);

      if (!inFlight || inFlight.controller.signal.aborted) {
        const controller = new AbortController();
        const request = listAllSimulations(controller.signal, status);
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
      setItemsRequestKey(statusRequestKey);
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
  }, [status, statusRequestKey]);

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

  const currentItems = itemsRequestKey === statusRequestKey ? items : null;
  const allItems = useMemo(() => currentItems ?? [], [currentItems]);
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
    items: currentItems,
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
