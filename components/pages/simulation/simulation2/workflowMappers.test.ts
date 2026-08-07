import { describe, expect, it } from 'vitest';

import { JOB_STATUSES, SIMULATION_STATUSES } from '@/lib/api/sharedTypes';

import {
  getStableJobStatus,
  mapJobStatusToWorkflowStage,
  mapSimulationStageToWorkflowStage,
} from './workflowMappers';

describe('workflow mappers', () => {
  it('maps every shared simulation status to a workflow stage', () => {
    expect(
      Object.fromEntries(
        SIMULATION_STATUSES.map((status) => [status, mapSimulationStageToWorkflowStage(status)]),
      ),
    ).toEqual({
      draft: 'draft',
      ready: 'draft',
      queued: 'queued',
      running: 'running',
      completed: 'completed',
      failed: 'failed',
    });
  });

  it('maps every shared job status to a workflow stage', () => {
    expect(
      Object.fromEntries(
        JOB_STATUSES.map((status) => [status, mapJobStatusToWorkflowStage(status, 'chatting')]),
      ),
    ).toEqual({
      submitted: 'queued',
      pending: 'queued',
      running: 'running',
      completed: 'completed',
      failed: 'failed',
      cancelled: 'cancelled',
    });
  });

  it('never regresses a terminal job to a stale non-terminal status', () => {
    expect(getStableJobStatus('completed', 'running')).toBe('completed');
    expect(getStableJobStatus('failed', 'pending')).toBe('failed');
    expect(getStableJobStatus('cancelled', 'submitted')).toBe('cancelled');
    expect(getStableJobStatus('running', 'completed')).toBe('completed');
  });

});
