import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/apiClient';
import type { JobSummary } from '@/lib/api/jobs';

import {
  canReplaceManualParameters,
  createJobPollingFailureError,
  createVisualizationWebSocketError,
  extractWarnings,
  formatAssistantContent,
  formatMissingFieldReviewMessage,
  getVisibleMissingFields,
  hasLlmValidationField,
  isJobPollingFailureError,
  isRerunnableWorkflowStage,
  pickRerunSourceJob,
  saveBlobDownload,
  toDisplayError,
  toWorkflowErrorDetails,
} from './workflowHelpers';

function createJobSummary(overrides: Partial<JobSummary> = {}): JobSummary {
  return {
    jobId: 'job-1',
    status: 'completed',
    title: 'Baseline run',
    description: null,
    mpiNodes: [],
    mpiProcesses: null,
    submittedAt: '2026-05-15T00:00:00.000Z',
    startedAt: '2026-05-15T00:00:10.000Z',
    finishedAt: '2026-05-15T00:30:00.000Z',
    ...overrides,
  };
}

describe('workflowHelpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('formats assistant JSON responses and missing-field review messages', () => {
    expect(formatAssistantContent('```json\n{"message":"Ready"}\n```')).toBe('Ready');
    expect(formatAssistantContent({ note: 'object payload' })).toContain('object payload');
    expect(formatAssistantContent(JSON.stringify({
      missingFields: ['COOLRATE', 'coolingRate', 'llmValidation'],
    }))).toBe('누락된 파라미터를 검토하고 보완해주세요: COOLRATE, coolingRate');
    expect(formatMissingFieldReviewMessage(['llmValidation'])).toBe(
      '필수 파라미터는 채워졌습니다. 값의 범위와 조합을 마지막으로 검토해주세요.',
    );
    expect(getVisibleMissingFields(['COOLRATE', 'coolingRate', 'llmValidation']))
      .toEqual(['COOLRATE', 'coolingRate']);
    expect(hasLlmValidationField(['llmValidation'])).toBe(true);
  });

  it('allows manual parameter replacement only while the backend accepts it', () => {
    // PUT /api/v1/simulations/{id}/parameters 는 draft/ready 에서만 허용된다.
    expect(canReplaceManualParameters(null, 'idle')).toBe(true);
    expect(canReplaceManualParameters('draft', 'draft')).toBe(true);
    expect(canReplaceManualParameters('ready', 'draft')).toBe(true);
    expect(canReplaceManualParameters('completed', 'completed')).toBe(false);
    expect(canReplaceManualParameters('failed', 'failed')).toBe(false);
    expect(canReplaceManualParameters('queued', 'queued')).toBe(false);
    expect(canReplaceManualParameters('running', 'running')).toBe(false);
    // simulationStatus 는 백엔드 조회 시점에만 갱신되므로 잡 진행 중 stale 값을 stage 가 막는다.
    expect(canReplaceManualParameters('ready', 'submitting')).toBe(false);
    expect(canReplaceManualParameters('ready', 'running')).toBe(false);
  });

  it('treats only terminal stages as rerunnable and picks the newest finished job to copy', () => {
    expect(isRerunnableWorkflowStage('completed')).toBe(true);
    expect(isRerunnableWorkflowStage('failed')).toBe(true);
    expect(isRerunnableWorkflowStage('cancelled')).toBe(true);
    expect(isRerunnableWorkflowStage('draft')).toBe(false);
    expect(isRerunnableWorkflowStage('running')).toBe(false);

    expect(pickRerunSourceJob([])).toBeNull();
    expect(pickRerunSourceJob([createJobSummary({ jobId: 'job-active', status: 'running' })]))
      .toBeNull();
    expect(pickRerunSourceJob([
      createJobSummary({ jobId: 'job-old', submittedAt: '2026-05-15T00:00:00.000Z' }),
      createJobSummary({ jobId: 'job-new', submittedAt: '2026-05-16T00:00:00.000Z' }),
      createJobSummary({ jobId: 'job-active', status: 'running', submittedAt: '2026-05-17T00:00:00.000Z' }),
    ])?.jobId).toBe('job-new');
    // completed 가 없으면 가장 최근 terminal job 으로 폴백한다.
    expect(pickRerunSourceJob([
      createJobSummary({ jobId: 'job-cancelled', status: 'cancelled', submittedAt: '2026-05-15T00:00:00.000Z' }),
      createJobSummary({ jobId: 'job-failed', status: 'failed', submittedAt: '2026-05-16T00:00:00.000Z' }),
    ])?.jobId).toBe('job-failed');
  });

  it('extracts warnings from top-level and details payloads without unsafe casts', () => {
    expect(extractWarnings({
      warnings: ['simple warning'],
    })).toEqual([{ message: 'simple warning' }]);
    expect(extractWarnings({
      details: {
        warnings: [
          {
            field: 'COOLRATE',
            reason: 'adjusted',
            from: 100,
            to: 50,
          },
        ],
      },
    })).toEqual([
      {
        field: 'COOLRATE',
        message: 'adjusted',
        reason: 'adjusted',
        from: 100,
        to: 50,
      },
    ]);
    expect(extractWarnings({
      warnings: [{
        field: 'parameters.contract',
        reason: 'legacy contract',
      }],
    })).toEqual([{
      field: 'parameters.contract',
      message: 'legacy contract',
      reason: 'legacy contract',
      from: undefined,
      to: undefined,
    }]);
  });

  it('normalizes workflow display errors and visualization websocket errors', () => {
    const error = new ApiError(502, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'Lab server failed',
        details: {
          retryable: true,
          accessToken: 'must-not-enter-react-state',
          upstreamDetail: {
            url: 'https://private-lab.example',
            authorization: 'Bearer secret',
          },
        },
      },
    });

    expect(toWorkflowErrorDetails(error)).toMatchObject({
      code: 'UPSTREAM_LAB_ERROR',
      message: 'Lab server failed',
      status: 502,
      details: { retryable: true },
    });
    expect(toWorkflowErrorDetails(error).details).not.toHaveProperty('accessToken');
    expect(toWorkflowErrorDetails(error).details).not.toHaveProperty('upstreamDetail');
    expect(toDisplayError('plain failure')).toEqual({
      code: 'UNKNOWN_ERROR',
      message: 'plain failure',
    });
    expect(createVisualizationWebSocketError(1013)).toMatchObject({
      code: 'UPSTREAM_LAB_ERROR',
      details: {
        operation: 'visualizationWebSocket',
        retryable: false,
        closeCode: 1013,
      },
    });
  });

  it('marks repeated job polling failures as retryable workflow errors', () => {
    const error = createJobPollingFailureError(new Error('network down'), 3);

    expect(error).toMatchObject({
      code: 'UNKNOWN_ERROR',
      message: 'network down',
      details: {
        operation: 'jobPollingStatus',
        retryable: true,
        failureCategory: 'polling_status_unavailable',
        consecutiveFailures: 3,
        actionGuide: '작업 상태 확인에 실패했습니다. 네트워크가 복구되면 자동으로 다시 시도합니다.',
      },
    });
    expect(isJobPollingFailureError(error)).toBe(true);
    expect(isJobPollingFailureError(null)).toBe(false);
  });

  it('downloads blobs with the requested filename and revokes the object URL', () => {
    const createObjectUrl = vi.fn(() => 'blob:download');
    const revokeObjectUrl = vi.fn();
    const click = vi.fn();
    const appendChild = vi.spyOn(document.body, 'appendChild');

    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectUrl,
      revokeObjectURL: revokeObjectUrl,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(click);

    saveBlobDownload(new Blob(['payload']), 'result.png');

    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(appendChild).toHaveBeenCalledWith(expect.objectContaining({
      download: 'result.png',
    }));
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:download');
  });
});
