'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import {
  buildAdminQueryKeys,
  getJob,
  listJobEvents,
  listSimulationJobs,
  type JobSummary,
} from '@/lib/api/admin';
import { ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS, isActiveJobStatus } from './adminPolling';

const CACHE_ONLY_SYNC = { sync: false } as const;
const LAB_SYNC = { sync: true } as const;

interface AdminJobAsyncRefreshOptions {
  enabled: boolean;
  simulationId: string;
  jobId: string;
  shouldRefresh: boolean;
}

interface AdminJobRefreshRun {
  controller: AbortController;
  generation: number;
  promise: Promise<boolean>;
}

interface AdminJobAsyncRefreshResult {
  refreshNow: () => Promise<void>;
}

function hasActiveJobs(jobs: JobSummary[]): boolean {
  return jobs.some(job => isActiveJobStatus(job.status));
}

function isBrowserVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

/**
 * Serializes the admin Job refresh sequence and schedules the next cycle only
 * after the current Lab-sync and cache-only reads have settled.
 */
export function useAdminJobAsyncRefresh({
  enabled,
  simulationId,
  jobId,
  shouldRefresh,
}: AdminJobAsyncRefreshOptions): AdminJobAsyncRefreshResult {
  const queryClient = useQueryClient();
  const optionsRef = useRef({ enabled, simulationId, jobId, shouldRefresh });
  const generationRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRunRef = useRef<AdminJobRefreshRun | null>(null);
  const refreshNowRef = useRef<(generation?: number) => Promise<void>>(async () => undefined);

  optionsRef.current = { enabled, simulationId, jobId, shouldRefresh };

  const clearScheduledRefresh = useCallback(() => {
    if (timerRef.current === null) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const scheduleNextRefresh = useCallback((generation: number) => {
    clearScheduledRefresh();
    const options = optionsRef.current;
    if (
      generationRef.current !== generation
      || !options.enabled
      || !options.simulationId
      || !options.shouldRefresh
      || !isBrowserVisible()
    ) return;

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void refreshNowRef.current(generation);
    }, ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS);
  }, [clearScheduledRefresh]);

  const runRefreshCycle = useCallback((
    generation: number,
    controller: AbortController,
  ): Promise<boolean> => {
    const options = optionsRef.current;
    return (async () => {
      let shouldContinue = true;
      let jobs: JobSummary[] | null = null;

      try {
        const response = await queryClient.fetchQuery({
          queryKey: buildAdminQueryKeys.jobs(options.simulationId, LAB_SYNC),
          queryFn: () => listSimulationJobs(
            options.simulationId,
            LAB_SYNC,
            { signal: controller.signal },
          ),
          staleTime: 0,
        });
        jobs = response.items;
        shouldContinue = hasActiveJobs(jobs);
      } catch {
        if (controller.signal.aborted || generationRef.current !== generation) return false;
      }

      if (
        controller.signal.aborted
        || generationRef.current !== generation
        || optionsRef.current.simulationId !== options.simulationId
      ) return false;

      if (!options.jobId) return shouldContinue;

      try {
        const selectedJob = await queryClient.fetchQuery({
          queryKey: buildAdminQueryKeys.jobDetail(options.jobId, CACHE_ONLY_SYNC),
          queryFn: () => getJob(
            options.jobId,
            CACHE_ONLY_SYNC,
            { signal: controller.signal },
          ),
          staleTime: 0,
        });
        shouldContinue = shouldContinue || isActiveJobStatus(selectedJob.status);

        if (
          selectedJob.simulationId === options.simulationId
          && !controller.signal.aborted
          && generationRef.current === generation
        ) {
          await queryClient.fetchQuery({
            queryKey: buildAdminQueryKeys.jobEvents(options.jobId, CACHE_ONLY_SYNC),
            queryFn: () => listJobEvents(
              options.jobId,
              CACHE_ONLY_SYNC,
              { signal: controller.signal },
            ),
            staleTime: 0,
          });
        }
      } catch {
        if (controller.signal.aborted || generationRef.current !== generation) return false;
        shouldContinue = true;
      }

      return shouldContinue;
    })();
  }, [queryClient]);

  const refreshNow = useCallback(async (expectedGeneration?: number) => {
    const generation = expectedGeneration ?? generationRef.current;
    const options = optionsRef.current;
    if (
      generationRef.current !== generation
      || !options.enabled
      || !options.simulationId
    ) return;

    clearScheduledRefresh();
    const activeRun = activeRunRef.current;
    if (activeRun?.generation === generation) {
      await activeRun.promise;
      return;
    }

    const controller = new AbortController();
    const promise = runRefreshCycle(generation, controller);
    const run = { controller, generation, promise };
    activeRunRef.current = run;

    let shouldContinue = false;
    try {
      shouldContinue = await promise;
    } finally {
      if (activeRunRef.current === run) activeRunRef.current = null;
    }

    if (
      generationRef.current === generation
      && optionsRef.current.enabled
      && optionsRef.current.simulationId === options.simulationId
      && shouldContinue
    ) {
      scheduleNextRefresh(generation);
    }
  }, [clearScheduledRefresh, runRefreshCycle, scheduleNextRefresh]);
  refreshNowRef.current = refreshNow;

  useEffect(() => {
    generationRef.current += 1;
    const generation = generationRef.current;
    clearScheduledRefresh();
    activeRunRef.current?.controller.abort();
    activeRunRef.current = null;

    if (enabled && simulationId && optionsRef.current.shouldRefresh) {
      scheduleNextRefresh(generation);
    }

    const refreshWhenVisible = () => {
      if (!isBrowserVisible()) {
        clearScheduledRefresh();
        return;
      }
      void refreshNowRef.current(generation);
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      clearScheduledRefresh();
      if (activeRunRef.current?.generation === generation) {
        activeRunRef.current.controller.abort();
        activeRunRef.current = null;
      }
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [
    clearScheduledRefresh,
    enabled,
    jobId,
    scheduleNextRefresh,
    simulationId,
  ]);

  useEffect(() => {
    const generation = generationRef.current;
    if (!enabled || !simulationId || !shouldRefresh) {
      clearScheduledRefresh();
      return;
    }
    if (activeRunRef.current?.generation !== generation && timerRef.current === null) {
      scheduleNextRefresh(generation);
    }
  }, [clearScheduledRefresh, enabled, scheduleNextRefresh, shouldRefresh, simulationId]);

  return { refreshNow };
}
