import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  VtkTimestepLoadingOverlay,
  shouldShowVtkTimestepLoadingOverlay,
} from './VtkTimestepLoadingOverlay';

describe('shouldShowVtkTimestepLoadingOverlay', () => {
  const readyState = {
    currentTimestep: 40,
    currentEntryStatus: 'ready' as const,
    renderedTimestep: 40,
    supplementalContentPending: false,
    hasViewerDataError: false,
  };

  it('stays visible until a cached timestep is rendered', () => {
    expect(shouldShowVtkTimestepLoadingOverlay({
      ...readyState,
      currentTimestep: 80,
    })).toBe(true);
  });

  it('shows for current content and supplemental field loading', () => {
    expect(shouldShowVtkTimestepLoadingOverlay({
      ...readyState,
      currentEntryStatus: 'loading',
    })).toBe(true);
    expect(shouldShowVtkTimestepLoadingOverlay({
      ...readyState,
      supplementalContentPending: true,
    })).toBe(true);
  });

  it('hides after the selected timestep is rendered or fails', () => {
    expect(shouldShowVtkTimestepLoadingOverlay(readyState)).toBe(false);
    expect(shouldShowVtkTimestepLoadingOverlay({
      ...readyState,
      currentTimestep: 80,
      currentEntryStatus: 'error',
    })).toBe(false);
  });
});

describe('VtkTimestepLoadingOverlay', () => {
  it('renders an accessible blocking status while visible', () => {
    const { container } = render(
      <VtkTimestepLoadingOverlay visible label="타임스텝 80 로딩 중" />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('타임스텝 80 로딩 중');
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(container.querySelector('.pointer-events-none')).toBeNull();
  });

  it('renders nothing when hidden', () => {
    render(<VtkTimestepLoadingOverlay visible={false} label="타임스텝 80 로딩 중" />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
