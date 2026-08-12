import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { VisualizationContextPanel } from './VisualizationContextPanel';

vi.mock('@/components/simulation/viewer/ElectricPotentialPanel', () => ({
  ElectricPotentialPanel: ({
    resultId,
    timestep,
    fieldsAvailable,
    paneIndex,
    isElectricPotentialActive,
    onConversionStateChange,
  }: {
    resultId: string | null;
    timestep: number | null;
    fieldsAvailable: string[];
    paneIndex: number;
    isElectricPotentialActive: boolean;
    onConversionStateChange: (event: unknown) => void;
  }) => (
    <button
      type="button"
      data-testid="electric-potential-panel"
      data-result-id={resultId ?? ''}
      data-timestep={timestep ?? ''}
      data-fields={fieldsAvailable.join(',')}
      data-pane-index={paneIndex}
      data-active={isElectricPotentialActive}
      onClick={() => onConversionStateChange({
        paneIndex,
        resultId,
        timestep,
        status: 'processing',
      })}
    />
  ),
}));

function renderPanel(overrides: Partial<Parameters<typeof VisualizationContextPanel>[0]> = {}) {
  const props: Parameters<typeof VisualizationContextPanel>[0] = {
    resultId: null,
    selectedField: null,
    fieldsAvailable: [],
    visualizationStatus: null,
    canOpenVisualization: false,
    canCloseVisualization: false,
    openVisualizationTitle: 'Open visualization',
    isOpeningVisualization: false,
    isClosingVisualization: false,
    splitMode: 'single',
    splitCapabilities: {
      single: true,
      'split-2': true,
      'split-4': true,
    },
    selectedPaneLabel: 'All',
    selectedPaneIndex: 0,
    electricPotentialTimestep: null,
    isElectricPotentialActive: false,
    onElectricPotentialConversionStateChange: vi.fn(),
    onFieldChange: vi.fn(),
    onOpenVisualization: vi.fn(),
    onCloseVisualization: vi.fn(),
    onSplitModeChange: vi.fn(),
    onShowResultExplorerTab: vi.fn(),
    onToolsPortalElementChange: vi.fn(),
    onTimestepControlsPortalElementChange: vi.fn(),
    ...overrides,
  };

  render(<VisualizationContextPanel {...props} />);
  return props;
}

describe('VisualizationContextPanel', () => {
  it('shows timestep controls inside a collapsed dropdown', () => {
    renderPanel();

    const trigger = screen.getByText('Timestep jump size');
    const dropdown = trigger.closest('details');

    expect(dropdown).not.toHaveAttribute('open');
    expect(screen.getByTestId('timestep-controls-portal')).toBeInTheDocument();

    fireEvent.click(trigger);
    expect(dropdown).toHaveAttribute('open');
  });

  it('places the ElectricPotential run control in the right visualization sidebar', () => {
    const onElectricPotentialConversionStateChange = vi.fn();
    renderPanel({
      resultId: 'result-1',
      fieldsAvailable: ['phase', 'iP1'],
      selectedPaneIndex: 2,
      electricPotentialTimestep: 10000,
      isElectricPotentialActive: true,
      onElectricPotentialConversionStateChange,
    });

    expect(screen.getByTestId('electric-potential-panel')).toHaveAttribute(
      'data-result-id',
      'result-1',
    );
    expect(screen.getByTestId('electric-potential-panel')).toHaveAttribute(
      'data-timestep',
      '10000',
    );
    expect(screen.getByTestId('electric-potential-panel')).toHaveAttribute(
      'data-fields',
      'phase,iP1',
    );
    expect(screen.getByTestId('electric-potential-panel')).toHaveAttribute(
      'data-pane-index',
      '2',
    );
    expect(screen.getByTestId('electric-potential-panel')).toHaveAttribute(
      'data-active',
      'true',
    );

    fireEvent.click(screen.getByTestId('electric-potential-panel'));
    expect(onElectricPotentialConversionStateChange).toHaveBeenCalledWith({
      paneIndex: 2,
      resultId: 'result-1',
      timestep: 10000,
      status: 'processing',
    });
  });
});
