import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { VisualizationContextPanel } from './VisualizationContextPanel';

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
});
