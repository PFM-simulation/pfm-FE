import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VisualizationWorkbenchView } from '@/components/simulation/workbench/VisualizationWorkbenchView';

vi.mock('@/components/simulation/viewer/VtkPendingResultScene', () => ({
  VtkPendingResultScene: () => <div data-testid="vtk-pending-result-scene">CMSL</div>,
}));

vi.mock('@/components/simulation/workbench/useMobileWorkbenchPresentation', () => ({
  useMobileWorkbenchPresentation: () => false,
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const idlePreparationState = {
  phase: 'idle' as const,
  resultId: null,
  startedAt: null,
  lastCheckedAt: null,
  lastError: null,
};

afterEach(cleanup);

describe('VisualizationWorkbenchView pending result', () => {
  it('renders the CMSL VTK waiting scene and job-specific guidance', () => {
    render(
      <VisualizationWorkbenchView
        showVisualization={false}
        isAwaitingResult
        pendingResultJobTitle="Job 42"
        isFullscreen={false}
        preparationState={idlePreparationState}
        onStatusPortalElementChange={() => undefined}
        onToggleFullscreen={async () => undefined}
      >
        <div>Completed result viewer</div>
      </VisualizationWorkbenchView>,
    );

    const pendingSurface = screen.getByTestId('visualization-result-pending');
    expect(within(pendingSurface).getByTestId('vtk-pending-result-scene')).toBeTruthy();
    expect(within(pendingSurface).getByText('아직 결과가 생성되지 않았습니다.')).toBeTruthy();
    expect(within(pendingSurface).getByText(/Job 42의 Result를 기다리고 있습니다/)).toBeTruthy();
    expect(screen.queryByText('Completed result viewer')).toBeNull();
  });

  it('replaces the waiting scene with the completed result viewer', () => {
    render(
      <VisualizationWorkbenchView
        showVisualization
        isAwaitingResult
        pendingResultJobTitle="Job 42"
        isFullscreen={false}
        preparationState={idlePreparationState}
        onStatusPortalElementChange={() => undefined}
        onToggleFullscreen={async () => undefined}
      >
        <div>Completed result viewer</div>
      </VisualizationWorkbenchView>,
    );

    expect(screen.getByText('Completed result viewer')).toBeTruthy();
    expect(screen.queryByTestId('visualization-result-pending')).toBeNull();
  });
});

describe('VisualizationWorkbenchView UI visibility', () => {
  it('hides and restores viewer chrome without remounting the viewer or its status portal', () => {
    const onStatusPortalElementChange = vi.fn();
    const view = (isViewerUiVisible?: boolean) => (
      <VisualizationWorkbenchView
        showVisualization
        isViewerUiVisible={isViewerUiVisible}
        isFullscreen={false}
        preparationState={idlePreparationState}
        onStatusPortalElementChange={onStatusPortalElementChange}
        onToggleFullscreen={async () => undefined}
      >
        <div data-testid="result-viewer">Result viewer</div>
      </VisualizationWorkbenchView>
    );
    const { rerender } = render(view());
    const viewer = screen.getByTestId('result-viewer');
    const statusPortal = screen.getByTestId('visualization-status-portal');
    const statusBar = screen.getByRole('status');

    expect(screen.getByRole('button', { name: '시각화 전체 화면으로 보기' })).toBeTruthy();
    onStatusPortalElementChange.mockClear();

    rerender(view(false));

    expect(screen.queryByRole('button', { name: '시각화 전체 화면으로 보기' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByTestId('result-viewer')).toBe(viewer);
    expect(screen.getByTestId('visualization-status-portal')).toBe(statusPortal);
    expect(statusBar.style.display).toBe('none');
    expect(onStatusPortalElementChange).not.toHaveBeenCalled();

    rerender(view(true));

    expect(screen.getByRole('button', { name: '시각화 전체 화면으로 보기' })).toBeTruthy();
    expect(screen.getByRole('status')).toBe(statusBar);
    expect(statusBar.style.display).toBe('');
    expect(screen.getByTestId('result-viewer')).toBe(viewer);
    expect(onStatusPortalElementChange).not.toHaveBeenCalled();
  });
});
