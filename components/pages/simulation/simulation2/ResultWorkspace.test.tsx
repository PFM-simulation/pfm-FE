import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResultWorkspace } from './ResultWorkspace';

vi.mock('@/components/simulation/viewer/VtkResultViewer', () => ({
  VtkResultViewer: ({
    fillContainer,
    cachePreferences,
    cacheMaxMultiplier,
    onCurrentTimestepChange,
    onCurrentTimestepRendered,
    onExternalLoadingError,
    fieldName,
    externalLoadingLabel,
  }: {
    fillContainer?: boolean;
    cachePreferences?: { interval: number; multiplier: number };
    cacheMaxMultiplier?: number;
    onCurrentTimestepChange?: (timestep: number | null) => void;
    onCurrentTimestepRendered?: (timestep: number) => void;
    onExternalLoadingError?: () => void;
    fieldName?: string | null;
    externalLoadingLabel?: string | null;
  }) => (
    <div
      data-testid="vtk-result-viewer"
      data-fill-container={String(fillContainer)}
      data-cache-interval={cachePreferences?.interval}
      data-cache-multiplier={cachePreferences?.multiplier}
      data-cache-max-multiplier={cacheMaxMultiplier}
      data-field-name={fieldName ?? ''}
      data-external-loading-label={externalLoadingLabel ?? ''}
      onClick={() => onCurrentTimestepChange?.(10000)}
      onDoubleClick={() => onCurrentTimestepRendered?.(10000)}
      onContextMenu={() => onExternalLoadingError?.()}
    />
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
    expect(screen.getByRole('heading', { level: 2 }).parentElement).toHaveClass(
      '[@media(max-height:536px)]:hidden',
    );
  });

  it('passes the browser cache preference to each VTK viewer pane', () => {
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
        vtkCachePreferences={{ interval: 2, multiplier: 8 }}
      />,
    );

    screen.getAllByTestId('vtk-result-viewer').forEach(viewer => {
      expect(viewer).toHaveAttribute('data-cache-interval', '2');
      expect(viewer).toHaveAttribute('data-cache-multiplier', '8');
      expect(viewer).toHaveAttribute('data-cache-max-multiplier', '100');
    });
  });

  it('limits and persists the multiplier for the active split-pane budget', () => {
    const onVtkCacheMultiplierChange = vi.fn();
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
        visualizationSplitMode="split-4"
        vtkCachePreferences={{ interval: 3, multiplier: 100 }}
        onVtkCacheMultiplierChange={onVtkCacheMultiplierChange}
      />,
    );

    screen.getAllByTestId('vtk-result-viewer').forEach(viewer => {
      expect(viewer).toHaveAttribute('data-cache-interval', '3');
      expect(viewer).toHaveAttribute('data-cache-multiplier', '100');
      expect(viewer).toHaveAttribute('data-cache-max-multiplier', '100');
    });
    expect(onVtkCacheMultiplierChange).not.toHaveBeenCalled();
  });

  it('keeps the stop action available in short landscape layouts', () => {
    const onStopWorkflow = vi.fn();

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
        canStopJob
        isStopJobDisabled={false}
        stopJobButtonTitle="Stop active job"
        isCancelJobPending={false}
        onStopWorkflow={onStopWorkflow}
        fieldsAvailable={['phase']}
        visualizationSplitMode="single"
      />,
    );

    const stopButton = screen.getByRole('button', { name: /stop/i });
    expect(stopButton.closest('div[class*="min-h-11"]')).not.toHaveClass(
      '[@media(max-height:536px)]:hidden',
    );
    expect(screen.getByRole('heading', { level: 2 })).toHaveClass(
      '[@media(max-height:536px)]:hidden',
    );

    fireEvent.click(stopButton);
    expect(onStopWorkflow).toHaveBeenCalledOnce();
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
    const paneBadge = panes[0]?.querySelector('span');
    expect(paneBadge).toHaveClass('left-1/2', '-translate-x-1/2');
    expect(paneBadge).not.toHaveClass('right-2');

    panes[1]?.focus();
    expect(onSelectedVisualizationPaneChange).toHaveBeenCalledWith(1);
  });

  it('reports each pane current timestep to the sidebar owner', () => {
    const onVisualizationPaneTimestepChange = vi.fn();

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
        visualizationPaneFields={['phase', 'TEMP']}
        onVisualizationPaneTimestepChange={onVisualizationPaneTimestepChange}
      />,
    );

    fireEvent.click(screen.getAllByTestId('vtk-result-viewer')[1]);

    expect(onVisualizationPaneTimestepChange).toHaveBeenCalledWith(1, 10000);
  });

  it('replaces a pane field with Dohyen content and keeps the existing viewer loading overlay', () => {
    const onVisualizationPaneTimestepRendered = vi.fn();
    const onVisualizationPaneLoadingError = vi.fn();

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
        fieldsAvailable={['phase', 'iP1']}
        visualizationSplitMode="single"
        visualizationPaneFields={['phase']}
        visualizationPaneFieldOverrides={['ElectricPotential_V']}
        visualizationPaneLoadingLabels={['Dohyen analysis is processing...']}
        onVisualizationPaneTimestepRendered={onVisualizationPaneTimestepRendered}
        onVisualizationPaneLoadingError={onVisualizationPaneLoadingError}
      />,
    );

    const viewer = screen.getByTestId('vtk-result-viewer');
    expect(viewer).toHaveAttribute('data-field-name', 'ElectricPotential_V');
    expect(viewer).toHaveAttribute(
      'data-external-loading-label',
      'Dohyen analysis is processing...',
    );

    fireEvent.doubleClick(viewer);
    expect(onVisualizationPaneTimestepRendered).toHaveBeenCalledWith(
      0,
      'ElectricPotential_V',
      10000,
    );

    fireEvent.contextMenu(viewer);
    expect(onVisualizationPaneLoadingError).toHaveBeenCalledWith(
      0,
      'ElectricPotential_V',
    );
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

  it('announces the split range that the current container can actually reach', () => {
    let resizeCallback: ResizeObserverCallback | null = null;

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
        visualizationSplitMode="split-4"
      />,
    );

    act(() => {
      resizeCallback?.([
        { contentRect: { width: 1000, height: 810 } } as ResizeObserverEntry,
      ], {} as ResizeObserver);
    });

    const columnSeparator = screen.getByRole('separator', { name: 'Resize 4 split column width' });
    const rowSeparator = screen.getByRole('separator', { name: 'Resize 4 split row height' });
    expect(columnSeparator).toHaveAttribute('aria-valuemin', '24');
    expect(columnSeparator).toHaveAttribute('aria-valuemax', '75');
    expect(rowSeparator).toHaveAttribute('aria-valuemin', '20');
    expect(rowSeparator).toHaveAttribute('aria-valuemax', '79');
  });
});
