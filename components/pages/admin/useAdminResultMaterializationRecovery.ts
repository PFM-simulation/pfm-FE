'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';

import {
  readAdminSimulationResultsSnapshot,
  reconcileAdminTerminalJob,
} from '@/components/pages/admin/adminJobMutations';
import { isActiveJobStatus } from '@/components/pages/admin/adminPolling';
import type { JobDetail, JobStatus, JobSummary } from '@/lib/api/admin';

const INITIAL_RECOVERY_DELAY_MS = 3_000;
const MAX_RECOVERY_DELAY_MS = 30_000;
const MAX_RECOVERY_ATTEMPTS = 8;
const MAX_RECOVERY_DURATION_MS = 180_000;

interface AdminResultMaterializationCandidate {
  jobId: string;
  status: JobStatus;
  finishedAt?: string | null;
}

interface AdminResultMaterializationRun {
  controller: AbortController;
  jobId: string;
  snapshotKey: string;
}

interface UseAdminResultMaterializationRecoveryOptions {
  enabled: boolean;
  simulationId: string;
  jobs?: JobSummary[];
  jobsUpdatedAt: number;
  selectedJob?: JobDetail;
  selectedJobUpdatedAt: number;
}

type AdminResultRecoveryOutcome = 'resolved' | 'exhausted' | 'aborted';

function getRecoveryKey(simulationId: string, jobId: string): string {
  return JSON.stringify([simulationId, jobId]);
}

function getSnapshotKey(
  simulationId: string,
  candidate: AdminResultMaterializationCandidate,
): string {
  return [
    simulationId,
    candidate.jobId,
    candidate.status,
    candidate.finishedAt ?? '',
  ].join(':');
}

function waitForRecoveryDelay(delayMs: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(signal.reason);

  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      signal.removeEventListener('abort', abortDelay);
      resolve();
    }, delayMs);
    const abortDelay = () => {
      clearTimeout(timeoutId);
      reject(signal.reason);
    };

    signal.addEventListener('abort', abortDelay, { once: true });
  });
}

async function reconcileCandidate(
  queryClient: QueryClient,
  simulationId: string,
  candidate: AdminResultMaterializationCandidate,
  signal: AbortSignal,
): Promise<{ isResolved: boolean; status: JobStatus }> {
  const snapshot = await reconcileAdminTerminalJob(
    queryClient,
    candidate.jobId,
    simulationId,
    { signal },
  );
  const status = snapshot.status ?? candidate.status;

  return {
    isResolved: status !== 'completed' || snapshot.resultMaterialized,
    status,
  };
}

/**
 * Runs bounded Result materialization recovery as one abortable async workflow
 * per terminal Job. Delay and HTTP phases are awaited, so retries never overlap.
 */
async function recoverResultMaterialization(
  queryClient: QueryClient,
  simulationId: string,
  initialCandidate: AdminResultMaterializationCandidate,
  signal: AbortSignal,
): Promise<AdminResultRecoveryOutcome> {
  let candidate = initialCandidate;
  let needsFullConvergence = true;
  const startedAt = Date.now();

  try {
    const initialSnapshot = await reconcileCandidate(
      queryClient,
      simulationId,
      candidate,
      signal,
    );
    candidate = { ...candidate, status: initialSnapshot.status };
    needsFullConvergence = false;
    if (initialSnapshot.isResolved) return 'resolved';
  } catch {
    if (signal.aborted) return 'aborted';
  }

  for (let attempt = 0; attempt < MAX_RECOVERY_ATTEMPTS; attempt += 1) {
    if (Date.now() - startedAt >= MAX_RECOVERY_DURATION_MS) return 'exhausted';

    const delay = Math.min(
      INITIAL_RECOVERY_DELAY_MS * (2 ** Math.min(attempt, 4)),
      MAX_RECOVERY_DELAY_MS,
    );

    try {
      await waitForRecoveryDelay(delay, signal);

      if (needsFullConvergence) {
        const convergedSnapshot = await reconcileCandidate(
          queryClient,
          simulationId,
          candidate,
          signal,
        );
        candidate = { ...candidate, status: convergedSnapshot.status };
        needsFullConvergence = false;
        if (convergedSnapshot.isResolved) return 'resolved';
        continue;
      }

      const results = await readAdminSimulationResultsSnapshot(
        queryClient,
        simulationId,
        { signal },
      );
      if (!results.items.some(result => result.jobId === candidate.jobId)) continue;

      const finalSnapshot = await reconcileCandidate(
        queryClient,
        simulationId,
        candidate,
        signal,
      );
      candidate = { ...candidate, status: finalSnapshot.status };
      if (finalSnapshot.isResolved) return 'resolved';
    } catch {
      if (signal.aborted) return 'aborted';
      needsFullConvergence = true;
    }
  }

  return 'exhausted';
}

/** Owns terminal Job recovery independently from the Admin presentation component. */
export function useAdminResultMaterializationRecovery({
  enabled,
  simulationId,
  jobs,
  jobsUpdatedAt,
  selectedJob,
  selectedJobUpdatedAt,
}: UseAdminResultMaterializationRecoveryOptions): void {
  const queryClient = useQueryClient();
  const generationRef = useRef(0);
  const runsRef = useRef(new Map<string, AdminResultMaterializationRun>());
  const resolvedSnapshotsRef = useRef(new Set<string>());

  const abortAllRuns = useCallback(() => {
    runsRef.current.forEach(run => run.controller.abort());
    runsRef.current.clear();
  }, []);

  useEffect(() => {
    generationRef.current += 1;
    abortAllRuns();
    resolvedSnapshotsRef.current.clear();

    return () => {
      generationRef.current += 1;
      abortAllRuns();
    };
  }, [abortAllRuns, enabled, simulationId]);

  useEffect(() => {
    if (!enabled || !simulationId) return;

    const generation = generationRef.current;
    const candidates = new Map<string, AdminResultMaterializationCandidate>();
    jobs?.forEach(job => candidates.set(job.jobId, job));
    if (
      selectedJob
      && (!selectedJob.simulationId || selectedJob.simulationId === simulationId)
    ) {
      candidates.set(selectedJob.jobId, selectedJob);
    }

    runsRef.current.forEach((run, recoveryKey) => {
      if (candidates.has(run.jobId)) return;
      run.controller.abort();
      runsRef.current.delete(recoveryKey);
    });

    candidates.forEach((candidate) => {
      const recoveryKey = getRecoveryKey(simulationId, candidate.jobId);
      const existingRun = runsRef.current.get(recoveryKey);
      if (isActiveJobStatus(candidate.status)) {
        existingRun?.controller.abort();
        runsRef.current.delete(recoveryKey);
        return;
      }

      const snapshotKey = getSnapshotKey(simulationId, candidate);
      if (
        existingRun?.snapshotKey === snapshotKey
        || resolvedSnapshotsRef.current.has(snapshotKey)
      ) return;

      existingRun?.controller.abort();
      const controller = new AbortController();
      const run = { controller, jobId: candidate.jobId, snapshotKey };
      runsRef.current.set(recoveryKey, run);

      void recoverResultMaterialization(
        queryClient,
        simulationId,
        candidate,
        controller.signal,
      ).then((outcome) => {
        if (
          generationRef.current !== generation
          || runsRef.current.get(recoveryKey) !== run
        ) return;

        runsRef.current.delete(recoveryKey);
        if (outcome === 'resolved') resolvedSnapshotsRef.current.add(snapshotKey);
      });
    });
  }, [
    enabled,
    jobs,
    jobsUpdatedAt,
    queryClient,
    selectedJob,
    selectedJobUpdatedAt,
    simulationId,
  ]);
}
