import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ParametersWorkbenchView } from './ParametersWorkbenchView';

const defaultProps = {
  parameterPanel: <div>Parameter editor</div>,
  inputFileCard: <div>Generated input file</div>,
  hasParameters: true,
  canStartSimulation: true,
  isLoading: false,
  isStartSimulationPending: false,
  isEditing: false,
  missingFields: [] as string[],
  onStartSimulation: vi.fn(),
  onCreateManualDraft: vi.fn(),
  onShowChat: vi.fn(),
};

function StatefulParameterPanel() {
  const [value, setValue] = useState('');

  return (
    <input
      aria-label="Parameter draft"
      value={value}
      onChange={event => setValue(event.target.value)}
    />
  );
}

describe('ParametersWorkbenchView', () => {
  it('offers manual parameter entry and Chat from the empty state', async () => {
    const user = userEvent.setup();
    const onCreateManualDraft = vi.fn();
    const onShowChat = vi.fn();

    render(
      <ParametersWorkbenchView
        {...defaultProps}
        hasParameters={false}
        onCreateManualDraft={onCreateManualDraft}
        onShowChat={onShowChat}
      />,
    );

    expect(screen.getByRole('heading', { name: 'No parameters yet' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Enter parameters manually' }));

    expect(onCreateManualDraft).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Chat' }));

    expect(onShowChat).toHaveBeenCalledTimes(1);
  });

  it('shows why a simulation cannot run and describes the disabled Run button', () => {
    render(
      <ParametersWorkbenchView
        {...defaultProps}
        canStartSimulation={false}
        missingFields={['alloy_system']}
      />,
    );

    const blockedReason = 'Complete the required fields highlighted below before running the simulation.';
    const runButton = screen.getByRole('button', { name: 'Run' });

    const visibleReasons = screen
      .getAllByText(blockedReason)
      .filter(element => !element.classList.contains('sr-only'));
    expect(visibleReasons.length).toBeGreaterThan(0);
    visibleReasons.forEach(reason => expect(reason).toBeVisible());
    expect(runButton).toBeDisabled();
    expect(runButton).toHaveAccessibleDescription(blockedReason);
  });

  it('prioritizes the unsaved-edit reason when parameters have local changes', () => {
    render(
      <ParametersWorkbenchView
        {...defaultProps}
        canStartSimulation={false}
        isEditing
        missingFields={['alloy_system']}
      />,
    );

    const blockedReason = 'Save your parameter changes before running the simulation.';
    const runButton = screen.getByRole('button', { name: 'Run' });

    const visibleReasons = screen
      .getAllByText(blockedReason)
      .filter(element => !element.classList.contains('sr-only'));
    expect(visibleReasons.length).toBeGreaterThan(0);
    visibleReasons.forEach(reason => expect(reason).toBeVisible());
    expect(runButton).toBeDisabled();
    expect(runButton).toHaveAccessibleDescription(blockedReason);
  });

  it('starts the simulation when parameters are ready', async () => {
    const user = userEvent.setup();
    const onStartSimulation = vi.fn();

    render(
      <ParametersWorkbenchView
        {...defaultProps}
        onStartSimulation={onStartSimulation}
      />,
    );

    const runButton = screen.getByRole('button', { name: 'Run' });
    expect(runButton).toBeEnabled();

    await user.click(runButton);

    expect(onStartSimulation).toHaveBeenCalledTimes(1);
  });

  it('preserves local parameter input state while a parent hides and restores the view', async () => {
    const user = userEvent.setup();

    function VisibilityHarness() {
      const [isVisible, setIsVisible] = useState(true);

      return (
        <>
          <button type="button" onClick={() => setIsVisible(value => !value)}>
            {isVisible ? 'Hide parameters' : 'Show parameters'}
          </button>
          <div hidden={!isVisible}>
            <ParametersWorkbenchView
              {...defaultProps}
              parameterPanel={<StatefulParameterPanel />}
            />
          </div>
        </>
      );
    }

    render(<VisibilityHarness />);

    const parameterDraft = screen.getByRole('textbox', { name: 'Parameter draft' });
    await user.type(parameterDraft, 'mobility=0.25');
    await user.click(screen.getByRole('button', { name: 'Hide parameters' }));
    await user.click(screen.getByRole('button', { name: 'Show parameters' }));

    expect(screen.getByRole('textbox', { name: 'Parameter draft' })).toBe(parameterDraft);
    expect(parameterDraft).toHaveValue('mobility=0.25');
  });
});
