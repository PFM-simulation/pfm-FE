import { describe, expect, it } from 'vitest';

import { JOB_STATUSES, SIMULATION_STATUSES } from '@/lib/api/sharedTypes';

import {
  createJobMonitorPongMessage,
  createJobMonitorSubscribeMessage,
  getJobMonitorStatusHint,
  getJobStatusHint,
  getStableJobStatus,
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

  it('parses only public monitor status fields for the expected job identity', () => {
    const raw = {
      type: 'status',
      jobId: 'job-1',
      simulationId: 'simulation-1',
      state: 'running',
      message: 'Solving',
      mpi_nodes: ['node-1'],
      user_uuid: 'must-not-be-consumed',
    };

    expect(parseJobMonitorMessage(raw, {
      jobId: 'job-1',
      simulationId: 'simulation-1',
    })).toEqual({
      ok: true,
      message: {
        kind: 'status',
        status: 'running',
        currentStep: 'Solving',
        progress: null,
        errorMessage: null,
      },
    });
    expect(getJobMonitorStatusHint(raw, {
      jobId: 'job-1',
      simulationId: 'simulation-1',
    })).toEqual({
      status: 'running',
      currentStep: 'Solving',
      progress: null,
      errorMessage: null,
    });
  });

  it('rejects another job identity and unknown status values', () => {
    expect(parseJobMonitorMessage({
      type: 'status',
      jobId: 'job-other',
      simulationId: 'simulation-1',
      state: 'running',
    }, {
      jobId: 'job-1',
      simulationId: 'simulation-1',
    })).toEqual({
      ok: false,
      message: null,
      reason: 'identity_mismatch',
    });

    expect(getJobStatusHint('ready')).toBeNull();
    expect(parseJobMonitorMessage({
      type: 'status',
      jobId: 'job-1',
      simulationId: 'simulation-1',
      state: 'ready',
      message: 'must-not-update-the-workflow',
    })).toEqual({
      ok: true,
      message: {
        kind: 'unknown',
        status: null,
        currentStep: null,
        progress: null,
        errorMessage: null,
      },
    });
  });

  it('builds the required subscribe and application-level pong messages', () => {
    expect(createJobMonitorSubscribeMessage()).toEqual({
      type: 'subscribe',
      channels: ['status', 'scalars'],
      image_fields: [],
    });
    expect(createJobMonitorPongMessage()).toEqual({ type: 'pong' });
  });

  it('never regresses a terminal job to a stale non-terminal status', () => {
    expect(getStableJobStatus('completed', 'running')).toBe('completed');
    expect(getStableJobStatus('failed', 'pending')).toBe('failed');
    expect(getStableJobStatus('cancelled', 'submitted')).toBe('cancelled');
    expect(getStableJobStatus('running', 'completed')).toBe('completed');
  });

});
