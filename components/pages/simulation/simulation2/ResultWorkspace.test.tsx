import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResultWorkspace } from './ResultWorkspace';

vi.mock('@/components/simulation/viewer/VtkResultViewer', () => ({
  VtkResultViewer: ({ fillContainer }: { fillContainer?: boolean }) => (
    <div data-testid="vtk-result-viewer" data-fill-container={String(fillContainer)} />
  ),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ResultWorkspace', () => {
  it('lets the single viewer use the available workspace height', () => {
    render(
      <ResultWorkspace
        mode="viewer"
        selectedResultSummary={null}
        actionsDisabled={false}
        selectedResultField="phase"
        visualizationPending={false}
        onSelectedResultFieldChange={vi.fn()}
        onOpenResultVisualization={vi.fn()}
        showVisualization
        visualizationResultId="result-1"
        canStopJob={false}
        isStopJobDisabled={false}
        stopJobButtonTitle="Stop"
        isCancelJobPending={false}
        onStopWorkflow={vi.fn()}
        fieldsAvailable={['phase']}
        visualizationSplitMode="single"
      />,
    );

    expect(screen.getByTestId('vtk-result-viewer')).toHaveAttribute(
      'data-fill-container',
      'true',
    );
  });

  it('releases split resize document styles on pointer cancellation and window blur', () => {
    render(
      <ResultWorkspace
        mode="viewer"
        selectedResultSummary={null}
        actionsDisabled={false}
        selectedResultField="phase"
        visualizationPending={false}
        onSelectedResultFieldChange={vi.fn()}
        onOpenResultVisualization={vi.fn()}
        showVisualization
        visualizationResultId="result-1"
        canStopJob={false}
        isStopJobDisabled={false}
        stopJobButtonTitle="Stop"
        isCancelJobPending={false}
        onStopWorkflow={vi.fn()}
        fieldsAvailable={['phase']}
        visualizationSplitMode="split-2"
      />,
    );

    const separator = screen.getByRole('separator', { name: 'Resize 2 split width' });

    fireEvent.pointerDown(separator, { clientX: 100 });
    expect(document.body.style.userSelect).toBe('none');
    fireEvent.pointerCancel(document);
    expect(document.body.style.userSelect).toBe('');
    expect(document.body.style.cursor).toBe('');

    fireEvent.pointerDown(separator, { clientX: 100 });
    expect(document.body.style.userSelect).toBe('none');
    fireEvent(window, new Event('blur'));
    expect(document.body.style.userSelect).toBe('');
    expect(document.body.style.cursor).toBe('');
  });

  it('lets keyboard focus select each split visualization pane', () => {
    const onSelectedVisualizationPaneChange = vi.fn();

    render(
      <ResultWorkspace
        mode="viewer"
        selectedResultSummary={null}
        actionsDisabled={false}
        selectedResultField="phase"
        visualizationPending={false}
        onSelectedResultFieldChange={vi.fn()}
        onOpenResultVisualization={vi.fn()}
        showVisualization
        visualizationResultId="result-1"
        canStopJob={false}
        isStopJobDisabled={false}
        stopJobButtonTitle="Stop"
        isCancelJobPending={false}
        onStopWorkflow={vi.fn()}
        fieldsAvailable={['phase']}
        visualizationSplitMode="split-2"
        visualizationPaneFields={['phase', 'phase']}
        selectedVisualizationPane={0}
        onSelectedVisualizationPaneChange={onSelectedVisualizationPaneChange}
      />,
    );

    const panes = screen.getAllByRole('group');
    expect(panes).toHaveLength(2);
    expect(panes[0]).toHaveAttribute('tabindex', '0');
    expect(panes[1]).toHaveAttribute('tabindex', '0');

    panes[1]?.focus();
    expect(onSelectedVisualizationPaneChange).toHaveBeenCalledWith(1);
  });

  it('reports split capabilities from the actual viewer surface size', () => {
    let resizeCallback: ResizeObserverCallback | null = null;
    const onCapabilitiesChange = vi.fn();

    class ResizeObserverMock {
      constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback;
      }

      observe() {}
      disconnect() {}
      unobserve() {}
    }

    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    render(
      <ResultWorkspace
        mode="viewer"
        selectedResultSummary={null}
        actionsDisabled={false}
        selectedResultField="phase"
        visualizationPending={false}
        onSelectedResultFieldChange={vi.fn()}
        onOpenResultVisualization={vi.fn()}
        showVisualization
        visualizationResultId="result-1"
        canStopJob={false}
        isStopJobDisabled={false}
        stopJobButtonTitle="Stop"
        isCancelJobPending={false}
        onStopWorkflow={vi.fn()}
        fieldsAvailable={['phase']}
        visualizationSplitMode="single"
        onVisualizationSplitCapabilitiesChange={onCapabilitiesChange}
      />,
    );

    act(() => {
      resizeCallback?.([
        { contentRect: { width: 346, height: 408 } } as ResizeObserverEntry,
      ], {} as ResizeObserver);
    });

    expect(onCapabilitiesChange).toHaveBeenLastCalledWith({
      single: true,
      'split-2': false,
      'split-4': false,
    });
  });
});
