'use client';

import { ChatPanel } from '@/components/pages/simulation/simulation2/ChatPanel';
import { ChatWorkbenchView } from '@/components/simulation/workbench/ChatWorkbenchView';
import { PfmWorkbenchLayout } from '@/components/simulation/workbench/PfmWorkbenchLayout';

const QA_MESSAGES = [
  {
    id: 'qa-user',
    role: 'user' as const,
    content: 'Al-Cu 합금의 확산 시뮬레이션 조건을 검토해줘.',
    timestamp: new Date('2026-08-19T00:00:00Z'),
  },
  {
    id: 'qa-assistant',
    role: 'assistant' as const,
    content: '조성, 온도, 시간 조건을 기준으로 입력값을 검토할 수 있습니다. 오른쪽 Parameters에서 세부 조건을 확인해 주세요.',
    timestamp: new Date('2026-08-19T00:00:01Z'),
  },
];

export default function QaChatLayoutPreviewPage() {
  return (
    <PfmWorkbenchLayout
      workspaceTitle="Responsive AI Chat QA"
      workspaceSubtitle="Local mock"
      toolbarActions={<span className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">1920 viewport check</span>}
      sidebar={(
        <div className="h-full bg-[var(--pfm-surface,#fff)] p-4 text-sm">
          <p className="font-semibold">Sessions</p>
          <p className="mt-2 text-[var(--pfm-text-muted,#5d6b7c)]">Fixed sidebar width</p>
        </div>
      )}
      contextPanel={(
        <div className="h-full bg-[var(--pfm-surface,#fff)] p-4 text-sm">
          <p className="font-semibold">Parameters</p>
          <p className="mt-2 text-[var(--pfm-text-muted,#5d6b7c)]">Fixed context width</p>
        </div>
      )}
    >
      <ChatWorkbenchView>
        <ChatPanel
          className="h-full min-h-0"
          isActive
          messages={QA_MESSAGES}
          isWorkflowActive
          displayNickname="QA User"
          examplePrompts={[]}
          isLoading={false}
          isStartSimulationPending={false}
          isAwaitingAssistantResponse={false}
          workflow={{
            chatSessionId: null,
            currentStep: '',
            error: null,
            errorDetails: null,
            events: [],
            missingFields: [],
            stage: 'chatting',
          }}
          displayMissingFields={[]}
          needsLlmValidationReview={false}
          onShowParameters={() => undefined}
          globalError={null}
          input=""
          onInputChange={() => undefined}
          currentSession={null}
          isBackendActionPending={false}
          onDeleteSessionStarted={() => undefined}
          onDeleteSessionFailed={() => undefined}
          onDeletedSession={() => undefined}
          onRenamedSession={() => undefined}
          onSendMessage={() => undefined}
          onRestoreFailedMessage={() => undefined}
          canShowStartSimulationNotice={false}
          onStartSimulation={() => undefined}
          canStopJob={false}
          isStopJobDisabled
          stopJobButtonTitle=""
          stopJobButtonLabel=""
          isCancelJobPending={false}
          onStopWorkflow={() => undefined}
          canShowOpenViz={false}
          canOpenViz={false}
          openVizButtonTitle=""
          isOpenVizPending={false}
          onOpenLatestResultVisualization={() => undefined}
          canCloseViz={false}
          isCloseVizPending={false}
          onCloseCurrentVisualization={() => undefined}
          canRateAssistantMessages={false}
        />
      </ChatWorkbenchView>
    </PfmWorkbenchLayout>
  );
}
