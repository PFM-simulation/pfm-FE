import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { PreRunReviewDialog } from './PreRunReviewDialog';

function renderDialog(overrides: Partial<React.ComponentProps<typeof PreRunReviewDialog>> = {}) {
  const props: React.ComponentProps<typeof PreRunReviewDialog> = {
    open: true,
    simulationTitle: 'Al-Si solidification',
    simulationId: 'sim-1',
    parameterCount: 8,
    hasInputPreview: true,
    warningCount: 0,
    isVerifying: false,
    error: null,
    onOpenChange: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  };
  render(<PreRunReviewDialog {...props} />);
  return props;
}

describe('PreRunReviewDialog', () => {
  it('shows provenance limitations before a run can be confirmed', async () => {
    const user = userEvent.setup();
    const props = renderDialog();

    expect(screen.getByRole('dialog', { name: 'Review simulation run' })).toBeInTheDocument();
    expect(screen.getByText(/Al-Si solidification · sim-1/)).toBeInTheDocument();
    expect(screen.getByText('Lab request snapshot loaded')).toBeInTheDocument();
    expect(screen.getAllByText('Not provided by the current service').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Verify and run' }));
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('blocks confirmation after snapshot verification reports a conflict', () => {
    renderDialog({ error: 'The Lab submission request preview changed.' });

    expect(screen.getByRole('alert')).toHaveTextContent('The Lab submission request preview changed.');
    expect(screen.getByRole('button', { name: 'Verify and run' })).toBeDisabled();
  });
});
