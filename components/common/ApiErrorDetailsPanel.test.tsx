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
          accessToken: 'should-not-render',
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

  it('shows allowlisted diagnostics without raw upstream details for admin audience', () => {
    const error = new ApiError(502, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'Lab server request failed.',
        details: {
          operation: 'cancelJob',
          retryable: false,
          actionGuide: 'Open https://private-lab.example/admin to inspect the runtime.',
          accessToken: 'plain-token',
          upstreamDetail: {
            url: 'https://private-lab.example',
            authorization: 'Bearer private-token',
          },
        },
      },
    });

    render(<ApiErrorDetailsPanel error={error} audience="admin" />);

    expect(screen.getByText('Operation')).toBeInTheDocument();
    expect(screen.getByText('cancelJob')).toBeInTheDocument();
    expect(screen.queryByText('Action guide')).not.toBeInTheDocument();
    expect(screen.queryByText('Raw details')).not.toBeInTheDocument();
    expect(screen.queryByText('plain-token')).not.toBeInTheDocument();
    expect(screen.queryByText('https://private-lab.example')).not.toBeInTheDocument();
    expect(screen.queryByText('Bearer private-token')).not.toBeInTheDocument();
  });

  it('does not present upstream diagnostic fields as 422 form guidance', () => {
    const error = new ApiError(502, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'Lab server request failed.',
        details: {
          invalidFields: ['inputTemplate'],
          validationErrors: [
            {
              field: 'inputTemplate',
              message: 'Upstream diagnostic only.',
            },
          ],
        },
      },
    });

    render(<ApiErrorDetailsPanel error={error} audience="user" />);

    expect(screen.queryByText('수정 필요 필드')).not.toBeInTheDocument();
    expect(screen.queryByText('Upstream diagnostic only.')).not.toBeInTheDocument();
  });
});
