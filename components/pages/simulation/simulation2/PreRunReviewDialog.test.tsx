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
    expect(screen.getByRole('textbox', { name: /Job title/ })).toHaveValue('Al-Si solidification');
    expect(screen.getByRole('textbox', { name: /Description/ })).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Verify and run' }));
    expect(props.onConfirm).toHaveBeenCalledWith({
      title: 'Al-Si solidification',
      description: null,
      tdbFile: null,
      mpiNodes: [],
    });
  });

  it('allows an omitted job title and submits trimmed record metadata', async () => {
    const user = userEvent.setup();
    const props = renderDialog();
    const titleInput = screen.getByRole('textbox', { name: /Job title/ });
    const descriptionInput = screen.getByRole('textbox', { name: /Description/ });

    await user.clear(titleInput);
    expect(screen.getByRole('button', { name: 'Verify and run' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Verify and run' }));

    expect(props.onConfirm).toHaveBeenLastCalledWith({
      title: 'Al-Si solidification',
      description: null,
      tdbFile: null,
      mpiNodes: [],
    });

    await user.type(titleInput, '  Cooling-rate comparison  ');
    await user.clear(descriptionInput);
    await user.type(descriptionInput, '  Compare the slower cooling profile.  ');
    await user.click(screen.getByRole('button', { name: 'Verify and run' }));

    expect(props.onConfirm).toHaveBeenCalledWith({
      title: 'Cooling-rate comparison',
      description: 'Compare the slower cooling profile.',
      tdbFile: null,
      mpiNodes: [],
    });
  });

  it('blocks confirmation after snapshot verification reports a conflict', () => {
    renderDialog({ error: 'The Lab submission request preview changed.' });

    expect(screen.getByRole('alert')).toHaveTextContent('The Lab submission request preview changed.');
    expect(screen.getByRole('button', { name: 'Verify and run' })).toBeDisabled();
  });
});
