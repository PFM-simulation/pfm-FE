import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/apiClient';

import {
  computeExpectedProcessCount,
  createJobPollingFailureError,
  createVisualizationWebSocketError,
  extractWarnings,
  formatAssistantContent,
  formatMissingFieldReviewMessage,
  getVisibleMissingFields,
  getEffectiveMpiPartition,
  hasLlmValidationField,
  isJobPollingFailureError,
  normalizeComposition,
  saveBlobDownload,
  toDisplayError,
  toWorkflowErrorDetails,
} from './workflowHelpers';

describe('workflowHelpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('normalizes flat composition values with alloy-system solvent hints', () => {
    expect(normalizeComposition({ Al: 93, Si: 7 }, 'Al-Si')).toEqual({
      solvent: 'Al',
      solutes: { Si: 7 },
    });
  });

  it('formats assistant JSON responses and missing-field review messages', () => {
    expect(formatAssistantContent('```json\n{"message":"Ready"}\n```')).toBe('Ready');
    expect(formatAssistantContent({ note: 'object payload' })).toContain('object payload');
    expect(formatAssistantContent(JSON.stringify({
      missingFields: ['coolingRate', 'llmValidation'],
    }))).toBe('누락된 파라미터를 검토하고 보완해주세요: coolingRate');
    expect(formatMissingFieldReviewMessage(['llmValidation'])).toBe(
      '필수 파라미터는 채워졌습니다. 값의 범위와 조합을 마지막으로 검토해주세요.',
    );
    expect(getVisibleMissingFields(['coolingRate', 'llmValidation'])).toEqual(['coolingRate']);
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
            field: 'coolingRate',
            reason: 'adjusted',
            from: 100,
            to: 50,
          },
        ],
      },
    })).toEqual([
      {
        field: 'coolingRate',
        message: 'adjusted',
        reason: 'adjusted',
        from: 100,
        to: 50,
      },
    ]);
  });

  it('computes expected MPI process counts only for positive numeric partitions', () => {
    expect(computeExpectedProcessCount({ mpiPartition: [2, '3', 4] })).toBe(24);
    expect(computeExpectedProcessCount({ NPX: 2, NPY: '3', NPZ: 4 })).toBe(24);
    expect(computeExpectedProcessCount({
      NPX: 2,
      NPY: 3,
      NPZ: 4,
      mpiPartition: [9, 9, 9],
    })).toBe(24);
    expect(computeExpectedProcessCount({ mpiPartition: [2, 0, 4] })).toBeNull();
    expect(computeExpectedProcessCount({ NPX: 2, NPY: 0, NPZ: 4 })).toBeNull();
    expect(computeExpectedProcessCount({})).toBeNull();
  });

  it('merges exact MPI axes with legacy fallback consistently', () => {
    const parameters = {
      NPX: 3,
      mpiPartition: [1, 2, 1],
    };

    expect(getEffectiveMpiPartition(parameters)).toEqual([3, 2, 1]);
    expect(computeExpectedProcessCount(parameters)).toBe(6);
    expect(getEffectiveMpiPartition({
      NPX: null,
      mpiPartition: [1, 2, 1],
    })).toEqual([null, 2, 1]);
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
