'use client';

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { WorkbenchTab } from '@/components/simulation/workbench/types';

export interface WorkspaceJobNavigationRequest {
  requestId: number;
  sessionId: string;
  simulationId: string;
  jobId: string | null;
}

interface OpenedWorkspaceJob {
  sessionId: string | null;
  simulationId: string;
  jobId: string;
}

interface WorkspaceJobNavigationOptions {
  request: WorkspaceJobNavigationRequest | null;
  setRequest: Dispatch<SetStateAction<WorkspaceJobNavigationRequest | null>>;
  sessionId: string | null;
  simulationId: string | null;
  jobIds: ReadonlySet<string>;
  hasJobsSnapshot: boolean;
  isRestoring: boolean;
  activeTab: WorkbenchTab;
  targetJobId: string | null;
  onSelectJob: (jobId: string) => void;
  onUnavailableJob: () => void;
}

/** Hands a workspace click to the normal Job selector after session restoration, without waiting for a Result. */
export function useWorkspaceJobNavigation({
  request, setRequest, sessionId, simulationId, jobIds, hasJobsSnapshot, isRestoring,
  activeTab, targetJobId, onSelectJob, onUnavailableJob,
}: WorkspaceJobNavigationOptions): string | null {
  const [openedJob, setOpenedJob] = useState<OpenedWorkspaceJob | null>(null);

  useEffect(() => {
    if (!request || isRestoring || !hasJobsSnapshot
      || request.sessionId !== sessionId || request.simulationId !== simulationId) return;

    if (request.jobId) {
      if (jobIds.has(request.jobId)) onSelectJob(request.jobId);
      else onUnavailableJob();
    }
    setRequest(current => current?.requestId === request.requestId ? null : current);
  }, [request, setRequest, sessionId, simulationId, jobIds, hasJobsSnapshot, isRestoring, onSelectJob, onUnavailableJob]);

  const currentJobId = !isRestoring && !request && simulationId && targetJobId && jobIds.has(targetJobId)
    ? targetJobId : null;

  useEffect(() => {
    if (!simulationId || !targetJobId || isRestoring) {
      setOpenedJob(null);
      return;
    }
    if (activeTab !== 'results' || request) {
      setOpenedJob(current => current?.sessionId === sessionId && current.simulationId === simulationId
        && jobIds.has(current.jobId) ? current : null);
      return;
    }
    setOpenedJob(current => {
      if (!currentJobId) return null;
      if (current?.sessionId === sessionId && current.simulationId === simulationId && current.jobId === currentJobId) return current;
      return { sessionId, simulationId, jobId: currentJobId };
    });
  }, [activeTab, currentJobId, request, sessionId, simulationId, isRestoring, jobIds, targetJobId]);

  // Monitoring/default Jobs are not 'viewed' until the execution tab has actually opened them.
  if (request || isRestoring || !targetJobId) return null;
  if (activeTab === 'results') return currentJobId;
  return openedJob?.sessionId === sessionId && openedJob.simulationId === simulationId
    && jobIds.has(openedJob.jobId) ? openedJob.jobId : null;
}
