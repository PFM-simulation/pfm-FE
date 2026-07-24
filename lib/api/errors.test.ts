import { describe, expect, it } from 'vitest';

import { ApiError } from '../apiClient';
import {
  getInvalidFields,
  isAmbiguousCreateError,
  normalizeApiError,
  redactApiErrorDetails,
} from './errors';

describe('api error normalizer', () => {
  it('extracts validation fields and item details', () => {
    const error = new ApiError(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Cooling rate is outside the allowed range.',
        details: {
          invalidFields: ['coolingRate', 'parameters.gridSize'],
          validationErrors: [
            {
              field: 'coolingRate',
              sourceField: 'cooling_rate',
              reason: 'too_high',
              message: 'Cooling rate must be <= 100.',
              actual: 200,
              minimum: 0,
              maximum: 100,
            },
          ],
        },
      },
    });

    const normalized = normalizeApiError(error);

    expect(normalized.category).toBe('validation');
    expect(normalized.userTitle).toBe('수정이 필요한 파라미터가 있습니다');
    expect(normalized.invalidFields).toEqual(['coolingRate', 'parameters.gridSize']);
    expect(normalized.validationErrors).toEqual([
      expect.objectContaining({
        field: 'coolingRate',
        sourceField: 'cooling_rate',
        message: 'Cooling rate must be <= 100.',
        maximum: 100,
      }),
    ]);
    expect(getInvalidFields(error)).toEqual(['coolingRate', 'parameters.gridSize']);
  });

  it('keeps sourceField diagnostic-only when a public camelCase field is absent', () => {
    const normalized = normalizeApiError(new ApiError(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request.',
        details: {
          validationErrors: [
            {
              sourceField: 'body.parameters.input_template',
              message: 'Choose an input template.',
            },
          ],
        },
      },
    }));

    expect(normalized.validationErrors[0]).toMatchObject({
      field: 'unknown',
      sourceField: 'body.parameters.input_template',
      message: 'Choose an input template.',
    });
  });

  it('extracts upstream diagnostics and retry policy', () => {
    const error = new ApiError(502, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'Lab server request failed.',
        details: {
          operation: 'submitJob',
          upstreamStatus: 503,
          upstreamErrorType: 'ServiceUnavailable',
          retryable: true,
          failureCategory: 'temporary_unavailable',
          actionGuide: 'Try again after a short delay.',
          labApiKeyConfigured: true,
        },
      },
    });

    const normalized = normalizeApiError(error);

    expect(normalized.category).toBe('upstream');
    expect(normalized.retryable).toBe(true);
    expect(normalized.userMessage).toBe('Try again after a short delay.');
    expect(normalized.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'operation', value: 'submitJob' }),
      expect.objectContaining({ key: 'retryable', value: 'true' }),
      expect.objectContaining({ key: 'failureCategory', value: 'temporary_unavailable' }),
    ]));
  });

  it('does not surface an action guide containing private URL or credential hints', () => {
    const normalized = normalizeApiError(new ApiError(502, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'Lab runtime is unavailable.',
        details: {
          actionGuide: 'Open https://private-lab.example with the API key.',
        },
      },
    }));

    expect(normalized.userMessage).toBe('Lab runtime is unavailable.');
    expect(normalized.diagnostics).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'actionGuide' }),
    ]));
  });

  it('maps auth, permission, not found, and conflict categories', () => {
    expect(normalizeApiError(new ApiError(401, {
      error: { code: 'UNAUTHORIZED', message: 'expired' },
    })).category).toBe('auth');
    expect(normalizeApiError(new ApiError(403, {
      error: { code: 'FORBIDDEN', message: 'forbidden' },
    })).category).toBe('permission');
    expect(normalizeApiError(new ApiError(404, {
      error: { code: 'NOT_FOUND', message: 'missing' },
    })).category).toBe('notFound');
    expect(normalizeApiError(new ApiError(409, {
      error: { code: 'CONFLICT', message: 'conflict' },
    })).category).toBe('conflict');
  });

  it('falls back for malformed errors and redacts secrets', () => {
    const normalized = normalizeApiError(new Error('plain failure'));
    expect(normalized.code).toBe('UNKNOWN_ERROR');
    expect(normalized.message).toBe('plain failure');

    expect(redactApiErrorDetails({
      accessToken: 'token-value',
      nested: {
        apiKey: 'secret-key',
        labApiKeyConfigured: true,
      },
    })).toEqual({
      accessToken: '[redacted]',
      nested: {
        apiKey: '[redacted]',
        labApiKeyConfigured: true,
      },
    });
  });

  it('recognizes create errors whose acceptance result is ambiguous', () => {
    expect(isAmbiguousCreateError(new ApiError(502, {
      error: {
        code: 'UNKNOWN_ERROR',
        message: 'Bad gateway',
      },
    }))).toBe(true);
    expect(isAmbiguousCreateError(new ApiError(408, {
      error: {
        code: 'UNKNOWN_ERROR',
        message: 'Request timeout',
      },
    }))).toBe(true);
    expect(isAmbiguousCreateError(new ApiError(504, {
      error: {
        code: 'UNKNOWN_ERROR',
        message: 'Gateway timeout',
      },
    }))).toBe(true);
    expect(isAmbiguousCreateError(new ApiError(503, {
      error: {
        code: 'UPSTREAM_REQUEST_ERROR',
        message: 'Upstream request failed',
      },
    }))).toBe(true);

    const timeoutError = new Error('Request timed out');
    timeoutError.name = 'TimeoutError';
    expect(isAmbiguousCreateError(timeoutError)).toBe(true);
    expect(isAmbiguousCreateError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isAmbiguousCreateError(new SyntaxError('Unexpected end of JSON input'))).toBe(true);
  });

  it('does not treat ordinary validation errors as ambiguous creates', () => {
    expect(isAmbiguousCreateError(new ApiError(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid field',
      },
    }))).toBe(false);
    expect(isAmbiguousCreateError(new Error('ordinary failure'))).toBe(false);
  });
});
