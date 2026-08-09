import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { VisualizationContextPanel } from './VisualizationContextPanel';

vi.mock('@/components/simulation/viewer/ElectricPotentialPanel', () => ({
  ElectricPotentialPanel: ({
    resultId,
    timestep,
    onConverted,
  }: {
    resultId: string | null;
    timestep: number | null;
    onConverted: (timestep: number) => void;
  }) => (
    <button
      type="button"
      data-testid="electric-potential-panel"
      data-result-id={resultId ?? ''}
      data-timestep={timestep ?? ''}
      onClick={() => onConverted(10000)}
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
    electricPotentialTimestep: null,
    onElectricPotentialConverted: vi.fn(),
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
  it('provides the portal below the timestep jump heading for viewer cache controls', () => {
    renderPanel();

    expect(screen.getByText('Timestep jump size')).toBeInTheDocument();
    expect(screen.getByTestId('timestep-controls-portal')).toBeInTheDocument();
  });

  it('places the ElectricPotential run control in the right visualization sidebar', () => {
    const onElectricPotentialConverted = vi.fn();
    renderPanel({
      resultId: 'result-1',
      electricPotentialTimestep: 10000,
      onElectricPotentialConverted,
    });

    expect(screen.getByTestId('electric-potential-panel')).toHaveAttribute(
      'data-result-id',
      'result-1',
    );
    expect(screen.getByTestId('electric-potential-panel')).toHaveAttribute(
      'data-timestep',
      '10000',
    );
    screen.getByTestId('electric-potential-panel').click();
    expect(onElectricPotentialConverted).toHaveBeenCalledWith(10000);
  });
});
