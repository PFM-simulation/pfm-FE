import { render, screen } from '@testing-library/react';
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
  it('does not render the timestep cache manipulation controls', () => {
    renderPanel();

    expect(screen.queryByText('Timestep cache')).not.toBeInTheDocument();
    expect(screen.queryByText('이전 cache')).not.toBeInTheDocument();
    expect(screen.queryByText('다음 cache')).not.toBeInTheDocument();
    expect(screen.getByTestId('timestep-controls-portal')).toBeInTheDocument();
  });
});
