import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../apiClient';
import {
  VISUALIZATION_CONTENT_RETRY_LIMIT,
  withVisualizationContentRetry,
} from './visualizationContentRetry';

function retryableGatewayError() {
  return new ApiError(502, {
    error: {
      code: 'UPSTREAM_REQUEST_ERROR',
      message: 'Visualization upstream is temporarily unavailable.',
      details: { retryable: true },
    },
  });
}

describe('visualization content retry', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('retries a retryable content load three times before succeeding', async () => {
    vi.useFakeTimers();
    const request = vi.fn()
      .mockRejectedValueOnce(retryableGatewayError())
      .mockRejectedValueOnce(retryableGatewayError())
      .mockRejectedValueOnce(retryableGatewayError())
      .mockResolvedValue('content');

    const pending = withVisualizationContentRetry(request);
    await vi.runAllTimersAsync();

    await expect(pending).resolves.toBe('content');
    expect(request).toHaveBeenCalledTimes(VISUALIZATION_CONTENT_RETRY_LIMIT + 1);
  });

  it('stops after three retries when the upstream remains unavailable', async () => {
    vi.useFakeTimers();
    const error = retryableGatewayError();
    const request = vi.fn().mockRejectedValue(error);

    const pending = withVisualizationContentRetry(request);
    const rejection = expect(pending).rejects.toBe(error);
    await vi.runAllTimersAsync();

    await rejection;
    expect(request).toHaveBeenCalledTimes(VISUALIZATION_CONTENT_RETRY_LIMIT + 1);
  });

  it('does not retry non-retryable content failures', async () => {
    const error = new ApiError(404, {
      error: { code: 'NOT_FOUND', message: 'Visualization file was not found.' },
    });
    const request = vi.fn().mockRejectedValue(error);

    await expect(withVisualizationContentRetry(request)).rejects.toBe(error);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('cancels the backoff without starting another request', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const request = vi.fn().mockRejectedValue(retryableGatewayError());

    const pending = withVisualizationContentRetry(request, controller.signal);
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await vi.runAllTimersAsync();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
