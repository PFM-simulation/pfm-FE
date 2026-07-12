import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/apiClient';
import { ApiErrorDetailsPanel } from './ApiErrorDetailsPanel';

describe('ApiErrorDetailsPanel', () => {
  it('shows validation guidance for user audience without raw details by default', () => {
    const error = new ApiError(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid simulation parameters.',
        details: {
          invalidFields: ['coolingRate'],
          validationErrors: [
            {
              field: 'coolingRate',
              message: 'Cooling rate is too high.',
            },
          ],
          accessToken: 'unit-test-access-token-not-a-credential',
        },
      },
    });

    render(<ApiErrorDetailsPanel error={error} audience="user" />);

    expect(screen.getByText('수정이 필요한 파라미터가 있습니다')).toBeInTheDocument();
    expect(screen.getAllByText('coolingRate')).toHaveLength(2);
    expect(screen.getByText('Cooling rate is too high.')).toBeInTheDocument();
    expect(screen.queryByText('Raw details')).not.toBeInTheDocument();
    expect(screen.queryByText('should-not-render')).not.toBeInTheDocument();
  });

  it('shows diagnostics and redacted raw details for admin audience', () => {
    const error = new ApiError(502, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'Lab server request failed.',
        details: {
          operation: 'cancelJob',
          retryable: false,
          actionGuide: 'Check lab server configuration.',
          accessToken: 'unit-test-access-token-not-a-credential',
        },
      },
    });

    render(<ApiErrorDetailsPanel error={error} audience="admin" showRawDetails />);

    expect(screen.getByText('Operation')).toBeInTheDocument();
    expect(screen.getByText('cancelJob')).toBeInTheDocument();
    expect(screen.getByText('Action guide')).toBeInTheDocument();
    expect(screen.getByText('Raw details')).toBeInTheDocument();
    expect(screen.getByText(/\[redacted\]/)).toBeInTheDocument();
    expect(screen.queryByText('plain-token')).not.toBeInTheDocument();
  });
});
