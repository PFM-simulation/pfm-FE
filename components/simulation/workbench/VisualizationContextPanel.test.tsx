import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { VisualizationContextPanel } from './VisualizationContextPanel';

describe('VisualizationContextPanel', () => {
  it('disables split layouts that cannot preserve the minimum pane size', () => {
    const onSplitModeChange = vi.fn();

    render(
      <VisualizationContextPanel
        resultId={null}
        selectedField={null}
        fieldsAvailable={[]}
        currentTimestep={0}
        totalTimesteps={0}
        visualizationStatus={null}
        canOpenVisualization={false}
        canCloseVisualization={false}
        openVisualizationTitle="Open"
        isOpeningVisualization={false}
        isClosingVisualization={false}
        splitMode="single"
        splitCapabilities={{ single: true, 'split-2': true, 'split-4': false }}
        selectedPaneLabel="All"
        onFieldChange={vi.fn()}
        onOpenVisualization={vi.fn()}
        onCloseVisualization={vi.fn()}
        onSplitModeChange={onSplitModeChange}
        onShowResultExplorerTab={vi.fn()}
        onToolsPortalElementChange={vi.fn()}
      />,
    );

    const splitTwoButton = screen.getByRole('button', { name: 'Side-by-side split view' });
    const splitFourButton = screen.getByRole('button', { name: /2 x 2 split view.*Increase the viewer size/ });

    expect(splitTwoButton).toBeEnabled();
    expect(splitFourButton).toBeDisabled();
    expect(splitFourButton).toHaveAccessibleDescription('Increase the viewer size to use this split layout.');

    fireEvent.click(splitFourButton);
    expect(onSplitModeChange).not.toHaveBeenCalled();

    fireEvent.click(splitTwoButton);
    expect(onSplitModeChange).toHaveBeenCalledWith('split-2');
  });
});
