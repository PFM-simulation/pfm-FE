'use client';

import { getAuthSessionEpoch } from '@/lib/authSessionEvents';
import { observeJobInputReadiness } from '@/components/simulation/workbench/jobInputPreviewRequest';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  listSimulationJobs,
  type JobSummary,
} from '@/lib/api/jobs';
import {
  listSimulationResults,
  type ResultSummary,
} from '@/lib/api/results';
import { subscribeSimulationEvents } from '@/lib/api/resourceEvents';
import type { SimulationDetail } from '@/lib/api/simulations';
import { ApiError } from '@/lib/apiClient';

interface UseSimulationJobResultsOptions {
  simulationId: string | null;
  refreshKey?: number;
  loadResultsOnSimulationChange?: boolean;
}

export interface SimulationJobListSnapshot {
  simulationId: string;
  selectionGeneration: number;
  items: JobSummary[];
  requestSeq: number;
}

export interface SimulationResultListSnapshot {
  simulationId: string;
  selectionGeneration: number;
  items: ResultSummary[];
  requestSeq: number;
}

export interface SimulationJobResultSyncOutcome {
  result: ResultSummary | null;
  snapshot: SimulationResultListSnapshot | null;
}

export interface SimulationJobResultsState {
  simulation: SimulationDetail | null;
  jobs: JobSummary[] | null;
  results: ResultSummary[] | null;
  jobsSnapshot: SimulationJobListSnapshot | null;
  resultsSnapshot: SimulationResultListSnapshot | null;
  jobsError: string | null;
  resultsError: string | null;
  jobsLoading: boolean;
  resultsLoading: boolean;
  error: string | null;
  loading: boolean;
  getSimulationEventRevision: () => number;
  readJobs: (simulationId: string) => Promise<SimulationJobListSnapshot>;
  refreshJobs: () => Promise<SimulationJobListSnapshot | null>;
  refreshResults: () => Promise<SimulationResultListSnapshot | null>;
  refresh: () => Promise<void>;
  refreshJobsAfterMutation: (eventKey: string) => Promise<SimulationJobListSnapshot | null>;
  refreshResultsAfterMutation: (eventKey: string) => Promise<SimulationResultListSnapshot | null>;
  syncResultForJob: (jobId: string) => Promise<SimulationJobResultSyncOutcome>;
  refreshAfterMutation: (eventKey: string) => Promise<void>;
}

export function useSimulationJobResults({
  simulationId,
  refreshKey,
  loadResultsOnSimulationChange = true,
}: UseSimulationJobResultsOptions): SimulationJobResultsState {
  const [simulationEventSnapshot, setSimulationEventSnapshot] = useState<{
    simulationId: string;
    selectionGeneration: number;
    detail: SimulationDetail;
  } | null>(null);
  const [jobsSnapshot, setJobsSnapshot] = useState<SimulationJobListSnapshot | null>(null);
  const [resultsSnapshot, setResultsSnapshot] = useState<SimulationResultListSnapshot | null>(null);
  const [jobsErrorState, setJobsErrorState] = useState<{
    simulationId: string;
    selectionGeneration: number;
    message: string;
  } | null>(null);
  const [resultsErrorState, setResultsErrorState] = useState<{
    simulationId: string;
    selectionGeneration: number;
    message: string;
  } | null>(null);
  const [jobsLoadingState, setJobsLoadingState] = useState<{
    simulationId: string;
    selectionGeneration: number;
  } | null>(null);
  const [resultsLoadingState, setResultsLoadingState] = useState<{
    simulationId: string;
    selectionGeneration: number;
  } | null>(null);
  const simulationIdRef = useRef(simulationId);
  const jobsRequestSeqRef = useRef(0);
  const resultsRequestSeqRef = useRef(0);
  const jobResultSyncSeqRef = useRef(0);
  const simulationEventRevisionRef = useRef(0);
  const jobsRequestsBySimulationIdRef = useRef(
    new Map<string, ReturnType<typeof listSimulationJobs>>(),
  );
  const resultsRequestsBySimulationIdRef = useRef(
    new Map<string, ReturnType<typeof listSimulationResults>>(),
  );
  const knownResultReadyJobIdsRef = useRef<{
    simulationId: string | null;
    ids: Set<string>;
  }>({ simulationId, ids: new Set() });
  const pendingResultReadyJobIdsRef = useRef(new Set<string>());
  const freshJobsRequestsBySimulationIdRef = useRef(
    new Map<string, {
      eventKey: string;
      request: ReturnType<typeof listSimulationJobs>;
    }>(),
  );
  const freshResultsRequestsBySimulationIdRef = useRef(
    new Map<string, {
      eventKey: string;
      request: ReturnType<typeof listSimulationResults>;
    }>(),
  );
  const mountedRef = useRef(true);
  const selectionRef = useRef({
    simulationId,
    generation: 0,
  });
  const loadResultsOnSimulationChangeRef = useRef(loadResultsOnSimulationChange);
  const previousEffectTargetRef = useRef<{
    simulationId: string | null;
    refreshKey: number;
  } | null>(null);
  loadResultsOnSimulationChangeRef.current = loadResultsOnSimulationChange;
  if (selectionRef.current.simulationId !== simulationId) {
    simulationEventRevisionRef.current += 1;
    selectionRef.current = {
      simulationId,
      generation: selectionRef.current.generation + 1,
    };
    jobsRequestSeqRef.current += 1;
    resultsRequestSeqRef.current += 1;
    jobsRequestsBySimulationIdRef.current.clear();
    resultsRequestsBySimulationIdRef.current.clear();
    freshJobsRequestsBySimulationIdRef.current.clear();
    freshResultsRequestsBySimulationIdRef.current.clear();
    knownResultReadyJobIdsRef.current = {
      simulationId,
      ids: new Set(),
    };
    pendingResultReadyJobIdsRef.current.clear();
  }
  simulationIdRef.current = simulationId;

  const requestJobsTransport = useCallback((targetSimulationId: string) => {
    let request = jobsRequestsBySimulationIdRef.current.get(targetSimulationId);
    if (!request) {
      // The list endpoint is also the backend's authoritative Lab-status
      // synchronization boundary. User-driven reads must not be cache-only.
      request = listSimulationJobs(targetSimulationId, { sync: true });
      jobsRequestsBySimulationIdRef.current.set(targetSimulationId, request);
      const clearRequest = () => {
        if (jobsRequestsBySimulationIdRef.current.get(targetSimulationId) === request) {
          jobsRequestsBySimulationIdRef.current.delete(targetSimulationId);
        }
      };
      void request.then(clearRequest, clearRequest);
    }
    return request;
  }, []);

  const requestResultsTransport = useCallback((targetSimulationId: string, synchronize = false) => {
    // Stored reads must never satisfy a fresh post-mutation read.
    const requestKey = `${targetSimulationId}:${synchronize ? 'fresh' : 'stored'}`;
    let request = resultsRequestsBySimulationIdRef.current.get(requestKey);
    if (!request) {
      const selectionGeneration = selectionRef.current.generation;
      request = listSimulationResults(targetSimulationId, { sync: synchronize }).then(response => {
        // An empty stored list is not evidence that Lab has no outputs. Keep the
        // existing discovery behavior, but do not refresh an abandoned selection.
        if (!synchronize && response.items.length === 0
          && mountedRef.current
          && selectionRef.current.simulationId === targetSimulationId
          && selectionRef.current.generation === selectionGeneration) {
          return listSimulationResults(targetSimulationId, { sync: true });
        }
        return response;
      });
      resultsRequestsBySimulationIdRef.current.set(requestKey, request);
      const clearRequest = () => {
        if (resultsRequestsBySimulationIdRef.current.get(requestKey) === request) {
          resultsRequestsBySimulationIdRef.current.delete(requestKey);
        }
      };
      void request.then(clearRequest, clearRequest);
    }
    return request;
  }, []);

  const requestFreshJobs = useCallback((
    targetSimulationId: string,
    eventKey: string,
  ) => {
    const existingFreshRequest = freshJobsRequestsBySimulationIdRef.current.get(
      targetSimulationId,
    );
    if (existingFreshRequest?.eventKey === eventKey) {
      return existingFreshRequest.request;
    }
    const selectionGeneration = selectionRef.current.generation;
    const requestBeforeMutation = existingFreshRequest?.request
      ?? jobsRequestsBySimulationIdRef.current.get(targetSimulationId);
    const request = (async () => {
      if (requestBeforeMutation) {
        try {
          await requestBeforeMutation;
        } catch {
          // Freshness after a mutation is still required when the older read failed.
        }
      }
      if (
        !mountedRef.current
        || selectionRef.current.simulationId !== targetSimulationId
        || selectionRef.current.generation !== selectionGeneration
      ) {
        throw new Error('The selected simulation changed before the fresh Job read.');
      }
      return requestJobsTransport(targetSimulationId);
    })();
    freshJobsRequestsBySimulationIdRef.current.set(targetSimulationId, {
      eventKey,
      request,
    });
    const clearRequest = () => {
      if (freshJobsRequestsBySimulationIdRef.current.get(targetSimulationId)?.request === request) {
        freshJobsRequestsBySimulationIdRef.current.delete(targetSimulationId);
      }
    };
    void request.then(clearRequest, clearRequest);
    return request;
  }, [requestJobsTransport]);

  const requestFreshResults = useCallback((
    targetSimulationId: string,
    eventKey: string,
  ) => {
    const existingFreshRequest = freshResultsRequestsBySimulationIdRef.current.get(
      targetSimulationId,
    );
    if (existingFreshRequest?.eventKey === eventKey) {
      return existingFreshRequest.request;
    }
    const selectionGeneration = selectionRef.current.generation;
    const requestBeforeMutation = existingFreshRequest?.request
      ?? resultsRequestsBySimulationIdRef.current.get(`${targetSimulationId}:stored`);
    const request = (async () => {
      if (requestBeforeMutation) {
        try {
          await requestBeforeMutation;
        } catch {
          // Freshness after a mutation is still required when the older read failed.
        }
      }
      if (
        !mountedRef.current
        || selectionRef.current.simulationId !== targetSimulationId
        || selectionRef.current.generation !== selectionGeneration
      ) {
        throw new Error('The selected simulation changed before the fresh Result read.');
      }
      return requestResultsTransport(targetSimulationId, true);
    })();
    freshResultsRequestsBySimulationIdRef.current.set(targetSimulationId, {
      eventKey,
      request,
    });
    const clearRequest = () => {
      if (freshResultsRequestsBySimulationIdRef.current.get(targetSimulationId)?.request === request) {
        freshResultsRequestsBySimulationIdRef.current.delete(targetSimulationId);
      }
    };
    void request.then(clearRequest, clearRequest);
    return request;
  }, [requestResultsTransport]);

  const requestJobs = useCallback((targetSimulationId: string) => (
    freshJobsRequestsBySimulationIdRef.current.get(targetSimulationId)?.request
      ?? requestJobsTransport(targetSimulationId)
  ), [requestJobsTransport]);

  const requestResults = useCallback((targetSimulationId: string) => (
    freshResultsRequestsBySimulationIdRef.current.get(targetSimulationId)?.request
      ?? requestResultsTransport(targetSimulationId)
  ), [requestResultsTransport]);

  const getSimulationEventRevision = useCallback(
    () => simulationEventRevisionRef.current,
    [],
  );

  const readJobs = useCallback(async (
    targetSimulationId: string,
  ): Promise<SimulationJobListSnapshot> => {
    const selectionGeneration = selectionRef.current.generation;
    const isCurrentSelection = simulationIdRef.current === targetSimulationId
      && selectionRef.current.simulationId === targetSimulationId;
    const requestSeq = isCurrentSelection
      ? jobsRequestSeqRef.current + 1
      : jobsRequestSeqRef.current;
    if (isCurrentSelection) {
      jobsRequestSeqRef.current = requestSeq;
      setJobsLoadingState({
        simulationId: targetSimulationId,
        selectionGeneration,
      });
      setJobsErrorState(null);
    }

    try {
      const response = await requestJobs(targetSimulationId);
      const snapshot: SimulationJobListSnapshot = {
        simulationId: targetSimulationId,
        selectionGeneration,
        items: response.items,
        requestSeq,
      };
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && jobsRequestSeqRef.current === requestSeq
      ) {
        setJobsSnapshot(snapshot);
      }
      return snapshot;
    } catch (err) {
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && jobsRequestSeqRef.current === requestSeq
      ) {
        const message = err instanceof ApiError
          ? err.message
          : '작업 목록을 불러오지 못했습니다.';
        setJobsErrorState({
          simulationId: targetSimulationId,
          selectionGeneration,
          message,
        });
      }
      throw err;
    } finally {
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && jobsRequestSeqRef.current === requestSeq
      ) {
        setJobsLoadingState(null);
      }
    }
  }, [requestJobs]);

  const refreshJobs = useCallback(async (): Promise<SimulationJobListSnapshot | null> => {
    if (!simulationId) {
      jobsRequestSeqRef.current += 1;
      setJobsSnapshot(null);
      setJobsErrorState(null);
      setJobsLoadingState(null);
      return null;
    }

    try {
      return await readJobs(simulationId);
    } catch {
      return null;
    }
  }, [readJobs, simulationId]);

  const refreshResults = useCallback(async (): Promise<SimulationResultListSnapshot | null> => {
    const targetSimulationId = simulationId;
    const selectionGeneration = selectionRef.current.generation;
    const requestSeq = resultsRequestSeqRef.current + 1;
    resultsRequestSeqRef.current = requestSeq;

    if (!targetSimulationId) {
      setResultsSnapshot(null);
      setResultsErrorState(null);
      setResultsLoadingState(null);
      return null;
    }

    setResultsLoadingState({
      simulationId: targetSimulationId,
      selectionGeneration,
    });
    setResultsErrorState(null);

    try {
      const response = await requestResults(targetSimulationId);
      const snapshot: SimulationResultListSnapshot = {
        simulationId: targetSimulationId,
        selectionGeneration,
        items: response.items,
        requestSeq,
      };
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && resultsRequestSeqRef.current === requestSeq
      ) {
        setResultsSnapshot(snapshot);
      } else if (
        mountedRef.current
        && simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && response.items.length > 0
      ) {
        // A newer synchronization may still be waiting on Lab. Permit the first
        // saved snapshot to open the viewer, but never replace a newer snapshot
        // (including an authoritative empty list after deletion).
        setResultsSnapshot(current => (
          current?.simulationId === targetSimulationId
          && current.selectionGeneration === selectionGeneration
            ? current : snapshot
        ));
      }
      return simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && resultsRequestSeqRef.current === requestSeq
        ? snapshot
        : null;
    } catch (err) {
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && resultsRequestSeqRef.current === requestSeq
      ) {
        const message = err instanceof ApiError
          ? err.message
          : '결과 목록을 불러오지 못했습니다.';
        setResultsErrorState({
          simulationId: targetSimulationId,
          selectionGeneration,
          message,
        });
      }
      return null;
    } finally {
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && resultsRequestSeqRef.current === requestSeq
      ) {
        setResultsLoadingState(null);
      }
    }
  }, [requestResults, simulationId]);

  const refreshJobsAfterMutation = useCallback(async (
    eventKey: string,
  ): Promise<SimulationJobListSnapshot | null> => {
    const targetSimulationId = simulationId;
    const selectionGeneration = selectionRef.current.generation;
    const requestSeq = jobsRequestSeqRef.current + 1;
    jobsRequestSeqRef.current = requestSeq;

    if (!targetSimulationId) {
      setJobsSnapshot(null);
      setJobsErrorState(null);
      setJobsLoadingState(null);
      return null;
    }

    setJobsLoadingState({
      simulationId: targetSimulationId,
      selectionGeneration,
    });
    setJobsErrorState(null);

    try {
      if (
        simulationIdRef.current !== targetSimulationId
        || selectionRef.current.generation !== selectionGeneration
        || jobsRequestSeqRef.current !== requestSeq
      ) return null;

      const response = await requestFreshJobs(targetSimulationId, eventKey);
      const snapshot: SimulationJobListSnapshot = {
        simulationId: targetSimulationId,
        selectionGeneration,
        items: response.items,
        requestSeq,
      };
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && jobsRequestSeqRef.current === requestSeq
      ) {
        setJobsSnapshot(snapshot);
      }
      return simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && jobsRequestSeqRef.current === requestSeq
        ? snapshot
        : null;
    } catch (err) {
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && jobsRequestSeqRef.current === requestSeq
      ) {
        const message = err instanceof ApiError
          ? err.message
          : '작업 목록을 불러오지 못했습니다.';
        setJobsErrorState({
          simulationId: targetSimulationId,
          selectionGeneration,
          message,
        });
      }
      return null;
    } finally {
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && jobsRequestSeqRef.current === requestSeq
      ) {
        setJobsLoadingState(null);
      }
    }
  }, [requestFreshJobs, simulationId]);

  const refreshResultsAfterMutation = useCallback(async (
    eventKey: string,
  ): Promise<SimulationResultListSnapshot | null> => {
    const targetSimulationId = simulationId;
    const selectionGeneration = selectionRef.current.generation;
    const requestSeq = resultsRequestSeqRef.current + 1;
    resultsRequestSeqRef.current = requestSeq;

    if (!targetSimulationId) {
      setResultsSnapshot(null);
      setResultsErrorState(null);
      setResultsLoadingState(null);
      return null;
    }

    setResultsLoadingState({
      simulationId: targetSimulationId,
      selectionGeneration,
    });
    setResultsErrorState(null);

    try {
      if (
        simulationIdRef.current !== targetSimulationId
        || selectionRef.current.generation !== selectionGeneration
        || resultsRequestSeqRef.current !== requestSeq
      ) return null;

      const response = await requestFreshResults(targetSimulationId, eventKey);
      const snapshot: SimulationResultListSnapshot = {
        simulationId: targetSimulationId,
        selectionGeneration,
        items: response.items,
        requestSeq,
      };
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && resultsRequestSeqRef.current === requestSeq
      ) {
        setResultsSnapshot(snapshot);
      }
      return simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && resultsRequestSeqRef.current === requestSeq
        ? snapshot
        : null;
    } catch (err) {
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && resultsRequestSeqRef.current === requestSeq
      ) {
        const message = err instanceof ApiError
          ? err.message
          : '결과 목록을 불러오지 못했습니다.';
        setResultsErrorState({
          simulationId: targetSimulationId,
          selectionGeneration,
          message,
        });
      }
      return null;
    } finally {
      if (
        simulationIdRef.current === targetSimulationId
        && selectionRef.current.generation === selectionGeneration
        && resultsRequestSeqRef.current === requestSeq
      ) {
        setResultsLoadingState(null);
      }
    }
  }, [requestFreshResults, simulationId]);

  const syncResultForJob = useCallback(async (
    jobId: string,
  ): Promise<SimulationJobResultSyncOutcome> => {
    const targetSimulationId = simulationIdRef.current;
    const selectionGeneration = selectionRef.current.generation;
    // Job navigation can reuse an authorized persisted Result identity. Original
    // frame bytes are still verified separately by the manifest/chunk contract.
    const storedSnapshot = await refreshResults();
    if (simulationIdRef.current !== targetSimulationId
      || selectionRef.current.generation !== selectionGeneration) {
      return { result: null, snapshot: null };
    }
    const storedResult = storedSnapshot?.items.find(result => result.jobId === jobId);
    if (storedResult) return { result: storedResult, snapshot: storedSnapshot };
    // Empty reads already attempted discovery; failures retain their error.
    if (!storedSnapshot || storedSnapshot.items.length === 0) {
      return { result: null, snapshot: storedSnapshot };
    }

    const requestSeqBeforeSync = resultsRequestSeqRef.current;
    const nextEventKey = () => {
      jobResultSyncSeqRef.current += 1;
      return `job-selection:${jobId}:${jobResultSyncSeqRef.current}`;
    };

    let snapshot = await refreshResultsAfterMutation(nextEventKey());
    const wasSupersededByCurrentSelection = snapshot === null
      && targetSimulationId !== null
      && simulationIdRef.current === targetSimulationId
      && selectionRef.current.generation === selectionGeneration
      && resultsRequestSeqRef.current > requestSeqBeforeSync + 1;
    if (wasSupersededByCurrentSelection) {
      snapshot = await refreshResultsAfterMutation(nextEventKey());
    }

    return {
      result: snapshot?.items.find(result => result.jobId === jobId) ?? null,
      snapshot,
    };
  }, [refreshResults, refreshResultsAfterMutation]);

  const refresh = useCallback(async () => {
    await Promise.all([refreshJobs(), refreshResults()]);
  }, [refreshJobs, refreshResults]);

  const refreshAfterMutation = useCallback(async (eventKey: string) => {
    await Promise.all([
      refreshJobsAfterMutation(eventKey),
      refreshResultsAfterMutation(eventKey),
    ]);
  }, [refreshJobsAfterMutation, refreshResultsAfterMutation]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const target = {
      simulationId,
      refreshKey: refreshKey ?? 0,
    };
    const previousTarget = previousEffectTargetRef.current;
    previousEffectTargetRef.current = target;
    const isExplicitRefresh = previousTarget?.simulationId === target.simulationId
      && previousTarget.refreshKey !== target.refreshKey;

    void refreshJobs();
    if (
      !simulationId
      || isExplicitRefresh
      || loadResultsOnSimulationChangeRef.current
    ) {
      void refreshResults();
    }

    return () => {
      jobsRequestSeqRef.current += 1;
      resultsRequestSeqRef.current += 1;
    };
  }, [refreshJobs, refreshKey, refreshResults, simulationId]);

  useEffect(() => {
    if (
      !simulationId
      || resultsSnapshot?.simulationId !== simulationId
      || resultsSnapshot.selectionGeneration !== selectionRef.current.generation
    ) return;

    const tracker = knownResultReadyJobIdsRef.current;
    if (tracker.simulationId !== simulationId) {
      knownResultReadyJobIdsRef.current = {
        simulationId,
        ids: new Set(resultsSnapshot.items.map(result => result.jobId)),
      };
      return;
    }
    resultsSnapshot.items.forEach(result => tracker.ids.add(result.jobId));
  }, [resultsSnapshot, simulationId]);

  useEffect(() => {
    if (!simulationId) return;

    const targetSimulationId = simulationId;
    const selectionGeneration = selectionRef.current.generation;
    const knownResultReadyJobIds = knownResultReadyJobIdsRef.current.ids;
    const inputReadinessEpoch = getAuthSessionEpoch();
    const subscription = subscribeSimulationEvents(targetSimulationId, {
      onEvent: event => {
        if (
          simulationIdRef.current !== targetSimulationId
          || selectionRef.current.generation !== selectionGeneration
        ) return;

        if (event.type === 'error') {
          setJobsErrorState({
            simulationId: targetSimulationId,
            selectionGeneration,
            message: event.data.message,
          });
          return;
        }
        if (event.type !== 'snapshot' && event.type !== 'updated') return;
        observeJobInputReadiness(event.data.jobs, inputReadinessEpoch);

        const requestSeq = jobsRequestSeqRef.current + 1;
        jobsRequestSeqRef.current = requestSeq;
        simulationEventRevisionRef.current += 1;
        setSimulationEventSnapshot({
          simulationId: targetSimulationId,
          selectionGeneration,
          detail: event.data.simulation,
        });
        setJobsSnapshot({
          simulationId: targetSimulationId,
          selectionGeneration,
          items: event.data.jobs,
          requestSeq,
        });
        setJobsLoadingState(null);
        setJobsErrorState(null);

        const newlyReadyJobIds = event.data.resultReadyJobIds.filter(
          jobId => (
            !knownResultReadyJobIds.has(jobId)
            && !pendingResultReadyJobIdsRef.current.has(jobId)
          ),
        );
        if (newlyReadyJobIds.length > 0) {
          newlyReadyJobIds.forEach(jobId => pendingResultReadyJobIdsRef.current.add(jobId));
          void refreshResultsAfterMutation(
            `simulation-events:${event.sequence}:${newlyReadyJobIds.join(',')}`,
          ).then(snapshot => {
            newlyReadyJobIds.forEach(jobId => pendingResultReadyJobIdsRef.current.delete(jobId));
            if (!snapshot) return;
            const materializedJobIds = new Set(snapshot.items.map(result => result.jobId));
            newlyReadyJobIds.forEach(jobId => {
              if (materializedJobIds.has(jobId)) knownResultReadyJobIds.add(jobId);
            });
          });
        }
      },
      onError: socketError => {
        if (
          socketError.retryable
          || simulationIdRef.current !== targetSimulationId
          || selectionRef.current.generation !== selectionGeneration
        ) return;
        setJobsErrorState({
          simulationId: targetSimulationId,
          selectionGeneration,
          message: socketError.message,
        });
      },
    });

    return () => subscription.cleanup();
  }, [refreshResultsAfterMutation, simulationId]);

  const jobs = jobsSnapshot?.simulationId === simulationId
    && jobsSnapshot.selectionGeneration === selectionRef.current.generation
    ? jobsSnapshot.items
    : null;
  const simulation = simulationEventSnapshot?.simulationId === simulationId
    && simulationEventSnapshot.selectionGeneration === selectionRef.current.generation
    ? simulationEventSnapshot.detail
    : null;
  const results = resultsSnapshot?.simulationId === simulationId
    && resultsSnapshot.selectionGeneration === selectionRef.current.generation
    ? resultsSnapshot.items
    : null;
  const jobsError = jobsErrorState?.simulationId === simulationId
    && jobsErrorState.selectionGeneration === selectionRef.current.generation
    ? jobsErrorState.message
    : null;
  const resultsError = resultsErrorState?.simulationId === simulationId
    && resultsErrorState.selectionGeneration === selectionRef.current.generation
    ? resultsErrorState.message
    : null;
  const jobsRequestLoading = jobsLoadingState?.simulationId === simulationId
    && jobsLoadingState.selectionGeneration === selectionRef.current.generation;
  // Effects start after the first committed render. Treat a selected Simulation
  // without an authoritative snapshot as loading during that pre-request frame.
  const jobsLoading = jobsRequestLoading
    || (!!simulationId && jobs === null && jobsError === null);
  const resultsLoading = resultsLoadingState?.simulationId === simulationId
    && resultsLoadingState.selectionGeneration === selectionRef.current.generation;

  return {
    simulation,
    jobs,
    results,
    jobsSnapshot: jobs === null ? null : jobsSnapshot,
    resultsSnapshot: results === null ? null : resultsSnapshot,
    jobsError,
    resultsError,
    jobsLoading,
    resultsLoading,
    error: jobsError ?? resultsError,
    loading: jobsLoading || resultsLoading,
    getSimulationEventRevision,
    readJobs,
    refreshJobs,
    refreshResults,
    refresh,
    refreshJobsAfterMutation,
    refreshResultsAfterMutation,
    syncResultForJob,
    refreshAfterMutation,
  };
}
