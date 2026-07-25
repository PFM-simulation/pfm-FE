import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/apiClient';

import {
  createJobPollingFailureError,
  createVisualizationWebSocketError,
  extractWarnings,
  formatAssistantContent,
  formatMissingFieldReviewMessage,
  getVisibleMissingFields,
  hasLlmValidationField,
  isJobPollingFailureError,
  saveBlobDownload,
  toDisplayError,
  toWorkflowErrorDetails,
} from './workflowHelpers';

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
