import type { MutableRefObject } from 'react';

import type { JobMonitorToken } from './workflowTypes';

export interface JobMonitorTokenRefs {
  generationRef: MutableRefObject<number>;
  tokenRef: MutableRefObject<JobMonitorToken | null>;
}

export function createJobMonitorToken(
  refs: JobMonitorTokenRefs,
  jobId: string,
  simulationId: string,
): JobMonitorToken {
  const token = {
    jobId,
    simulationId,
    generation: refs.generationRef.current + 1,
  };
  refs.generationRef.current = token.generation;
  refs.tokenRef.current = token;
  return token;
}

export function isCurrentJobMonitorToken(
  refs: JobMonitorTokenRefs,
  token: JobMonitorToken | null | undefined,
) {
  if (!token) return true;
  const current = refs.tokenRef.current;
  return !!current
    && current.generation === token.generation
    && current.jobId === token.jobId
    && current.simulationId === token.simulationId;
}

export function invalidateJobMonitorToken(
  refs: JobMonitorTokenRefs,
  token?: JobMonitorToken | null,
) {
  if (token && !isCurrentJobMonitorToken(refs, token)) return;
  refs.generationRef.current += 1;
  refs.tokenRef.current = null;
}
