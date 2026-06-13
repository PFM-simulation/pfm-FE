import { describe, expect, it } from 'vitest';

import { JOB_STATUSES, SIMULATION_STATUSES } from '@/lib/api/sharedTypes';

import {
  getJobMonitorStatusHint,
  getJobStatusHint,
  mapJobStatusToWorkflowStage,
  mapSimulationStageToWorkflowStage,
  parseJobMonitorMessage,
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

  it('accepts only shared job status values as status hints', () => {
    for (const status of JOB_STATUSES) {
      expect(getJobStatusHint(status)).toBe(status);
    }

    expect(getJobStatusHint('ready')).toBeNull();
    expect(getJobStatusHint(null)).toBeNull();
  });

  it('normalizes job monitor payload aliases without changing their wire shape', () => {
    const raw = {
      state: 'running',
      current_step: 'Solving',
      progress_percent: 150,
      error_message: '',
    };

    expect(parseJobMonitorMessage(raw)).toEqual({
      ok: true,
      message: {
        kind: 'status',
        status: 'running',
        currentStep: 'Solving',
        progress: 100,
        errorMessage: null,
      },
    });
    expect(getJobMonitorStatusHint(raw)).toEqual({
      status: 'running',
      currentStep: 'Solving',
      progress: 100,
      errorMessage: null,
    });
  });

  it('classifies job monitor error payloads and ignores unknown status values', () => {
    expect(
      parseJobMonitorMessage({
        status: 'ready',
        progress: -20,
        error: 'boom',
      }),
    ).toEqual({
      ok: true,
      message: {
        kind: 'error',
        status: null,
        currentStep: null,
        progress: 0,
        errorMessage: 'boom',
      },
    });
  });

  it('rejects non-object job monitor messages with an empty public hint', () => {
    expect(parseJobMonitorMessage(null)).toEqual({
      ok: false,
      message: null,
      reason: 'not_object',
    });
    expect(getJobMonitorStatusHint('running')).toEqual({
      status: null,
      currentStep: null,
      progress: null,
      errorMessage: null,
    });
  });
});
