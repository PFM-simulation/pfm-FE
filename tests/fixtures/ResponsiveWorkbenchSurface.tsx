import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';
import { ParametersWorkbenchView } from '@/components/simulation/workbench/ParametersWorkbenchView';
import { ParameterSectionTabs } from '@/components/pages/simulation/simulation2/ParameterSectionTabs';
import { ParameterProfilePanel, type ParameterProfilePreviewMode } from '@/components/pages/simulation/simulation2/ParameterProfilePanel';
import { NodeMonitoringPanel } from '@/components/node-monitoring/NodeMonitoringPanel';
import { FloatingChatPopup } from '@/components/simulation/workbench/FloatingChatPopup';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/toaster';
import { toast } from '@/hooks/use-toast';
import { SessionListView } from '@/components/simulation/sessions/SessionListView';
import type { ChatSessionSummary } from '@/lib/api/chatSessions';
import { ChatPanel } from '@/components/pages/simulation/simulation2/ChatPanel';
import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';
import { PfmWorkbenchLayout } from '@/components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout';
import { WorkbenchTabs } from '@/components/simulation/workbench/WorkbenchTabs';
import { WorkbenchRunControls } from '@/components/simulation/workbench/WorkbenchRunControls';
import { WorkbenchSettingsDialog, WorkbenchSettingsPage } from '@/components/simulation/workbench/WorkbenchSettingsDialog';
import { WorkbenchTutorialDialog } from '@/components/simulation/workbench/WorkbenchTutorialDialog';
import { JobVisualizationPreview } from '@/components/simulation/workbench/JobVisualizationPreview';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';
import { VisualizationContextPanel } from '@/components/simulation/workbench/VisualizationContextPanel';
import { MobileVisualizationResultSelector } from '@/components/simulation/workbench/MobileVisualizationResultSelector';
import { VtkPlaybackDialog } from '@/components/simulation/viewer/VtkPlaybackDialog';
import { VtkResultViewer } from '@/components/simulation/viewer/VtkResultViewer';
import { VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import type { VtkResultDataSource } from '@/components/simulation/viewer/vtkResultDataSource';
import { VtkPendingResultScene } from '@/components/simulation/viewer/VtkPendingResultScene';
import { AnalysisWorkspace } from '@/components/simulation/viewer/analysis/AnalysisWorkspace';
import { useAnalysisWorkspace } from '@/components/simulation/viewer/analysis/useAnalysisWorkspace';
import type { JobNode, WorkbenchTab } from '@/components/simulation/workbench/types';
import type { ChatMessage } from '@/components/pages/simulation/simulation2/workflowTypes';
import { analysisModel } from './analysisModel';
import { WorkspaceJobNavigationSurface } from './WorkspaceJobNavigationSurface';

const noop = () => undefined;
const longName = '니켈-크롬-철-니오븀-몰리브덴 다성분 합금 / LIQUID:L + FCC_A1';
const longUrl = 'https://example.org/experiment/' + 'NI_CR_FE_NB_MO'.repeat(25);
const markdown = `## 응고 시뮬레이션 분석 결과\n\n${longName}의 냉각 속도와 온도 구배를 확인하세요.\n\n- 냉각 속도: -1000 K/s\n- 필드명: Concentration_of_Ni_in_LIQUID\n\n${longUrl}\n\n\`\`\`text\n${'123456.789 '.repeat(30)}\n\`\`\`\n\n| Alloy phase | Temperature | Diffusion coefficient |\n| --- | --- | --- |\n| ${longName} | 1800 K | 6.5e-6 |`;
const params = new URLSearchParams(location.search);
const state = params.get('state') ?? 'long';
const messages: ChatMessage[] = state === 'empty' ? [] : [
  { id: 'a', role: 'assistant', content: markdown, timestamp: new Date(), processingStatus: 'completed' },
  { id: 'u', role: 'user', content: `${longName}\n${longUrl}\n온도 구배의 방향과 초기 조성을 자세히 설명해 주세요.`, timestamp: new Date(), deliveryStatus: state === 'error' ? 'failed' : 'sent' },
];
const model = analysisModel([[0, 1, 2], [0], [0, 1, 2]]);
const sessions: ChatSessionSummary[] = Array.from({ length: 12 }, (_, index) => ({ sessionId: String(index), title: longName + ` 응고 실험 ${index}`, status: 'active', linkedSimulationId: null, createdAt: '2026-09-07T10:00:00Z', updatedAt: '2026-09-07T10:00:00Z' }));

function ParameterSurface() {
  const [section, setSection] = useState(params.get('section') ?? 'domain-grid');
  const [preview, setPreview] = useState<ParameterProfilePreviewMode>('markdown');
  return <div style={{ height: '100%', overflowY: 'auto', minWidth: 0 }} data-audit-parameters>
    <ParametersWorkbenchView parameterNavigation={navigation => <ParameterSectionTabs {...navigation} sections={[{ id: 'domain-grid', label: '계산 영역 및 격자' }, { id: 'profile', label: '프로필' }]}
      activeSectionId={section} idPrefix="audit" ariaLabel="파라미터 섹션" onSectionChange={setSection} />}
      hasParameters isLoading={false} isSaveParametersDisabled={false} isSaveParametersPending={false} onSaveParameters={noop} onConfirmAllParameters={noop}
      reviewParameterCount={260} onCreateManualDraft={noop} onImportInputPayloadFile={noop} onShowChat={noop} inputPayloadImportError={null}
      parameterPanel={section === 'profile'
        ? <ParameterProfilePanel document={{ markdown, configuredParameterCount: 260, totalParameterCount: 260, sectionCount: 10 }} panelId="profile" tabId="profile-tab" previewMode={preview} onPreviewModeChange={setPreview}
          inputPreview={{ content: 'NI CR FE NB MO '.repeat(30) + '\\n500 1 500\\n0.5D-6' }} />
        : <ParameterPanel editableParams={{ alloyType: null, inputTemplate: longName, inputTemplateVersion: null, parameterDictionaryVersion: null,
      parameters: ['IM', 'JM', 'KM'].map((inputName, index) => ({ inputName, actualInputName: inputName, parameterLabel: `격자 수 / ${longName}`, parameterName: `Grid points in ${'XYZ'[index]} direction`, occurrence: 1, value: String(500 + index) })) }}
      activeParameterSectionId="domain-grid" parameterSectionIdPrefix="audit" inputTemplates={[]} hasUnsavedChanges
      compositionValidationError={null} validationErrorDetails={null} isLoading={false} warnings={[]}
      onInputTemplateChange={noop} onCreateBlankParameters={noop} onImportHistoricalParameters={noop}
      onImportInputPayloadFile={noop} onParameterValueChange={noop} onParameterListValueChange={noop} onConfirmParameterReview={noop} />} />
  </div>;
}

const timesteps = [0, 100000, 200000];
const source: VtkResultDataSource = {
  listTimesteps: async () => ({ total_timesteps: timesteps.length }),
  listTimestepLabels: async () => timesteps,
  getContent: async (_result, field, timestep) => {
    const content = `<?xml version="1.0"?><VTKFile type="RectilinearGrid" version="0.1" byte_order="LittleEndian"><RectilinearGrid WholeExtent="0 2 0 0 0 2"><Piece Extent="0 2 0 0 0 2"><PointData Scalars="${field}"><DataArray type="Float32" Name="${field}" format="ascii">800 900 1000 1100 1200 1300 1400 1500 1600</DataArray></PointData><Coordinates><DataArray type="Float32" format="ascii">0 1 2</DataArray><DataArray type="Float32" format="ascii">0</DataArray><DataArray type="Float32" format="ascii">0 1 2</DataArray></Coordinates></Piece></RectilinearGrid></VTKFile>`;
    return { field, timestep, physical_time: timestep / 1e6, filename: 'temperature.vtr', content, content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: content.length, piece_files: [], total_piece_files: 0 };
  },
};
function ViewerSurface() {
  const [step, setStep] = useState(100000);
  const [field, setField] = useState('Temperature');
  return <div data-audit-viewer style={{ height: '100%', minHeight: 0, minWidth: 0 }}>
    {state === 'empty' ? <VtkPendingResultScene /> : <VtkResultViewer resultId="responsive-fixture" jobStatus="completed" fieldName={field} initialTimestep={step}
      fieldsAvailable={['Temperature', longName]} onFieldChange={setField} onCurrentTimestepChange={setStep} fillContainer preferExternalTools
      toolbarStartContent={<><VtkPlaybackDialog resultId="responsive-fixture" fieldName={field} timesteps={timesteps} currentTimestep={step} fieldsAvailable={['Temperature']} /><WorkbenchSettingsDialog initialCategory="visualization" /></>} />}
  </div>;
}

function JobHoverSurface() {
  const job: JobNode = { id: 'job-hover', title: 'Al-1Mn PC hover preview', status: 'completed' };

  return <main className="h-screen bg-[var(--pfm-surface-subtle,#f7f9fc)] p-8">
    <aside className="w-72 rounded-lg border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-3">
      <h1 className="mb-3 text-sm font-semibold">현재 세션</h1>
      <JobVisualizationPreview job={job} simulationId="simulation-hover">
        <button type="button" data-job-hover-trigger="true"
          className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm hover:bg-[var(--pfm-primary-soft,#eff6ff)]">
          {job.title}
        </button>
      </JobVisualizationPreview>
    </aside>
  </main>;
}

function Surface() {
  const mobile = useMobileWorkbenchPresentation() === true;
  const [tab, setTab] = useState<WorkbenchTab>((params.get('view') as WorkbenchTab) || 'chat');
  const [input, setInput] = useState('');
  const [jobId, setJobId] = useState('job-one');
  const jobSelector = { selectedJobId: jobId, onSelectedJobChange: setJobId, isLoadingJobs: false, hasJobsError: false,
    options: ['job-one', 'job-two', 'missing'].map(id => ({ jobId: id, jobTitle: `${id} · ${longName}`, submittedAt: '2026-09-17T00:00:00Z', resultId: null })) };
  const [floatingOpen, setFloatingOpen] = useState(false);
  const [assistantPending, setAssistantPending] = useState(state === 'loading');
  const chatView = <ChatPanel className="h-full" isActive messages={messages} isWorkflowActive={false} displayNickname="연구원" examplePrompts={[longName]}
        isMessagePending={false} isSendBlocked={false} isAwaitingAssistantResponse={assistantPending} chatSessionId={null} input={input}
        onInputChange={setInput} currentSession={null} isBackendActionPending={false} onDeleteSessionStarted={noop} onDeleteSessionFailed={noop}
        onDeletedSession={noop} onRenamedSession={noop} onSendMessage={noop} onRestoreFailedMessage={noop} canRateAssistantMessages={false} />;
  const analysis = useAnalysisWorkspace(model, 'responsive-fixture', 100000);
  return <><PfmWorkbenchLayout sidebarEdgeRevealEnabled={false} contextPanelEnabled={params.has('panels') || params.has('job-input')} disclosurePersistenceEnabled={false}
    toolbarActions={null} sidebar={params.has('panels') ? <div data-audit-sidebar className="h-full min-w-0 overflow-y-auto"><SessionListView sessions={sessions} visible={sessions} total={12} error={null} loading={false} safePage={1} totalPages={1} showPagination={false} hasCommittedSearch={false} currentSessionId="0" actionsDisabled={false}
      deleteTarget={null} editingSessionId={null} editingTitle="" deletingSessionId={null} renamingSessionId={null} renameError={null} onSelect={noop} onStartRename={noop} onCancelRename={noop} onSaveRename={noop} onEditingTitleChange={noop} onDeleteTargetChange={noop} onGoToPage={noop} /></div> : null}
    contextPanel={params.has('job-input') ? <VisualizationContextPanel resultSelectorProps={jobSelector} resultId={null}
      resultSummaryContent={null} runProgress={null} selectedField={null} fieldsAvailable={[]} selectedPaneIndex={0}
      electricPotentialTimestep={null} isElectricPotentialActive={false} onElectricPotentialConversionStateChange={noop}
      onFieldChange={noop} onToolsPortalElementChange={noop} /> : params.has('panels') ? <div data-audit-context style={{ height: '100%', minWidth: 0, overflow: 'auto', padding: 'var(--page-gutter)' }}><AnalysisWorkspace controller={analysis} model={model} onLegacyReset={noop}>{null}</AnalysisWorkspace></div> : null}>
    {slots => <WorkbenchTabs activeTab={tab} onTabChange={setTab} simulationStatus="running" isMobilePresentation={mobile}
      mobileTitle={longName} showNodeMonitoringTab navigationLeadingAction={slots.navigationLeadingAction}
      navigationTrailingActions={<>{slots.navigationTrailingActions}<WorkbenchSettingsDialog initialCategory="appearance" /></>}
      settingsView={<WorkbenchSettingsPage />} resultFooter={<WorkbenchRunControls canRun runReason="실행 준비 완료" isStarting={false} canStop stopDisabled={false} isStopping={false} stopTitle="시뮬레이션 중단" onRun={noop} onStop={noop} />}
      chatView={chatView}
      parameterView={<ParameterSurface />} visualizationView={params.has('job-input') ? <div className="p-3">{mobile && <MobileVisualizationResultSelector {...jobSelector} />}</div> : <ViewerSurface />}
      nodeMonitoringView={params.has('computing') ? <NodeMonitoringPanel
        count={{ data: { totalNodes: 128, checkedAt: '2026-09-07T10:00:00Z' }, isError: state === 'error', error: new Error('노드 상태를 읽지 못했습니다.'), isLoading: state === 'loading', isFetching: false }}
        cpuUsage={{ data: { totalNodes: 128, checkedAt: '2026-09-07T10:00:00Z', reservedCpusPerNode: 2, nodes: state === 'empty' ? [] : [{ node: longName, totalCpus: 128, reservedCpus: 2, usableCpus: 126, availableCpuSlots: 100, loadAverage1m: 1234.5, loadAverage5m: 1024.6, loadAverage15m: 123456.7, cpuUsagePercent: 95 }] },
          isError: state === 'error', error: new Error('사용량 조회 실패'), isLoading: state === 'loading', isFetching: false }} isRefreshing={false} onRefresh={noop} />
        : <div data-audit-analysis style={{ height: '100%', overflowY: 'auto', padding: 'var(--page-gutter)', minWidth: 0 }}><AnalysisWorkspace controller={analysis} model={model} onLegacyReset={noop}>{null}</AnalysisWorkspace></div>} />}
  </PfmWorkbenchLayout>
    {params.has('floating') && <FloatingChatPopup visible={!mobile} open={floatingOpen} onOpenChange={setFloatingOpen}>{chatView}</FloatingChatPopup>}
    {params.has('toast') && <Button onClick={() => toast({ title: '시뮬레이션 파라미터 저장 완료', description: longName })} style={{ position: 'fixed', top: 80, left: 10 }}>알림 검증</Button>}
    {params.has('pending') && <Button onClick={() => setAssistantPending(current => !current)} style={{ position: 'fixed', top: 80, left: 10 }}>{assistantPending ? '응답 완료' : '다시 대기'}</Button>}
    <Toaster />
  </>;
}

createRoot(document.getElementById('root')!).render(<UIPreferencesProvider>
  {params.has('job-hover') ? <JobHoverSurface /> : <VtkRequestCacheProvider dataSource={source}>
    {params.has('workspace-jobs') ? <WorkspaceJobNavigationSurface /> : params.has('tutorial') ? <WorkbenchTutorialDialog open onOpenChange={noop} /> : <Surface />}
  </VtkRequestCacheProvider>}
</UIPreferencesProvider>);
