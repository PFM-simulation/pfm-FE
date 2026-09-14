import { act, cleanup, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VisualizationWorkbenchView } from '@/components/simulation/workbench/VisualizationWorkbenchView';
import * as apiClient from '@/lib/apiClient';
import { ChatMessageNotSubmittedError, sendChatSessionMessage } from '@/lib/api/chatSessions';
import { useChatMessageOperations } from '@/components/pages/simulation/simulation2/useChatMessageOperations';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';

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

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('result chat delivery boundary', () => {
  const frame: ResultRenderedFrame = {
    resultId: 'result', fieldName: 'ZN', arrayAssociation: 'point', component: 0,
    outputTimestep: 8, contentVersion: 'a'.repeat(64), physicalTime: 0.2, sourceKind: 'original',
  };
  const context = { ...frame, analysisContextId: 'b'.repeat(64), sessionId: 'session',
    readOnly: true, chatAnalysisAvailable: true };

  it.each([
    ['disabled analysis', { ...context, chatAnalysisAvailable: false }],
    ['old API', {}],
    ['stale version', { ...context, contentVersion: 'c'.repeat(64) }],
    ['different session', { ...context, sessionId: 'other' }],
  ])('never posts a message after %s preflight', async (_name, response) => {
    const request = vi.spyOn(apiClient, 'apiRequest').mockResolvedValue(response);
    await expect(sendChatSessionMessage('session', { content: '현재 필드 통계', resultContext: frame }))
      .rejects.toBeInstanceOf(ChatMessageNotSubmittedError);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toContain('/analysis-context');
  });

  it.each([new Error('연결 시간 초과'), { status: 403, message: '결과 접근 권한을 확인해 주세요.' }])(
    'preserves preflight failure details without claiming delivery', async cause => {
      const request = vi.spyOn(apiClient, 'apiRequest').mockRejectedValue(cause);
      await expect(sendChatSessionMessage('session', { content: '현재 통계', resultContext: frame }))
        .rejects.toMatchObject({ name: 'ChatMessageNotSubmittedError', cause });
      expect(request).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps a message POST timeout uncertain after successful preflight', async () => {
    const timeout = new Error('message POST timed out');
    const request = vi.spyOn(apiClient, 'apiRequest')
      .mockResolvedValueOnce(context).mockRejectedValueOnce(timeout);
    await expect(sendChatSessionMessage('session', { content: '현재 통계', resultContext: frame }))
      .rejects.toBe(timeout);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][0]).toBe('/api/v1/chat-sessions/session/messages');
  });

  it('releases a definitely unsubmitted operation immediately, preserving retry text', () => {
    const { result } = renderHook(() => useChatMessageOperations());
    act(() => result.current.setOperationForSession('session', {
      clientMessageId: 'local', content: '현재 필드 통계', createdAt: new Date(),
      knownServerMessageIds: new Set(), phase: 'sending',
    }));
    expect(result.current.pendingSessionIds.has('session')).toBe(true);
    act(() => result.current.updateOperationPhase('session', 'local', 'failed', '연결 확인 안내', 'not_submitted'));
    expect(result.current.pendingSessionIds.has('session')).toBe(false);
    let messages: ReturnType<typeof result.current.reconcileSessionMessages> = [];
    act(() => { messages = result.current.reconcileSessionMessages('session', []); });
    expect(messages).toEqual([expect.objectContaining({
      content: '현재 필드 통계', deliveryStatus: 'failed', deliveryError: '연결 확인 안내',
      deliveryFailureKind: 'not_submitted',
    })]);
    expect(result.current.getOperationForSession('session')?.reconciliationMisses).toBeUndefined();
  });
});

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
