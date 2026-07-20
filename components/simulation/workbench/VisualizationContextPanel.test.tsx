import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { VisualizationContextPanel } from './VisualizationContextPanel';

function renderPanel(overrides: Partial<Parameters<typeof VisualizationContextPanel>[0]> = {}) {
  const props: Parameters<typeof VisualizationContextPanel>[0] = {
    resultId: null,
    selectedField: null,
    fieldsAvailable: [],
    currentTimestep: 0,
    totalTimesteps: 0,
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
    cachePreviousSteps: 5,
    cacheNextSteps: 5,
    cacheMaxStepsPerDirection: 10,
    onFieldChange: vi.fn(),
    onOpenVisualization: vi.fn(),
    onCloseVisualization: vi.fn(),
    onSplitModeChange: vi.fn(),
    onCachePreviousStepsChange: vi.fn(),
    onCacheNextStepsChange: vi.fn(),
    onShowResultExplorerTab: vi.fn(),
    onToolsPortalElementChange: vi.fn(),
    ...overrides,
  };

  render(<VisualizationContextPanel {...props} />);
  return props;
}

describe('VisualizationContextPanel cache preferences', () => {
  it('keeps previous and next cache steppers in the right context panel', () => {
    const props = renderPanel();

    expect(screen.getByText('Timestep cache')).toBeInTheDocument();
    expect(screen.getByTitle('Saved in this browser only')).toHaveTextContent('0-10');
    expect(screen.getByLabelText('Previous steps: 5')).toBeInTheDocument();
    expect(screen.getByLabelText('Next steps: 5')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Increase Previous steps' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Next steps' }));

    expect(props.onCachePreviousStepsChange).toHaveBeenCalledWith(6);
    expect(props.onCacheNextStepsChange).toHaveBeenCalledWith(4);
  });

  it('disables a stepper at the configured resource limit', () => {
    renderPanel({ cachePreviousSteps: 10, cacheNextSteps: 0 });

    expect(screen.getByRole('button', { name: 'Increase Previous steps' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Decrease Next steps' })).toBeDisabled();
  });
});
