'use client';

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
import { ApiError } from '@/lib/apiClient';

interface UseSimulationJobResultsOptions {
  simulationId: string | null;
  refreshKey?: number;
}

interface UseSimulationJobResultsResult {
  jobs: JobSummary[] | null;
  results: ResultSummary[] | null;
  error: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

export function useSimulationJobResults({
  simulationId,
  refreshKey,
}: UseSimulationJobResultsOptions): UseSimulationJobResultsResult {
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const [results, setResults] = useState<ResultSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const requestSeqRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;

    if (!simulationId) {
      setJobs(null);
      setResults(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [jobsRes, resultsRes] = await Promise.all([
        listSimulationJobs(simulationId, { sync: false }),
        listSimulationResults(simulationId),
      ]);
      if (requestSeqRef.current !== requestSeq) return;
      setJobs(jobsRes.items);
      setResults(resultsRes.items);
    } catch (err) {
      if (requestSeqRef.current !== requestSeq) return;
      const message = err instanceof ApiError
        ? err.message
        : '작업/결과 목록을 불러오지 못했습니다.';
      setError(message);
    } finally {
      if (requestSeqRef.current === requestSeq) {
        setLoading(false);
      }
    }
  }, [simulationId]);

  useEffect(() => {
    void refresh();

    return () => {
      requestSeqRef.current += 1;
    };
  }, [refresh, refreshKey]);

  return {
    jobs,
    results,
    error,
    loading,
    refresh,
  };
}
