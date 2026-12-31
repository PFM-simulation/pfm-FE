'use client';

import { JobCheckpointControls } from '@/components/simulation/results/JobCheckpointControls';
import type { JobCheckpointState } from '@/lib/api/jobCheckpoints';
import { markResultCheckpointGeneration } from '@/components/simulation/viewer/vtkCheckpointGeneration';

import { ResearchDraftActionsContext } from '@/components/simulation/evidence/ResearchDraftActions';
import type { ResearchDraftReviewRequest } from '@/lib/api/researchDraftReview';
import { getAuthSessionEpoch } from '@/lib/authSessionEvents';

import { ExecutionPreparationDialog } from './simulation2/ExecutionPreparationDialog';
import { useExecutionPreparation } from './simulation2/useExecutionPreparation';
import { executionPreparationIdForRun, requiresExecutionPreparation, resolveExecutionTdbFile } from './simulation2/executionPreparation';
import { createRunReviewSnapshot, readStableRunReviewDetails } from './simulation2/runReviewVerification';

import { ParameterEvidenceContext, useParameterEvidence } from '@/components/simulation/evidence/useParameterEvidence';
import { ParameterEvidenceDesktopHost, ParameterEvidenceMobileHost } from '@/components/simulation/evidence/ParameterEvidencePanel';
import { ReviewedReferenceContext, useReviewedReferenceSelection } from '@/components/simulation/evidence/useReviewedReferenceSelection';
import { AnalysisEvidenceContext } from '@/components/simulation/evidence/AnalysisEvidenceContext';
import { useAnalysisEvidence } from '@/components/simulation/evidence/useAnalysisEvidence';
import { AnalysisEvidenceDesktopHost, AnalysisEvidenceMobileHost } from '@/components/simulation/evidence/AnalysisEvidencePanel';
import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';

import { useViewerWorkspace } from '@/components/simulation/workbench/state/useViewerWorkspace';
import { ViewerWorkspaceContext } from '@/components/simulation/workbench/state/ViewerWorkspaceContext';
import type { ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import { refreshVisualization } from '@/components/simulation/viewer/visualizationRefresh';

import { trackJobInputSubmission } from '@/components/simulation/workbench/jobInputPreviewRequest';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, LogOut } from 'lucide-react';
import { IntegratedJobsContext } from '@/components/simulation/viewer/downloads/IntegratedDataAvailability';
import { IntegratedDataDownloadButton } from '@/components/simulation/viewer/downloads/IntegratedDataDownloadButton';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import type { Assessment } from '@/lib/api/resultQualityAssessments';
import { RunQualitySavedResults, savedResultViewerJobId } from '@/components/simulation/archive/RunQualitySavedResults';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import {
  JobResultListCard,
  type JobResultSyncFeedback,
} from '@/components/simulation/results/JobResultListCard';
import { WorkbenchSecondaryActions } from '@/components/simulation/workbench/WorkbenchSecondaryActions';
import { FeedbackBoardDialog } from '@/components/pages/simulation/feedback/FeedbackBoardDialog';
import { ExperimentBoardDialog } from '@/components/pages/experiment-board/ExperimentBoardDialog';
import {
  WorkbenchHelpMenu,
  type WorkbenchTutorialDisplayState,
} from '@/components/simulation/workbench/WorkbenchHelpMenu';
import {
  WorkbenchSettingsDialog,
  WorkbenchSettingsPage,
} from '@/components/simulation/workbench/WorkbenchSettingsDialog';
import {
  getPfmChatDraftKey,
  usePfmDraftStore,
} from '@/components/simulation/sessions/usePfmDraftStore';
import type { BulkChatSessionDeleteResult } from '@/components/simulation/sessions/useBulkChatSessionDeletion';
import { usePfmParameterDraftStore } from '@/components/simulation/sessions/usePfmParameterDraftStore';
import {
  useSimulationJobResults,
  type SimulationJobListSnapshot,
  type SimulationResultListSnapshot,
} from '@/components/simulation/sessions/useSimulationJobResults';
import { CreateChatSessionDialog } from '@/components/simulation/sessions/CreateChatSessionDialog';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { RunProgressSection } from '@/components/simulation/workbench/RunProgressSection';
import { ChatWorkbenchView } from '@/components/simulation/workbench/ChatWorkbenchView';
import { ContextPanel } from '@/components/simulation/workbench/ContextPanel';
import { FloatingChatPopup } from '@/components/simulation/workbench/FloatingChatPopup';
import { FloatingChatFirstUseSpotlight } from '@/components/simulation/workbench/FloatingChatFirstUseSpotlight';
import {
  markFloatingChatFirstUseHandled,
  shouldShowFloatingChatFirstUseGuide,
} from '@/components/simulation/workbench/floatingChatFirstUseStorage';
import { JobLogConsolePanel } from '@/components/simulation/workbench/JobLogConsolePanel';
import type { JobLogTargetOption } from '@/components/simulation/workbench/JobLogTargetSelect';
import { useJobLog } from '@/components/simulation/workbench/useJobLog';
import { usePersistentWorkbenchDisclosure } from '@/components/simulation/workbench/usePersistentWorkbenchDisclosure';
import { useWorkbenchKeyboardShortcuts } from '@/components/simulation/workbench/useWorkbenchKeyboardShortcuts';
import { useWorkbenchSettings } from '@/components/simulation/workbench/useWorkbenchSettings';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';
import { WORKBENCH_DISCLOSURE_KEYS } from '@/components/simulation/workbench/workbenchPreferencesStorage';
import { PfmWorkbenchLayout } from '@/components/simulation/workbench/PfmWorkbenchLayout';
import { ParametersWorkbenchView } from '@/components/simulation/workbench/ParametersWorkbenchView';
import { SimulationTreeSidebar } from '@/components/simulation/workbench/SimulationTreeSidebar';
import { MobileVisualizationResultSelector } from '@/components/simulation/workbench/MobileVisualizationResultSelector';
import { VisualizationContextPanel } from '@/components/simulation/workbench/VisualizationContextPanel';
import type { VisualizationJobOption } from '@/components/simulation/workbench/VisualizationResultSelector';
import { VisualizationWorkbenchView } from '@/components/simulation/workbench/VisualizationWorkbenchView';
import { LocalVtkUploadView } from '@/components/simulation/workbench/LocalVtkUploadView';
import { WorkbenchActionErrorPopup } from '@/components/simulation/workbench/WorkbenchActionErrorPopup';
import { WorkbenchTabs } from '@/components/simulation/workbench/WorkbenchTabs';
import { WorkbenchRunControls } from '@/components/simulation/workbench/WorkbenchRunControls';
import type {
  JobNode,
  WorkbenchTab,
} from '@/components/simulation/workbench/types';
import {
  NodeCpuUsagePanel,
  NodeMonitoringSummaryPanel,
} from '@/components/node-monitoring/NodeMonitoringPanel';
import {
  clampVisualizationPaneIndex,
  DEFAULT_VISUALIZATION_SPLIT_CAPABILITIES,
  getSupportedVisualizationSplitMode,
  type VisualizationSplitCapabilities,
  type VisualizationSplitMode,
} from '@/components/simulation/viewer/visualizationSplitLayout';
import {
  getLatestVisualizationResultsByJobId,
  pickLatestVisualizationCandidateResult,
} from '@/components/simulation/viewer/visualizationFields';
import { readVtkGridConfiguration } from '@/components/simulation/viewer/vtkGridPlaceholder';
import { getVtkIndexedDbCacheByteBudget } from '@/components/simulation/viewer/vtkCachePreferences';
import { VIEWER_UI_TOGGLE_ENABLED } from '@/components/simulation/workbench/viewerUiVisibility';
import { useVtkRenderingCapabilities } from '@/components/simulation/viewer/useVtkRenderingCapabilities';
import { resolveVtkRenderingBackend } from '@/components/simulation/viewer/vtkRenderingPreferences';
import {
  ELECTRIC_POTENTIAL_FIELD,
} from '@/components/simulation/viewer/electricPotentialSource';
import {
  VtkRequestCacheProvider,
} from '@/components/simulation/viewer/VtkRequestCache';
import type {
  ElectricPotentialConversionEvent,
} from '@/components/simulation/viewer/ElectricPotentialPanel';
import {
  ChatMessageNotSubmittedError,
  createChatSession,
  didChatMessageUpdateSimulationDraft,
  getChatSession,
  getChatSessionMessages,
  sendChatSessionMessage,
  type ChatSessionSummary,
  type ChatMessage as ApiChatMessage,
  type DeleteChatSessionResponse,
} from '@/lib/api/chatSessions';
import {
  AA_PFM_INPUT_FILENAME,
  convertSimulationInputPayload,
  confirmSimulationParameterReview,
  createSimulation,
  getSimulation,
  getSimulationInputTemplate,
  getSimulationParameterDictionary,
  getThermodynamicDatabaseCapabilities,
  getThermodynamicDatabases,
  listSimulationInputTemplates,
  previewSimulationInput,
  replaceManualSimulationParameters,
  type SimulationDetail,
  type SimulationInputTemplateDetail,
  type SimulationInputTemplateSummary,
  type ThermodynamicDatabaseCapabilitiesResponse,
} from '@/lib/api/simulations';
import {
  cancelJob,
  getJob,
  type HistoricalJobInputPayload,
  isActiveJobStatus,
  isCancellableJobStatus,
  isTerminalJobStatus,
  submitSimulationJob,
  updateJobTitle,
  type JobSummary,
  type JobStatus,
} from '@/lib/api/jobs';
import {
  getResult,
  type ResultDetail,
  type ResultSummary,
} from '@/lib/api/results';
import {
  isParameterBodyValidationError,
  normalizeApiError,
} from '@/lib/api/errors';
import { logout } from '@/lib/auth';
import {
  subscribeCatalogEvents,
  subscribeChatSessionEvents,
} from '@/lib/api/resourceEvents';
import {
  consumeNewEmptyChatSessionMarker,
  markNewEmptyChatSession,
} from '@/lib/newEmptyChatSessionMarker';
import { useToast } from '@/hooks/use-toast';
import { createNamedChatSession } from '@/components/simulation/sessions/sessionCreationService';
import { useNodeMonitoringQueries } from '@/hooks/useNodeMonitoringQueries';
import { canAccessNodeMonitoring } from '@/lib/api/nodeMonitoring';
import { canUseFeedbackFeature } from '@/lib/api/feedbackForms';
import type {
  BackendAction,
  ChatMessage,
  EditableSimulationParameters,
  ResultAvailabilityRefresh,
  SimulationInputPayloadImportViewModel,
  VisualizationPreparationState,
  WorkflowState,
} from './simulation2/workflowTypes';
import {
  getStableJobStatus,
  getRunningJobNodeNames,
  isJobCancellationPending,
  mapJobStatusToWorkflowStage,
  mapSimulationStageToWorkflowStage,
  pickLatestActiveOrLatestJob,
  pickLatestActiveJob,
  pickLatestJob,
} from './simulation2/workflowMappers';
import { ChatPanel } from './simulation2/ChatPanel';
import { useWorkspaceJobNavigation, type WorkspaceJobNavigationRequest } from './simulation2/useWorkspaceJobNavigation';
import { HistoricalExperimentImportDialog } from './simulation2/HistoricalExperimentImportDialog';
import { ParameterPanel } from './simulation2/ParameterPanel';
import {
  ParameterSectionTabs,
  useParameterSectionNavigation,
} from './simulation2/ParameterSectionTabs';
import { PreRunReviewDialog } from './simulation2/PreRunReviewDialog';
import { isManualMpiAllocationAvailable } from './simulation2/manualMpiAllocationService';
import {
  applyAcceptedActualInputNames,
  applyManualParameterValuesToTemplateDraft,
  applyManualParameterListValues,
  applySimulationInputPayloadToTemplateDraft,
  buildReplaceManualSimulationParametersBody,
  buildSimulationInputPreviewBody,
  canPreviewSavedSimulationInput,
  applyTemplateActualInputNames,
  cloneEditableParams,
  createManualSimulationParameterDraft,
  createManualSimulationParameterDraftFromInputPayload,
  createManualSimulationParameterDraftFromTemplate,
  createBlankManualSimulationParameterDraftFromTemplate,
  findIgnoredLatentHeatParameterIndex,
  getEditableCanonicalSimulationParameters,
  getManualParameterIdentityKey,
  getParameterDiagnosticsSummary,
  getReviewRequiredParameterInputNames,
  getReplaceManualSimulationParametersBlocker,
  getStoredTemplateSimulationId,
  haveSameManualParameterIdentities,
  hasUnappliedCanonicalParameterValues,
  matchesManualInputTemplate,
  matchesCurrentPreviewTemplate,
} from './simulation2/simulationParameterMappers';
import { useCompositionFields } from './simulation2/useCompositionFields';
import { ResultWorkspace } from './simulation2/ResultWorkspace';
import {
  findNewMatchingUserMessage,
  isActivePendingChatMessage,
  mergeRefreshedChatMessages,
  reconcilePostedChatMessages,
} from './simulation2/chatMessageState';
import { getLatestAppliedChatMessage, isParameterDraftSupersededByChat } from './simulation2/chatParameterReceipts';
import {
  expandLegacyWeightFractionValues,
  validateWeightFractionLiterals,
} from './simulation2/parameterNumericDraft';
import {
  useChatMessageOperations,
  type PendingChatMessageOperation,
} from './simulation2/useChatMessageOperations';
import { useJobMonitorSession } from './simulation2/useJobMonitorSession';
import { JobRefreshNotice } from '@/components/simulation/workbench/JobRefreshNotice';
import { useResultTabResultSync } from './simulation2/useResultTabResultSync';
import {
  extractWarnings,
  formatAssistantContent,
  formatMissingFieldReviewMessage,
  getVisibleMissingFields,
  isWorkflowJobActive,
  JOB_RECONCILIATION_INITIAL_DELAY_MS,
  toWorkflowErrorDetails,
} from './simulation2/workflowHelpers';
import type { WorkflowErrorDetails } from './simulation2/workflowTypes';

import { useDirectVisualizationPreparation, type OpenVisualizationOptions } from './simulation2/useDirectVisualizationPreparation';

const AMBIGUOUS_CREATE_HTTP_STATUSES = new Set([408, 502, 504]);
const UNCERTAIN_JOB_RECONCILIATION_MAX_ATTEMPTS = 8;
const UNCERTAIN_JOB_RECONCILIATION_MAX_DELAY_MS = 30000;
const UNCERTAIN_JOB_RECONCILIATION_MAX_DURATION_MS = 180000;
const WORKBENCH_FOCUS_REFRESH_THROTTLE_MS = 1500;

class CatalogSnapshotChangedError extends Error {
  readonly code = 'CATALOG_SNAPSHOT_CHANGED';
  readonly details = { retryable: true };

  constructor() {
    super('The server catalog changed while this request was in flight. Try again.');
    this.name = 'CatalogSnapshotChangedError';
  }
}

const INITIAL_VISUALIZATION_PREPARATION_STATE: VisualizationPreparationState = {
  phase: 'idle',
  resultId: null,
  startedAt: null,
  lastCheckedAt: null,
  lastError: null,
};

async function readUtf8SimulationInputFile(file: File): Promise<string> {
  const fileBytes = await file.arrayBuffer();
  return new TextDecoder('utf-8', { fatal: true }).decode(fileBytes);
}

interface VisualizationPaneDerivedSource {
  field: string;
  resultId: string;
  timestep: number;
}

interface VisualizationPaneDohyenOperation {
  phase: 'processing' | 'loading';
  resultId: string;
  timestep: number;
}

interface JobLogTargetSelection {
  chatSessionId: string;
  simulationId: string;
  jobId: string;
}

interface VisualizationJobTargetSelection {
  chatSessionId: string | null;
  simulationId: string;
  jobId: string;
}

type WorkflowSnapshotRestorePhase = 'idle' | 'loading' | 'error';

function canonicalizeSnapshotValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeSnapshotValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nestedValue]) => [key, canonicalizeSnapshotValue(nestedValue)]),
    );
  }
  return value;
}

function serializeSnapshot(value: unknown): string {
  return JSON.stringify(canonicalizeSnapshotValue(value));
}

function areEditableParamsEqual(
  left: EditableSimulationParameters | null,
  right: EditableSimulationParameters | null,
): boolean {
  if (!left || !right) return left === right;
  return serializeSnapshot(cloneEditableParams(left)) === serializeSnapshot(cloneEditableParams(right));
}


// ---------- Status labels ----------

const STATUS_LABEL_STAGES = [
  'idle',
  'chatting',
  'draft',
  'submitting',
  'queued',
  'running',
  'completed',
  'visualizing',
  'ready',
  'failed',
  'cancelled',
] as const;

// ---------- API helpers ----------

function sanitizeSimulationTitle(title: string): string {
  const sanitized = title
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\s.%_-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  return sanitized || 'PFM simulation';
}

// ---------- Helpers ----------

const INITIAL_WORKFLOW: WorkflowState = {
  chatSessionId: null,
  simulationId: null,
  simulationTitle: null,
  simulationStatus: null,
  jobId: null,
  jobStatus: null,
  cancelRequested: false,
  visualizationResultId: null,
  visualizableResultId: null,
  visualizationAvailability: 'unavailable',
  visualizationStatus: null,
  stage: 'idle',
  progress: 0,
  currentStep: '',
  error: null,
  errorDetails: null,
  events: [],
  fieldsAvailable: [],
  inputFileContent: null,
  parameters: {},
  isExecutable: false,
  missingFields: [],
  warnings: [],
};

function getVisualizationTargetKey(
  chatSessionId: string | null,
  simulationId: string,
  resultId: string,
): string {
  return [chatSessionId ?? 'no-session', simulationId, resultId].join(':');
}

function markChatRequestPending(
  currentWorkflow: WorkflowState,
  currentStep: string,
  shouldResetEvents = false,
): WorkflowState {
  if (isWorkflowJobActive(currentWorkflow.jobStatus, currentWorkflow.stage)) {
    return currentWorkflow;
  }

  return {
    ...currentWorkflow,
    stage: 'chatting',
    currentStep,
    error: null,
    errorDetails: null,
    ...(shouldResetEvents ? { events: [] } : {}),
  };
}

function getStopJobButtonTitle(status: JobStatus | null, translate: (key: string) => string) {
  if (status === 'submitted') return translate('simulation2.stopJob.submittedTitle');
  if (status === 'pending') return translate('simulation2.stopJob.pendingTitle');
  if (status === 'running') return translate('simulation2.stopJob.runningTitle');
  return translate('simulation2.stopJob.unavailableTitle');
}

// ---------- Component ----------

interface Simulation2PageProps {
  userId?: string | null;
  initialSessionId?: string | null;
  entrySessionId?: string | null;
  initialSnapshotId?: string | null;
  nickname?: string | null;
  userRole?: string | null;
}

interface RunJobMetadata {
  executionPreparationId?: string;
  autoSubmit: boolean;
  title: string;
  description: string | null;
  tdbFile: string | null;
  mpiNodes: string[];
}

type SimulationRunMode = 'automatic' | 'manual-mpi';

interface CancelConfirmationRequest {
  jobId: string;
  resolve: (confirmed: boolean) => void;
}

interface WorkbenchSessionRefreshOptions {
  includeMessages?: boolean;
  reconcileCompletedChat?: boolean;
}

export function Simulation2Page({
  userId = null,
  initialSessionId = null,
  entrySessionId = null,
  initialSnapshotId = null,
  nickname = null,
  userRole = null,
}: Simulation2PageProps = {}) {
  const router = useRouter();
  const { toast } = useToast();
  const { language, t } = useOptionalLanguage();
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isExperimentBoardOpen, setIsExperimentBoardOpen] = useState(false);
  const [visualizationPreparationState, setVisualizationPreparationState] =
    useState<VisualizationPreparationState>(INITIAL_VISUALIZATION_PREPARATION_STATE);
  const resetVisualizationPreparationState = useCallback(() => {
    setVisualizationPreparationState(INITIAL_VISUALIZATION_PREPARATION_STATE);
  }, []);
  const statusLabels = useMemo<Record<string, string>>(() => (
    Object.fromEntries(
      [...STATUS_LABEL_STAGES, 'pausing', 'paused', 'resuming'].map(stage => [stage, t(`simulation2.status.${stage}`)]),
    ) as Record<string, string>
  ), [t]);
  const [viewerCheckpointRevision, setViewerCheckpointRevision] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatMessageHistoryReadySessionId, setChatMessageHistoryReadySessionId] =
    useState<string | null>(null);
  const [sessionListRefreshKey, setSessionListRefreshKey] = useState(0);
  const [sessionRestoreRetryKey, setSessionRestoreRetryKey] = useState(0);
  const [pendingJobReconciliationRetryKey, setPendingJobReconciliationRetryKey] = useState(0);
  const [optimisticallyDeletingSessionId, setOptimisticallyDeletingSessionId] = useState<string | null>(null);
  const [bulkDeletingSessionIds, setBulkDeletingSessionIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [isSessionDeletePending, setIsSessionDeletePending] = useState(false);
  const [sidebarSelectionSignal, setSidebarSelectionSignal] = useState(0);
  const requestedChatSessionIdRef = useRef<string | null>(initialSessionId);
  const newEmptyChatSessionHandoffRef = useRef<string | null>(null);
  const [sidebarVisualizationRequest, setSidebarVisualizationRequest] =
    useState<WorkspaceJobNavigationRequest | null>(null);
  const sidebarVisualizationRequestIdRef = useRef(0);
  // 시뮬레이션 리스트는 새 시뮬 생성 / 잡 제출 / 종료 등에서 갱신.
  const [simulationListRefreshKey, setSimulationListRefreshKey] = useState(0);
  const [jobResultRefreshKey, setJobResultRefreshKey] = useState(0);
  const [workflow, setWorkflow] = useState<WorkflowState>(INITIAL_WORKFLOW);
  const jobResults = useSimulationJobResults({
    simulationId: workflow.simulationId,
    loadResultsOnSimulationChange: workflow.simulationStatus !== 'queued'
      && workflow.simulationStatus !== 'running',
  });
  const {
    jobsSnapshot: currentJobsSnapshot,
    readJobs: readSimulationJobs,
    refreshJobsAfterMutation: refreshSimulationJobsAfterMutation,
    refreshResults: refreshSimulationResults,
    refreshResultsAfterMutation: refreshSimulationResultsAfterMutation,
  } = jobResults;
  const jobResultsRef = useRef(jobResults);
  jobResultsRef.current = jobResults;
  const currentSimulationJobs = useMemo(
    () => jobResults.jobs ?? [],
    [jobResults.jobs],
  );
  const runningJobNodes = useMemo(
    () => getRunningJobNodeNames(currentSimulationJobs),
    [currentSimulationJobs],
  );
  const workflowJobListSnapshot = workflow.jobId
    ? currentSimulationJobs.find(job => job.jobId === workflow.jobId)
    : undefined;
  const workflowJobStatusForLog = getStableJobStatus(
    workflow.jobStatus,
    workflowJobListSnapshot?.status,
  );
  const currentSimulationJobsForLog = useMemo(() => (
    currentSimulationJobs.map(job => (
      job.jobId === workflow.jobId && workflowJobStatusForLog
        ? { ...job, status: workflowJobStatusForLog }
        : job
    ))
  ), [currentSimulationJobs, workflow.jobId, workflowJobStatusForLog]);
  const latestActiveJobLogJob = pickLatestActiveJob(currentSimulationJobsForLog);
  const workflowOwnsActiveJobLog = !!workflow.jobId && (
    isActiveJobStatus(workflowJobStatusForLog)
    || (
      !workflowJobListSnapshot
      && !isTerminalJobStatus(workflow.jobStatus)
      && (
        workflow.simulationStatus === 'queued'
        || workflow.simulationStatus === 'running'
      )
    )
  );
  const activeJobLogJobId = workflowOwnsActiveJobLog
    ? workflow.jobId
    : latestActiveJobLogJob?.jobId ?? null;
  const fallbackJobLogJobId = workflow.jobId
    ?? pickLatestJob(jobResults.jobs ?? [])?.jobId
    ?? null;
  const chatDraftKey = getPfmChatDraftKey(workflow.chatSessionId);
  const input = usePfmDraftStore(state => state.chatInputs[chatDraftKey]?.value ?? '');
  const setChatInputDraft = usePfmDraftStore(state => state.setChatInput);
  const clearChatInputDraft = usePfmDraftStore(state => state.clearChatInput);
  const setParameterDraft = usePfmParameterDraftStore(state => state.setParameterDraft);
  const getParameterDraft = usePfmParameterDraftStore(state => state.getParameterDraft);
  const clearParameterDraft = usePfmParameterDraftStore(state => state.clearParameterDraft);
  const moveParameterDraft = usePfmParameterDraftStore(state => state.moveParameterDraft);
  const setRecentSimulationFile = usePfmDraftStore(state => state.setRecentSimulationFile);
  const clearRecentSimulationFile = usePfmDraftStore(state => state.clearRecentSimulationFile);
  const uncertainJobSubmissions = usePfmDraftStore(state => state.uncertainJobSubmissions);
  const markJobSubmissionUncertain = usePfmDraftStore(
    state => state.markJobSubmissionUncertain,
  );
  const clearJobSubmissionUncertain = usePfmDraftStore(
    state => state.clearJobSubmissionUncertain,
  );
  const cleanupExpiredDrafts = usePfmDraftStore(state => state.cleanupExpiredDrafts);
  const cleanupExpiredParameterDrafts = usePfmParameterDraftStore(
    state => state.cleanupExpiredParameterDrafts,
  );
  const [isSessionRestoring, setIsSessionRestoring] = useState(false);
  const isSessionRestoringRef = useRef(isSessionRestoring);
  isSessionRestoringRef.current = isSessionRestoring;
  const [workflowSnapshotRestorePhase, setWorkflowSnapshotRestorePhase] =
    useState<WorkflowSnapshotRestorePhase>('idle');
  const workflowSnapshotRestorePhaseRef = useRef(workflowSnapshotRestorePhase);
  workflowSnapshotRestorePhaseRef.current = workflowSnapshotRestorePhase;
  const isWorkflowSnapshotRestoring = workflowSnapshotRestorePhase === 'loading';
  const isWorkflowSnapshotUnresolved = workflowSnapshotRestorePhase !== 'idle';
  const [isParameterOperationPending, setIsParameterOperationPending] = useState(false);
  const [isParameterDraftHydrating, setIsParameterDraftHydrating] = useState(false);
  const [researchApplicationOwner, setResearchApplicationOwner] = useState<{ sessionId: string; messageId: string } | null>(null);
  const researchApplicationLockRef = useRef<symbol | null>(null);
  const [restoredResearchReview, setRestoredResearchReview] = useState<{ sessionId: string | null; epoch: number; content: string; request: ResearchDraftReviewRequest } | null>(null);
  const isParameterWorkPending = isParameterOperationPending || isParameterDraftHydrating || researchApplicationOwner !== null;
  const parameterSaveLockTokenRef = useRef<symbol | null>(null);
  const parameterReviewLockTokenRef = useRef<symbol | null>(null);
  const [isChatMessagePending, setIsChatMessagePending] = useState(false);
  const chatSendLockTokenRef = useRef<symbol | null>(null);
  const {
    pendingSessionIds: chatMessagePendingSessionIds,
    serverPendingSessionIds: serverPendingChatSessionIds,
    getOperationForSession: getChatMessageOperationForSession,
    setOperationForSession: setChatMessageOperationForSession,
    updateOperationPhase: updateChatMessageOperationPhase,
    clearOperationForSession: clearChatMessageOperationForSession,
    forgetSession: forgetChatMessageSession,
    reconcileSessionMessages: reconcileChatSessionMessagesBase,
  } = useChatMessageOperations();
  const chatParameterHistoryRef = useRef<{ sessionId: string; items: ApiChatMessage[] } | null>(null);
  const pendingAppliedChatReceiptRef = useRef<{ sessionId: string; simulationId: string; messageId: string } | null>(null);
  const sessionMutationLockCountsRef = useRef(new Map<string, number>());
  const [sessionMutationLockIds, setSessionMutationLockIds] =
    useState<ReadonlySet<string>>(() => new Set());
  const acquireSessionMutationLock = useCallback((sessionId: string | null | undefined) => {
    if (!sessionId) return () => {};

    const lockCounts = sessionMutationLockCountsRef.current;
    lockCounts.set(sessionId, (lockCounts.get(sessionId) ?? 0) + 1);
    setSessionMutationLockIds(current => {
      if (current.has(sessionId)) return current;
      const next = new Set(current);
      next.add(sessionId);
      return next;
    });

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const remaining = (lockCounts.get(sessionId) ?? 1) - 1;
      if (remaining > 0) {
        lockCounts.set(sessionId, remaining);
        return;
      }
      lockCounts.delete(sessionId);
      setSessionMutationLockIds(current => {
        if (!current.has(sessionId)) return current;
        const next = new Set(current);
        next.delete(sessionId);
        return next;
      });
    };
  }, []);
  const [pendingAction, setPendingAction] = useState<BackendAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const restoredSidebarStateRef = useRef<{
    chatSessionId: string;
    simulationId: string;
    simulationStatus: SimulationDetail['status'];
  } | null>(null);
  const pendingJobRestoreRef = useRef<{
    kind: 'active' | 'snapshot' | 'uncertain';
    chatSessionId: string | null;
    simulationId: string;
    restoredStage: WorkflowState['stage'];
    knownJobIds?: string[] | null;
    reconciliationAttempt?: number;
    reconciliationStartedAt?: number;
    reconciliationPaused?: boolean;
  } | null>(null);
  const inputTemplateDetailRequestsRef = useRef(
    new Map<string, Promise<SimulationInputTemplateDetail>>(),
  );
  const resultDetailRequestsRef = useRef(
    new Map<string, Promise<ResultDetail>>(),
  );
  const jobSelectionGenerationRef = useRef(0);
  const jobListUserRefreshSequenceRef = useRef(0);
  const visualizationDetailRequestGenerationRef = useRef(0);
  const appliedResultAvailabilitySnapshotRef = useRef<string | null>(null);
  const resultTabVisualizationLoadAttemptRef = useRef<string | null>(null);
  const pendingActionRef = useRef<BackendAction | null>(null);
  const backendActionGenerationRef = useRef(0);
  const sessionOperationGenerationRef = useRef(0);
  const outgoingMessageSequenceRef = useRef(0);
  // restore useEffect 가 startJobMonitoring 을 호출하기 위한 ref.
  // 함수 자체는 후술이라 초기값은 임시 noop, 후속 useEffect 가 실제 함수로 mirror.
  const startJobMonitoringRef = useRef<((jobId: string, simulationId: string) => void) | null>(null);
  // 결과 리스트에서 직접 VTK 뷰어를 열기 위한 핸들러 mirror.
  const openDirectVisualizationRef = useRef<((
    resultId: string,
    preferredField?: string | null,
    knownDetail?: ResultDetail | null,
    options?: OpenVisualizationOptions,
  ) => Promise<ResultDetail | null>) | null>(null);
  const [editableParams, setEditableParams] = useState<EditableSimulationParameters | null>(null);
  const reviewRequiredParameterInputNames = useMemo(
    () => getReviewRequiredParameterInputNames(workflow.parameters),
    [workflow.parameters],
  );
  const parameterDiagnostics = useMemo(
    () => getParameterDiagnosticsSummary(workflow.parameters),
    [workflow.parameters],
  );
  const parameterSectionNavigation = useParameterSectionNavigation(
    editableParams?.parameters,
    language,
    reviewRequiredParameterInputNames,
  );
  const appliedEditableParamsRef = useRef<EditableSimulationParameters | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [parameterSaveErrorDetails, setParameterSaveErrorDetails] =
    useState<WorkflowState['errorDetails']>(null);
  const [parameterReviewPendingInputName, setParameterReviewPendingInputName] =
    useState<string | null>(null);
  const [parameterReviewErrorDetails, setParameterReviewErrorDetails] =
    useState<WorkflowState['errorDetails']>(null);
  const [inputPayloadImportResult, setInputPayloadImportResult] =
    useState<SimulationInputPayloadImportViewModel | null>(null);
  const [inputPayloadImportErrorDetails, setInputPayloadImportErrorDetails] =
    useState<WorkflowState['errorDetails']>(null);
  const [isInputPreviewLoading, setIsInputPreviewLoading] = useState(false);
  const [inputPreviewRefreshKey, setInputPreviewRefreshKey] = useState(0);
  const [inputPreviewErrorDetails, setInputPreviewErrorDetails] =
    useState<WorkflowState['errorDetails']>(null);
  const [parameterConflictAlert, setParameterConflictAlert] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const parameterConflictReturnFocusRef = useRef<HTMLElement | null>(null);
  const [manualInputTemplates, setManualInputTemplates] = useState<SimulationInputTemplateSummary[]>([]);
  const [activeTemplateDetail, setActiveTemplateDetail] = useState<SimulationInputTemplateDetail | null>(null);
  const [thermodynamicDatabases, setThermodynamicDatabases] = useState<string[]>([]);
  const [isLoadingThermodynamicDatabases, setIsLoadingThermodynamicDatabases] = useState(false);
  const [thermodynamicDatabaseError, setThermodynamicDatabaseError] = useState<string | null>(null);
  const [thermodynamicDatabaseCapabilities, setThermodynamicDatabaseCapabilities] =
    useState<ThermodynamicDatabaseCapabilitiesResponse | null>(null);
  const [isLoadingThermodynamicDatabaseCapabilities, setIsLoadingThermodynamicDatabaseCapabilities] =
    useState(false);
  const [thermodynamicDatabaseCapabilitiesError, setThermodynamicDatabaseCapabilitiesError] =
    useState<string | null>(null);

  const [catalogRefreshRevision, setCatalogRefreshRevision] = useState(0);
  const catalogVersionRef = useRef<string | null>(null);
  const catalogRequestRevisionRef = useRef(0);
  const invalidateCatalogCaches = useCallback(() => {
    catalogRequestRevisionRef.current += 1;
    inputTemplateDetailRequestsRef.current.clear();
    setCatalogRefreshRevision(revision => revision + 1);
    setManualInputTemplates([]);
    setActiveTemplateDetail(null);
    setThermodynamicDatabases([]);
    setThermodynamicDatabaseError(null);
    setThermodynamicDatabaseCapabilities(null);
    setThermodynamicDatabaseCapabilitiesError(null);
  }, []);
  useEffect(() => {
    const subscription = subscribeCatalogEvents({
      onEvent: event => {
        if (event.type !== 'snapshot' && event.type !== 'updated') return;

        const previousVersion = catalogVersionRef.current;
        catalogVersionRef.current = event.data.catalogVersion;
        const missedUpdateDuringReconnect = event.type === 'snapshot'
          && previousVersion !== null
          && previousVersion !== event.data.catalogVersion;
        if (event.type !== 'updated' && !missedUpdateDuringReconnect) return;

        // The version is an opaque invalidation token. Keep the user's draft
        // choices and invalidate only data owned by the server catalogs.
        invalidateCatalogCaches();
      },
    });

    return () => subscription.cleanup();
  }, [invalidateCatalogCaches]);
  // TDB 선택은 수동 파라미터 snapshot 이 아니라 Job 제출 시점의 실행 옵션이다. PUT
  // /parameters 계약에 없으므로 파라미터 draft/localStorage 에 저장하지 않는다.
  const [selectedTdbFile, setSelectedTdbFile] = useState<string | null | undefined>(undefined);
  const tdbSelectionSimulationIdRef = useRef<string | null>(null);
  const [isBlankTemplateSelected, setIsBlankTemplateSelected] = useState(false);
  const [isHistoricalImportOpen, setIsHistoricalImportOpen] = useState(false);
  const historicalImportOpenerRef = useRef<HTMLElement | null>(null);
  const [isRunReviewOpen, setIsRunReviewOpen] = useState(false);
  const [isRunReviewVerifying, setIsRunReviewVerifying] = useState(false);
  const [isRunRequestPending, setIsRunRequestPending] = useState(false);
  const [runReviewError, setRunReviewError] = useState<string | null>(null);
  const [runReviewFailureDetails, setRunReviewFailureDetails] = useState<WorkflowErrorDetails | null>(null);
  const runReviewSnapshotRef = useRef<string | null>(null);
  const runReviewOpenerRef = useRef<HTMLElement | null>(null);
  const runOperationGenerationRef = useRef(0);
  const workbenchRefreshSequenceRef = useRef(0);
  const workbenchRefreshInFlightRef = useRef<{
    identityKey: string;
    promise: Promise<void>;
  } | null>(null);
  const lastWorkbenchRefreshRef = useRef<{
    identityKey: string;
    startedAt: number;
  } | null>(null);
  const refreshCurrentSessionForWorkbenchRef = useRef<(
    options?: WorkbenchSessionRefreshOptions,
  ) => Promise<void>>(
    () => Promise.resolve(),
  );
  const deferredChatSessionRefreshRef = useRef<{
    sessionId: string;
    reconcileCompletedChat: boolean;
  } | null>(null);
  const currentSessionRefreshSequenceRef = useRef(0);
  const currentChatMessageRefreshSequenceRef = useRef(0);
  const chatMessageMutationRevisionsRef = useRef(new Map<string, number>());
  const advanceChatMessageMutationRevision = useCallback((sessionId: string | null) => {
    if (!sessionId) return;
    const revisions = chatMessageMutationRevisionsRef.current;
    revisions.set(sessionId, (revisions.get(sessionId) ?? 0) + 1);
  }, []);
  const runSubmissionLockRef = useRef(false);
  const runRequestLockRef = useRef(false);
  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>('chat');
  const renderedResultFramesRef = useRef<Map<number, ResultRenderedFrame>>(new Map());
  const handleVisualizationPaneRenderedFrameChange = useCallback((paneIndex: number, frame: ResultRenderedFrame | null) => {
    if (frame) renderedResultFramesRef.current.set(paneIndex, frame);
    else renderedResultFramesRef.current.delete(paneIndex);
  }, []);
  useEffect(() => {
    renderedResultFramesRef.current.clear();
  }, [workflow.chatSessionId, workflow.visualizationResultId]);
  const [isFloatingChatOpen, setIsFloatingChatOpen] = useState(false);
  const [floatingChatTriggerElement, setFloatingChatTriggerElement] =
    useState<HTMLButtonElement | null>(null);
  const [isFloatingChatFirstUseOpen, setIsFloatingChatFirstUseOpen] = useState(false);
  const [tutorialDisplayState, setTutorialDisplayState] =
    useState<WorkbenchTutorialDisplayState>({ ready: false, blocking: false });
  const handleTutorialDisplayStateChange = useCallback((next: WorkbenchTutorialDisplayState) => {
    setTutorialDisplayState(current => (
      current.ready === next.ready && current.blocking === next.blocking
        ? current
        : next
    ));
  }, []);
  const isMobilePresentation = useMobileWorkbenchPresentation() === true;
  const handleWorkbenchTabChange = useCallback((tab: WorkbenchTab) => {
    setWorkbenchTab(!isMobilePresentation && tab === 'parameters' ? 'chat' : tab);
  }, [isMobilePresentation]);
  const workbenchSettingsController = useWorkbenchSettings();
  const vtkRenderingCapabilities = useVtkRenderingCapabilities();

  useEffect(() => {
    if (!isMobilePresentation && workbenchTab === 'parameters') {
      setWorkbenchTab('chat');
    }
  }, [isMobilePresentation, workbenchTab]);

  useEffect(() => {
    const canShowFirstUseGuide = workbenchTab === 'results'
      && !isMobilePresentation
      && tutorialDisplayState.ready
      && !tutorialDisplayState.blocking
      && floatingChatTriggerElement !== null;

    if (!canShowFirstUseGuide) {
      setIsFloatingChatFirstUseOpen(false);
      return;
    }

    if (isFloatingChatOpen) {
      markFloatingChatFirstUseHandled();
      setIsFloatingChatFirstUseOpen(false);
      return;
    }

    setIsFloatingChatFirstUseOpen(shouldShowFloatingChatFirstUseGuide());
  }, [
    floatingChatTriggerElement,
    isFloatingChatOpen,
    isMobilePresentation,
    tutorialDisplayState.blocking,
    tutorialDisplayState.ready,
    workbenchTab,
  ]);

  const handleFloatingChatOpenChange = useCallback((open: boolean) => {
    setIsFloatingChatOpen(open);
    if (!open || !isFloatingChatFirstUseOpen) return;

    markFloatingChatFirstUseHandled();
    setIsFloatingChatFirstUseOpen(false);
  }, [isFloatingChatFirstUseOpen]);
  const vtkRenderingBackend = resolveVtkRenderingBackend(
    workbenchSettingsController.settings.vtkRenderingBackend,
    vtkRenderingCapabilities,
  );
  const isResultTabResultSyncReady = useResultTabResultSync({
    enabled: workbenchTab === 'results',
    chatSessionId: workflow.chatSessionId,
    simulationId: workflow.simulationId,
    resultsSnapshot: jobResults.resultsSnapshot,
    refreshResults: refreshSimulationResults,
  });
  const [isJobLogPanelOpen, setIsJobLogPanelOpen] = usePersistentWorkbenchDisclosure(
    WORKBENCH_DISCLOSURE_KEYS.jobLogPanel,
    false,
  );
  const [jobLogTargetSelection, setJobLogTargetSelection] =
    useState<JobLogTargetSelection | null>(null);
  const [visualizationToolsPortalElement, setVisualizationToolsPortalElement] = useState<HTMLDivElement | null>(null);
  const [visualizationStatusPortalElement, setVisualizationStatusPortalElement] = useState<HTMLDivElement | null>(null);
  const [visualizationUiVisible, setIsVisualizationUiVisible] = useState(true);
  const isVisualizationUiVisible = !VIEWER_UI_TOGGLE_ENABLED || visualizationUiVisible;
  const [requestedVisualizationSplitMode, setRequestedVisualizationSplitMode] = useState<VisualizationSplitMode>('single');
  const [visualizationSplitCapabilities, setVisualizationSplitCapabilities] = useState<VisualizationSplitCapabilities>(
    DEFAULT_VISUALIZATION_SPLIT_CAPABILITIES,
  );
  const effectiveVisualizationSplitMode = getSupportedVisualizationSplitMode(
    isMobilePresentation ? 'single' : requestedVisualizationSplitMode,
    visualizationSplitCapabilities,
  );
  const [selectedVisualizationPane, setSelectedVisualizationPane] = useState(0);
  const [visualizationPaneFields, setVisualizationPaneFields] = useState<Array<string | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [visualizationPaneTimesteps, setVisualizationPaneTimesteps] = useState<Array<number | null>>([
    null,
    null,
    null,
    null,
  ]);
  const visualizationPaneTimestepsRef = useRef(visualizationPaneTimesteps);
  const [visualizationPaneDerivedSources, setVisualizationPaneDerivedSources] = useState<
    Array<VisualizationPaneDerivedSource | null>
  >([null, null, null, null]);
  const [visualizationPaneDohyenOperations, setVisualizationPaneDohyenOperations] = useState<
    Array<VisualizationPaneDohyenOperation | null>
  >([null, null, null, null]);
  const visualizationPaneDohyenOperationsRef = useRef(visualizationPaneDohyenOperations);
  const visualizationResultIdRef = useRef(workflow.visualizationResultId);
  visualizationPaneTimestepsRef.current = visualizationPaneTimesteps;
  visualizationPaneDohyenOperationsRef.current = visualizationPaneDohyenOperations;
  visualizationResultIdRef.current = workflow.visualizationResultId;
  const [currentChatSession, setCurrentChatSession] = useState<ChatSessionSummary | null>(null);
  const [isCreateSessionDialogOpen, setIsCreateSessionDialogOpen] = useState(false);
  const [isCreatingChatSession, setIsCreatingChatSession] = useState(false);
  const [createSessionError, setCreateSessionError] = useState<string | null>(null);
  const createSessionOpenerRef = useRef<HTMLElement | null>(null);
  const [selectedResultSummary, setSelectedResultSummary] = useState<ResultSummary | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [jobResultSyncFeedback, setJobResultSyncFeedback] =
    useState<JobResultSyncFeedback | null>(null);
  const [selectedResultDetail, setSelectedResultDetail] = useState<ResultDetail | null>(null);
  const [selectedResultField, setSelectedResultField] = useState<string | null>(null);
  const [visualizationJobTargetSelection, setVisualizationJobTargetSelection] =
    useState<VisualizationJobTargetSelection | null>(null);
  const visualizationJobOptions = useMemo<VisualizationJobOption[]>(() => {
    const latestResultByJobId = getLatestVisualizationResultsByJobId(jobResults.results ?? []);

    return currentSimulationJobs.map(job => ({
      jobId: job.jobId,
      jobTitle: job.title.trim() || t('simulation2.visualization.untitledJob'),
      submittedAt: job.submittedAt,
      resultId: latestResultByJobId.get(job.jobId)?.resultId ?? null,
    }));
  }, [currentSimulationJobs, jobResults.results, t]);
  const visualizationJobOptionIds = useMemo(
    () => new Set(visualizationJobOptions.map(option => option.jobId)),
    [visualizationJobOptions],
  );
  const currentVisualizationJobId = (
    jobResults.results?.find(result => result.resultId === workflow.visualizationResultId)?.jobId
    ?? (selectedResultDetail?.resultId === workflow.visualizationResultId
      ? selectedResultDetail.jobId
      : null)
    ?? (selectedResultSummary?.resultId === workflow.visualizationResultId
      ? selectedResultSummary.jobId
      : null)
  );
  const explicitVisualizationJobTargetId = (
    visualizationJobTargetSelection?.chatSessionId === workflow.chatSessionId
    && visualizationJobTargetSelection.simulationId === workflow.simulationId
    && visualizationJobOptionIds.has(visualizationJobTargetSelection.jobId)
  )
    ? visualizationJobTargetSelection.jobId
    : null;
  const defaultVisualizationJobTargetId = pickLatestActiveOrLatestJob(
    currentSimulationJobs,
  )?.jobId ?? null;
  const visualizationJobTargetId = explicitVisualizationJobTargetId
    ?? defaultVisualizationJobTargetId
    ?? null;
  const selectedVisualizationJobOption = visualizationJobOptions.find(
    option => option.jobId === visualizationJobTargetId,
  ) ?? null;
  useEffect(() => {
    setVisualizationJobTargetSelection(currentSelection => {
      if (!currentSelection) return currentSelection;
      if (
        currentSelection.chatSessionId !== workflow.chatSessionId
        || currentSelection.simulationId !== workflow.simulationId
      ) return null;
      if (
        jobResults.jobs !== null
        && !visualizationJobOptionIds.has(currentSelection.jobId)
      ) return null;
      return currentSelection;
    });
  }, [
    jobResults.jobs,
    visualizationJobOptionIds,
    workflow.chatSessionId,
    workflow.simulationId,
  ]);
  const handleVisualizationJobTargetChange = useCallback((jobId: string) => {
    if (
      !workflow.simulationId
      || !visualizationJobOptionIds.has(jobId)
    ) return;

    visualizationDetailRequestGenerationRef.current += 1;
    backendActionGenerationRef.current += 1;
    pendingActionRef.current = null;
    resultTabVisualizationLoadAttemptRef.current = null;
    setPendingAction(null);
    resetVisualizationPreparationState();
    setSelectedJobId(jobId);
    setSelectedResultSummary(null);
    setSelectedResultDetail(null);
    setSelectedResultField(null);
    setWorkflow(prev => ({
      ...prev,
      stage: prev.stage === 'visualizing' || prev.stage === 'ready'
        ? 'completed'
        : prev.stage,
      visualizationResultId: null,
      visualizationStatus: null,
      fieldsAvailable: [],
      error: null,
      errorDetails: null,
    }));
    setVisualizationJobTargetSelection({
      chatSessionId: workflow.chatSessionId,
      simulationId: workflow.simulationId,
      jobId,
    });
  }, [
    resetVisualizationPreparationState,
    visualizationJobOptionIds,
    workflow.chatSessionId,
    workflow.simulationId,
  ]);
  const jobLogTargetOptions = useMemo<JobLogTargetOption[]>(() => {
    const options = currentSimulationJobsForLog.filter(job => job.status !== 'imported').map(job => ({
      jobId: job.jobId,
      title: job.title.trim() || t('simulation2.jobLog.untitledJob'),
      status: job.status,
    }));

    if (
      workflow.jobId
      && workflowJobStatusForLog !== 'imported'
      && !options.some(option => option.jobId === workflow.jobId)
    ) {
      options.unshift({
        jobId: workflow.jobId,
        title: t('simulation2.jobLog.currentJob'),
        status: workflowJobStatusForLog ?? 'submitted',
      });
    }

    return options;
  }, [
    currentSimulationJobsForLog,
    t,
    workflow.jobId,
    workflowJobStatusForLog,
  ]);
  useEffect(() => {
    setJobLogTargetSelection(currentSelection => {
      if (!currentSelection) return currentSelection;
      if (
        currentSelection.chatSessionId !== workflow.chatSessionId
        || currentSelection.simulationId !== workflow.simulationId
      ) return null;
      if (
        jobResults.jobs !== null
        && !jobLogTargetOptions.some(
          option => option.jobId === currentSelection.jobId,
        )
      ) return null;
      return currentSelection;
    });
  }, [
    jobLogTargetOptions,
    jobResults.jobs,
    workflow.chatSessionId,
    workflow.simulationId,
  ]);
  const selectedJobLogTargetId = (
    jobLogTargetSelection?.chatSessionId === workflow.chatSessionId
    && jobLogTargetSelection.simulationId === workflow.simulationId
    && jobLogTargetOptions.some(
      option => option.jobId === jobLogTargetSelection.jobId,
    )
  )
    ? jobLogTargetSelection.jobId
    : null;
  const handleJobLogTargetChange = useCallback((jobId: string | null) => {
    if (!jobId) {
      setJobLogTargetSelection(null);
      return;
    }

    if (
      !workflow.chatSessionId
      || !workflow.simulationId
      || !jobLogTargetOptions.some(option => option.jobId === jobId)
    ) return;

    setJobLogTargetSelection({
      chatSessionId: workflow.chatSessionId,
      simulationId: workflow.simulationId,
      jobId,
    });
  }, [
    jobLogTargetOptions,
    workflow.chatSessionId,
    workflow.simulationId,
  ]);
  const automaticJobLogJobId = [activeJobLogJobId, selectedResultSummary?.jobId, selectedJobId, fallbackJobLogJobId]
    .find(candidate => !!candidate && jobLogTargetOptions.some(option => option.jobId === candidate)) ?? null;
  const resultJobLogJobId = selectedJobLogTargetId
    ?? automaticJobLogJobId;
  const resultJobLogStatus = jobLogTargetOptions.find(
    option => option.jobId === resultJobLogJobId,
  )?.status ?? null;
  const jobLog = useJobLog({
    jobId: resultJobLogJobId,
    enabled: isJobLogPanelOpen && workbenchTab === 'results',
    follow: isActiveJobStatus(resultJobLogStatus),
    manualRefreshOnly: true,
  });
  const getSimulationEventRevision = jobResults.getSimulationEventRevision;
  const canViewNodeMonitoring = canAccessNodeMonitoring(userRole);
  useWorkbenchKeyboardShortcuts({
    enabled: !tutorialDisplayState.blocking,
    handlers: {
      chat: () => handleWorkbenchTabChange('chat'),
      parameters: () => handleWorkbenchTabChange('parameters'),
      results: () => handleWorkbenchTabChange('results'),
      nodeMonitoring: canViewNodeMonitoring ? () => handleWorkbenchTabChange('nodeMonitoring') : undefined,
      floatingChat: !isMobilePresentation && workbenchTab !== 'chat'
        ? () => handleFloatingChatOpenChange(!isFloatingChatOpen) : undefined,
      jobLog: workbenchTab === 'results'
        ? () => { if (!document.fullscreenElement) setIsJobLogPanelOpen(!isJobLogPanelOpen); } : undefined,
      viewerUi: VIEWER_UI_TOGGLE_ENABLED && workbenchTab === 'results'
        ? () => setIsVisualizationUiVisible(visible => !visible) : undefined,
    },
  });
  const vtkIndexedDbCacheMaxBytes = getVtkIndexedDbCacheByteBudget(
    workbenchSettingsController.settings.vtkIndexedDbCacheSizeGiB,
  );
  const nodeMonitoringQueries = useNodeMonitoringQueries(
    canViewNodeMonitoring && workbenchTab === 'nodeMonitoring',
  );
  const canUseFeedback = canUseFeedbackFeature(userRole);
  const [cancelConfirmation, setCancelConfirmation] = useState<CancelConfirmationRequest | null>(null);
  const cancelConfirmationRef = useRef<CancelConfirmationRequest | null>(null);
  const cancelConfirmationReturnFocusRef = useRef<HTMLElement | null>(null);
  const previousJobResultRefreshStateRef = useRef({
    simulationId: workflow.simulationId,
    jobId: workflow.jobId,
    jobStatus: workflow.jobStatus,
  });
  const skipNextJobListTransitionRefreshRef = useRef(false);
  const sidebarWorkflowIdentityRef = useRef({
    chatSessionId: workflow.chatSessionId,
    simulationId: workflow.simulationId,
    simulationStatus: workflow.simulationStatus,
    jobId: workflow.jobId,
    jobStatus: workflow.jobStatus,
    stage: workflow.stage,
    cancelRequested: workflow.cancelRequested,
  });
  const previousSidebarListTransitionStateRef = useRef({
    chatSessionId: workflow.chatSessionId,
    simulationId: workflow.simulationId,
    simulationStatus: workflow.simulationStatus,
  });
  const skipNextSessionListTransitionRefreshRef = useRef(false);
  const refreshedTerminalSimulationJobsRef = useRef<Set<string>>(new Set());
  const terminalSimulationJobRefreshesRef = useRef<Map<string, Promise<boolean>>>(new Map());
  const refreshSimulationListForTerminalJob = useCallback((
    simulationId: string,
    jobId: string,
    status: JobStatus | null,
  ): Promise<boolean> => {
    const eventKey = `${simulationId}:${jobId}:${status ?? 'terminal'}`;
    if (refreshedTerminalSimulationJobsRef.current.has(eventKey)) {
      return Promise.resolve(true);
    }
    const inFlight = terminalSimulationJobRefreshesRef.current.get(eventKey);
    if (inFlight) return inFlight;

    const refresh = (async () => {
      setSimulationListRefreshKey(k => k + 1);
      setJobResultRefreshKey(k => k + 1);
      const snapshot = await jobResultsRef.current.refreshJobsAfterMutation(
        `terminal:${eventKey}`,
      );
      const matchingJob = snapshot?.simulationId === simulationId
        ? snapshot.items.find(job => job.jobId === jobId)
        : undefined;
      const converged = !!matchingJob
        && isTerminalJobStatus(matchingJob.status)
        && (status === null || matchingJob.status === status);
      if (converged) refreshedTerminalSimulationJobsRef.current.add(eventKey);
      return converged;
    })().catch(() => false).finally(() => {
      terminalSimulationJobRefreshesRef.current.delete(eventKey);
    });
    terminalSimulationJobRefreshesRef.current.set(eventKey, refresh);
    return refresh;
  }, []);
  sidebarWorkflowIdentityRef.current = {
    chatSessionId: workflow.chatSessionId,
    simulationId: workflow.simulationId,
    simulationStatus: workflow.simulationStatus,
    jobId: workflow.jobId,
    jobStatus: workflow.jobStatus,
    stage: workflow.stage,
    cancelRequested: workflow.cancelRequested,
  };

  const reconcileChatSessionMessages = useCallback((sessionId: string, items: ApiChatMessage[]) => {
    const identity = sidebarWorkflowIdentityRef.current;
    if (identity.chatSessionId === sessionId || requestedChatSessionIdRef.current === sessionId) {
      const previous = chatParameterHistoryRef.current;
      const nextReceipt = getLatestAppliedChatMessage(items, identity.simulationId);
      const previousReceipt = previous?.sessionId === sessionId
        ? getLatestAppliedChatMessage(previous.items, identity.simulationId) : null;
      if (previous?.sessionId === sessionId && nextReceipt
        && nextReceipt.messageId !== previousReceipt?.messageId) {
        pendingAppliedChatReceiptRef.current = {
          sessionId, simulationId: identity.simulationId!, messageId: nextReceipt.messageId,
        };
      }
      chatParameterHistoryRef.current = { sessionId, items };
    }
    return reconcileChatSessionMessagesBase(sessionId, items);
  }, [reconcileChatSessionMessagesBase]);

  const loadSimulationInputTemplate = useCallback((
    inputTemplate: string,
    simulationId?: string | null,
    expectedContract?: Pick<EditableSimulationParameters, 'parameterDictionaryVersion' | 'inputTemplateVersion'> | null,
  ) => {
    simulationId = simulationId ?? sidebarWorkflowIdentityRef.current.simulationId;
    const requestKey = JSON.stringify([inputTemplate, simulationId ?? null,
      expectedContract?.parameterDictionaryVersion ?? null,
      expectedContract?.inputTemplateVersion ?? null]);
    const inFlight = inputTemplateDetailRequestsRef.current.get(requestKey);
    if (inFlight) return inFlight;

    const requestRevision = catalogRequestRevisionRef.current;
    const request = getSimulationInputTemplate(inputTemplate, simulationId).then((response) => {
      if (catalogRequestRevisionRef.current !== requestRevision) {
        throw new CatalogSnapshotChangedError();
      }
      return response;
    });
    inputTemplateDetailRequestsRef.current.set(requestKey, request);
    const clearRequest = () => {
      if (inputTemplateDetailRequestsRef.current.get(requestKey) === request) {
        inputTemplateDetailRequestsRef.current.delete(requestKey);
      }
    };
    void request.then(clearRequest, clearRequest);
    return request;
  }, []);

  const loadSimulationInputTemplates = useCallback(async () => {
    const requestRevision = catalogRequestRevisionRef.current;
    const response = await listSimulationInputTemplates();
    if (catalogRequestRevisionRef.current !== requestRevision) {
      throw new CatalogSnapshotChangedError();
    }
    return response;
  }, []);

  const loadSimulationParameterDictionary = useCallback(async (
    simulationId: string | null = sidebarWorkflowIdentityRef.current.simulationId,
  ) => {
    const requestRevision = catalogRequestRevisionRef.current;
    const response = await getSimulationParameterDictionary(simulationId);
    if (catalogRequestRevisionRef.current !== requestRevision) {
      throw new CatalogSnapshotChangedError();
    }
    return response;
  }, []);

  const loadThermodynamicDatabases = useCallback(async () => {
    const requestRevision = catalogRequestRevisionRef.current;
    const response = await getThermodynamicDatabases();
    if (catalogRequestRevisionRef.current !== requestRevision) {
      throw new CatalogSnapshotChangedError();
    }
    return response;
  }, []);

  const loadThermodynamicDatabaseCapabilities = useCallback(async (tdbFile: string) => {
    const requestRevision = catalogRequestRevisionRef.current;
    const response = await getThermodynamicDatabaseCapabilities(tdbFile);
    if (catalogRequestRevisionRef.current !== requestRevision) {
      throw new CatalogSnapshotChangedError();
    }
    return response;
  }, []);

  const loadResultDetail = useCallback((resultId: string) => {
    const inFlight = resultDetailRequestsRef.current.get(resultId);
    if (inFlight) return inFlight;

    const request = getResult(resultId, { sync: false });
    resultDetailRequestsRef.current.set(resultId, request);
    const clearRequest = () => {
      if (resultDetailRequestsRef.current.get(resultId) === request) {
        resultDetailRequestsRef.current.delete(resultId);
      }
    };
    void request.then(clearRequest, clearRequest);
    return request;
  }, []);

  useEffect(() => {
    if (!canViewNodeMonitoring && workbenchTab === 'nodeMonitoring') {
      setWorkbenchTab('chat');
    }
  }, [canViewNodeMonitoring, workbenchTab]);

  const openFeedbackSheet = useCallback(() => {
    setIsFeedbackOpen(true);
  }, []);

  const setInput = useCallback((value: string) => {
    setChatInputDraft(workflow.chatSessionId, value);
  }, [setChatInputDraft, workflow.chatSessionId]);
  const isJobSubmissionUncertain = (
    (
      workflow.stage === 'queued'
      && workflow.jobStatus === 'submitted'
      && workflow.jobId === null
    )
    || (
      !!workflow.simulationId
      && !!uncertainJobSubmissions[workflow.simulationId]
    )
  );
  const isVisualizationPreparing = visualizationPreparationState.phase === 'loading';
  const isCancelRequestPending = isJobCancellationPending(
    workflow.jobStatus,
    workflow.cancelRequested,
  );
  const isBackendActionPending = pendingAction !== null
    || isJobSubmissionUncertain
    || isCancelRequestPending;
  const isRunBlockedByBackendAction = (
    pendingAction !== null
    && !(
      pendingAction === 'cancel-job'
      && isTerminalJobStatus(workflow.jobStatus)
    )
  ) || isJobSubmissionUncertain || isCancelRequestPending;
  const hasWorkflowParameterBodyValidationError = useMemo(
    () => workflow.errorDetails
      ? isParameterBodyValidationError(workflow.errorDetails)
      : false,
    [workflow.errorDetails],
  );
  const beginBackendAction = useCallback((action: BackendAction) => {
    if (pendingActionRef.current) return null;
    const generation = backendActionGenerationRef.current + 1;
    backendActionGenerationRef.current = generation;
    pendingActionRef.current = action;
    setPendingAction(action);
    return generation;
  }, []);

  /** 시각화 요청은 병행하고 전경 UI generation만 마지막 사용자 선택으로 갱신한다. */
  const beginVisualizationAction = useCallback(() => {
    if (pendingActionRef.current && pendingActionRef.current !== 'open-viz') return null;

    const generation = backendActionGenerationRef.current + 1;
    backendActionGenerationRef.current = generation;
    pendingActionRef.current = 'open-viz';
    setPendingAction('open-viz');
    return generation;
  }, []);

  const endBackendAction = useCallback((expectedGeneration?: number) => {
    if (
      expectedGeneration !== undefined
      && backendActionGenerationRef.current !== expectedGeneration
    ) return;
    pendingActionRef.current = null;
    setPendingAction(null);
  }, []);

  const resetRunRequestState = useCallback(() => {
    runOperationGenerationRef.current += 1;
    runRequestLockRef.current = false;
    runSubmissionLockRef.current = false;
    runReviewSnapshotRef.current = null;
    runReviewOpenerRef.current = null;
    setIsRunRequestPending(false);
    setIsRunReviewVerifying(false);
    setIsRunReviewOpen(false);
    setRunReviewError(null);
    setRunReviewFailureDetails(null);
  }, []);

  /** A confirmed replacement draft supersedes errors about the previous input. */
  const clearSupersededParameterErrors = useCallback(() => {
    setParameterSaveErrorDetails(null);
    setParameterReviewErrorDetails(null);
    setParameterConflictAlert(null);
    setRunReviewError(null);
    setRunReviewFailureDetails(null);
    setWorkflow(previous => {
      // Keep independent Job/transport errors, including uncertain submission.
      if (!previous.errorDetails || (
        previous.errorDetails !== parameterSaveErrorDetails
        && previous.errorDetails !== parameterReviewErrorDetails
      )) return previous;
      return { ...previous, error: null, errorDetails: null };
    });
  }, [parameterReviewErrorDetails, parameterSaveErrorDetails]);

  const invalidateOperationsForRelationshipChange = useCallback(() => {
    sessionOperationGenerationRef.current += 1;
    visualizationDetailRequestGenerationRef.current += 1;
    backendActionGenerationRef.current += 1;
    pendingJobRestoreRef.current = null;
    pendingActionRef.current = null;
    resetRunRequestState();
    setPendingAction(null);
    setIsParameterOperationPending(false);
    setIsParameterDraftHydrating(false);
    parameterSaveLockTokenRef.current = null;
    parameterReviewLockTokenRef.current = null;
    setParameterReviewPendingInputName(null);
    setParameterReviewErrorDetails(null);
    chatSendLockTokenRef.current = null;
    setIsChatMessagePending(false);
    setIsEditing(false);
    setEditableParams(null);
    appliedEditableParamsRef.current = null;
  }, [resetRunRequestState]);

  const createSessionOperationGuard = useCallback(() => {
    const expectedGeneration = sessionOperationGenerationRef.current;
    return () => sessionOperationGenerationRef.current === expectedGeneration;
  }, []);

  const setVisualizationPaneDohyenOperation = useCallback((
    paneIndex: number,
    operation: VisualizationPaneDohyenOperation | null,
  ) => {
    const nextOperations = [...visualizationPaneDohyenOperationsRef.current];
    while (nextOperations.length < 4) nextOperations.push(null);
    nextOperations[paneIndex] = operation;
    visualizationPaneDohyenOperationsRef.current = nextOperations;
    setVisualizationPaneDohyenOperations(nextOperations);
  }, []);

  const clearVisualizationPaneDerivedState = useCallback(() => {
    const emptyOperations = [null, null, null, null];
    visualizationPaneDohyenOperationsRef.current = emptyOperations;
    setVisualizationPaneDohyenOperations(emptyOperations);
    setVisualizationPaneDerivedSources([null, null, null, null]);
  }, []);

  const resetVisualizationViewState = useCallback(() => {
    setSelectedResultField(null);
    setRequestedVisualizationSplitMode('single');
    setSelectedVisualizationPane(0);
    setVisualizationPaneFields([null, null, null, null]);
    const emptyTimesteps = [null, null, null, null];
    visualizationPaneTimestepsRef.current = emptyTimesteps;
    setVisualizationPaneTimesteps(emptyTimesteps);
    clearVisualizationPaneDerivedState();
  }, [clearVisualizationPaneDerivedState]);

  const examplePrompts = useMemo(() => [
    t('simulation2.chat.examplePromptAlSi'),
    t('simulation2.chat.examplePromptAlMg'),
    t('simulation2.chat.examplePromptAlCu'),
    t('simulation2.chat.examplePromptFeNdB'),
  ], [t]);
  const displayNickname = useMemo(() => nickname?.trim() || t('simulation2.userFallback'), [nickname, t]);

  const displayMissingFields = useMemo(() => getVisibleMissingFields(workflow.missingFields), [workflow.missingFields]);

  const applyVisualizationAvailability = useCallback(
    (
      snapshot: SimulationResultListSnapshot,
      {
        allowForActiveJob = false,
        expectedJobId = null,
        keepCheckingIfMissing = false,
      }: {
        allowForActiveJob?: boolean;
        expectedJobId?: string | null;
        keepCheckingIfMissing?: boolean;
      } = {},
    ): string | null => {
      const latestVisualizationCandidate = pickLatestVisualizationCandidateResult(
        snapshot.items,
        expectedJobId,
      );

      setWorkflow(prev => prev.simulationId === snapshot.simulationId
        && (!expectedJobId || prev.jobId === expectedJobId)
        && (
          allowForActiveJob
          || (
            !isActiveJobStatus(prev.jobStatus)
            && (
              isTerminalJobStatus(prev.jobStatus)
              || (
                prev.simulationStatus !== 'queued'
                && prev.simulationStatus !== 'running'
              )
            )
          )
        )
        ? {
            ...prev,
            visualizableResultId: latestVisualizationCandidate?.resultId ?? null,
            visualizationAvailability: latestVisualizationCandidate
              ? 'available'
              : keepCheckingIfMissing
                ? 'checking'
                : 'unavailable',
          }
        : prev);

      return latestVisualizationCandidate?.resultId ?? null;
    },
    [],
  );

  const refreshVisualizationAvailability = useCallback(
    async (
      simulationId: string,
      opts: {
        markChecking?: boolean;
        expectedJobId?: string | null;
        afterMutation?: boolean;
        keepCheckingIfMissing?: boolean;
      } = {},
    ): Promise<ResultAvailabilityRefresh> => {
      const {
        markChecking = true,
        expectedJobId = null,
        afterMutation = false,
        keepCheckingIfMissing = afterMutation && expectedJobId !== null,
      } = opts;

      if (markChecking) {
        setWorkflow(prev => prev.simulationId === simulationId
          && (!expectedJobId || prev.jobId === expectedJobId)
          ? {
              ...prev,
              visualizationAvailability: prev.visualizableResultId ? 'available' : 'checking',
            }
          : prev);
      }

      const snapshot = afterMutation
        ? await refreshSimulationResultsAfterMutation(
            `result:${simulationId}:${expectedJobId ?? 'simulation'}`,
          )
        : await refreshSimulationResults();
      if (!snapshot || snapshot.simulationId !== simulationId) {
        setWorkflow(prev => prev.simulationId === simulationId
          && (!expectedJobId || prev.jobId === expectedJobId)
          ? {
              ...prev,
              visualizationAvailability: prev.visualizableResultId ? 'available' : 'error',
            }
          : prev);
        return {
          visualizableResultId: null,
          materialized: false,
          succeeded: false,
        };
      }

      const materialized = expectedJobId !== null
        && snapshot.items.some(result => result.jobId === expectedJobId);
      const visualizableResultId = applyVisualizationAvailability(snapshot, {
        allowForActiveJob: true,
        expectedJobId,
        keepCheckingIfMissing: keepCheckingIfMissing && !materialized,
      });
      return { visualizableResultId, materialized, succeeded: true };
    },
    [
      applyVisualizationAvailability,
      refreshSimulationResults,
      refreshSimulationResultsAfterMutation,
    ],
  );
  const refreshVisualizationAvailabilityRef = useRef(refreshVisualizationAvailability);
  refreshVisualizationAvailabilityRef.current = refreshVisualizationAvailability;

  useEffect(() => {
    const hasTerminalJob = isTerminalJobStatus(workflow.jobStatus);
    if (
      !workflow.simulationId
      || (
        !isActiveJobStatus(workflow.jobStatus)
        && (
          hasTerminalJob
          || (
            workflow.simulationStatus !== 'queued'
            && workflow.simulationStatus !== 'running'
          )
        )
      )
    ) return;

    const simulationId = workflow.simulationId;
    const jobId = workflow.jobId;
    setWorkflow(prev => prev.simulationId === simulationId
      && prev.jobId === jobId
      && (
        prev.visualizableResultId !== null
        || prev.visualizationAvailability !== 'checking'
      )
      ? {
          ...prev,
          visualizableResultId: null,
          visualizationAvailability: 'checking',
        }
      : prev);
  }, [
    workflow.jobId,
    workflow.jobStatus,
    workflow.simulationId,
    workflow.simulationStatus,
  ]);

  useEffect(() => {
    const snapshot = jobResults.resultsSnapshot;
    if (!snapshot || snapshot.simulationId !== workflow.simulationId) return;
    const hasTerminalJob = isTerminalJobStatus(workflow.jobStatus);
    const hasActiveOwner = isActiveJobStatus(workflow.jobStatus)
      || (
        !hasTerminalJob
        && (
          workflow.simulationStatus === 'queued'
          || workflow.simulationStatus === 'running'
        )
      );
    const availabilityOwner = hasActiveOwner
      ? `active:${workflow.jobId ?? 'none'}:${workflow.jobStatus ?? workflow.simulationStatus}`
      : workflow.jobId && isTerminalJobStatus(workflow.jobStatus)
        ? `terminal:${workflow.jobId}`
        : 'simulation';
    const snapshotIdentity = [
      snapshot.simulationId,
      snapshot.selectionGeneration,
      snapshot.requestSeq,
      availabilityOwner,
    ].join(':');
    if (appliedResultAvailabilitySnapshotRef.current === snapshotIdentity) return;
    appliedResultAvailabilitySnapshotRef.current = snapshotIdentity;

    const expectedJobId = workflow.jobId && isTerminalJobStatus(workflow.jobStatus)
      ? workflow.jobId
      : null;
    applyVisualizationAvailability(snapshot, { expectedJobId });
  }, [
    applyVisualizationAvailability,
    jobResults.resultsSnapshot,
    workflow.jobId,
    workflow.jobStatus,
    workflow.simulationId,
    workflow.simulationStatus,
  ]);

  useEffect(() => {
    if (!workflow.simulationId || !jobResults.resultsError) return;
    const simulationId = workflow.simulationId;
    setWorkflow(prev => prev.simulationId === simulationId
      && !isActiveJobStatus(prev.jobStatus)
      && (
        isTerminalJobStatus(prev.jobStatus)
        || (
          prev.simulationStatus !== 'queued'
          && prev.simulationStatus !== 'running'
        )
      )
      ? {
          ...prev,
          visualizationAvailability: prev.visualizableResultId ? 'available' : 'error',
        }
      : prev);
  }, [jobResults.resultsError, workflow.simulationId]);

  const refreshSimulationStatus = useCallback(async (
    simulationId: string,
    expectedJobId: string | null = null,
  ): Promise<boolean> => {
    const simulationEventRevision = getSimulationEventRevision();
    try {
      const simulation = await getSimulation(simulationId);
      if (getSimulationEventRevision() !== simulationEventRevision) return false;
      const identity = sidebarWorkflowIdentityRef.current;
      if (identity.simulationId && identity.simulationId !== simulationId) return false;
      if (expectedJobId && identity.jobId !== expectedJobId) return false;
      setWorkflow(prev => {
        if (prev.simulationId && prev.simulationId !== simulationId) return prev;
        if (expectedJobId && prev.jobId !== expectedJobId) return prev;

        return {
          ...prev,
          simulationId: prev.simulationId ?? simulationId,
          simulationTitle: simulation.title,
          simulationStatus: simulation.status,
          isExecutable: simulation.isExecutable,
          executionPreparation: simulation.executionPreparation,
          missingFields: simulation.missingFields || [],
          warnings: extractWarnings(simulation),
        };
      });
      return true;
    } catch {
      // Job detail and result availability remain independently observable when
      // the parent simulation read is temporarily unavailable.
      return false;
    }
  }, [getSimulationEventRevision]);

  const {
    startJobMonitoring,
    refreshTerminalJob,
    stopJobMonitoring,
    cleanupJobMonitorSession,
    refreshFeedback,
    clusterDirectory,
    retryJobRefresh,
  } = useJobMonitorSession({
    userId,
    jobId: workflow.jobId,
    jobStatus: workflow.jobStatus,
    statusLabels,
    setWorkflow,
    refreshVisualizationAvailability,
    refreshSimulationStatus,
    refreshSimulationListForTerminalJob,
  });

  const monitorActiveJob = useCallback((job: JobSummary, simulationId: string) => {
    if (sidebarWorkflowIdentityRef.current.simulationId !== simulationId) return;
    if (
      sidebarWorkflowIdentityRef.current.jobId === job.jobId
      && isTerminalJobStatus(sidebarWorkflowIdentityRef.current.jobStatus)
    ) return;
    const activeStage = mapJobStatusToWorkflowStage(job.status, 'queued');
    setWorkflow(prev => {
      if (prev.simulationId !== simulationId) return prev;
      const isSameJob = prev.jobId === job.jobId;
      if (isSameJob && isTerminalJobStatus(prev.jobStatus)) return prev;
      const preserveCancellationPending = isSameJob
        && isJobCancellationPending(prev.jobStatus, prev.cancelRequested);
      return {
        ...prev,
        jobId: job.jobId,
        jobStatus: job.status,
        cancelRequested: preserveCancellationPending,
        stage: activeStage,
        currentStep: preserveCancellationPending
          ? prev.currentStep || t('simulation2.stopJob.stopPendingTitle')
          : t('simulation2.job.activeStatus'),
        error: null,
        errorDetails: null,
      };
    });
    startJobMonitoring(job.jobId, simulationId);
  }, [startJobMonitoring, t]);

  const cleanupActiveResources = useCallback(() => {
    cleanupJobMonitorSession();
    resetVisualizationPreparationState();
  }, [cleanupJobMonitorSession, resetVisualizationPreparationState]);

  const resetSessionState = useCallback(() => {
    visualizationDetailRequestGenerationRef.current += 1;
    backendActionGenerationRef.current += 1;
    sessionOperationGenerationRef.current += 1;
    jobSelectionGenerationRef.current += 1;
    cleanupActiveResources();
    resetRunRequestState();
    pendingJobRestoreRef.current = null;
    pendingActionRef.current = null;
    appliedEditableParamsRef.current = null;
    restoredSidebarStateRef.current = null;
    appliedResultAvailabilitySnapshotRef.current = null;
    resultTabVisualizationLoadAttemptRef.current = null;
    skipNextJobListTransitionRefreshRef.current = false;
    skipNextSessionListTransitionRefreshRef.current = false;
    previousJobResultRefreshStateRef.current = {
      simulationId: null,
      jobId: null,
      jobStatus: null,
    };
    previousSidebarListTransitionStateRef.current = {
      chatSessionId: null,
      simulationId: null,
      simulationStatus: null,
    };
    cancelConfirmationRef.current?.resolve(false);
    cancelConfirmationRef.current = null;
    cancelConfirmationReturnFocusRef.current = null;
    setCancelConfirmation(null);
    setMessages([]);
    chatParameterHistoryRef.current = null;
    pendingAppliedChatReceiptRef.current = null;
    setChatMessageHistoryReadySessionId(null);
    setCurrentChatSession(null);
    setWorkflow(INITIAL_WORKFLOW);
    setError(null);
    setIsSessionRestoring(false);
    setWorkflowSnapshotRestorePhase('idle');
    parameterSaveLockTokenRef.current = null;
    parameterReviewLockTokenRef.current = null;
    setIsParameterOperationPending(false);
    setParameterReviewPendingInputName(null);
    setIsParameterDraftHydrating(false);
    chatSendLockTokenRef.current = null;
    setIsChatMessagePending(false);
    setPendingAction(null);
    setIsEditing(false);
    setEditableParams(null);
    setParameterSaveErrorDetails(null);
    setParameterReviewErrorDetails(null);
    setParameterConflictAlert(null);
    setInputPayloadImportResult(null);
    setInputPayloadImportErrorDetails(null);
    setIsInputPreviewLoading(false);
    setInputPreviewErrorDetails(null);
    setActiveTemplateDetail(null);
    setSelectedTdbFile(undefined);
    setThermodynamicDatabaseError(null);
    setThermodynamicDatabaseCapabilities(null);
    setThermodynamicDatabaseCapabilitiesError(null);
    setIsLoadingThermodynamicDatabases(false);
    setIsLoadingThermodynamicDatabaseCapabilities(false);
    setIsBlankTemplateSelected(false);
    setIsHistoricalImportOpen(false);
    setIsCreateSessionDialogOpen(false);
    setIsCreatingChatSession(false);
    setCreateSessionError(null);
    createSessionOpenerRef.current = null;
    historicalImportOpenerRef.current = null;
    parameterConflictReturnFocusRef.current = null;
    setSelectedResultSummary(null);
    setSelectedJobId(null);
    setJobResultSyncFeedback(null);
    setSelectedResultDetail(null);
    setSelectedResultField(null);
    resetVisualizationViewState();
  }, [cleanupActiveResources, resetRunRequestState, resetVisualizationViewState]);

  useEffect(() => {
    cleanupExpiredDrafts();
    cleanupExpiredParameterDrafts();
  }, [cleanupExpiredDrafts, cleanupExpiredParameterDrafts]);

  useEffect(() => {
    const simulationId = workflow.simulationId;
    const uncertainMarker = simulationId
      ? uncertainJobSubmissions[simulationId]
      : undefined;
    const knownJobIds = uncertainMarker?.knownJobIds;
    if (
      !simulationId
      || !uncertainMarker
      || !knownJobIds
      || !workflow.jobId
      || knownJobIds.includes(workflow.jobId)
      || !workflow.jobStatus
      || workflow.jobStatus === 'submitted'
    ) return;

    clearJobSubmissionUncertain(simulationId);
  }, [
    clearJobSubmissionUncertain,
    uncertainJobSubmissions,
    workflow.jobId,
    workflow.jobStatus,
    workflow.simulationId,
  ]);

  // ---------- Restore session from URL ----------
  useEffect(() => {
    requestedChatSessionIdRef.current = initialSessionId;
    if (!initialSessionId) {
      if (sidebarWorkflowIdentityRef.current.chatSessionId) resetSessionState();
      return;
    }
    if (newEmptyChatSessionHandoffRef.current !== initialSessionId) {
      newEmptyChatSessionHandoffRef.current = null;
    }
    if (consumeNewEmptyChatSessionMarker(initialSessionId)) {
      newEmptyChatSessionHandoffRef.current = initialSessionId;
    }
    const hasNewEmptySessionHandoff =
      newEmptyChatSessionHandoffRef.current === initialSessionId;
    resetSessionState();
    if (hasNewEmptySessionHandoff) {
      setChatMessageHistoryReadySessionId(initialSessionId);
    }
    const restoreGeneration = sessionOperationGenerationRef.current;
    const restoreMessageMutationRevision =
      chatMessageMutationRevisionsRef.current.get(initialSessionId) ?? 0;
    const restoreMessageRefreshSequence = currentChatMessageRefreshSequenceRef.current + 1;
    currentChatMessageRefreshSequenceRef.current = restoreMessageRefreshSequence;
    let cancelled = false;
    let deferredRefreshTimer: number | null = null;
    let shouldRefreshAfterRestore = false;
    let loadedSession: ChatSessionSummary | null = null;
    const isCurrentRestore = () => (
      !cancelled
      && sessionOperationGenerationRef.current === restoreGeneration
    );
    const restore = async () => {
      isSessionRestoringRef.current = true;
      setIsSessionRestoring(true);
      setWorkflowSnapshotRestorePhase('idle');
      setError(null);
      setWorkflow({
        ...INITIAL_WORKFLOW,
        chatSessionId: initialSessionId,
        currentStep: statusLabels.idle,
      });
      try {
        // 1) Session meta + messages
        const sessionRequest = getChatSession(initialSessionId);
        const messagesRequest = getChatSessionMessages(initialSessionId).then(({ items }) => {
          if (!isCurrentRestore()) return;
          if (
            currentChatMessageRefreshSequenceRef.current
            !== restoreMessageRefreshSequence
          ) {
            shouldRefreshAfterRestore = true;
            return;
          }

          if (
            (chatMessageMutationRevisionsRef.current.get(initialSessionId) ?? 0)
            === restoreMessageMutationRevision
          ) {
            setMessages(reconcileChatSessionMessages(initialSessionId, items));
            setChatMessageHistoryReadySessionId(initialSessionId);
          } else {
            shouldRefreshAfterRestore = true;
          }
        });
        const [sessionResult, messagesResult] = await Promise.allSettled([
          sessionRequest,
          messagesRequest,
        ]);
        if (!isCurrentRestore()) return;

        if (messagesResult.status === 'rejected') {
          shouldRefreshAfterRestore = true;
        }

        if (sessionResult.status === 'rejected') {
          shouldRefreshAfterRestore = true;
          throw sessionResult.reason;
        }
        const session = sessionResult.value;
        loadedSession = session;
        setCurrentChatSession(session);
        setWorkflow({
          ...INITIAL_WORKFLOW,
          chatSessionId: session.sessionId,
          currentStep: statusLabels.idle,
        });

        // 2) No linked simulation → idle workflow
        if (!session.linkedSimulationId) {
          setWorkflowSnapshotRestorePhase('idle');
          return;
        }

        // 3) Fetch simulation detail
        const sim = await getSimulation(session.linkedSimulationId);
        if (!isCurrentRestore()) return;

        // 4) Apply simulation fields to workflow
        const restoredStage = mapSimulationStageToWorkflowStage(sim.status);
        const restoredWarnings = extractWarnings(sim);
        restoredSidebarStateRef.current = {
          chatSessionId: session.sessionId,
          simulationId: sim.simulationId,
          simulationStatus: sim.status,
        };
        const uncertainJobSubmission = uncertainJobSubmissions[sim.simulationId];
        pendingJobRestoreRef.current = uncertainJobSubmission
          ? {
              kind: 'uncertain',
              chatSessionId: session.sessionId,
              simulationId: sim.simulationId,
              restoredStage,
              knownJobIds: uncertainJobSubmission.knownJobIds,
            }
          : {
              kind: 'snapshot',
              chatSessionId: session.sessionId,
              simulationId: sim.simulationId,
              restoredStage,
            };
        setWorkflowSnapshotRestorePhase(uncertainJobSubmission ? 'idle' : 'loading');
        setWorkflow({
          ...INITIAL_WORKFLOW,
          chatSessionId: session.sessionId,
          simulationId: sim.simulationId,
          simulationTitle: sim.title,
          simulationStatus: sim.status,
          visualizationResultId: null,
          visualizableResultId: null,
          visualizationAvailability: 'checking',
          visualizationStatus: null,
          parameters: sim.parameters,
          isExecutable: sim.isExecutable,
          executionPreparation: sim.executionPreparation,
          missingFields: sim.missingFields || [],
          warnings: restoredWarnings,
          inputFileContent: null, // input-preview useEffect 가 다시 가져옴
          stage: uncertainJobSubmission ? restoredStage : 'idle',
          currentStep: uncertainJobSubmission
            ? statusLabels[restoredStage] || ''
            : statusLabels.idle,
          error: null,
          errorDetails: null,
        });
        if (uncertainJobSubmission) return;
      } catch (err: unknown) {
        if (!isCurrentRestore()) return;
        pendingJobRestoreRef.current = null;
        setWorkflowSnapshotRestorePhase('idle');
        if (normalizeApiError(err).status === 404 && loadedSession) {
          try {
            const latestSession = await getChatSession(initialSessionId);
            if (!isCurrentRestore()) return;
            if (latestSession.linkedSimulationId !== loadedSession.linkedSimulationId) {
              shouldRefreshAfterRestore = true;
              setCurrentChatSession(latestSession);
              setWorkflow({
                ...INITIAL_WORKFLOW,
                chatSessionId: latestSession.sessionId,
                currentStep: statusLabels.idle,
              });
              return;
            }
          } catch {
            // Preserve the original restore error when the relationship cannot
            // be rechecked. A later explicit refresh can retry the session.
          }
        }
        const msg =
          err instanceof Error ? err.message : '세션을 복원하지 못했습니다.';
        setError(msg);
        setWorkflow(prev => ({
          ...prev,
          stage: 'failed',
          error: msg,
          currentStep: statusLabels.failed,
        }));
      } finally {
        if (isCurrentRestore()) {
          if (newEmptyChatSessionHandoffRef.current === initialSessionId) {
            newEmptyChatSessionHandoffRef.current = null;
          }
          const deferredChatSessionRefresh =
            deferredChatSessionRefreshRef.current?.sessionId === initialSessionId
              ? deferredChatSessionRefreshRef.current
              : null;
          if (deferredChatSessionRefresh) deferredChatSessionRefreshRef.current = null;
          isSessionRestoringRef.current = false;
          setIsSessionRestoring(false);
          if (shouldRefreshAfterRestore || deferredChatSessionRefresh) {
            deferredRefreshTimer = window.setTimeout(() => {
              if (cancelled) return;
              void refreshCurrentSessionForWorkbenchRef.current({
                reconcileCompletedChat:
                  deferredChatSessionRefresh?.reconcileCompletedChat ?? false,
              });
            }, 0);
          }
        }
      }
    };

    restore();
    return () => {
      cancelled = true;
      if (deferredRefreshTimer !== null) window.clearTimeout(deferredRefreshTimer);
    };
    // workflow.chatSessionId 변경 (resetSessionState 등) 으로 effect 재발사하지 않는다.
    // 그 경로에서 restore 가 두 번 시작되어 cancelled-gate 와 race 를 만들어 복원 상태가 잠길 수 있다.
    // URL 변경과 사용자의 명시적 실패 재시도에만 반응하면 충분하다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSessionId, sessionRestoreRetryKey]);

  useEffect(() => {
    const pending = pendingJobRestoreRef.current;
    if (!pending) return;
    if (
      workflow.chatSessionId !== pending.chatSessionId
      || workflow.simulationId !== pending.simulationId
    ) return;

    const snapshot = currentJobsSnapshot;

    if (
      pending.kind === 'snapshot'
      && (!snapshot || snapshot.simulationId !== pending.simulationId)
    ) {
      if (jobResults.jobsLoading) {
        setWorkflowSnapshotRestorePhase('loading');
        return;
      }
      if (jobResults.jobsError) {
        const restoreError = {
          code: 'WORKFLOW_RESTORE_ERROR',
          message: jobResults.jobsError,
          details: {
            operation: 'restoreSimulationJobSnapshot',
            retryable: true,
          },
        };
        setWorkflowSnapshotRestorePhase('error');
        setWorkflow(prev => prev.chatSessionId === pending.chatSessionId
          && prev.simulationId === pending.simulationId
          ? {
              ...prev,
              stage: 'idle',
              currentStep: jobResults.jobsError,
              error: jobResults.jobsError,
              errorDetails: restoreError,
            }
          : prev);
        return;
      }
      return;
    }

    const applySubmissionUncertainty = () => {
      const uncertainMessage = t('simulation2.job.submissionUncertain');
      skipNextJobListTransitionRefreshRef.current = true;
      setWorkflow(prev => prev.chatSessionId === pending.chatSessionId
        && prev.simulationId === pending.simulationId
        ? {
            ...prev,
            jobId: null,
            jobStatus: 'submitted',
            stage: 'queued',
            currentStep: uncertainMessage,
            error: uncertainMessage,
            errorDetails: {
              code: 'SUBMISSION_RESULT_UNCERTAIN',
              message: uncertainMessage,
              details: {
                operation: 'submitSimulationJob',
                retryable: false,
                failureCategory: 'submission_result_uncertain',
                actionGuide: uncertainMessage,
              },
            },
          }
        : prev);
    };

    const schedulePendingJobRefresh = () => {
      if (pending.reconciliationPaused) return undefined;
      let cancelled = false;
      let retryTimeout: ReturnType<typeof setTimeout> | null = null;
      const isCurrentPending = () => {
        const identity = sidebarWorkflowIdentityRef.current;
        return (
          !cancelled
          && pendingJobRestoreRef.current === pending
          && identity.chatSessionId === pending.chatSessionId
          && identity.simulationId === pending.simulationId
        );
      };
      const scheduleNext = () => {
        if (!isCurrentPending()) return;
        const now = Date.now();
        const startedAt = pending.reconciliationStartedAt ?? now;
        pending.reconciliationStartedAt = startedAt;
        const attempt = pending.reconciliationAttempt ?? 0;
        if (
          attempt >= UNCERTAIN_JOB_RECONCILIATION_MAX_ATTEMPTS
          || now - startedAt >= UNCERTAIN_JOB_RECONCILIATION_MAX_DURATION_MS
        ) {
          pending.reconciliationPaused = true;
          setWorkflow(prev => prev.chatSessionId === pending.chatSessionId
            && prev.simulationId === pending.simulationId
            ? {
                ...prev,
                currentStep: '작업 생성 확인을 일시 중단했습니다. 새로고침하거나 탭으로 다시 돌아오면 확인을 재개합니다.',
              }
            : prev);
          return;
        }
        const delay = Math.min(
          JOB_RECONCILIATION_INITIAL_DELAY_MS * (2 ** Math.min(attempt, 4)),
          UNCERTAIN_JOB_RECONCILIATION_MAX_DELAY_MS,
        );
        pending.reconciliationAttempt = attempt + 1;
        retryTimeout = setTimeout(() => {
          retryTimeout = null;
          void (async () => {
            const refreshedSnapshot = await jobResultsRef.current.refreshJobs();
            if (!isCurrentPending()) return;
            const knownJobIds = pending.knownJobIds;
            if (
              pending.kind === 'uncertain'
              && knownJobIds
              && refreshedSnapshot?.simulationId === pending.simulationId
              && refreshedSnapshot.items.some(job => !knownJobIds.includes(job.jobId))
            ) return;
            scheduleNext();
          })();
        }, delay);
      };
      scheduleNext();
      return () => {
        cancelled = true;
        if (retryTimeout) clearTimeout(retryTimeout);
      };
    };

    if (!snapshot || snapshot.simulationId !== pending.simulationId) {
      if (pending.kind === 'uncertain') applySubmissionUncertainty();
      return schedulePendingJobRefresh();
    }

    if (pending.kind === 'uncertain') {
      const knownJobIdSet = pending.knownJobIds
        ? new Set(pending.knownJobIds)
        : null;
      const reconciledAttempt = knownJobIdSet
        ? pickLatestJob(snapshot.items.filter(job => !knownJobIdSet.has(job.jobId))) ?? null
        : null;
      if (!reconciledAttempt) {
        applySubmissionUncertainty();
        return schedulePendingJobRefresh();
      }

      pendingJobRestoreRef.current = null;
      if (reconciledAttempt.status !== 'submitted') {
        clearJobSubmissionUncertain(pending.simulationId);
      }
      const activeStage = mapJobStatusToWorkflowStage(
        reconciledAttempt.status,
        pending.restoredStage,
      );
      setWorkflow(prev => prev.chatSessionId === pending.chatSessionId
        && prev.simulationId === pending.simulationId
        ? {
            ...prev,
            jobId: reconciledAttempt.jobId,
            jobStatus: reconciledAttempt.status,
            cancelRequested: false,
            stage: activeStage,
            currentStep: statusLabels[activeStage] || '',
            error: null,
            errorDetails: null,
          }
        : prev);
      if (isActiveJobStatus(reconciledAttempt.status)) {
        startJobMonitoringRef.current?.(reconciledAttempt.jobId, pending.simulationId);
        toast({ title: t('simulation2.job.monitorRestored') });
      } else {
        refreshTerminalJob(reconciledAttempt.jobId, pending.simulationId);
      }
      return;
    }

    pendingJobRestoreRef.current = null;
    const restoredJob = pickLatestActiveJob(snapshot.items) ?? pickLatestJob(snapshot.items);
    if (!restoredJob) {
      setWorkflow(prev => {
        if (
          prev.chatSessionId !== pending.chatSessionId
          || prev.simulationId !== pending.simulationId
        ) return prev;
        const isFailedSimulation = prev.simulationStatus === 'failed';
        const failureMessage = isFailedSimulation
          ? '이전 시뮬레이션이 실패했습니다.'
          : null;
        return {
          ...prev,
          jobId: null,
          jobStatus: null,
          cancelRequested: false,
          stage: pending.restoredStage,
          currentStep: statusLabels[pending.restoredStage] || '',
          error: failureMessage,
          errorDetails: failureMessage
            ? {
                code: 'SIMULATION_RESTORE_FAILED',
                message: failureMessage,
              }
            : null,
        };
      });
      setWorkflowSnapshotRestorePhase('idle');
      return;
    }
    const restoredJobStage = mapJobStatusToWorkflowStage(
      restoredJob.status,
      pending.restoredStage,
    );
    const failureMessage = restoredJob.status === 'failed'
      ? '이전 시뮬레이션 작업이 실패했습니다.'
      : null;
    setWorkflow(prev => prev.chatSessionId === pending.chatSessionId
      && prev.simulationId === pending.simulationId
      ? {
          ...prev,
          jobId: restoredJob.jobId,
          jobStatus: restoredJob.status,
          cancelRequested: false,
          stage: restoredJobStage,
          currentStep: statusLabels[restoredJobStage] || '',
          error: failureMessage,
          errorDetails: failureMessage
            ? {
                code: 'SIMULATION_JOB_RESTORE_FAILED',
                message: failureMessage,
              }
            : null,
        }
      : prev);
    setWorkflowSnapshotRestorePhase('idle');
    if (isActiveJobStatus(restoredJob.status)) {
      startJobMonitoringRef.current?.(restoredJob.jobId, pending.simulationId);
      toast({ title: t('simulation2.job.monitorRestored') });
    } else {
      refreshTerminalJob(restoredJob.jobId, pending.simulationId);
    }
  }, [
    clearJobSubmissionUncertain,
    currentJobsSnapshot,
    jobResults.jobsError,
    jobResults.jobsLoading,
    pendingJobReconciliationRetryKey,
    refreshTerminalJob,
    statusLabels,
    t,
    toast,
    workflow.chatSessionId,
    workflow.simulationId,
  ]);

  // ---------- Session selection ----------
  const handleSelectSession = useCallback((sid: string, forceReload = false) => {
    jobSelectionGenerationRef.current += 1;
    setSidebarSelectionSignal(signal => signal + 1);
    setSidebarVisualizationRequest(null);
    if (
      !forceReload && requestedChatSessionIdRef.current === sid
      && workflow.chatSessionId === sid
      && !isSessionRestoring
    ) return;
    requestedChatSessionIdRef.current = sid;
    resetSessionState();
    if (sid === initialSessionId) {
      setSessionRestoreRetryKey(key => key + 1);
    }
    router.replace(`/simulation2?session=${encodeURIComponent(sid)}`);
  }, [initialSessionId, isSessionRestoring, resetSessionState, router, workflow.chatSessionId]);

  /** Workspace selection enters execution immediately; Job selection waits for session restoration. */
  const requestSidebarVisualization = useCallback((
    sessionId: string,
    simulationId: string,
    jobId: string | null,
    forceReload = false,
  ) => {
    handleSelectSession(sessionId, forceReload);
    setWorkbenchTab('results');
    sidebarVisualizationRequestIdRef.current += 1;
    setSidebarVisualizationRequest({
      requestId: sidebarVisualizationRequestIdRef.current,
      sessionId,
      simulationId,
      jobId,
    });
  }, [handleSelectSession]);

  const handleImportedResult = useCallback((result: import('@/components/simulation/workbench/useResultImport').ImportedResultNavigation) => {
    setSessionListRefreshKey(key => key + 1);
    setSimulationListRefreshKey(key => key + 1);
    setJobResultRefreshKey(key => key + 1);
    // Reload linkage as an empty session may have acquired a draft container during import.
    requestSidebarVisualization(result.sessionId, result.simulationId, result.jobId, true);
  }, [requestSidebarVisualization]);

  const handleSelectSidebarSimulation = useCallback((
    sessionId: string,
    simulationId: string,
  ) => {
    requestSidebarVisualization(sessionId, simulationId, null);
  }, [requestSidebarVisualization]);

  const handleSelectSidebarJob = useCallback((
    sessionId: string,
    simulationId: string,
    job: JobNode,
  ) => {
    requestSidebarVisualization(sessionId, simulationId, job.id);
  }, [requestSidebarVisualization]);

  const handleNewSession = useCallback(() => {
    createSessionOpenerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setCreateSessionError(null);
    setIsCreateSessionDialogOpen(true);
  }, []);

  const handleCreateSession = useCallback(async (title: string, publishExperiment: boolean) => {
    const isCurrentOperation = createSessionOperationGuard();
    setIsCreatingChatSession(true);
    setCreateSessionError(null);

    try {
      const result = await createNamedChatSession(title, publishExperiment, window.location.origin, isCurrentOperation);
      if (!result || !isCurrentOperation()) {
        setSessionListRefreshKey(key => key + 1);
        return;
      }
      const { session } = result;
      if (result.publication === 'unconfirmed' || result.publication === 'legacy') toast({
        title: t('simulation2.sessionCreate.publicationWarningTitle'),
        description: t(result.publication === 'legacy' ? 'simulation2.sessionCreate.automationUnavailable' : 'simulation2.sessionCreate.publicationWarning'),
        variant: 'destructive',
      });
      markNewEmptyChatSession(session.sessionId);
      requestedChatSessionIdRef.current = session.sessionId;
      resetSessionState();
      clearChatInputDraft(null);
      setCurrentChatSession(session);
      setChatMessageHistoryReadySessionId(session.sessionId);
      setWorkflow({
        ...INITIAL_WORKFLOW,
        chatSessionId: session.sessionId,
        currentStep: statusLabels.idle,
      });
      setSessionListRefreshKey(key => key + 1);
      setIsCreateSessionDialogOpen(false);
      router.replace(`/simulation2?session=${encodeURIComponent(session.sessionId)}`);
    } catch (createError) {
      if (!isCurrentOperation()) return;
      setCreateSessionError(normalizeApiError(createError).userMessage);
    } finally {
      if (isCurrentOperation()) setIsCreatingChatSession(false);
    }
  }, [
    clearChatInputDraft,
    createSessionOperationGuard,
    resetSessionState,
    router,
    statusLabels.idle,
    t,
    toast,
  ]);

  const clearDeletedSessionClientState = useCallback((session: ChatSessionSummary) => {
    forgetChatMessageSession(session.sessionId);
    clearChatInputDraft(session.sessionId);

    if (!session.linkedSimulationId) return;
    clearParameterDraft(session.linkedSimulationId);
    clearRecentSimulationFile(session.linkedSimulationId);
    clearJobSubmissionUncertain(session.linkedSimulationId);
  }, [
    clearChatInputDraft,
    clearJobSubmissionUncertain,
    clearParameterDraft,
    clearRecentSimulationFile,
    forgetChatMessageSession,
  ]);

  const handleSessionDeleteStarted = useCallback((session: ChatSessionSummary) => {
    setOptimisticallyDeletingSessionId(session.sessionId);
    setIsSessionDeletePending(true);
  }, []);

  const handleSessionDeleteFailed = useCallback((session: ChatSessionSummary) => {
    setOptimisticallyDeletingSessionId(current => (
      current === session.sessionId ? null : current
    ));
    setIsSessionDeletePending(false);
    setSessionListRefreshKey(key => key + 1);
  }, []);

  const resetDeletedCurrentSession = useCallback((
    sessionId: string,
    linkedSimulationId: string | null,
  ) => {
    const currentIdentity = sidebarWorkflowIdentityRef.current;
    const requestedSessionId = requestedChatSessionIdRef.current;
    const isWorkflowCurrent = sessionId === currentIdentity.chatSessionId;
    const isRequestedCurrent = sessionId === requestedSessionId;
    if (
      requestedSessionId !== null
        ? !isRequestedCurrent
        : !isWorkflowCurrent
    ) return false;

    setOptimisticallyDeletingSessionId(null);
    setIsSessionDeletePending(false);
    if (deferredChatSessionRefreshRef.current?.sessionId === sessionId) {
      deferredChatSessionRefreshRef.current = null;
    }
    requestedChatSessionIdRef.current = null;
    resetSessionState();
    clearChatInputDraft(sessionId);
    const deletedSimulationId = linkedSimulationId
      ?? (isWorkflowCurrent ? currentIdentity.simulationId : null);
    clearParameterDraft(deletedSimulationId);
    clearRecentSimulationFile(deletedSimulationId);
    if (deletedSimulationId) clearJobSubmissionUncertain(deletedSimulationId);
    router.replace('/simulation2');
    return true;
  }, [
    clearChatInputDraft,
    clearJobSubmissionUncertain,
    clearParameterDraft,
    clearRecentSimulationFile,
    resetSessionState,
    router,
  ]);

  const handleDeletedSession = useCallback((
    session: ChatSessionSummary,
    response: DeleteChatSessionResponse,
  ) => {
    clearDeletedSessionClientState(session);
    setOptimisticallyDeletingSessionId(current => (
      current === session.sessionId ? null : current
    ));
    setIsSessionDeletePending(false);
    setSessionListRefreshKey(key => key + 1);
    if (response.deletedSimulationCount > 0) {
      setSimulationListRefreshKey(key => key + 1);
    }
    resetDeletedCurrentSession(session.sessionId, session.linkedSimulationId);
  }, [
    clearDeletedSessionClientState,
    resetDeletedCurrentSession,
  ]);

  const handleBulkDeleteSessionsStarted = useCallback((
    sessions: readonly ChatSessionSummary[],
  ) => {
    setBulkDeletingSessionIds(new Set(
      sessions.map(session => session.sessionId),
    ));
    setIsSessionDeletePending(true);
  }, []);

  const handleBulkDeletedSessions = useCallback((
    result: BulkChatSessionDeleteResult,
  ) => {
    setBulkDeletingSessionIds(new Set());
    setIsSessionDeletePending(false);
    result.deleted.forEach(({ session }) => {
      clearDeletedSessionClientState(session);
    });

    setSessionListRefreshKey(key => key + 1);
    if (result.deleted.some(item => item.response.deletedSimulationCount > 0)) {
      setSimulationListRefreshKey(key => key + 1);
    }

    const currentDeleteSessionId = requestedChatSessionIdRef.current
      ?? sidebarWorkflowIdentityRef.current.chatSessionId;
    const deletedCurrentSession = result.deleted.find(
      item => item.session.sessionId === currentDeleteSessionId,
    );
    if (deletedCurrentSession) {
      resetDeletedCurrentSession(
        deletedCurrentSession.session.sessionId,
        deletedCurrentSession.session.linkedSimulationId,
      );
    }
  }, [
    clearDeletedSessionClientState,
    resetDeletedCurrentSession,
  ]);

  const handleRenamedSession = useCallback((
    previous: ChatSessionSummary,
    updated: ChatSessionSummary,
  ) => {
    setSimulationListRefreshKey(k => k + 1);
    setSessionListRefreshKey(k => k + 1);

    if (updated.sessionId !== sidebarWorkflowIdentityRef.current.chatSessionId) return;

    setCurrentChatSession(updated);
    setWorkflow(prev => prev.chatSessionId === updated.sessionId
      ? {
          ...prev,
          simulationTitle:
            prev.simulationId
              && (
                updated.linkedSimulationId
                  ? prev.simulationId === updated.linkedSimulationId
                  : previous.sessionId === prev.chatSessionId
              )
              ? updated.title
              : prev.simulationTitle,
        }
      : prev);
  }, []);

  const notifyStopPending = useCallback(() => {
    toast({
      title: t('simulation2.stopJob.stopPendingTitle'),
      description: t('simulation2.stopJob.stopPendingDescription'),
    });
  }, [t, toast]);

  const resolveCancelConfirmation = useCallback((confirmed: boolean) => {
    const pendingRequest = cancelConfirmationRef.current;
    cancelConfirmationRef.current = null;
    setCancelConfirmation(null);
    pendingRequest?.resolve(confirmed);
  }, []);

  const requestJobCancellation = useCallback((jobId: string) => {
    if (cancelConfirmationRef.current) return Promise.resolve(false);

    cancelConfirmationReturnFocusRef.current = document.activeElement instanceof HTMLElement
      && document.activeElement !== document.body
      ? document.activeElement
      : null;

    return new Promise<boolean>((resolve) => {
      const request = { jobId, resolve };
      cancelConfirmationRef.current = request;
      setCancelConfirmation(request);
    });
  }, []);

  useEffect(() => () => {
    cancelConfirmationRef.current?.resolve(false);
    cancelConfirmationRef.current = null;
  }, []);

  // ---------- Cancel job from list ----------
  // 잡 취소 요청 후 리스트 갱신.
  // stop_pending 은 취소 완료 상태가 아니므로 실시간 monitor가 terminal 상태를 확인하도록 유지한다.
  const cancelJobById = useCallback(async (
    jobId: string,
    sourceSimulationId = workflow.simulationId,
  ): Promise<boolean> => {
    const initialIdentity = sidebarWorkflowIdentityRef.current;
    const isInitiallyCurrentJob = sourceSimulationId === initialIdentity.simulationId
      && jobId === initialIdentity.jobId;
    if (
      isInitiallyCurrentJob
      && isJobCancellationPending(initialIdentity.jobStatus, initialIdentity.cancelRequested)
    ) return false;
    const confirmed = await requestJobCancellation(jobId);
    if (!confirmed) return false;
    const confirmedIdentity = sidebarWorkflowIdentityRef.current;
    if (
      sourceSimulationId === confirmedIdentity.simulationId
      && jobId === confirmedIdentity.jobId
      && isJobCancellationPending(
        confirmedIdentity.jobStatus,
        confirmedIdentity.cancelRequested,
      )
    ) return false;
    const actionGeneration = beginBackendAction('cancel-job');
    if (actionGeneration === null) return false;

    const settleTerminalJob = (
      incomingStatus: JobStatus,
      detail?: { currentStep: string | null; errorMessage: string | null },
    ) => {
      const currentIdentity = sidebarWorkflowIdentityRef.current;
      const isCurrentSimulation = sourceSimulationId === currentIdentity.simulationId;
      const isCurrentJob = isCurrentSimulation && jobId === currentIdentity.jobId;

      if (!isCurrentJob) {
        if (isCurrentSimulation) {
          void jobResultsRef.current.refreshAfterMutation(
            `cancel:${sourceSimulationId}:${jobId}:${incomingStatus}`,
          );
        }
        return;
      }

      stopJobMonitoring();
      setWorkflow(prev => {
        if (prev.simulationId !== sourceSimulationId || prev.jobId !== jobId) return prev;

        const stableStatus = getStableJobStatus(prev.jobStatus, incomingStatus);
        if (!isTerminalJobStatus(stableStatus)) return prev;
        if (isTerminalJobStatus(prev.jobStatus) && prev.jobStatus === stableStatus) {
          return prev.cancelRequested ? { ...prev, cancelRequested: false } : prev;
        }

        const terminalStage = mapJobStatusToWorkflowStage(stableStatus, prev.stage);
        return {
          ...prev,
          jobStatus: stableStatus,
          cancelRequested: false,
          stage: terminalStage,
          currentStep: stableStatus === 'cancelled'
            ? t('simulation2.status.cancelledByUser')
            : detail?.currentStep || statusLabels[terminalStage] || '',
          error: stableStatus === 'failed'
            ? detail?.errorMessage || prev.error
            : null,
          errorDetails: stableStatus === 'failed' ? prev.errorDetails : null,
        };
      });
      if (sourceSimulationId) {
        refreshTerminalJob(jobId, sourceSimulationId);
      }
    };

    try {
      const cancelResponse = await cancelJob(jobId);

      const currentIdentity = sidebarWorkflowIdentityRef.current;
      const isCurrentSimulation = sourceSimulationId === currentIdentity.simulationId;
      const isCurrentJob = isCurrentSimulation && jobId === currentIdentity.jobId;
      const monitorAlreadyCommittedTerminal = isCurrentJob
        && isTerminalJobStatus(currentIdentity.jobStatus);

      if (
        sourceSimulationId
        && (monitorAlreadyCommittedTerminal || cancelResponse.status === 'cancelled')
      ) {
        void refreshSimulationListForTerminalJob(
          sourceSimulationId,
          jobId,
          cancelResponse.status === 'cancelled'
            ? 'cancelled'
            : currentIdentity.jobStatus,
        );
      } else {
        setSimulationListRefreshKey(k => k + 1);
      }

      if (cancelResponse.status !== 'cancelled') {
        if (isCurrentJob) {
          setWorkflow(prev => {
            if (prev.simulationId !== sourceSimulationId || prev.jobId !== jobId) return prev;
            // A terminal monitor event may have been queued before this response while
            // the render identity still looked active. Terminal state wins.
            if (isTerminalJobStatus(prev.jobStatus)) {
              return prev.cancelRequested ? { ...prev, cancelRequested: false } : prev;
            }
            return {
              ...prev,
              cancelRequested: true,
              currentStep: t('simulation2.stopJob.stopPendingTitle'),
            };
          });
        }
        if (isCurrentSimulation && !monitorAlreadyCommittedTerminal) {
          void jobResultsRef.current.refreshJobsAfterMutation(
            `cancel:${sourceSimulationId}:${jobId}:stop-pending`,
          );
        }
        if (!monitorAlreadyCommittedTerminal) notifyStopPending();
        return true;
      }

      settleTerminalJob('cancelled');
      return true;
    } catch (err) {
      // A timeout/conflict can arrive after the backend has already reconciled
      // the Job. Read once before surfacing a failure so an authoritative
      // terminal state releases Run without asking the user to retry Stop.
      try {
        const reconciledJob = await getJob(jobId, { sync: false });
        if (isTerminalJobStatus(reconciledJob.status)) {
          if (sourceSimulationId) {
            void refreshSimulationListForTerminalJob(sourceSimulationId, jobId, reconciledJob.status);
          }
          settleTerminalJob(reconciledJob.status, reconciledJob);
          return true;
        }
      } catch {
        // Preserve the original cancellation error when reconciliation is not
        // available; a read failure is not evidence that cancellation failed.
      }

      const normalized = normalizeApiError(err);
      const errorTag = ` (${normalized.code}${normalized.status ? ` · HTTP ${normalized.status}` : ''})`;
      setWorkflow(prev => prev.simulationId === sourceSimulationId
        && prev.jobId === jobId
        ? {
            ...prev,
            error: normalized.userMessage,
            errorDetails: toWorkflowErrorDetails(err),
            currentStep: prev.currentStep || normalized.userTitle,
          }
        : prev);
      toast({
        title: '잡 취소 실패',
        description: `백엔드에 취소 요청이 도달하지 못했거나 처리되지 않았습니다${errorTag}. 잠시 후 다시 시도해주세요.`,
        variant: 'destructive',
      });
      return false;
    } finally {
      endBackendAction(actionGeneration);
    }
  }, [
    beginBackendAction,
    stopJobMonitoring,
    endBackendAction,
    notifyStopPending,
    requestJobCancellation,
    refreshSimulationListForTerminalJob,
    refreshTerminalJob,
    statusLabels,
    t,
    toast,
    workflow.simulationId,
  ]);

  const renameJobById = useCallback(async (
    jobId: string,
    title: string,
  ): Promise<string> => {
    const updated = await updateJobTitle(jobId, { title });
    return updated.title;
  }, []);

  const handleSelectResult = useCallback((result: ResultSummary) => {
    jobSelectionGenerationRef.current += 1;
    const currentVisualizationResultId = workflow.visualizationResultId
      ?? visualizationPreparationState.resultId;
    if (
      currentVisualizationResultId
      && currentVisualizationResultId !== result.resultId
    ) {
      visualizationDetailRequestGenerationRef.current += 1;
      backendActionGenerationRef.current += 1;
      pendingActionRef.current = null;
      resultTabVisualizationLoadAttemptRef.current = null;
      setPendingAction(null);
      resetVisualizationPreparationState();
      resetVisualizationViewState();
      setWorkflow(prev => ({
        ...prev,
        stage: prev.stage === 'visualizing' || prev.stage === 'ready'
          ? 'completed'
          : prev.stage,
        visualizationResultId: null,
        visualizationStatus: null,
        fieldsAvailable: [],
        error: null,
        errorDetails: null,
      }));
    }

    setSelectedJobId(result.jobId);
    setJobResultSyncFeedback(null);
    setSelectedResultSummary(result);
    setSelectedResultDetail(current => (
      current?.resultId === result.resultId ? current : null
    ));
    setSelectedResultField(null);
    setWorkbenchTab('results');
  }, [
    resetVisualizationPreparationState,
    resetVisualizationViewState,
    visualizationPreparationState.resultId,
    workflow.visualizationResultId,
  ]);

  const selectJobForCurrentSimulation = useCallback(async (
    jobId: string,
    simulationId: string,
  ) => {
    const selectionGeneration = jobSelectionGenerationRef.current + 1;
    jobSelectionGenerationRef.current = selectionGeneration;
    setSelectedJobId(jobId);
    setWorkbenchTab('results');
    jobListUserRefreshSequenceRef.current += 1;
    void jobResultsRef.current.refreshJobsAfterMutation(
      `job-selection:${simulationId}:${jobId}:${jobListUserRefreshSequenceRef.current}`,
    );

    const existingResult = jobResultsRef.current.results?.find(
      result => result.jobId === jobId,
    ) ?? null;
    if (existingResult) {
      handleSelectResult(existingResult);
      return;
    }

    setSelectedResultSummary(null);
    setSelectedResultDetail(null);
    setSelectedResultField(null);
    setJobResultSyncFeedback({ jobId, state: 'syncing' });

    const { result, snapshot } = await jobResultsRef.current.syncResultForJob(jobId);
    if (
      jobSelectionGenerationRef.current !== selectionGeneration
      || sidebarWorkflowIdentityRef.current.simulationId !== simulationId
    ) return;

    if (result) {
      handleSelectResult(result);
      return;
    }

    if (!snapshot) {
      setJobResultSyncFeedback({ jobId, state: 'error' });
      toast({
        title: t('simulation2.jobResults.syncFailedToastTitle'),
        description: t('simulation2.jobResults.syncFailedToastDescription'),
        variant: 'destructive',
      });
      return;
    }

    setJobResultSyncFeedback({ jobId, state: 'empty' });
    toast({
      title: t('simulation2.jobResults.syncNoResultToastTitle'),
      description: t('simulation2.jobResults.syncNoResultToastDescription'),
    });
  }, [handleSelectResult, t, toast]);

  const handleSelectJobFromResultList = useCallback((job: JobSummary) => {
    if (!workflow.simulationId) return;
    void selectJobForCurrentSimulation(job.jobId, workflow.simulationId);
  }, [selectJobForCurrentSimulation, workflow.simulationId]);

  // ---------- Open visualization for a result with visualization files ----------
  // Result 탭 자동 로딩과 명시적 action은 같은 direct VTK 진입 경계를 사용한다.
  // 자동 로딩은 Result metadata와 field만 확인하고 viewer 하위 탭을 강제로 열지 않는다.
  const openResultVisualization = useCallback(async (
    result: ResultSummary,
    preferredFieldOverride?: string | null,
    options: OpenVisualizationOptions = {},
  ) => {
    if (options.isCurrent?.() === false) return;
    const actionGeneration = beginVisualizationAction();
    if (actionGeneration === null) return;
    const visualizationIdentity = sidebarWorkflowIdentityRef.current;
    if (visualizationIdentity.simulationId && options.selectOwningJob !== false) {
      setVisualizationJobTargetSelection({
        chatSessionId: visualizationIdentity.chatSessionId,
        simulationId: visualizationIdentity.simulationId,
        jobId: result.jobId,
      });
    }

    try {
      setWorkflow(prev => ({
        ...prev,
        visualizationResultId: result.resultId,
        visualizableResultId: result.resultId,
        visualizationAvailability: 'available',
        visualizationStatus: prev.visualizationResultId === result.resultId
          ? prev.visualizationStatus : null,
        error: null,
        errorDetails: null,
      }));
      const preferredField = preferredFieldOverride ?? (
        selectedResultSummary?.resultId === result.resultId
          ? selectedResultField
          : null
      );
      const knownDetail = selectedResultDetail?.resultId === result.resultId
        ? selectedResultDetail
        : null;
      const detail = await openDirectVisualizationRef.current?.(
        result.resultId,
        preferredField,
        knownDetail,
        options,
      );
      if (!detail || options.isCurrent?.() === false) return;
      setSelectedResultSummary(result);
      setSelectedResultDetail(detail);
      if (options.activateVisualizationView !== false) {
        setWorkbenchTab('results');
      }
    } finally {
      endBackendAction(actionGeneration);
    }
  }, [
    beginVisualizationAction,
    endBackendAction,
    selectedResultDetail,
    selectedResultField,
    selectedResultSummary?.resultId,
  ]);

  const notifyWorkspaceJobUnavailable = useCallback(() => {
    toast({ title: t('simulation2.sidebar.jobUnavailable'), variant: 'destructive' });
  }, [t, toast]);
  const viewedWorkspaceJobId = useWorkspaceJobNavigation({
    request: sidebarVisualizationRequest,
    setRequest: setSidebarVisualizationRequest,
    sessionId: workflow.chatSessionId,
    simulationId: workflow.simulationId,
    jobIds: visualizationJobOptionIds,
    hasJobsSnapshot: currentJobsSnapshot?.simulationId === workflow.simulationId,
    isRestoring: isSessionRestoring,
    activeTab: workbenchTab,
    targetJobId: visualizationJobTargetId,
    onSelectJob: handleVisualizationJobTargetChange,
    onUnavailableJob: notifyWorkspaceJobUnavailable,
  });

  // ---------- Sync editable params from workflow ----------
  useEffect(() => {
    if (!workflow.simulationId || isEditing) return;

    const nextEditableParams = getEditableCanonicalSimulationParameters(workflow.parameters);
    if (!nextEditableParams) {
      appliedEditableParamsRef.current = null;
      setEditableParams(null);
      setIsEditing(false);
      return;
    }

    appliedEditableParamsRef.current = cloneEditableParams(nextEditableParams);
    const persistedDraft = getParameterDraft(workflow.simulationId);
    const history = chatParameterHistoryRef.current;
    const latestReceipt = history?.sessionId === workflow.chatSessionId
      ? getLatestAppliedChatMessage(history.items, workflow.simulationId) : null;
    const canRestoreDraft = !!persistedDraft
      && !isParameterDraftSupersededByChat(persistedDraft, latestReceipt)
      && persistedDraft.params.parameterDictionaryVersion
        === nextEditableParams.parameterDictionaryVersion
      && persistedDraft.params.inputTemplate === nextEditableParams.inputTemplate
      && persistedDraft.params.alloyType === nextEditableParams.alloyType
      && haveSameManualParameterIdentities(
        persistedDraft.params.parameters,
        nextEditableParams.parameters,
      );

    if (!persistedDraft || !canRestoreDraft) {
      if (persistedDraft) clearParameterDraft(workflow.simulationId);
      setEditableParams(nextEditableParams);
      setIsEditing(false);
      return;
    }

    if (!persistedDraft.params.inputTemplate) {
      const restoredParams = cloneEditableParams(persistedDraft.params);
      const restoredIsDirty = !areEditableParamsEqual(restoredParams, nextEditableParams);
      setEditableParams(restoredParams);
      setIsEditing(restoredIsDirty);
      if (!restoredIsDirty) clearParameterDraft(workflow.simulationId);
      return;
    }

    let cancelled = false;
    setIsParameterDraftHydrating(true);
    void loadSimulationInputTemplate(persistedDraft.params.inputTemplate, workflow.simulationId, nextEditableParams)
      .then((template) => {
        if (cancelled) return;

        setActiveTemplateDetail(template);
        if (!matchesCurrentPreviewTemplate(nextEditableParams, template)
          || !matchesCurrentPreviewTemplate(persistedDraft.params, template)) {
          // Keep both the saved values and the unverified local draft. A live
          // template response is not authorization to replace either with defaults.
          setEditableParams(nextEditableParams);
          setIsEditing(false);
          return;
        }
        const restoredParams = cloneEditableParams(persistedDraft.params);
        const restoredIsDirty = !areEditableParamsEqual(restoredParams, nextEditableParams);

        setEditableParams(restoredParams);
        setIsEditing(restoredIsDirty);
        if (!restoredIsDirty) clearParameterDraft(workflow.simulationId);
      })
      .catch(() => {
        if (cancelled) return;
        // Keep the unverified draft in storage for a later retry, but never hydrate it.
        setEditableParams(nextEditableParams);
        setIsEditing(false);
      })
      .finally(() => {
        if (!cancelled) setIsParameterDraftHydrating(false);
      });

    return () => {
      cancelled = true;
      setIsParameterDraftHydrating(false);
    };
  }, [
    getParameterDraft,
    clearParameterDraft,
    catalogRefreshRevision,
    loadSimulationInputTemplate,
    workflow.simulationId,
    workflow.chatSessionId,
    workflow.parameters,
    isEditing,
  ]);

  useEffect(() => {
    if (!isEditing || !editableParams) return;

    setParameterDraft(
      workflow.simulationId,
      cloneEditableParams(editableParams),
      chatParameterHistoryRef.current?.sessionId === workflow.chatSessionId
        ? getLatestAppliedChatMessage(chatParameterHistoryRef.current.items, workflow.simulationId)?.messageId ?? null
        : undefined,
    );
  }, [
    editableParams,
    isEditing,
    setParameterDraft,
    workflow.simulationId,
    workflow.chatSessionId,
  ]);

  useEffect(() => {
    if (!editableParams?.inputTemplate || manualInputTemplates.length > 0) return;

    let cancelled = false;
    const requestRevision = catalogRequestRevisionRef.current;
    void loadSimulationInputTemplates()
      .then((response) => {
        if (
          !cancelled
          && catalogRequestRevisionRef.current === requestRevision
        ) setManualInputTemplates(response.templates);
      })
      .catch(() => {
        // Existing saved parameters remain editable even if the selector list is unavailable.
      });

    return () => { cancelled = true; };
  }, [
    catalogRefreshRevision,
    editableParams?.inputTemplate,
    loadSimulationInputTemplates,
    manualInputTemplates.length,
  ]);

  // TDB 선택은 수동 파라미터 화면에서 고르는 Job 제출 옵션이므로 공식 template 이
  // 선택된 시점부터 catalog 를 미리 조회한다.
  useEffect(() => {
    const isTdbSelectionReachable = !!editableParams?.inputTemplate;
    if (!isTdbSelectionReachable || thermodynamicDatabases.length > 0) return;

    let cancelled = false;
    const requestRevision = catalogRequestRevisionRef.current;
    setIsLoadingThermodynamicDatabases(true);
    setThermodynamicDatabaseError(null);
    void loadThermodynamicDatabases()
      .then((response) => {
        if (cancelled || catalogRequestRevisionRef.current !== requestRevision) return;
        setThermodynamicDatabases(response.tdbFiles);
        setIsLoadingThermodynamicDatabases(false);
      })
      .catch((catalogError) => {
        // TDB 선택은 optional 이므로 catalog 실패가 기본 실행을 막지 않는다.
        if (cancelled || catalogRequestRevisionRef.current !== requestRevision) return;
        setThermodynamicDatabaseError(normalizeApiError(catalogError).userMessage);
        setIsLoadingThermodynamicDatabases(false);
      });

    return () => {
      cancelled = true;
      setIsLoadingThermodynamicDatabases(false);
    };
  }, [
    catalogRefreshRevision,
    editableParams?.inputTemplate,
    loadThermodynamicDatabases,
    thermodynamicDatabases.length,
  ]);

  const selectedTemplateSimulationId = getStoredTemplateSimulationId(
    editableParams, workflow.parameters, workflow.simulationId,
  );
  const isSavedTemplateSyncPending = !!workflow.simulationId && !isEditing
    && !!getEditableCanonicalSimulationParameters(workflow.parameters)
    && selectedTemplateSimulationId === null;
  const selectedTemplateIsCurrent = !isSavedTemplateSyncPending && !!activeTemplateDetail && !!editableParams
    && matchesCurrentPreviewTemplate(editableParams, activeTemplateDetail);
  const currentTemplateDetail = selectedTemplateIsCurrent ? activeTemplateDetail : null;

  const resolvedExecutionTdbFile = resolveExecutionTdbFile(
    selectedTdbFile, workflow.executionPreparation, workflow.parameters.tdbFile, currentTemplateDetail?.tdbFile ?? null,
  );
  const isExecutionTdbUnresolved = resolvedExecutionTdbFile === undefined;
  const effectiveExecutionTdbFile = resolvedExecutionTdbFile ?? null;
  const effectiveCapabilitiesTdbFile = (
    workbenchTab === 'chat' || workbenchTab === 'parameters'
  )
    ? effectiveExecutionTdbFile
    : null;

  useEffect(() => {
    if (!effectiveCapabilitiesTdbFile) return;

    let cancelled = false;
    const requestRevision = catalogRequestRevisionRef.current;
    setThermodynamicDatabaseCapabilities(null);
    setIsLoadingThermodynamicDatabaseCapabilities(true);
    setThermodynamicDatabaseCapabilitiesError(null);
    void loadThermodynamicDatabaseCapabilities(effectiveCapabilitiesTdbFile)
      .then((response) => {
        if (cancelled || catalogRequestRevisionRef.current !== requestRevision) return;
        setThermodynamicDatabaseCapabilities(response);
        setIsLoadingThermodynamicDatabaseCapabilities(false);
      })
      .catch((capabilitiesError) => {
        if (cancelled || catalogRequestRevisionRef.current !== requestRevision) return;
        setThermodynamicDatabaseCapabilitiesError(
          normalizeApiError(capabilitiesError).userMessage,
        );
        setIsLoadingThermodynamicDatabaseCapabilities(false);
      });

    return () => {
      cancelled = true;
      setIsLoadingThermodynamicDatabaseCapabilities(false);
    };
  }, [
    catalogRefreshRevision,
    effectiveCapabilitiesTdbFile,
    loadThermodynamicDatabaseCapabilities,
  ]);

  // 다른 simulation 으로 전환하면 이전 실행에서 고른 TDB 가 새 실행에 조용히 적용되지 않게 비운다.
  // 최초 저장으로 수동 draft 에 id 가 생기는 `null -> id` 전환은 같은 작업의 연속이므로 유지한다.
  useEffect(() => {
    const previousSimulationId = tdbSelectionSimulationIdRef.current;
    tdbSelectionSimulationIdRef.current = workflow.simulationId;
    if (previousSimulationId && previousSimulationId !== workflow.simulationId) {
      setSelectedTdbFile(undefined);
    }
  }, [workflow.simulationId]);

  // Saved drafts use their server-verified template; new choices use the live catalog.
  useEffect(() => {
    if (isSavedTemplateSyncPending) return;
    const inputTemplate = editableParams?.inputTemplate ?? null;
    if (!inputTemplate) {
      setActiveTemplateDetail(null);
      return;
    }
    if (selectedTemplateIsCurrent) return;

    let cancelled = false;
    const requestRevision = catalogRequestRevisionRef.current;
    void loadSimulationInputTemplate(inputTemplate, selectedTemplateSimulationId, {
      parameterDictionaryVersion: editableParams?.parameterDictionaryVersion ?? null,
      inputTemplateVersion: editableParams?.inputTemplateVersion ?? null,
    })
      .then((template) => {
        if (cancelled || catalogRequestRevisionRef.current !== requestRevision) return;
        setActiveTemplateDetail(template);
        setEditableParams(current => {
          if (!current) return current;
          const resolved = applyTemplateActualInputNames(current, template);
          if (appliedEditableParamsRef.current) {
            appliedEditableParamsRef.current = applyTemplateActualInputNames(
              appliedEditableParamsRef.current,
              template,
            );
          }
          return resolved;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setInputPreviewErrorDetails({
          code: 'INPUT_TEMPLATE_UNAVAILABLE',
          message: '최신 입력 템플릿을 확인할 수 없습니다. 다시 시도해 주세요.',
        });
      });

    return () => { cancelled = true; };
  }, [
    catalogRefreshRevision,
    editableParams?.inputTemplate,
    editableParams?.parameterDictionaryVersion,
    editableParams?.inputTemplateVersion,
    loadSimulationInputTemplate,
    isSavedTemplateSyncPending,
    selectedTemplateSimulationId,
    selectedTemplateIsCurrent,
  ]);

  // ---------- Render AA_PFM_input.TXT preview ----------
  useEffect(() => {
    const simulationId = workflow.simulationId;
    const previewParams = editableParams;
    const currentTemplate = activeTemplateDetail?.inputTemplate === previewParams?.inputTemplate
      ? activeTemplateDetail : null;
    const templateIsCurrent = !!previewParams && !!currentTemplate
      && matchesCurrentPreviewTemplate(previewParams, currentTemplate);
    const requestBody = templateIsCurrent && !isExecutionTdbUnresolved
      ? buildSimulationInputPreviewBody(
        applyTemplateActualInputNames(previewParams, currentTemplate),
        { simulationId, simulationTitle: workflow.simulationTitle, tdbFile: effectiveExecutionTdbFile },
      )
      : null;

    // Preview only the saved canonical snapshot. Unsaved editor values clear
    // the previous output and wait for the existing save flow to complete.
    // Global loading and Job/Simulation status are not renderer inputs, so they
    // must not restart an otherwise identical preview request.
    const savedInputIsComplete = canPreviewSavedSimulationInput(workflow.parameters, workflow.missingFields);
    if (
      !simulationId
      || !savedInputIsComplete
      || isEditing
      || isParameterWorkPending
      || isSavedTemplateSyncPending
    ) {
      setIsInputPreviewLoading(false);
      if (isEditing) setInputPreviewErrorDetails(null);
      if (simulationId && !savedInputIsComplete) {
        setWorkflow(prev => prev.simulationId === simulationId && prev.inputFileContent !== null
          ? { ...prev, inputFileContent: null } : prev);
        clearRecentSimulationFile(simulationId);
      }
      return;
    }
    if (!templateIsCurrent || isExecutionTdbUnresolved) {
      setIsInputPreviewLoading(false);
      setWorkflow(prev => prev.simulationId === simulationId && prev.inputFileContent !== null
        ? { ...prev, inputFileContent: null } : prev);
      clearRecentSimulationFile(simulationId);
      if (currentTemplate && previewParams) {
        setInputPreviewErrorDetails({
          code: 'STALE_INPUT_TEMPLATE',
          message: '저장된 파라미터가 최신 입력 템플릿과 다릅니다. 템플릿을 다시 선택해 입력값을 확인하세요.',
          details: { currentParameterCount: currentTemplate.parameterCount },
        });
      }
      return;
    }
    const ignoredParameterIndex = findIgnoredLatentHeatParameterIndex(previewParams);
    if (ignoredParameterIndex >= 0) {
      setIsInputPreviewLoading(false);
      setWorkflow(prev => prev.simulationId === simulationId && prev.inputFileContent !== null
        ? { ...prev, inputFileContent: null } : prev);
      clearRecentSimulationFile(simulationId);
      setInputPreviewErrorDetails({
        code: 'SIMULATION_INPUT_VALIDATION_ERROR',
        message: 'LATENT_HEAR_FACTOR는 현재 런타임에서 무시됩니다. LATENT_HEAT_FACTOR 값을 확인해 입력하세요.',
        details: { invalidFields: [`parameters.${ignoredParameterIndex}.value`] },
      });
      return;
    }
    if (!requestBody) return;

    let cancelled = false;
    const fetchPreview = async () => {
      setIsInputPreviewLoading(true);
      setInputPreviewErrorDetails(null);
      setWorkflow(prev => prev.inputFileContent === null
        ? prev
        : { ...prev, inputFileContent: null });
      clearRecentSimulationFile(simulationId);

      try {
        const data = await previewSimulationInput(requestBody, { refreshRevision: inputPreviewRefreshKey });
        if (!cancelled && data.preview) {
          setWorkflow(prev => prev.simulationId === simulationId
            ? { ...prev, inputFileContent: data.preview }
            : prev);
          setRecentSimulationFile({
            simulationId,
            fileId: AA_PFM_INPUT_FILENAME,
            name: AA_PFM_INPUT_FILENAME,
            source: 'generated-input',
            content: data.preview,
            metadata: {
              isExecutable: workflow.isExecutable,
              previewSource: 'simulation-input-previews',
              tdbFile: effectiveExecutionTdbFile,
            },
          });
        }
      } catch (previewError: unknown) {
        if (!cancelled) {
          setInputPreviewErrorDetails(toWorkflowErrorDetails(previewError));
        }
      } finally {
        if (!cancelled) setIsInputPreviewLoading(false);
      }
    };

    void fetchPreview();
    return () => { cancelled = true; };
  }, [
    editableParams,
    activeTemplateDetail,
    clearRecentSimulationFile,
    setRecentSimulationFile,
    effectiveExecutionTdbFile,
    isExecutionTdbUnresolved,
    workflow.parameters,
    workflow.simulationId,
    workflow.simulationTitle,
    workflow.isExecutable,
    workflow.missingFields,
    inputPreviewRefreshKey,
    isEditing,
    isParameterWorkPending,
    isSavedTemplateSyncPending,
  ]);

  // ---------- Auto-refresh sidebar lists on workflow transitions ----------
  // 시뮬 생성 / 잡 제출 / 잡 종료 / 결과 산출 등 핵심 전이 시점의 session/simulation
  // 목록 갱신은 이 effect 한 곳에서 소유해 같은 transition의 중복 목록 요청을 막는다.
  useEffect(() => {
    const previous = previousSidebarListTransitionStateRef.current;
    const current = {
      chatSessionId: workflow.chatSessionId,
      simulationId: workflow.simulationId,
      simulationStatus: workflow.simulationStatus,
    };
    previousSidebarListTransitionStateRef.current = current;

    if (!current.chatSessionId || !current.simulationId) return;

    const restoredSidebarState = restoredSidebarStateRef.current;
    if (
      restoredSidebarState
      && restoredSidebarState.chatSessionId === current.chatSessionId
      && restoredSidebarState.simulationId === current.simulationId
      && restoredSidebarState.simulationStatus === current.simulationStatus
    ) {
      restoredSidebarStateRef.current = null;
      return;
    }

    const relationshipChanged = previous.chatSessionId !== current.chatSessionId
      || previous.simulationId !== current.simulationId;
    if (skipNextSessionListTransitionRefreshRef.current) {
      skipNextSessionListTransitionRefreshRef.current = false;
    } else if (relationshipChanged) {
      setSessionListRefreshKey(k => k + 1);
    }
    if (
      relationshipChanged
      || previous.simulationStatus !== current.simulationStatus
    ) {
      if (
        !relationshipChanged
        && current.simulationId
        && workflow.jobId
        && isTerminalJobStatus(workflow.jobStatus)
      ) {
        void refreshSimulationListForTerminalJob(
          current.simulationId,
          workflow.jobId,
          workflow.jobStatus,
        );
      } else {
        setSimulationListRefreshKey(k => k + 1);
      }
    }
  }, [
    refreshSimulationListForTerminalJob,
    workflow.chatSessionId,
    workflow.jobId,
    workflow.jobStatus,
    workflow.simulationId,
    workflow.simulationStatus,
  ]);
  useEffect(() => {
    const previous = previousJobResultRefreshStateRef.current;
    const current = {
      simulationId: workflow.simulationId,
      jobId: workflow.jobId,
      jobStatus: workflow.jobStatus,
    };
    previousJobResultRefreshStateRef.current = current;

    if (previous.simulationId !== current.simulationId) return;
    if (
      previous.jobId === current.jobId
      && previous.jobStatus === current.jobStatus
    ) return;

    if (skipNextJobListTransitionRefreshRef.current) {
      skipNextJobListTransitionRefreshRef.current = false;
      return;
    }

    const currentJobAlreadyInSnapshot = currentJobsSnapshot?.simulationId === current.simulationId
      && currentJobsSnapshot.items.some(job => (
        job.jobId === current.jobId && job.status === current.jobStatus
      ));
    if (currentJobAlreadyInSnapshot) return;

    void refreshSimulationJobsAfterMutation(
      `job-transition:${current.simulationId}:${current.jobId}:${current.jobStatus}`,
    );
  }, [
    currentJobsSnapshot,
    refreshSimulationJobsAfterMutation,
    workflow.simulationId,
    workflow.jobId,
    workflow.jobStatus,
  ]);

  // ---------- Cleanup ----------
  useEffect(() => {
    return () => {
      visualizationDetailRequestGenerationRef.current += 1;
      runOperationGenerationRef.current += 1;
      backendActionGenerationRef.current += 1;
      sessionOperationGenerationRef.current += 1;
      cleanupActiveResources();
    };
  }, [cleanupActiveResources]);

  // ---------- Stop / Cancel ----------
  const stopWorkflow = useCallback(async () => {
    const identity = sidebarWorkflowIdentityRef.current;
    if (
      !identity.jobId
      || !isCancellableJobStatus(identity.jobStatus)
      || isJobCancellationPending(identity.jobStatus, identity.cancelRequested)
    ) return true;
    return cancelJobById(identity.jobId, identity.simulationId);
  }, [cancelJobById]);

  // ---------- Load Result metadata and open the direct VTK renderer ----------
  const openDirectVisualization = useDirectVisualizationPreparation({
    workflow, selectedResultField, visualizationDetailRequestGenerationRef,
    sidebarWorkflowIdentityRef, visualizationPaneTimestepsRef, setWorkflow,
    setVisualizationPreparationState, setVisualizationPaneTimesteps, setSelectedResultField,
    setVisualizationPaneFields, clearVisualizationPaneDerivedState, loadResultDetail,
    setWorkbenchTab, statusLabels: { visualizing: statusLabels.visualizing, ready: statusLabels.ready }, t,
  });


  // ---------- Mirror startJobMonitoring / direct visualization into refs ----------
  // restore useEffect 와 openResultVisualization 핸들러가 후술 함수를 호출할 수 있게 함수 정의 직후 ref 갱신.
  useEffect(() => {
    startJobMonitoringRef.current = startJobMonitoring;
    openDirectVisualizationRef.current = openDirectVisualization;
  }, [startJobMonitoring, openDirectVisualization]);

  // ---------- Submit job ----------
  const submitJob = useCallback(async (
    chatSessionId: string,
    simulationId: string,
    metadata: RunJobMetadata,
    runGeneration: number,
  ) => {
    const isCurrentRunRequest = () => (
      runOperationGenerationRef.current === runGeneration
      && sidebarWorkflowIdentityRef.current.chatSessionId === chatSessionId
      && sidebarWorkflowIdentityRef.current.simulationId === simulationId
    );
    if (!isCurrentRunRequest()) return;
    let knownJobIds: string[];
    try {
      const { items: jobsBeforeSubmit } = await readSimulationJobs(simulationId);
      if (!isCurrentRunRequest()) return;
      knownJobIds = jobsBeforeSubmit.map(job => job.jobId);
    } catch (err: unknown) {
      if (!isCurrentRunRequest()) return;
      const normalized = normalizeApiError(err);
      setWorkflow(prev => ({
        ...prev,
        currentStep: normalized.userTitle,
        error: normalized.userMessage,
        errorDetails: toWorkflowErrorDetails(err),
      }));
      return;
    }

    resetVisualizationPreparationState();
    resetVisualizationViewState();
    setWorkflow(prev => ({
      ...prev,
      stage: 'submitting',
      currentStep: statusLabels.submitting,
      error: null,
      errorDetails: null,
      cancelRequested: false,
      visualizationResultId: null,
      visualizableResultId: null,
      visualizationAvailability: 'checking',
      visualizationStatus: null,
    }));
    try {
      const data = await trackJobInputSubmission(simulationId, knownJobIds, () => submitSimulationJob(simulationId, {
        ...(!metadata.autoSubmit ? { title: metadata.title } : {}),
        ...(metadata.executionPreparationId ? { executionPreparationId: metadata.executionPreparationId } : {}),
        ...(metadata.description ? { description: metadata.description } : {}),
        ...(metadata.tdbFile ? { tdbFile: metadata.tdbFile } : {}),
        ...(metadata.mpiNodes.length > 0 ? { mpiNodes: metadata.mpiNodes } : {}),
      }, { autoSubmit: metadata.autoSubmit }));
      if (!isCurrentRunRequest()) {
        clearJobSubmissionUncertain(simulationId);
        setSimulationListRefreshKey(k => k + 1);
        setJobResultRefreshKey(k => k + 1);
        return;
      }

      const newWarnings = extractWarnings(data);
      clearJobSubmissionUncertain(simulationId);
      setSelectedResultSummary(null);
      setSelectedResultDetail(null);

      setWorkflow(prev => ({
        ...prev,
        jobId: data.jobId,
        jobStatus: data.status,
        cancelRequested: false,
        visualizationResultId: null,
        visualizableResultId: null,
        visualizationStatus: null,
        stage: 'queued',
        progress: 0,
        currentStep: statusLabels.queued,
        error: null,
        errorDetails: null,
        events: [],
        fieldsAvailable: [],
        warnings: newWarnings,
      }));

      // The active Job has no new result yet; the terminal monitor owns the
      // first result availability read for this submission.
      startJobMonitoring(data.jobId, simulationId);
    } catch (err: unknown) {
      const normalized = normalizeApiError(err);
      const failedBeforeJobCreation = (
        normalized.code === 'LLM_JOB_TITLE_GENERATION_FAILED'
        || normalized.code === 'LLM_JOB_TITLE_UNAVAILABLE'
      );
      const shouldReconcileSubmission = !failedBeforeJobCreation && (
        (
          normalized.status !== undefined
          && AMBIGUOUS_CREATE_HTTP_STATUSES.has(normalized.status)
        )
        || normalized.category === 'upstream'
        || (normalized.category === 'unknown' && normalized.status === undefined)
      );
      if (!isCurrentRunRequest()) {
        if (shouldReconcileSubmission) {
          markJobSubmissionUncertain(simulationId, knownJobIds);
        }
        setSimulationListRefreshKey(k => k + 1);
        setJobResultRefreshKey(k => k + 1);
        return;
      }
      const isValidation = normalized.category === 'validation';
      if (normalized.category === 'conflict') {
        // Job creation conflicts are canonical/snapshot precondition failures,
        // not evidence that an already-active Job owns this failed request.
        // Refresh only the parent snapshot and preserve the selected Job.
        try {
          const simulationEventRevision = getSimulationEventRevision();
          const latestSimulation = await getSimulation(simulationId);
          if (!isCurrentRunRequest()) {
            setSimulationListRefreshKey(k => k + 1);
            setJobResultRefreshKey(k => k + 1);
            return;
          }
          const hasNewerSimulationEvent =
            getSimulationEventRevision() !== simulationEventRevision;
          setWorkflow(prev => {
            if (prev.simulationId !== simulationId) return prev;
            if (hasNewerSimulationEvent) {
              return {
                ...prev,
                currentStep: normalized.userTitle,
                error: normalized.userMessage,
                errorDetails: toWorkflowErrorDetails(err),
              };
            }
            const parentStage = mapSimulationStageToWorkflowStage(latestSimulation.status);
            const reconciledStage = prev.jobStatus
              ? mapJobStatusToWorkflowStage(prev.jobStatus, parentStage)
              : parentStage;
            return {
              ...prev,
              simulationTitle: latestSimulation.title,
              simulationStatus: latestSimulation.status,
              parameters: latestSimulation.parameters,
              isExecutable: latestSimulation.isExecutable,
              executionPreparation: latestSimulation.executionPreparation,
              missingFields: latestSimulation.missingFields || [],
              warnings: extractWarnings(latestSimulation),
              stage: reconciledStage,
              currentStep: normalized.userTitle,
              error: normalized.userMessage,
              errorDetails: toWorkflowErrorDetails(err),
            };
          });
          setIsEditing(false);
        } catch {
          if (isCurrentRunRequest()) {
            setWorkflow(prev => prev.simulationId === simulationId
              ? {
                  ...prev,
                  stage: 'failed',
                  currentStep: normalized.userTitle,
                  error: normalized.userMessage,
                  errorDetails: toWorkflowErrorDetails(err),
                }
              : prev);
          }
        }
        return;
      }
      if (shouldReconcileSubmission) {
        markJobSubmissionUncertain(simulationId, knownJobIds);
        let reconciledAttempt: JobSummary | null = null;
        try {
          const jobs = await readSimulationJobs(simulationId);
          if (!isCurrentRunRequest()) {
            setSimulationListRefreshKey(k => k + 1);
            setJobResultRefreshKey(k => k + 1);
            return;
          }
          const knownJobIdSet = new Set(knownJobIds);
          reconciledAttempt = pickLatestJob(
            jobs.items.filter(job => !knownJobIdSet.has(job.jobId)),
          ) ?? null;
        } catch {
          // The original create remains ambiguous. A failed read must never trigger another POST.
        }
        if (!isCurrentRunRequest()) {
          setSimulationListRefreshKey(k => k + 1);
          setJobResultRefreshKey(k => k + 1);
          return;
        }

        const uncertainMessage = t('simulation2.job.submissionUncertain');
        const uncertaintyDetails = {
          code: normalized.code,
          message: normalized.message,
          status: normalized.status,
          details: {
            operation: 'submitSimulationJob',
            retryable: false,
            failureCategory: 'submission_result_uncertain',
            actionGuide: uncertainMessage,
          },
        };
        if (reconciledAttempt) {
          pendingJobRestoreRef.current = null;
          if (reconciledAttempt.status !== 'submitted') {
            clearJobSubmissionUncertain(simulationId);
          }
          const activeStage = mapJobStatusToWorkflowStage(reconciledAttempt.status, 'queued');
          const remainsUncertain = reconciledAttempt.status === 'submitted';
          setWorkflow(prev => ({
            ...prev,
            jobId: reconciledAttempt.jobId,
            jobStatus: reconciledAttempt.status,
            cancelRequested: false,
            stage: activeStage,
            currentStep: remainsUncertain
              ? uncertainMessage
              : statusLabels[activeStage] || '',
            error: remainsUncertain ? uncertainMessage : null,
            errorDetails: remainsUncertain ? uncertaintyDetails : null,
          }));
          if (isActiveJobStatus(reconciledAttempt.status)) {
            startJobMonitoring(reconciledAttempt.jobId, simulationId);
          } else {
            void refreshSimulationListForTerminalJob(
              simulationId,
              reconciledAttempt.jobId,
              reconciledAttempt.status,
            );
            refreshTerminalJob(reconciledAttempt.jobId, simulationId);
          }
        } else {
          pendingJobRestoreRef.current = {
            kind: 'uncertain',
            chatSessionId: sidebarWorkflowIdentityRef.current.chatSessionId,
            simulationId,
            restoredStage: 'queued',
            knownJobIds,
          };
          skipNextJobListTransitionRefreshRef.current = true;
          setWorkflow(prev => ({
            ...prev,
            jobId: null,
            jobStatus: 'submitted',
            stage: 'queued',
            currentStep: uncertainMessage,
            error: uncertainMessage,
            errorDetails: uncertaintyDetails,
          }));
        }
        return;
      }

      // Only validation rooted at the canonical parameter body belongs to the
      // editor. Top-level Job DTO errors are execution-request failures and must
      // not make transport fields look like simulation parameters.
      const isParameterValidation = isParameterBodyValidationError(err);
      const submissionFailureMessage = isParameterValidation
        ? `작업 제출 실패: ${normalized.message} 입력 템플릿이 최신이 아닐 수 있습니다. 파라미터를 다시 확인하고 저장한 뒤 실행해주세요.`
        : isValidation
          ? `작업 제출 요청 실패: ${normalized.message}`
          : `작업 제출 실패: ${normalized.message}`;
      const submissionErrorDetails = {
        ...toWorkflowErrorDetails(err),
        message: submissionFailureMessage,
      };

      setWorkflow(prev => ({
        ...prev,
        stage: isParameterValidation ? 'draft' : 'failed',
        error: submissionFailureMessage,
        errorDetails: submissionErrorDetails,
        currentStep: isParameterValidation
          ? '수정이 필요한 파라미터가 있습니다'
          : isValidation
            ? '작업 제출 요청을 확인해 주세요'
            : statusLabels.failed,
      }));
      if (isParameterValidation) {
        setIsEditing(true);
      }
    }
  }, [
    clearJobSubmissionUncertain,
    getSimulationEventRevision,
    resetVisualizationPreparationState,
    readSimulationJobs,
    markJobSubmissionUncertain,
    refreshSimulationListForTerminalJob,
    refreshTerminalJob,
    resetVisualizationViewState,
    startJobMonitoring,
    statusLabels,
    t,
  ]);

  // ---------- Main workflow: send message ----------
  // Submission uncertainty locks duplicate Job creation, not chat transport.
  // The API's simulation CAS remains authoritative for whether an LLM candidate
  // may update the linked draft while that execution is being reconciled.
  const hasExecutionOwnedChatState = isJobSubmissionUncertain
    || isWorkflowJobActive(workflow.jobStatus, workflow.stage);
  const chatStateSessionId = workflow.chatSessionId
    ?? (isSessionRestoring ? initialSessionId : null);
  const isCurrentSessionChatMessagePending = !!chatStateSessionId
    && chatMessagePendingSessionIds.has(chatStateSessionId);
  const hasCurrentSessionServerPendingMessage = !!chatStateSessionId
    && serverPendingChatSessionIds.has(chatStateSessionId);
  const hasPendingUserMessage = messages.some(message => (
    message.role === 'user'
    && (
      message.processingStatus === 'pending'
      || message.deliveryStatus === 'sending'
    )
  ));
  const shouldShowAssistantPending = isCurrentSessionChatMessagePending
    || hasCurrentSessionServerPendingMessage
    || hasPendingUserMessage;
  const shouldObserveChatCompletion = isCurrentSessionChatMessagePending
    || hasCurrentSessionServerPendingMessage
    || messages.some(message => message.processingStatus === 'pending');
  const shouldObserveChatCompletionRef = useRef(shouldObserveChatCompletion);
  shouldObserveChatCompletionRef.current = shouldObserveChatCompletion;
  const hasBlockingServerPendingMessage = messages.some(message => (
    message.role === 'user'
    && message.processingStatus === 'pending'
    && !message.processingTimedOut
  ));
  const isChatSessionSelectionTransition = workflow.chatSessionId !== initialSessionId;
  const isCurrentChatMessageHistoryReady = !workflow.chatSessionId
    || chatMessageHistoryReadySessionId === workflow.chatSessionId;
  const isCurrentSessionDeletePending = !!workflow.chatSessionId
    && isSessionDeletePending
    && (
      optimisticallyDeletingSessionId === workflow.chatSessionId
      || bulkDeletingSessionIds.has(workflow.chatSessionId)
    );
  const isChatSendBlocked = isSessionRestoring
    || isChatSessionSelectionTransition
    || !isCurrentChatMessageHistoryReady
    || isParameterWorkPending
    || isCurrentSessionChatMessagePending
    || hasBlockingServerPendingMessage
    || (
      isEditing
      && !hasExecutionOwnedChatState
    )
    || isRunRequestPending
    || isRunReviewVerifying
    || isCurrentSessionDeletePending
    || workflow.stage === 'submitting';
  const reviewedReference = useReviewedReferenceSelection(workflow.chatSessionId, workbenchTab !== 'results');
  const sendMessage = async (messageContent?: string, explicitResearchReview?: ResearchDraftReviewRequest) => {
    const content = messageContent || input.trim();
    const researchDraftReview = explicitResearchReview ?? (restoredResearchReview?.sessionId === workflow.chatSessionId
      && restoredResearchReview.epoch === getAuthSessionEpoch() && restoredResearchReview.content === content ? restoredResearchReview.request : undefined);
    if (
      !content
      || chatSendLockTokenRef.current !== null
      || isChatMessagePending
      || isChatSendBlocked
    ) return;
    // Freeze the completed render, not the moving slider, before any async work.
    const displayedFrame = !researchDraftReview && workbenchTab === 'results'
      ? renderedResultFramesRef.current.get(activeVisualizationPaneIndex)
      : undefined;
    const resultContext = displayedFrame?.resultId === workflow.visualizationResultId
      ? { ...displayedFrame }
      : undefined;
    if (!researchDraftReview && workbenchTab === 'results' && workflow.visualizationResultId && !resultContext) {
      toast({ title: '분석할 원본 필드를 선택해 주세요',
        description: '원본 필드가 표시된 뒤 질문해 주세요. 이전 캐시나 파생 필드라면 새로고침하거나 원본 필드로 전환해 주세요. 일반 시뮬레이션 질문은 채팅 탭에서 계속할 수 있습니다.' });
      return;
    }
    const referenceSelection = researchDraftReview ? undefined : reviewedReference.selection;
    const researchSelection = researchDraftReview ? undefined : reviewedReference.research.selection;
    const chatSendLockToken = Symbol('chat-send');
    chatSendLockTokenRef.current = chatSendLockToken;
    const operationGeneration = sessionOperationGenerationRef.current;
    const isCurrentSessionOperation = () => (
      sessionOperationGenerationRef.current === operationGeneration
    );
    const initialChatSessionId = workflow.chatSessionId;
    let activeChatSessionId = workflow.chatSessionId;
    const isActiveChatSessionRequested = () => (
      requestedChatSessionIdRef.current === activeChatSessionId
    );
    const scheduleFreshActiveChatSessionRefresh = () => {
      if (!activeChatSessionId || !isActiveChatSessionRequested()) return;
      if (isSessionRestoringRef.current) {
        deferredChatSessionRefreshRef.current = {
          sessionId: activeChatSessionId,
          reconcileCompletedChat: false,
        };
      } else {
        void refreshCurrentSessionForWorkbenchRef.current();
      }
    };
    let releaseSessionMutationLock = acquireSessionMutationLock(initialChatSessionId);
    const shouldPreserveExecutionForMessage = hasExecutionOwnedChatState;
    let hasMessageReachedBackend = false;
    let hasAttemptedMessageSubmission = false;
    let didRecoverMessageFromHistory = false;
    let simulationListRefreshPending = false;
    const hadTimedOutPendingMessage = messages.some(message => (
      message.role === 'user' && message.processingTimedOut
    ));
    const knownServerMessageIds = new Set(
      messages.flatMap(message => message.id ? [message.id] : []),
    );
    outgoingMessageSequenceRef.current += 1;
    const clientMessageId = `outgoing-${Date.now()}-${outgoingMessageSequenceRef.current}`;
    const outgoingMessageCreatedAt = new Date();
    const pendingChatMessageOperation: PendingChatMessageOperation = {
      clientMessageId,
      content,
      createdAt: outgoingMessageCreatedAt,
      knownServerMessageIds,
      phase: 'sending',
    };

    advanceChatMessageMutationRevision(initialChatSessionId);
    setChatMessageOperationForSession(initialChatSessionId, pendingChatMessageOperation);
    if (!shouldPreserveExecutionForMessage) setError(null);
    setMessages(prev => [...prev, {
      clientId: clientMessageId,
      role: 'user',
      content,
      timestamp: outgoingMessageCreatedAt,
      deliveryStatus: 'sending',
      ...(referenceSelection ? { referenceSelection } : {}),
      ...(researchSelection ? { researchSelection } : {}),
      ...(researchDraftReview ? { researchDraftReviewRequest: researchDraftReview } : {}),
    }]);
    setInput('');
    setIsChatMessagePending(true);
    setWorkflow(prev => (
      shouldPreserveExecutionForMessage || isWorkflowJobActive(prev.jobStatus, prev.stage)
        ? prev
        : { ...prev, error: null, errorDetails: null }
    ));

    try {
      let sessionId = workflow.chatSessionId;

      // Step 1: Create chat session if needed
      if (!sessionId) {
        const title = sanitizeSimulationTitle(content).slice(0, 200);
        setWorkflow(prev => (
          shouldPreserveExecutionForMessage || isWorkflowJobActive(prev.jobStatus, prev.stage)
            ? prev
            : markChatRequestPending(
                prev,
                t('simulation2.status.sessionCreating'),
                true,
              )
        ));

        const sessionData = await createChatSession({ title });
        sessionId = sessionData.sessionId;
        activeChatSessionId = sessionData.sessionId;
        advanceChatMessageMutationRevision(activeChatSessionId);
        setChatMessageOperationForSession(activeChatSessionId, pendingChatMessageOperation);
        releaseSessionMutationLock();
        releaseSessionMutationLock = acquireSessionMutationLock(sessionData.sessionId);
        setSessionListRefreshKey(k => k + 1);
        // Persist the backend session identity in the URL immediately. If the
        // message request fails or the page reloads, this new session remains
        // recoverable instead of becoming an unaddressable sidebar-only item.
        if (isCurrentSessionOperation()) {
          markNewEmptyChatSession(sessionData.sessionId);
          requestedChatSessionIdRef.current = sessionData.sessionId;
          setCurrentChatSession(sessionData);
          setChatMessageHistoryReadySessionId(sessionData.sessionId);
          setWorkflow(prev => ({ ...prev, chatSessionId: sessionId }));
          router.replace(`/simulation2?session=${encodeURIComponent(sessionId)}`);
        }
      }

      // Step 2: Persist the message. A new request returns 202/pending; only a
      // terminal idempotent response can already include the assistant/draft.
      if (isCurrentSessionOperation()) {
        setWorkflow(prev => (
          shouldPreserveExecutionForMessage || isWorkflowJobActive(prev.jobStatus, prev.stage)
            ? prev
            : markChatRequestPending(prev, statusLabels.chatting)
        ));
      }

      hasAttemptedMessageSubmission = true;
      const msgData = await sendChatSessionMessage(sessionId, { content, resultContext,
        ...(referenceSelection ? { referenceSelection } : {}),
        ...(researchSelection ? { researchSelection } : {}),
        ...(researchDraftReview ? { researchDraftReview } : {}),
      });
      reviewedReference.accepted(referenceSelection);
      reviewedReference.research.accepted(researchSelection);
      if (researchDraftReview) setRestoredResearchReview(current => current?.request === researchDraftReview ? null : current);
      hasMessageReachedBackend = true;
      if (isActivePendingChatMessage(msgData.userMessage)) {
        updateChatMessageOperationPhase(sessionId, clientMessageId, 'pending');
      } else {
        clearChatMessageOperationForSession(sessionId, clientMessageId);
      }
      advanceChatMessageMutationRevision(sessionId);
      if (!isCurrentSessionOperation()) {
        setSessionListRefreshKey(k => k + 1);
        if (didChatMessageUpdateSimulationDraft(msgData.simulationDraft)) {
          setSimulationListRefreshKey(k => k + 1);
        }
        scheduleFreshActiveChatSessionRefresh();
        return;
      }
      const normalizedAssistantContent = msgData.assistantMessage
        ? formatAssistantContent(msgData.assistantMessage.content)
        : '';
      // Image-only responses are complete messages even without Markdown text.
      const assistantMessage = msgData.assistantMessage
        ? { ...msgData.assistantMessage, content: normalizedAssistantContent }
        : null;
      if (msgData.assistantMessage?.simulationDraft?.draftUpdateAllowed) {
        const history = chatParameterHistoryRef.current;
        if (history?.sessionId === sessionId) {
          const incomingIds = new Set([msgData.userMessage.messageId, msgData.assistantMessage.messageId]);
          chatParameterHistoryRef.current = { sessionId, items: [
            ...history.items.filter(message => !incomingIds.has(message.messageId)),
            msgData.userMessage, msgData.assistantMessage,
          ] };
        }
        if (pendingAppliedChatReceiptRef.current?.messageId === msgData.assistantMessage.messageId) {
          pendingAppliedChatReceiptRef.current = null;
        }
      }
      setMessages(previous => reconcilePostedChatMessages(
        previous,
        clientMessageId,
        msgData.userMessage,
        assistantMessage,
      ));
      // Every accepted message updates session ordering/last-message metadata.
      // Refresh that list exactly once, independently of simulation identity changes.
      setSessionListRefreshKey(k => k + 1);

      // Update simulation info
      const simulationDraft = msgData.simulationDraft;
      if (simulationDraft) {
        const simId = simulationDraft.simulationId;
        const didUpdateSimulationDraft = didChatMessageUpdateSimulationDraft(simulationDraft);
        simulationListRefreshPending = didUpdateSimulationDraft;
        const executionIdentity = sidebarWorkflowIdentityRef.current;
        const shouldPreserveExecutionWorkflow = shouldPreserveExecutionForMessage
          || isWorkflowJobActive(executionIdentity.jobStatus, executionIdentity.stage);

        if (shouldPreserveExecutionWorkflow) {
          // Chat and Job execution have separate ownership. A successful LLM
          // response must not replace the running/uncertain Job state, but its
          // canonical parent Simulation snapshot still has to reach the editor.
          if (didUpdateSimulationDraft) {
            void refreshCurrentSessionForWorkbenchRef.current({
              includeMessages: false,
              reconcileCompletedChat: true,
            });
          }
          simulationListRefreshPending = false;
        } else {
          if (didUpdateSimulationDraft) {
            clearParameterDraft(simId);
            clearParameterDraft(null);
            clearRecentSimulationFile(simId);
            resetVisualizationPreparationState();
            resetVisualizationViewState();
          }
          // Step 3: Fetch simulation details to check if executable
          const simulationEventRevision = getSimulationEventRevision();
          const simDetail = await getSimulation(simId);
          if (!isCurrentSessionOperation()) return;
          const hasNewerSimulationEvent = (
            sidebarWorkflowIdentityRef.current.simulationId === simId
            && getSimulationEventRevision() !== simulationEventRevision
          );
          if (hasNewerSimulationEvent) {
            if (didUpdateSimulationDraft) {
              clearSupersededParameterErrors();
              setSimulationListRefreshKey(k => k + 1);
              setIsEditing(false);
              setInputPreviewRefreshKey(key => key + 1);
              void refreshCurrentSessionForWorkbenchRef.current({
                includeMessages: false,
                reconcileCompletedChat: true,
              });
            }
            simulationListRefreshPending = false;
            clearChatInputDraft(initialChatSessionId);
            clearChatInputDraft(activeChatSessionId);
            return;
          }
          const simWarnings = extractWarnings(simDetail);
          const previousIdentity = sidebarWorkflowIdentityRef.current;
          const willRefreshSimulationThroughTransition = (
            previousIdentity.chatSessionId !== sessionId
            || previousIdentity.simulationId !== simId
            || previousIdentity.simulationStatus !== simDetail.status
          );

          if (willRefreshSimulationThroughTransition) {
            // The message mutation already refreshed the session list. Let the
            // identity transition refresh only the simulation list.
            skipNextSessionListTransitionRefreshRef.current = true;
          } else if (didUpdateSimulationDraft) {
            setSimulationListRefreshKey(k => k + 1);
          }
          simulationListRefreshPending = false;

          setWorkflow(prev => {
            if (isWorkflowJobActive(prev.jobStatus, prev.stage)) return prev;
            return {
              ...prev,
              chatSessionId: prev.chatSessionId ?? sessionId,
              simulationId: simId,
              simulationTitle: simDetail.title,
              simulationStatus: simDetail.status,
              ...(didUpdateSimulationDraft ? {
                visualizationResultId: null,
                visualizableResultId: null,
                // A newly applied draft cannot have a result for this snapshot.
                visualizationAvailability: 'unavailable' as const,
                visualizationStatus: null,
              } : {}),
              parameters: simDetail.parameters,
              isExecutable: simDetail.isExecutable,
              executionPreparation: simDetail.executionPreparation,
              missingFields: simDetail.missingFields || [],
              warnings: simWarnings,
              // A terminal idempotent 202 can return without writing the LLM candidate.
              // Invalidate the preview only when the canonical draft actually changed.
              inputFileContent: didUpdateSimulationDraft ? null : prev.inputFileContent,
              stage: mapSimulationStageToWorkflowStage(simDetail.status),
              currentStep: didUpdateSimulationDraft
                ? (
                  simDetail.isExecutable
                    ? '파라미터가 준비되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.'
                    : formatMissingFieldReviewMessage(simDetail.missingFields || [])
                )
                : prev.currentStep,
              error: null,
              errorDetails: null,
            };
          });
          if (didUpdateSimulationDraft) {
            // A server write supersedes the local draft; the sync effect hydrates the new snapshot.
            clearSupersededParameterErrors();
            setIsEditing(false);
            // The assistant response is an explicit preview refresh boundary even
            // when the normalized canonical parameter shape compares unchanged.
            setInputPreviewRefreshKey(key => key + 1);
          }
        }
      }

      clearChatInputDraft(initialChatSessionId);
      clearChatInputDraft(activeChatSessionId);
    } catch (err: unknown) {
      advanceChatMessageMutationRevision(activeChatSessionId);
      const isNotSubmitted = !hasAttemptedMessageSubmission
        || err instanceof ChatMessageNotSubmittedError;
      const deliveryError = err instanceof ChatMessageNotSubmittedError ? err.cause : err;
      const normalized = normalizeApiError(deliveryError);
      const errorMsg = normalized.userMessage || t('simulation2.requestErrorFallback');
      updateChatMessageOperationPhase(
        activeChatSessionId,
        clientMessageId,
        isNotSubmitted ? 'failed' : 'uncertain',
        errorMsg,
        isNotSubmitted ? 'not_submitted' : undefined,
      );
      if (
        activeChatSessionId
        && getChatMessageOperationForSession(activeChatSessionId)
          ?.clientMessageId === clientMessageId
      ) {
        setChatInputDraft(activeChatSessionId, content);
      }
      if (!isCurrentSessionOperation()) {
        setSessionListRefreshKey(k => k + 1);
        setSimulationListRefreshKey(k => k + 1);
        if (activeChatSessionId && !isNotSubmitted) {
          const reconciliationMutationRevision =
            chatMessageMutationRevisionsRef.current.get(activeChatSessionId) ?? 0;
          const isOriginalOperationOwner = () => (
            getChatMessageOperationForSession(activeChatSessionId)
              ?.clientMessageId === clientMessageId
          );
          const activeChatDraftKey = getPfmChatDraftKey(activeChatSessionId);
          let restoredDraftReference: { value: string; updatedAt: number } | undefined;
          if (isOriginalOperationOwner()) {
            setChatInputDraft(activeChatSessionId, content);
            restoredDraftReference = usePfmDraftStore.getState()
              .chatInputs[activeChatDraftKey];
          }
          try {
            const { items } = await getChatSessionMessages(activeChatSessionId);
            if (
              (chatMessageMutationRevisionsRef.current.get(activeChatSessionId) ?? 0)
              !== reconciliationMutationRevision
            ) return;
            const ownsOriginalOperation = isOriginalOperationOwner();
            const storedUserMessage = findNewMatchingUserMessage(
              items,
              pendingChatMessageOperation.content,
              pendingChatMessageOperation.knownServerMessageIds,
            );
            reconcileChatSessionMessages(activeChatSessionId, items);
            if (storedUserMessage) {
              didRecoverMessageFromHistory = true;
              const currentDraftReference = usePfmDraftStore.getState()
                .chatInputs[activeChatDraftKey];
              if (
                ownsOriginalOperation
                || (
                  restoredDraftReference !== undefined
                  && currentDraftReference === restoredDraftReference
                )
              ) {
                clearChatInputDraft(activeChatSessionId);
              }
            }
          } catch {
            // Keep the operation in an uncertain state. The pending reconciliation will
            // resolve it against the first successful authoritative read.
          }
        } else if (
          requestedChatSessionIdRef.current === null
          && chatSendLockTokenRef.current === chatSendLockToken
        ) {
          setChatInputDraft(initialChatSessionId, content);
        }
        scheduleFreshActiveChatSessionRefresh();
        return;
      }
      if (simulationListRefreshPending) {
        // The message mutation succeeded but its authoritative detail read did
        // not. Reconcile the affected simulation catalog once.
        setSimulationListRefreshKey(k => k + 1);
      }
      if (!isNotSubmitted && !hasMessageReachedBackend && activeChatSessionId) {
        // A transport error or backend conflict can happen after the user
        // message was stored. Reconcile once before offering a resend.
        setSessionListRefreshKey(key => key + 1);
        const reconciliationMutationRevision =
          chatMessageMutationRevisionsRef.current.get(activeChatSessionId) ?? 0;
        try {
          const { items } = await getChatSessionMessages(activeChatSessionId);
          if (
            (chatMessageMutationRevisionsRef.current.get(activeChatSessionId) ?? 0)
            !== reconciliationMutationRevision
          ) return;
          const storedUserMessage = findNewMatchingUserMessage(
            [...items].reverse(),
            content,
            knownServerMessageIds,
          );

          if (storedUserMessage) {
            hasMessageReachedBackend = true;
            didRecoverMessageFromHistory = true;
          }
          const serverMessages = reconcileChatSessionMessages(activeChatSessionId, items);
          if (!isCurrentSessionOperation()) {
            scheduleFreshActiveChatSessionRefresh();
            return;
          }
          setMessages(previous => mergeRefreshedChatMessages(previous, serverMessages));
        } catch {
          // Keep the optimistic message and pending indicator while delivery
          // remains uncertain. A later successful reconciliation resolves it exactly once.
        }
      }
      if (!isCurrentSessionOperation()) return;
      if (hasMessageReachedBackend) {
        clearChatInputDraft(initialChatSessionId);
        clearChatInputDraft(activeChatSessionId);
      } else {
        setChatInputDraft(activeChatSessionId, content);
        const activeOperation = activeChatSessionId
          ? getChatMessageOperationForSession(activeChatSessionId)
          : undefined;
        const isDeliveryStillUncertain = activeOperation?.clientMessageId === clientMessageId
          && activeOperation.phase === 'uncertain';
        if (!activeChatSessionId || !isDeliveryStillUncertain) {
          updateChatMessageOperationPhase(
            activeChatSessionId,
            clientMessageId,
            'failed',
            errorMsg,
          );
          setMessages(prev => prev.map(message => (
            message.clientId === clientMessageId
              ? { ...message, deliveryStatus: 'failed', deliveryError: errorMsg,
                  deliveryFailureKind: isNotSubmitted ? 'not_submitted' : undefined }
              : message
          )));
        }
      }
      const isMessageDeliveryUncertain = !hasMessageReachedBackend
        && !!activeChatSessionId
        && getChatMessageOperationForSession(activeChatSessionId)?.clientMessageId
          === clientMessageId
        && getChatMessageOperationForSession(activeChatSessionId)?.phase
          === 'uncertain';
      setWorkflow(prev => (
        didRecoverMessageFromHistory
        || isMessageDeliveryUncertain
        || shouldPreserveExecutionForMessage
        || isWorkflowJobActive(prev.jobStatus, prev.stage)
          ? prev
          : isNotSubmitted
          ? { ...prev, stage: workflow.stage, currentStep: workflow.currentStep,
              error: null, errorDetails: null }
          : {
              ...prev,
              stage: 'failed',
              error: errorMsg,
              errorDetails: toWorkflowErrorDetails(deliveryError),
              currentStep: statusLabels.failed,
            }
      ));
    } finally {
      if (hasMessageReachedBackend || didRecoverMessageFromHistory) {
        reviewedReference.accepted(referenceSelection);
        reviewedReference.research.accepted(researchSelection);
      }
      releaseSessionMutationLock();
      if (chatSendLockTokenRef.current === chatSendLockToken) {
        chatSendLockTokenRef.current = null;
      }
      if (isCurrentSessionOperation()) setIsChatMessagePending(false);
      if (
        hadTimedOutPendingMessage
        && hasMessageReachedBackend
        && isCurrentSessionOperation()
      ) {
        // The backend cleans an expired pending predecessor while accepting the
        // next POST. Refresh once so that predecessor converges to server failed.
        void refreshCurrentSessionForWorkbenchRef.current();
      }
    }
  };

  const selectReviewedReference = reviewedReference.select;
  const selectResearchInput = reviewedReference.selectResearch;
  const restoreFailedMessageDraft = useCallback((message: ChatMessage) => {
    selectReviewedReference(message.referenceSelection ?? null);
    selectResearchInput(message.researchSelection ?? null);
    setRestoredResearchReview(message.researchDraftReviewRequest ? { sessionId: workflow.chatSessionId, epoch: getAuthSessionEpoch(), content: message.content, request: message.researchDraftReviewRequest } : null);
    setInput(message.content);
    setChatInputDraft(workflow.chatSessionId, message.content);
    clearChatMessageOperationForSession(workflow.chatSessionId, message.clientId);
    setMessages(previous => previous.filter(item => item.clientId !== message.clientId));
    document.getElementById('simulation-chat-message')?.focus();
  }, [
    clearChatMessageOperationForSession,
    setChatInputDraft,
    setInput,
    workflow.chatSessionId,
    selectReviewedReference,
    selectResearchInput,
  ]);

  // ---------- Update simulation parameters ----------
  const showParameterSaveBlockedError = useCallback((
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) => {
    const errorDetails = { code, message, details };
    setError(message);
    setParameterSaveErrorDetails(errorDetails);
    setWorkflow(prev => ({
      ...prev,
      error: message,
      errorDetails,
      currentStep: message,
    }));
  }, []);

  const manualSimulationCreationRef = useRef<{
    generation: number;
    request: Promise<string | null>;
  } | null>(null);

  const ensureManualSimulation = useCallback(async () => {
    if (workflow.simulationId) return workflow.simulationId;
    const operationGeneration = sessionOperationGenerationRef.current;
    if (manualSimulationCreationRef.current?.generation === operationGeneration) {
      return manualSimulationCreationRef.current.request;
    }

    const request = (async () => {
      const title = sanitizeSimulationTitle('Manual PFM simulation');
      const simDetail = await createSimulation({
        title,
        ...(workflow.chatSessionId ? { chatSessionId: workflow.chatSessionId } : {}),
      });
      if (sessionOperationGenerationRef.current !== operationGeneration) {
        setSessionListRefreshKey(key => key + 1);
        setSimulationListRefreshKey(key => key + 1);
        return null;
      }
      const createdWarnings = extractWarnings(simDetail);

      setWorkflow(prev => ({
        ...prev,
        chatSessionId: prev.chatSessionId ?? simDetail.chatSessionId,
        simulationId: simDetail.simulationId,
        simulationTitle: simDetail.title,
        simulationStatus: simDetail.status,
        visualizationResultId: null,
        visualizableResultId: null,
        visualizationAvailability: 'unavailable',
        visualizationStatus: null,
        parameters: simDetail.parameters,
        isExecutable: simDetail.isExecutable,
        executionPreparation: simDetail.executionPreparation,
        missingFields: simDetail.missingFields || [],
        warnings: createdWarnings,
        stage: 'draft',
        currentStep: t('simulation2.status.manualDraftCreated'),
      }));
      moveParameterDraft(null, simDetail.simulationId);

      return simDetail.simulationId as string;
    })();
    const creation = { generation: operationGeneration, request };
    manualSimulationCreationRef.current = creation;
    try {
      const simulationId = await request;
      if (!simulationId && manualSimulationCreationRef.current === creation) {
        manualSimulationCreationRef.current = null;
      }
      return simulationId;
    } catch (error) {
      if (manualSimulationCreationRef.current === creation) manualSimulationCreationRef.current = null;
      throw error;
    }
  }, [moveParameterDraft, t, workflow.chatSessionId, workflow.simulationId]);

  const updateSimulationParameters = useCallback(async (params: EditableSimulationParameters) => {
    const operationGeneration = sessionOperationGenerationRef.current;
    const isCurrentParameterOperation = () => (
      sessionOperationGenerationRef.current === operationGeneration
    );
    let resolvedParams = params;
    if (
      params.inputTemplate
      && params.parameters.some(parameter => !parameter.actualInputName)
    ) {
      try {
        const template = await loadSimulationInputTemplate(params.inputTemplate,
          getStoredTemplateSimulationId(params, workflow.parameters, workflow.simulationId), params);
        if (!isCurrentParameterOperation()) {
          console.error('[ParameterSave] blocked', {
            code: 'PARAMETER_SAVE_OPERATION_STALE',
            phase: 'template-runtime-name-resolution',
            message: '파라미터 저장 준비 중 session 또는 simulation이 변경되었습니다.',
          });
          return null;
        }
        resolvedParams = applyTemplateActualInputNames(params, template);
      } catch (templateError: unknown) {
        if (!isCurrentParameterOperation()) {
          console.error('[ParameterSave] blocked', {
            code: 'PARAMETER_SAVE_OPERATION_STALE',
            phase: 'template-runtime-name-resolution',
            message: '파라미터 저장 준비 중 session 또는 simulation이 변경되었습니다.',
          });
          return null;
        }
        const normalizedTemplateError = normalizeApiError(templateError);
        const message = normalizedTemplateError.code === 'UNKNOWN_ERROR'
          ? (templateError instanceof Error
              ? templateError.message
              : '입력 템플릿의 Lab runtime 이름을 불러오지 못했습니다.')
          : normalizedTemplateError.userMessage;
        console.error('[ParameterSave] blocked', {
          code: normalizedTemplateError.code === 'UNKNOWN_ERROR'
            ? 'PARAMETER_SAVE_TEMPLATE_METADATA_UNAVAILABLE'
            : normalizedTemplateError.code,
          status: normalizedTemplateError.status,
          phase: 'template-runtime-name-resolution',
          message,
          invalidFields: normalizedTemplateError.invalidFields,
          validationErrors: normalizedTemplateError.validationErrors,
        });
        showParameterSaveBlockedError(
          normalizedTemplateError.code === 'UNKNOWN_ERROR'
            ? 'PARAMETER_SAVE_TEMPLATE_METADATA_UNAVAILABLE'
            : normalizedTemplateError.code,
          message,
          {
            phase: 'template-runtime-name-resolution',
            status: normalizedTemplateError.status,
            invalidFields: normalizedTemplateError.invalidFields,
            validationErrors: normalizedTemplateError.validationErrors,
          },
        );
        return null;
      }
    }

    const requestBlocker = getReplaceManualSimulationParametersBlocker(resolvedParams);
    const requestBody = requestBlocker
      ? null
      : buildReplaceManualSimulationParametersBody(resolvedParams);
    if (!requestBody) {
      const blocker: {
        code: string;
        message: string;
        details?: Record<string, unknown>;
      } = requestBlocker ?? {
        code: 'PARAMETER_SAVE_REQUEST_BODY_UNAVAILABLE',
        message: '파라미터 저장 요청 본문을 생성하지 못했습니다.',
      };
      console.error('[ParameterSave] blocked', {
        ...blocker,
        phase: 'request-body',
        simulationId: workflow.simulationId,
      });
      showParameterSaveBlockedError(blocker.code, blocker.message, {
        ...blocker.details,
        phase: 'request-body',
        simulationId: workflow.simulationId,
      });
      return null;
    }

    const releaseSessionMutationLock = acquireSessionMutationLock(workflow.chatSessionId);
    setIsParameterOperationPending(true);
    setError(null);
    setParameterSaveErrorDetails(null);
    setParameterReviewErrorDetails(null);
    setParameterConflictAlert(null);

    let saveRequestPhase = 'ensure-simulation';
    try {
      const simulationId = await ensureManualSimulation();
      if (!simulationId) {
        console.error('[ParameterSave] blocked', {
          code: 'PARAMETER_SAVE_SIMULATION_ID_UNAVAILABLE',
          phase: 'ensure-simulation',
          message: '파라미터를 저장할 simulation ID를 확보하지 못했습니다.',
        });
        showParameterSaveBlockedError(
          'PARAMETER_SAVE_SIMULATION_ID_UNAVAILABLE',
          '파라미터를 저장할 simulation ID를 확보하지 못했습니다.',
          { phase: 'ensure-simulation' },
        );
        return null;
      }
      if (!isCurrentParameterOperation()) {
        console.error('[ParameterSave] blocked', {
          code: 'PARAMETER_SAVE_OPERATION_STALE',
          phase: 'ensure-simulation',
          simulationId,
          message: 'PUT 호출 전에 session 또는 simulation이 변경되었습니다.',
        });
        return null;
      }
      let simDetail: SimulationDetail;
      try {
        if (requestBody.thermalProfile !== undefined && workflow.executionPreparation?.snapshotFingerprint
          && workflow.simulationId === simulationId) {
          requestBody.expectedSnapshotFingerprint = workflow.executionPreparation.snapshotFingerprint;
        }
        saveRequestPhase = 'put';
        console.info('[ParameterSave] PUT dispatch', {
          simulationId,
          inputTemplate: requestBody.inputTemplate,
          parameterCount: requestBody.parameters.length,
        });
        simDetail = await replaceManualSimulationParameters(simulationId, requestBody);
        if (!isCurrentParameterOperation()) {
          console.error('[ParameterSave] response ignored', {
            code: 'PARAMETER_SAVE_RESPONSE_STALE',
            phase: 'put-response',
            simulationId,
            message: 'PUT 응답 전에 session 또는 simulation이 변경되었습니다.',
          });
          setSimulationListRefreshKey(k => k + 1);
          return null;
        }
      } catch (initialError: unknown) {
        if (!isCurrentParameterOperation()) {
          setSimulationListRefreshKey(k => k + 1);
          return null;
        }
        const initialNormalized = normalizeApiError(initialError);
        if (initialNormalized.category !== 'conflict') throw initialError;
        if (initialNormalized.retryable !== true) throw initialError;

        // input-preview lazy migration and another full-snapshot writer can
        // finish between the editor's last detail read and this PUT. Re-read
        // authoritative state and retry this idempotent full replacement once.
        // Job lifecycle state never blocks edits: every Job keeps the immutable
        // parameter snapshot captured when that Job was created.
        saveRequestPhase = 'conflict-reconciliation';
        const simulationEventRevision = getSimulationEventRevision();
        const latestSimulation = await getSimulation(simulationId);
        if (
          !isCurrentParameterOperation()
          || sidebarWorkflowIdentityRef.current.simulationId !== simulationId
        ) return null;
        if (getSimulationEventRevision() !== simulationEventRevision) {
          setSimulationListRefreshKey(k => k + 1);
          throw initialError;
        }
        const latestStage = mapSimulationStageToWorkflowStage(latestSimulation.status);

        if (!latestSimulation.chatSessionId) {
          setWorkflow(prev => prev.simulationId === simulationId ? {
            ...prev,
            simulationStatus: latestSimulation.status,
            parameters: latestSimulation.parameters,
            isExecutable: latestSimulation.isExecutable,
            executionPreparation: latestSimulation.executionPreparation,
            missingFields: latestSimulation.missingFields || [],
            warnings: extractWarnings(latestSimulation),
            stage: latestStage,
          } : prev);
          throw initialError;
        }

        console.info('[ParameterSave] PUT retry', {
          simulationId,
          code: initialNormalized.code,
          reason: 'server-explicitly-retryable-conflict',
        });
        saveRequestPhase = 'put-retry';
        simDetail = await replaceManualSimulationParameters(simulationId, requestBody);
        if (!isCurrentParameterOperation()) {
          setSimulationListRefreshKey(k => k + 1);
          return null;
        }
      }
      const canonicalSavedParams = getEditableCanonicalSimulationParameters(simDetail.parameters);
      const savedParams = canonicalSavedParams
        ? applyAcceptedActualInputNames(canonicalSavedParams, resolvedParams)
        : cloneEditableParams(resolvedParams);

      appliedEditableParamsRef.current = cloneEditableParams(savedParams);
      setEditableParams(savedParams);
      setInputPayloadImportResult(null);
      setInputPayloadImportErrorDetails(null);
      clearParameterDraft(simulationId);
      clearParameterDraft(null);
      clearRecentSimulationFile(simulationId);

      setWorkflow(prev => {
        const parentStage = mapSimulationStageToWorkflowStage(simDetail.status);
        return {
          ...prev,
          simulationStatus: simDetail.status,
          parameters: simDetail.parameters,
          isExecutable: simDetail.isExecutable,
          executionPreparation: simDetail.executionPreparation,
          missingFields: simDetail.missingFields || [],
          stage: prev.jobStatus && isActiveJobStatus(prev.jobStatus)
            ? mapJobStatusToWorkflowStage(prev.jobStatus, parentStage)
            : parentStage,
          currentStep: simDetail.isExecutable
            ? '파라미터가 저장되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.'
            : formatMissingFieldReviewMessage(simDetail.missingFields || []),
          error: null,
          errorDetails: null,
          inputFileContent: null,
          warnings: extractWarnings(simDetail),
        };
      });

      setIsEditing(false);
      // Parameter persistence is an explicit AA_PFM_input.TXT refresh boundary.
      // This also retriggers the renderer when the normalized snapshot shape is
      // otherwise unchanged between two successful saves.
      setInputPreviewRefreshKey(key => key + 1);
      setParameterSaveErrorDetails(null);
      console.info('[ParameterSave] PUT success', {
        simulationId,
        status: simDetail.status,
      });
    } catch (err: unknown) {
      if (!isCurrentParameterOperation()) {
        console.error('[ParameterSave] failure ignored', {
          code: 'PARAMETER_SAVE_OPERATION_STALE',
          phase: 'request-failure',
          message: '저장 요청 실패를 처리하기 전에 session 또는 simulation이 변경되었습니다.',
        });
        setSimulationListRefreshKey(k => k + 1);
        return null;
      }
      const normalized = normalizeApiError(err);
      const failureCode = normalized.code === 'UNKNOWN_ERROR'
        ? 'PARAMETER_SAVE_UNEXPECTED_ERROR'
        : normalized.code;
      const failureMessage = normalized.code === 'UNKNOWN_ERROR' && err instanceof Error
        ? err.message
        : normalized.userMessage;
      console.error('[ParameterSave] failed', {
        code: failureCode,
        status: normalized.status,
        phase: saveRequestPhase,
        message: failureMessage,
        invalidFields: normalized.invalidFields,
        validationErrors: normalized.validationErrors,
        diagnostics: normalized.diagnostics,
      });
      const errorDetails = toWorkflowErrorDetails(
        normalized.code === 'UNKNOWN_ERROR'
          ? {
              code: failureCode,
              message: failureMessage,
              details: {
                errorName: err instanceof Error ? err.name : typeof err,
              },
            }
          : err,
      );
      setError(failureMessage);
      setParameterSaveErrorDetails(errorDetails);
      if (normalized.category === 'conflict') {
        parameterConflictReturnFocusRef.current = document.activeElement instanceof HTMLElement
          && document.activeElement !== document.body
          ? document.activeElement
          : null;
        setParameterConflictAlert({
          code: normalized.code,
          message: normalized.userMessage,
        });
      }
      setWorkflow(prev => ({
        ...prev,
        stage: normalized.category === 'conflict' ? prev.stage : 'draft',
        error: failureMessage,
        errorDetails,
        currentStep: normalized.userTitle,
      }));
      setIsEditing(true);
    } finally {
      releaseSessionMutationLock();
      if (isCurrentParameterOperation()) setIsParameterOperationPending(false);
    }
  }, [
    acquireSessionMutationLock,
    clearParameterDraft,
    clearRecentSimulationFile,
    ensureManualSimulation,
    getSimulationEventRevision,
    loadSimulationInputTemplate,
    showParameterSaveBlockedError,
    workflow.executionPreparation?.snapshotFingerprint,
    workflow.chatSessionId,
    workflow.parameters,
    workflow.simulationId,
  ]);

  const currentRunReviewSnapshotRef = useRef('');
  currentRunReviewSnapshotRef.current = createRunReviewSnapshot({
    simulationId: workflow.simulationId,
    parameters: workflow.parameters,
    isExecutable: workflow.isExecutable,
    executionPreparation: workflow.executionPreparation,
    missingFields: workflow.missingFields,
  });
  const getCurrentRunReviewSnapshot = useCallback(() => currentRunReviewSnapshotRef.current, []);

  const hasCurrentCanonicalParameterContract = useMemo(
    () => getEditableCanonicalSimulationParameters(workflow.parameters) !== null,
    [workflow.parameters],
  );

  const preparationBlocked = isExecutionTdbUnresolved || isEditing || isParameterWorkPending || isWorkflowSnapshotUnresolved
    || isChatMessagePending || isSessionRestoring || isRunRequestPending || isRunReviewOpen
    || isRunReviewVerifying || isBackendActionPending || hasExecutionOwnedChatState;
  const executionPreparation = useExecutionPreparation({
    simulationId: workflow.simulationId, chatSessionId: workflow.chatSessionId,
    parameters: workflow.parameters, tdbFile: effectiveExecutionTdbFile, blocked: preparationBlocked,
    acquireLock: () => acquireSessionMutationLock(workflow.chatSessionId),
    onPrepared: detail => {
      setWorkflow(prev => prev.simulationId === detail.simulationId && prev.chatSessionId === detail.chatSessionId ? {
        ...prev, simulationTitle: detail.title, simulationStatus: detail.status,
        parameters: detail.parameters, isExecutable: detail.isExecutable,
        executionPreparation: detail.executionPreparation, missingFields: detail.missingFields,
        warnings: extractWarnings(detail), stage: mapSimulationStageToWorkflowStage(detail.status),
        currentStep: language === 'ko' ? '실행 준비를 확인했습니다. 시작 버튼으로 시뮬레이션을 제출할 수 있습니다.' : 'Preparation checked. Use Start to submit the simulation.',
        error: null, errorDetails: null,
      } : prev);
    },
  });
  const { cpuUsage: preRunNodeCpuUsageQuery } = useNodeMonitoringQueries(
    canViewNodeMonitoring && (isRunReviewOpen || executionPreparation.mpiSelectionOpen),
  );
  const reportPreparationError = executionPreparation.reportError;
  const isParameterEditorBusy = isParameterWorkPending || isWorkflowSnapshotUnresolved || executionPreparation.busy;
  const beginRunRequest = useCallback(() => {
    if (runRequestLockRef.current) return null;
    const generation = runOperationGenerationRef.current + 1;
    runOperationGenerationRef.current = generation;
    runRequestLockRef.current = true;
    setIsRunRequestPending(true);
    return generation;
  }, []);
  const endRunRequest = useCallback((expectedGeneration?: number) => {
    if (
      expectedGeneration !== undefined
      && runOperationGenerationRef.current !== expectedGeneration
    ) return;
    runRequestLockRef.current = false;
    setIsRunRequestPending(false);
  }, []);
  const canStartSimulation = !!workflow.simulationId
    && !isExecutionTdbUnresolved
    && !executionPreparation.busy
    && !executionPreparation.review
    && !isEditing
    && !isWorkflowSnapshotUnresolved
    && !isParameterWorkPending
    && !isRunRequestPending
    && !isRunReviewOpen
    && !isRunReviewVerifying
    && !isChatMessagePending
    && workflow.isExecutable
    && hasCurrentCanonicalParameterContract
    && !hasExecutionOwnedChatState;
  const isStartSimulationPending = isRunRequestPending
    || isRunReviewVerifying
    || isRunBlockedByBackendAction;

  const createRunJobMetadata = useCallback((
    mpiNodes: string[],
    autoSubmit: boolean,
  ): RunJobMetadata => ({
    autoSubmit,
    title: (workflow.simulationTitle || t('simulation2.title')).slice(0, 200),
    description: null,
    tdbFile: effectiveExecutionTdbFile,
    mpiNodes,
  }), [effectiveExecutionTdbFile, t, workflow.simulationTitle]);

  const openRunReview = useCallback((snapshot: string) => {
    runReviewSnapshotRef.current = snapshot;
    setRunReviewError(null);
    setRunReviewFailureDetails(null);
    setIsRunReviewOpen(true);
  }, []);

  const handleRunReviewOpenChange = useCallback((open: boolean) => {
    if (isRunReviewVerifying) return;
    setIsRunReviewOpen(open);
    if (!open) {
      runReviewSnapshotRef.current = null;
      setRunReviewError(null);
      setRunReviewFailureDetails(null);
      runOperationGenerationRef.current += 1;
      endRunRequest();
    }
  }, [endRunRequest, isRunReviewVerifying]);

  const confirmSimulationRun = useCallback(async (metadata: RunJobMetadata) => {
    const simulationId = workflow.simulationId;
    const reviewedSnapshot = runReviewSnapshotRef.current;
    const runGeneration = runOperationGenerationRef.current;
    if (
      !simulationId
      || !reviewedSnapshot
      || runSubmissionLockRef.current
      || isJobSubmissionUncertain
    ) return;
    if (reviewedSnapshot !== getCurrentRunReviewSnapshot()) {
      setRunReviewError(t('simulation2.runReview.changed'));
      return;
    }
    const isCurrentRunRequest = () => (
      runOperationGenerationRef.current === runGeneration
      && sidebarWorkflowIdentityRef.current.simulationId === simulationId
    );

    const releaseSessionMutationLock = acquireSessionMutationLock(workflow.chatSessionId);
    runSubmissionLockRef.current = true;
    setIsRunReviewVerifying(true);
    setRunReviewError(null);
    setRunReviewFailureDetails(null);
    let verificationPhase = 'job-list';

    try {
      await readSimulationJobs(simulationId);
      if (!isCurrentRunRequest()) return;

      const chatSessionId = workflow.chatSessionId;
      if (!chatSessionId) {
        setRunReviewError(t('simulation2.runReview.sessionSimulationMismatch'));
        return;
      }
      verificationPhase = 'saved-details';
      const verifiedDetails = await readStableRunReviewDetails(
        simulationId, chatSessionId, getSimulationEventRevision,
      );
      if (!isCurrentRunRequest()) return;
      if (!verifiedDetails) {
        setRunReviewError(t('simulation2.runReview.unstable'));
        return;
      }
      const { simulationDetail, chatSessionDetail } = verifiedDetails;
      if (
        simulationDetail.chatSessionId !== chatSessionId
        || chatSessionDetail.linkedSimulationId !== simulationId
      ) {
        setRunReviewError(t('simulation2.runReview.sessionSimulationMismatch'));
        return;
      }
      try {
        metadata = { ...metadata, executionPreparationId: executionPreparationIdForRun(simulationDetail, metadata) };
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : '실행 준비를 다시 확인해 주세요.';
        setRunReviewError(message);
        reportPreparationError(message);
        setWorkflow(prev => prev.simulationId === simulationId ? {
          ...prev, executionPreparation: simulationDetail.executionPreparation,
          currentStep: 'TDB·MPI 옵션이 준비한 조건과 다릅니다. 실행 준비에서 해당 옵션을 확인해 주세요.',
        } : prev);
        return;
      }
      const serverEditableParams = getEditableCanonicalSimulationParameters(
        simulationDetail.parameters,
      );
      if (
        !simulationDetail.isExecutable
        || !serverEditableParams
      ) {
        const refreshedStage = mapSimulationStageToWorkflowStage(simulationDetail.status);
        const message = t('simulation2.parameters.runBlockedManualContract');
        setWorkflow(prev => prev.simulationId === simulationId ? {
          ...prev,
          simulationTitle: simulationDetail.title,
          simulationStatus: simulationDetail.status,
          parameters: simulationDetail.parameters,
          isExecutable: simulationDetail.isExecutable,
          executionPreparation: simulationDetail.executionPreparation,
          missingFields: simulationDetail.missingFields || [],
          warnings: extractWarnings(simulationDetail),
          inputFileContent: null,
          stage: refreshedStage,
          currentStep: message,
          error: null,
          errorDetails: null,
        } : prev);
        clearParameterDraft(simulationId);
        setIsEditing(false);
        setRunReviewError(message);
        return;
      }

      // Stored/worker-derived snapshots may omit actualInputName by contract,
      // while the public renderer requires the template's exact runtime spelling.
      verificationPhase = 'input-template';
      const inputTemplateDetail = await loadSimulationInputTemplate(
        serverEditableParams.inputTemplate,
        simulationId,
        serverEditableParams,
      );
      if (!matchesCurrentPreviewTemplate(serverEditableParams, inputTemplateDetail)) {
        setRunReviewError('저장된 파라미터가 최신 입력 템플릿과 다릅니다. 템플릿을 다시 선택해 입력값을 확인하세요.');
        return;
      }
      const previewParams = applyTemplateActualInputNames(
        serverEditableParams,
        inputTemplateDetail,
      );
      if (findIgnoredLatentHeatParameterIndex(previewParams) >= 0) {
        setRunReviewError('LATENT_HEAR_FACTOR는 현재 런타임에서 무시됩니다. LATENT_HEAT_FACTOR 값을 확인해 입력하세요.');
        return;
      }
      const previewRequestBody = buildSimulationInputPreviewBody(previewParams, {
        simulationId,
        simulationTitle: simulationDetail.title,
        tdbFile: metadata.tdbFile ?? inputTemplateDetail.tdbFile,
        mpiNodes: metadata.mpiNodes,
      });
      if (!previewRequestBody) {
        setRunReviewError('AA_PFM_input.TXT 미리보기 요청을 만들 수 없어 실행할 수 없습니다.');
        return;
      }

      verificationPhase = 'input-preview';
      const inputPreview = await previewSimulationInput(previewRequestBody);
      if (!isCurrentRunRequest()) return;
      setWorkflow(prev => prev.simulationId === simulationId
        ? { ...prev, inputFileContent: inputPreview.preview }
        : prev);
      // Browser storage is a convenience cache; a quota failure must not block a validated run.
      try {
        setRecentSimulationFile({
          simulationId,
          fileId: AA_PFM_INPUT_FILENAME,
          name: AA_PFM_INPUT_FILENAME,
          source: 'generated-input',
          content: inputPreview.preview,
          metadata: {
            simulationStatus: simulationDetail.status,
            isExecutable: simulationDetail.isExecutable,
            previewSource: 'simulation-input-previews',
            tdbFile: metadata.tdbFile,
          },
        });
      } catch {
        console.warn('[RunReview] optional preview cache unavailable');
      }
      verificationPhase = 'snapshot-comparison';
      const serverSnapshot = createRunReviewSnapshot(simulationDetail);

      if (reviewedSnapshot !== getCurrentRunReviewSnapshot()) {
        setRunReviewError(t('simulation2.runReview.changed'));
        return;
      }
      if (serverSnapshot !== reviewedSnapshot) {
        setWorkflow(prev => prev.simulationId === simulationId ? {
          ...prev,
          simulationTitle: simulationDetail.title,
          simulationStatus: simulationDetail.status,
          parameters: simulationDetail.parameters,
          isExecutable: simulationDetail.isExecutable,
          executionPreparation: simulationDetail.executionPreparation,
          missingFields: simulationDetail.missingFields || [],
          warnings: extractWarnings(simulationDetail),
          inputFileContent: inputPreview.preview,
        } : prev);
        clearParameterDraft(simulationId);
        setIsEditing(false);
        setRunReviewError(t('simulation2.runReview.changed'));
        return;
      }

      if (!metadata.autoSubmit) {
        verificationPhase = 'mpi-capacity';
        const isAllocationAvailable = await isManualMpiAllocationAvailable(metadata.mpiNodes);
        if (!isCurrentRunRequest()) return;
        if (!isAllocationAvailable) {
          setRunReviewError(t('simulation2.runReview.mpiCapacityCheckFailed'));
          return;
        }
      }

      setIsRunReviewOpen(false);
      runReviewSnapshotRef.current = null;
      setIsEditing(false);
      setError(null);
      verificationPhase = 'job-submission';
      await submitJob(chatSessionId, simulationId, metadata, runGeneration);
    } catch (cause: unknown) {
      if (isCurrentRunRequest()) {
        const normalized = normalizeApiError(cause);
        const isKnownFailure = normalized.code !== 'UNKNOWN_ERROR';
        const message = isKnownFailure
          ? normalized.userMessage
          : t('simulation2.runReview.verifyFailed');
        const safeDetails = isKnownFailure ? toWorkflowErrorDetails(cause) : null;
        setRunReviewFailureDetails({
          code: isKnownFailure ? normalized.code : 'SIMULATION_RUN_REVIEW_ERROR',
          message,
          status: normalized.status,
          details: { ...safeDetails?.details, operation: verificationPhase },
        });
        setRunReviewError(message);
        console.error('[RunReview] verification failed', {
          code: normalized.code,
          status: normalized.status,
          operation: verificationPhase,
          errorName: cause instanceof Error ? cause.name : undefined,
        });
      }
    } finally {
      releaseSessionMutationLock();
      if (isCurrentRunRequest()) {
        setIsRunReviewVerifying(false);
        runSubmissionLockRef.current = false;
        endRunRequest(runGeneration);
      }
    }
  }, [
    acquireSessionMutationLock,
    clearParameterDraft,
    endRunRequest,
    reportPreparationError,
    getSimulationEventRevision,
    getCurrentRunReviewSnapshot,
    isJobSubmissionUncertain,
    loadSimulationInputTemplate,
    readSimulationJobs,
    setRecentSimulationFile,
    submitJob,
    t,
    workflow.chatSessionId,
    workflow.simulationId,
  ]);

  const requestSimulationRun = useCallback(async (mode: SimulationRunMode) => {
    if (isStartSimulationPending || !canStartSimulation) return;
    const runGeneration = beginRunRequest();
    if (runGeneration === null) return;
    const simulationId = workflow.simulationId;
    if (!simulationId) {
      endRunRequest(runGeneration);
      return;
    }
    const isCurrentRunRequest = () => (
      runOperationGenerationRef.current === runGeneration
      && sidebarWorkflowIdentityRef.current.simulationId === simulationId
    );

    let keepRunRequestLockedForReview = false;
    try {
      await readSimulationJobs(simulationId);
      if (!isCurrentRunRequest()) return;

      const runSnapshot = getCurrentRunReviewSnapshot();
      if (mode === 'manual-mpi') {
        runReviewOpenerRef.current = document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
        openRunReview(runSnapshot);
        keepRunRequestLockedForReview = true;
        return;
      }

      runReviewSnapshotRef.current = runSnapshot;
      setRunReviewError(null);
      await confirmSimulationRun(createRunJobMetadata([], true));
    } catch (err: unknown) {
      if (!isCurrentRunRequest()) return;
      const normalized = normalizeApiError(err);
      setWorkflow(prev => ({
        ...prev,
        currentStep: normalized.userTitle,
        error: normalized.userMessage,
        errorDetails: toWorkflowErrorDetails(err),
      }));
    } finally {
      if (isCurrentRunRequest() && !keepRunRequestLockedForReview) {
        endRunRequest(runGeneration);
      }
    }
  }, [
    beginRunRequest,
    canStartSimulation,
    confirmSimulationRun,
    createRunJobMetadata,
    endRunRequest,
    getCurrentRunReviewSnapshot,
    isStartSimulationPending,
    openRunReview,
    readSimulationJobs,
    workflow.simulationId,
  ]);

  const updateEditableParams = useCallback((
    updater: (params: EditableSimulationParameters) => EditableSimulationParameters,
  ) => {
    setIsEditing(true);
    setInputPreviewErrorDetails(null);
    setWorkflow(prev => prev.inputFileContent === null
      ? prev
      : { ...prev, inputFileContent: null });
    clearRecentSimulationFile(workflow.simulationId);
    setEditableParams(prev => {
      if (!prev) return prev;
      return updater(prev);
    });
  }, [clearRecentSimulationFile, workflow.simulationId]);

  const handleCreateManualDraft = useCallback(async () => {
    if (editableParams || isParameterEditorBusy) return;
    const isCurrentOperation = createSessionOperationGuard();

    setIsParameterOperationPending(true);
    try {
      const simulationId = await ensureManualSimulation();
      if (!simulationId || !isCurrentOperation()) return;
      const [dictionary, templateList] = await Promise.all([
        loadSimulationParameterDictionary(simulationId),
        loadSimulationInputTemplates(),
      ]);
      if (!isCurrentOperation()) return;
      const persistedDraft = getParameterDraft(simulationId);
      const canRestoreDraft = !!persistedDraft
        && persistedDraft.params.parameterDictionaryVersion
          === dictionary.requestPayload.parameterDictionaryVersion
        && haveSameManualParameterIdentities(
          persistedDraft.params.parameters,
          dictionary.requestPayload.parameters,
        )
        && (
          persistedDraft.params.inputTemplate === null
          || templateList.templates.some(
            template => template.inputTemplate === persistedDraft.params.inputTemplate,
          )
        );

      let nextEditableParams = createManualSimulationParameterDraft(dictionary);
      let nextActiveTemplateDetail: SimulationInputTemplateDetail | null = null;
      if (persistedDraft && canRestoreDraft) {
        if (persistedDraft.params.inputTemplate === null) {
          nextEditableParams = cloneEditableParams(persistedDraft.params);
        } else {
          const template = await loadSimulationInputTemplate(persistedDraft.params.inputTemplate, simulationId);
          if (!isCurrentOperation()) return;
          nextActiveTemplateDetail = template;
          const templateParams = createManualSimulationParameterDraftFromTemplate(template);
          if (matchesManualInputTemplate(persistedDraft.params, template)) {
            nextEditableParams = cloneEditableParams(persistedDraft.params);
          } else {
            clearParameterDraft(simulationId);
            nextEditableParams = templateParams;
          }
        }
      } else if (persistedDraft) {
        clearParameterDraft(simulationId);
      }

      appliedEditableParamsRef.current = null;
      setManualInputTemplates(templateList.templates);
      // Reuse the detail already fetched for draft validation instead of
      // letting the display-only template effect request it again.
      setActiveTemplateDetail(nextActiveTemplateDetail);
      setEditableParams(nextEditableParams);
      setIsBlankTemplateSelected(false);
      setInputPayloadImportResult(null);
      setInputPayloadImportErrorDetails(null);
      setInputPreviewErrorDetails(null);
      clearRecentSimulationFile(simulationId);
      setError(null);
      setWorkflow(prev => ({
        ...prev,
        stage: 'draft',
        currentStep: t('simulation2.status.manualDraftEditing'),
        error: null,
        errorDetails: null,
        inputFileContent: null,
        warnings: [],
      }));
    } catch (err: unknown) {
      if (!isCurrentOperation()) return;
      const normalized = normalizeApiError(err);
      setError(normalized.message);
      setWorkflow(prev => ({
        ...prev,
        stage: 'draft',
        error: normalized.message,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: normalized.userTitle,
      }));
    } finally {
      if (isCurrentOperation()) {
        setIsParameterOperationPending(false);
      }
    }
  }, [
    clearParameterDraft,
    clearRecentSimulationFile,
    createSessionOperationGuard,
    ensureManualSimulation,
    editableParams,
    getParameterDraft,
    isParameterEditorBusy,
    loadSimulationInputTemplate,
    loadSimulationInputTemplates,
    loadSimulationParameterDictionary,
    t,
    workflow.simulationId,
  ]);

  useEffect(() => {
    if (!editableParams) {
      setIsEditing(false);
      return;
    }

    const nextIsDirty = !areEditableParamsEqual(editableParams, appliedEditableParamsRef.current);
    setIsEditing(nextIsDirty);
    if (!nextIsDirty && workflow.simulationId) {
      const persistedDraft = getParameterDraft(workflow.simulationId);
      // A failed template verification may leave an unhydrated local draft.
      // The unchanged server view does not mean those separate edits were saved.
      if (!persistedDraft || areEditableParamsEqual(editableParams, persistedDraft.params)) {
        clearParameterDraft(workflow.simulationId);
      }
    }
  }, [clearParameterDraft, editableParams, getParameterDraft, workflow.simulationId]);

  const handleInputTemplateChange = useCallback(async (inputTemplate: string) => {
    if (!editableParams || !inputTemplate || isParameterEditorBusy) return;
    if (!manualInputTemplates.some(template => template.inputTemplate === inputTemplate)) return;
    if (inputTemplate === editableParams.inputTemplate) {
      return;
    }
    const isCurrentOperation = createSessionOperationGuard();

    setIsParameterOperationPending(true);
    try {
      const template = await loadSimulationInputTemplate(inputTemplate);
      if (!isCurrentOperation()) return;
      const templateDraft = inputPayloadImportResult
        ? createBlankManualSimulationParameterDraftFromTemplate(template)
        : createManualSimulationParameterDraftFromTemplate(template);
      const nextEditableParams = inputPayloadImportResult
        ? applyManualParameterValuesToTemplateDraft(templateDraft, editableParams)
        : templateDraft;
      if (!nextEditableParams) {
        throw {
          code: 'SIMULATION_INPUT_TEMPLATE_MISMATCH',
          message: t('simulation2.parameters.inputFileTemplateMismatch'),
        };
      }

      setEditableParams(nextEditableParams);
      setActiveTemplateDetail(template);
      setIsBlankTemplateSelected(false);
      setInputPayloadImportErrorDetails(null);
      setInputPreviewErrorDetails(null);
      clearRecentSimulationFile(workflow.simulationId);
      setError(null);
      setWorkflow(prev => ({
        ...prev,
        currentStep: inputPayloadImportResult
          ? t('simulation2.parameters.inputFileImported')
          : prev.currentStep,
        error: null,
        errorDetails: null,
        inputFileContent: null,
        warnings: [],
      }));
    } catch (err: unknown) {
      if (!isCurrentOperation()) return;
      const normalized = normalizeApiError(err);
      if (inputPayloadImportResult) {
        setInputPayloadImportErrorDetails(toWorkflowErrorDetails(err));
      }
      setError(normalized.message);
      setWorkflow(prev => ({
        ...prev,
        stage: 'draft',
        error: normalized.message,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: normalized.userTitle,
      }));
    } finally {
      if (isCurrentOperation()) {
        setIsParameterOperationPending(false);
      }
    }
  }, [
    clearRecentSimulationFile,
    createSessionOperationGuard,
    editableParams,
    inputPayloadImportResult,
    isParameterEditorBusy,
    loadSimulationInputTemplate,
    manualInputTemplates,
    t,
    workflow.simulationId,
  ]);

  const handleCreateBlankParameters = useCallback(async () => {
    if (isParameterEditorBusy) return;
    const isCurrentOperation = createSessionOperationGuard();
    setIsParameterOperationPending(true);
    try {
      const simulationId = await ensureManualSimulation();
      if (!simulationId || !isCurrentOperation()) return;
      const dictionary = await loadSimulationParameterDictionary(simulationId);
      if (!isCurrentOperation()) return;
      setEditableParams(createManualSimulationParameterDraft(dictionary));
      setIsBlankTemplateSelected(true);
      setInputPayloadImportResult(null);
      setInputPayloadImportErrorDetails(null);
      setInputPreviewErrorDetails(null);
      clearRecentSimulationFile(simulationId);
      setError(null);
      setWorkflow(prev => ({
        ...prev,
        error: null,
        errorDetails: null,
        inputFileContent: null,
        warnings: [],
      }));
    } catch (err: unknown) {
      if (!isCurrentOperation()) return;
      const normalized = normalizeApiError(err);
      setError(normalized.message);
      setWorkflow(prev => ({
        ...prev,
        stage: 'draft',
        error: normalized.message,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: normalized.userTitle,
      }));
    } finally {
      if (isCurrentOperation()) {
        setIsParameterOperationPending(false);
      }
    }
  }, [
    clearRecentSimulationFile,
    createSessionOperationGuard,
    ensureManualSimulation,
    isParameterEditorBusy,
    loadSimulationParameterDictionary,
    workflow.simulationId,
  ]);

  /**
   * Converts a complete PFM input document, regardless of filename, into an editable parameter
   * draft. The file content is sent directly to the API and is never persisted
   * in browser storage; only the converted public parameter values enter the
   * existing draft lifecycle.
   */
  const handleImportSimulationInputFile = useCallback(async (file: File) => {
    if (isParameterEditorBusy) return;
    const isCurrentOperation = createSessionOperationGuard();

    setIsParameterOperationPending(true);
    setInputPayloadImportErrorDetails(null);
    setParameterSaveErrorDetails(null);
    setParameterReviewErrorDetails(null);
    setInputPreviewErrorDetails(null);

    try {
      let content: string;
      try {
        content = await readUtf8SimulationInputFile(file);
        if (!isCurrentOperation()) return;
      } catch {
        throw {
          code: 'SIMULATION_INPUT_FILE_ENCODING_INVALID',
          message: t('simulation2.parameters.inputFileEncodingError'),
        };
      }

      const selectedInputTemplate = editableParams?.inputTemplate ?? null;
      const simulationId = await ensureManualSimulation();
      if (!simulationId || !isCurrentOperation()) return;
      const templateListPromise = manualInputTemplates.length > 0
        ? Promise.resolve(manualInputTemplates)
        : loadSimulationInputTemplates().then(response => response.templates);
      const selectedTemplatePromise = selectedInputTemplate
        ? loadSimulationInputTemplate(selectedInputTemplate, simulationId)
        : Promise.resolve(null);
      const dictionaryPromise = selectedInputTemplate
        ? Promise.resolve(null)
        : loadSimulationParameterDictionary(simulationId);
      const [conversion, templateList, selectedTemplate, dictionary] = await Promise.all([
        convertSimulationInputPayload(content, simulationId),
        templateListPromise,
        selectedTemplatePromise,
        dictionaryPromise,
      ]);
      if (!isCurrentOperation()) return;

      const nextEditableParams = selectedTemplate
        ? applySimulationInputPayloadToTemplateDraft(
          createBlankManualSimulationParameterDraftFromTemplate(selectedTemplate),
          conversion,
        )
        : dictionary
          ? createManualSimulationParameterDraftFromInputPayload(conversion, dictionary)
          : null;
      if (!nextEditableParams) {
        throw {
          code: 'SIMULATION_INPUT_TEMPLATE_MISMATCH',
          message: t('simulation2.parameters.inputFileTemplateMismatch'),
        };
      }

      if (!editableParams) appliedEditableParamsRef.current = null;
      if (selectedTemplate) setActiveTemplateDetail(selectedTemplate);
      setManualInputTemplates(templateList);
      setEditableParams(nextEditableParams);
      setIsBlankTemplateSelected(false);
      setInputPayloadImportResult({
        fileName: file.name,
        mappedParameterCount: conversion.requestPayload.parameters.filter(
          parameter => parameter.value !== null,
        ).length,
        parameterCount: conversion.parameterCount,
        unmappedInputNames: conversion.unmappedInputNames,
      });
      clearRecentSimulationFile(simulationId);
      setError(null);
      setWorkflow(prev => ({
        ...prev,
        stage: 'draft',
        currentStep: selectedTemplate
          ? t('simulation2.parameters.inputFileImported')
          : t('simulation2.parameters.inputFileImportedNeedsTemplate'),
        error: null,
        errorDetails: null,
        inputFileContent: null,
        warnings: [],
      }));
    } catch (importError: unknown) {
      if (!isCurrentOperation()) return;
      setInputPayloadImportErrorDetails(toWorkflowErrorDetails(importError));
    } finally {
      if (isCurrentOperation()) {
        setIsParameterOperationPending(false);
      }
    }
  }, [
    clearRecentSimulationFile,
    createSessionOperationGuard,
    ensureManualSimulation,
    editableParams,
    isParameterEditorBusy,
    loadSimulationInputTemplate,
    loadSimulationInputTemplates,
    loadSimulationParameterDictionary,
    manualInputTemplates,
    t,
    workflow.simulationId,
  ]);

  const handleOpenHistoricalImport = useCallback(() => {
    historicalImportOpenerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setIsHistoricalImportOpen(true);
  }, []);

  const handleImportHistoricalExperiment = useCallback(async (
    payload: HistoricalJobInputPayload,
  ) => {
    const isCurrentOperation = createSessionOperationGuard();
    const releaseSessionMutationLock = acquireSessionMutationLock(workflow.chatSessionId);
    try {
      const simDetail = await createSimulation({
      title: sanitizeSimulationTitle(payload.title),
      ...(workflow.chatSessionId ? { chatSessionId: workflow.chatSessionId } : {}),
      sourceJobId: payload.jobId,
      });
      if (!isCurrentOperation()) {
        setSessionListRefreshKey(key => key + 1);
        setSimulationListRefreshKey(key => key + 1);
        return;
      }
      const importedParams = getEditableCanonicalSimulationParameters(simDetail.parameters);
      if (!importedParams) {
        throw new Error('불러온 시뮬레이션의 파라미터 계약을 확인할 수 없습니다.');
      }

      appliedEditableParamsRef.current = cloneEditableParams(importedParams);
      setEditableParams(importedParams);
      setIsBlankTemplateSelected(false);
      setInputPayloadImportResult(null);
      setInputPayloadImportErrorDetails(null);
      setIsHistoricalImportOpen(false);
      setIsEditing(false);
      clearParameterDraft(null);
      clearParameterDraft(simDetail.simulationId);
      clearRecentSimulationFile(simDetail.simulationId);
      resetVisualizationPreparationState();
      resetVisualizationViewState();
      setWorkflow(prev => ({
        ...prev,
        chatSessionId: prev.chatSessionId ?? simDetail.chatSessionId,
        simulationId: simDetail.simulationId,
        simulationTitle: simDetail.title,
        simulationStatus: simDetail.status,
        parameters: simDetail.parameters,
        isExecutable: simDetail.isExecutable,
        executionPreparation: simDetail.executionPreparation,
        missingFields: simDetail.missingFields || [],
        warnings: extractWarnings(simDetail),
        inputFileContent: null,
        visualizationResultId: null,
        visualizableResultId: null,
        visualizationAvailability: 'unavailable',
        visualizationStatus: null,
        stage: 'draft',
        currentStep: '과거 시뮬레이션 파라미터를 불러왔습니다.',
        error: null,
        errorDetails: null,
      }));
    } finally {
      releaseSessionMutationLock();
    }
  }, [
    acquireSessionMutationLock,
    clearParameterDraft,
    clearRecentSimulationFile,
    resetVisualizationPreparationState,
    createSessionOperationGuard,
    resetVisualizationViewState,
    workflow.chatSessionId,
  ]);

  // Historical import can be rejected with HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED
  // when the source job's case is no longer in the approved catalog. This starts
  // a fresh manual draft on a currently-supported case instead, per the
  // dialog's re-selection UI.
  const handleStartManualDraftWithTemplate = useCallback(async (inputTemplate: string) => {
    if (isParameterEditorBusy) return;
    const isCurrentOperation = createSessionOperationGuard();

    setIsParameterOperationPending(true);
    try {
      const simulationId = await ensureManualSimulation();
      if (!simulationId || !isCurrentOperation()) return;
      const [template, templateList] = await Promise.all([
        loadSimulationInputTemplate(inputTemplate, simulationId),
        loadSimulationInputTemplates(),
      ]);
      if (!isCurrentOperation()) return;

      appliedEditableParamsRef.current = null;
      setManualInputTemplates(templateList.templates);
      // Preserve the live template literals when starting a fresh draft.
      setActiveTemplateDetail(template);
      setEditableParams(createManualSimulationParameterDraftFromTemplate(template));
      setIsBlankTemplateSelected(false);
      setInputPayloadImportResult(null);
      setInputPayloadImportErrorDetails(null);
      setInputPreviewErrorDetails(null);
      clearRecentSimulationFile(simulationId);
      setError(null);
      setWorkflow(prev => ({
        ...prev,
        stage: 'draft',
        currentStep: t('simulation2.status.manualDraftEditing'),
        error: null,
        errorDetails: null,
        inputFileContent: null,
        warnings: [],
      }));
    } catch (err: unknown) {
      if (!isCurrentOperation()) return;
      const normalized = normalizeApiError(err);
      setError(normalized.message);
      setWorkflow(prev => ({
        ...prev,
        stage: 'draft',
        error: normalized.message,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: normalized.userTitle,
      }));
    } finally {
      if (isCurrentOperation()) {
        setIsParameterOperationPending(false);
      }
    }
  }, [
    clearRecentSimulationFile,
    createSessionOperationGuard,
    ensureManualSimulation,
    isParameterEditorBusy,
    loadSimulationInputTemplate,
    loadSimulationInputTemplates,
    t,
    workflow.simulationId,
  ]);

  const handleParameterValueChange = useCallback((
    parameterName: string,
    occurrence: number,
    value: string | null,
  ) => {
    updateEditableParams(params => {
      return {
        ...params,
        parameters: params.parameters.map((parameter) => (
          parameter.parameterName === parameterName
            && parameter.occurrence === occurrence
            ? { ...parameter, value }
            : parameter
        )),
      };
    });
  }, [updateEditableParams]);

  const handleParameterListValueChange = useCallback((
    parameterName: string,
    values: (string | null)[],
  ) => {
    updateEditableParams(params => applyManualParameterListValues(
      params,
      parameterName,
      values,
    ));
  }, [updateEditableParams]);

  const handleConfirmParameterReview = useCallback(async (selection: string | string[]) => {
    const inputNames = [...new Set(typeof selection === 'string' ? [selection] : selection)];
    const simulationId = workflow.simulationId;
    if (
      !simulationId
      || isParameterEditorBusy
      || isEditing
      || parameterReviewLockTokenRef.current !== null
      || inputNames.length === 0
      || inputNames.some(inputName => !reviewRequiredParameterInputNames.has(inputName))
    ) return;

    const lockToken = Symbol('parameter-review');
    parameterReviewLockTokenRef.current = lockToken;
    const releaseSessionMutationLock = acquireSessionMutationLock(workflow.chatSessionId);
    const isCurrentOperation = createSessionOperationGuard();
    setIsParameterOperationPending(true);
    setParameterReviewPendingInputName(inputNames[0]);
    setParameterReviewErrorDetails(null);
    setError(null);

    try {
      const simulation = await confirmSimulationParameterReview(simulationId, inputNames);
      if (
        !isCurrentOperation()
        || sidebarWorkflowIdentityRef.current.simulationId !== simulationId
      ) {
        setSimulationListRefreshKey(key => key + 1);
        return;
      }
      if (simulation.simulationId !== simulationId) {
        throw {
          code: 'SIMULATION_PARAMETER_REVIEW_IDENTITY_MISMATCH',
          message: 'The review response belongs to a different simulation.',
        };
      }
      if (!getEditableCanonicalSimulationParameters(simulation.parameters)) {
        throw {
          code: 'SIMULATION_PARAMETER_CONTRACT_INVALID',
          message: 'The review response did not contain canonical parameter generation metadata.',
        };
      }

      setWorkflow(previous => {
        if (previous.simulationId !== simulationId) return previous;
        const parentStage = mapSimulationStageToWorkflowStage(simulation.status);
        return {
          ...previous,
          simulationStatus: simulation.status,
          parameters: simulation.parameters,
          isExecutable: simulation.isExecutable,
          executionPreparation: simulation.executionPreparation,
          missingFields: simulation.missingFields || [],
          warnings: extractWarnings(simulation),
          stage: previous.jobStatus && isActiveJobStatus(previous.jobStatus)
            ? mapJobStatusToWorkflowStage(previous.jobStatus, parentStage)
            : parentStage,
          error: null,
          errorDetails: null,
        };
      });
      setParameterReviewErrorDetails(null);
      setSimulationListRefreshKey(key => key + 1);
    } catch (reviewError: unknown) {
      if (!isCurrentOperation()) {
        setSimulationListRefreshKey(key => key + 1);
        return;
      }
      const normalized = normalizeApiError(reviewError);
      setError(normalized.userMessage);
      setParameterReviewErrorDetails(toWorkflowErrorDetails(reviewError));
    } finally {
      releaseSessionMutationLock();
      if (parameterReviewLockTokenRef.current === lockToken) {
        parameterReviewLockTokenRef.current = null;
        setParameterReviewPendingInputName(null);
      }
      if (isCurrentOperation()) setIsParameterOperationPending(false);
    }
  }, [
    acquireSessionMutationLock,
    createSessionOperationGuard,
    isParameterEditorBusy,
    reviewRequiredParameterInputNames,
    isEditing,
    workflow.chatSessionId,
    workflow.simulationId,
  ]);

  const handleSaveParameters = useCallback(async () => {
    console.info('[ParameterSave] click', {
      simulationId: workflow.simulationId,
      jobStatus: workflow.jobStatus,
      hasEditableParameters: !!editableParams,
      isParameterEditorBusy,
    });
    if (!editableParams) {
      console.error('[ParameterSave] blocked', {
        code: 'PARAMETER_SAVE_EDITABLE_PARAMETERS_REQUIRED',
        phase: 'click-handler',
        message: '저장할 편집 파라미터가 없습니다.',
      });
      showParameterSaveBlockedError(
        'PARAMETER_SAVE_EDITABLE_PARAMETERS_REQUIRED',
        '저장할 편집 파라미터가 없습니다.',
        { phase: 'click-handler' },
      );
      return;
    }
    if (parameterSaveLockTokenRef.current !== null) return;
    if (isParameterEditorBusy) {
      console.error('[ParameterSave] blocked', {
        code: 'PARAMETER_SAVE_ALREADY_PENDING',
        phase: 'click-handler',
        message: '다른 파라미터 작업이 완료될 때까지 저장할 수 없습니다.',
      });
      showParameterSaveBlockedError(
        'PARAMETER_SAVE_ALREADY_PENDING',
        '다른 파라미터 작업이 완료될 때까지 저장할 수 없습니다.',
        { phase: 'click-handler' },
      );
      return;
    }
    const saveLockToken = Symbol('parameter-save');
    parameterSaveLockTokenRef.current = saveLockToken;

    try {
      await updateSimulationParameters(editableParams);
    } finally {
      if (parameterSaveLockTokenRef.current === saveLockToken) {
        parameterSaveLockTokenRef.current = null;
      }
    }
  }, [
    editableParams,
    isParameterEditorBusy,
    showParameterSaveBlockedError,
    updateSimulationParameters,
    workflow.jobStatus,
    workflow.simulationId,
  ]);

  // ---------- Derived state ----------
  const isWorkflowActive = workflow.stage !== 'idle';
  // Job selector가 가리키는 Result metadata 로딩이 끝난 direct VTK viewer만 표시한다.
  const readOnlyResultJobId = savedResultViewerJobId(workflow.chatSessionId, workflow.simulationId, currentChatSession,
    workflow.visualizationResultId, selectedResultSummary, selectedResultDetail);
  const viewerJobId = visualizationJobTargetId ?? readOnlyResultJobId;
  const showVisualization = !!workflow.visualizationResultId
    && !!selectedResultField
    && workflow.visualizationStatus === 'active'
    && !!viewerJobId
    && currentVisualizationJobId === viewerJobId;
  const hasAuthoritativeVisualizationResults = (
    jobResults.resultsSnapshot?.simulationId === workflow.simulationId
  );
  const isAwaitingVisualizationResult = (
    !!selectedVisualizationJobOption
    && hasAuthoritativeVisualizationResults
    && !selectedVisualizationJobOption.resultId
  );
  const initialGridConfiguration = useMemo(() => {
    const appliedParameters = getEditableCanonicalSimulationParameters(workflow.parameters);
    return readVtkGridConfiguration(
      appliedParameters?.parameters ?? editableParams?.parameters ?? [],
    );
  }, [editableParams?.parameters, workflow.parameters]);
  const activeVisualizationPaneIndex = clampVisualizationPaneIndex(
    effectiveVisualizationSplitMode,
    selectedVisualizationPane,
  );
  const selectedVisualizationTimestep = showVisualization
    ? visualizationPaneTimesteps[activeVisualizationPaneIndex] ?? null
    : null;
  const selectedVisualizationDerivedSource = visualizationPaneDerivedSources[
    activeVisualizationPaneIndex
  ];
  const selectedVisualizationDohyenOperation = visualizationPaneDohyenOperations[
    activeVisualizationPaneIndex
  ];
  const isSelectedPaneElectricPotentialLoading = !!selectedVisualizationDohyenOperation
    && selectedVisualizationDohyenOperation.resultId === workflow.visualizationResultId
    && selectedVisualizationDohyenOperation.timestep === selectedVisualizationTimestep;
  const isSelectedPaneElectricPotentialActive = !!selectedVisualizationDerivedSource
    && selectedVisualizationDerivedSource.field === ELECTRIC_POTENTIAL_FIELD
    && selectedVisualizationDerivedSource.resultId === workflow.visualizationResultId
    && selectedVisualizationDerivedSource.timestep === selectedVisualizationTimestep
    && !isSelectedPaneElectricPotentialLoading;

  const parameterCompositionValidationError = useMemo(() => (
    editableParams
      ? validateWeightFractionLiterals(
          expandLegacyWeightFractionValues(
            editableParams.parameters
              .filter(parameter => parameter.parameterName === 'Weight fraction of alloy element')
              .map(parameter => parameter.value),
          ),
        )
      : null
  ), [editableParams]);
  const parameterSaveActionBlockedReason = parameterCompositionValidationError === 'sum'
    ? t('simulation2.parameters.compositionSumError')
    : parameterCompositionValidationError === 'invalid'
      ? t('simulation2.parameters.compositionLiteralError')
      : !editableParams?.inputTemplate
        ? t('simulation2.parameters.saveBlockedTemplate')
        : isParameterEditorBusy
          ? t('simulation2.parameters.saveBlockedPending')
          : undefined;
  const isSaveParametersDisabled = !editableParams
    || isParameterEditorBusy
    || !editableParams.inputTemplate
    || parameterCompositionValidationError !== null;
  const parameterRunBlockedReason = useMemo(() => {
    if (canStartSimulation) return '';
    if (isExecutionTdbUnresolved) return language === 'ko' ? '선택한 템플릿의 기본 TDB를 확인 중입니다.' : 'Confirming the selected template default TDB.';
    if (
      isSessionRestoring
      || isWorkflowSnapshotUnresolved
      || isParameterWorkPending
      || isChatMessagePending
      || isRunRequestPending
      || isRunReviewVerifying
      || isBackendActionPending
      || workflow.stage === 'chatting'
      || workflow.stage === 'submitting'
      || workflow.stage === 'visualizing'
    ) {
      return workflow.currentStep || t('simulation2.parameters.runBlockedPending');
    }
    if (isEditing) return t('simulation2.parameters.runBlockedUnsaved');
    if (!workflow.simulationId) return t('simulation2.parameters.runBlockedEmpty');
    if (!hasCurrentCanonicalParameterContract) {
      return t('simulation2.parameters.runBlockedManualContract');
    }
    if (workflow.stage === 'failed') {
      return workflow.error || t('simulation2.parameters.runBlockedFailed');
    }
    if (workflow.stage === 'cancelled') {
      return t('simulation2.parameters.runBlockedCancelled');
    }
    if (hasWorkflowParameterBodyValidationError || workflow.stage === 'draft') {
      return t('simulation2.parameters.runBlockedValidation');
    }
    return workflow.currentStep || t('simulation2.toolbar.startNeedsParametersTitle');
  }, [
    canStartSimulation,
    isExecutionTdbUnresolved,
    language,
    isBackendActionPending,
    hasCurrentCanonicalParameterContract,
    isChatMessagePending,
    isEditing,
    isParameterWorkPending,
    isRunRequestPending,
    isRunReviewVerifying,
    isSessionRestoring,
    isWorkflowSnapshotUnresolved,
    t,
    workflow.currentStep,
    workflow.error,
    workflow.simulationId,
    workflow.stage,
    hasWorkflowParameterBodyValidationError,
  ]);
  const parameterPanelError = parameterReviewErrorDetails ?? parameterSaveErrorDetails ?? (
    workflow.errorDetails && hasWorkflowParameterBodyValidationError
      ? workflow.errorDetails
      : null
  );

  // ---------- Shared result and visualization action derived state ----------
  // 중앙 Result workspace와 시각화 진입점이 공유하며 우측 context panel에는 전달하지 않는다.
  const canStopJob = !!workflow.jobId
    && isCancellableJobStatus(workflow.jobStatus);
  const canRequestStopJob = canStopJob;
  const isStopJobDisabled = isBackendActionPending
    || isCancelRequestPending
    || !canRequestStopJob;
  const stopJobButtonTitle = isCancelRequestPending
    ? t('simulation2.stopJob.stopPendingTitle')
    : isBackendActionPending
    ? t('simulation2.requestPending')
    : getStopJobButtonTitle(workflow.jobStatus, t);

  // Visualization 탭은 선택 Job의 최신 Result를 별도 action 없이 즉시 연다.
  // Result가 아직 없으면 simulation events WebSocket이 Result-ready 변화를
  // 전달할 때까지 같은 Job 선택을 유지한다.
  useEffect(() => {
    if (workbenchTab !== 'results') {
      resultTabVisualizationLoadAttemptRef.current = null;
      return;
    }
    if (
      sidebarVisualizationRequest
      || pendingActionRef.current
      || isBackendActionPending
      || isVisualizationPreparing
    ) return;

    if (
      !isResultTabResultSyncReady
      || !workflow.simulationId
      || !visualizationJobTargetId
    ) return;

    const resultSnapshot = jobResults.resultsSnapshot;
    const currentResultItems = resultSnapshot?.simulationId === workflow.simulationId
      ? resultSnapshot.items
      : [];
    const preparationTarget = pickLatestVisualizationCandidateResult(
      currentResultItems,
      visualizationJobTargetId,
    );
    if (!preparationTarget) {
      resultTabVisualizationLoadAttemptRef.current = null;
      return;
    }

    const isTargetReady = (
      visualizationPreparationState.resultId === preparationTarget.resultId
      && visualizationPreparationState.phase === 'ready'
      && workflow.visualizationResultId === preparationTarget.resultId
      && workflow.visualizationStatus === 'active'
    );
    if (isTargetReady) return;

    const attemptKey = getVisualizationTargetKey(
      workflow.chatSessionId,
      workflow.simulationId,
      preparationTarget.resultId,
    );
    if (resultTabVisualizationLoadAttemptRef.current === attemptKey) return;
    resultTabVisualizationLoadAttemptRef.current = attemptKey;

    const preferredField = selectedResultSummary?.resultId === preparationTarget.resultId
      ? selectedResultField
      : null;
    void openResultVisualization(
      preparationTarget,
      preferredField,
      {
        activateVisualizationView: false,
        selectOwningJob: false,
      },
    );
  }, [
    isBackendActionPending,
    isResultTabResultSyncReady,
    isVisualizationPreparing,
    jobResults.resultsSnapshot,
    openResultVisualization,
    selectedResultField,
    selectedResultSummary,
    sidebarVisualizationRequest,
    visualizationPreparationState.phase,
    visualizationPreparationState.resultId,
    visualizationJobTargetId,
    workbenchTab,
    workflow.chatSessionId,
    workflow.simulationId,
    workflow.visualizationResultId,
    workflow.visualizationStatus,
  ]);

  const reconcileCurrentJobSnapshot = useCallback((
    snapshot: SimulationJobListSnapshot | null,
  ) => {
    if (!snapshot) return;
    if (workflowSnapshotRestorePhaseRef.current !== 'idle') return;
    const identity = sidebarWorkflowIdentityRef.current;
    if (identity.simulationId !== snapshot.simulationId) return;
    if (identity.stage === 'submitting') return;
    if (pendingJobRestoreRef.current?.simulationId === snapshot.simulationId) return;
    if (uncertainJobSubmissions[snapshot.simulationId]) return;

    const activeSnapshotJob = pickLatestActiveJob(snapshot.items);
    if (activeSnapshotJob) {
      monitorActiveJob(activeSnapshotJob, snapshot.simulationId);
      return;
    }

    const currentJobIsPresent = !identity.jobId
      || snapshot.items.some(job => job.jobId === identity.jobId);
    // A just-created Job may briefly be absent from a list replica. Never
    // replace a known Job with an older historical row in that window.
    if (!currentJobIsPresent && identity.jobStatus) return;

    const snapshotJob = pickLatestJob(snapshot.items);
    if (!snapshotJob) return;

    // At this point the authoritative list contains the local Job and has no
    // active Job. Stop its monitor even when a newer terminal row wins latest;
    // otherwise the old monitor can overwrite the reconciled terminal state.
    const shouldStopCurrentMonitor = isActiveJobStatus(identity.jobStatus);
    if (shouldStopCurrentMonitor) stopJobMonitoring();
    setWorkflow(prev => {
      if (
        prev.simulationId !== snapshot.simulationId
        || prev.stage === 'submitting'
      ) return prev;

      const stableStatus = prev.jobId === snapshotJob.jobId
        ? getStableJobStatus(prev.jobStatus, snapshotJob.status)
        : snapshotJob.status;
      const terminalStage = mapJobStatusToWorkflowStage(stableStatus, prev.stage);
      return {
        ...prev,
        jobId: snapshotJob.jobId,
        jobStatus: stableStatus,
        cancelRequested: false,
        stage: terminalStage,
        currentStep: statusLabels[terminalStage] || '',
        error: stableStatus === 'failed' ? prev.error : null,
        errorDetails: stableStatus === 'failed' ? prev.errorDetails : null,
      };
    });
    void refreshSimulationListForTerminalJob(
      snapshot.simulationId,
      snapshotJob.jobId,
      snapshotJob.status,
    );
    refreshTerminalJob(snapshotJob.jobId, snapshot.simulationId);
  }, [
    monitorActiveJob,
    refreshSimulationListForTerminalJob,
    refreshTerminalJob,
    statusLabels,
    stopJobMonitoring,
    uncertainJobSubmissions,
  ]);

  useEffect(() => {
    reconcileCurrentJobSnapshot(currentJobsSnapshot);
  }, [currentJobsSnapshot, reconcileCurrentJobSnapshot]);

  useEffect(() => {
    const simulation = jobResults.simulation;
    if (!simulation || simulation.simulationId !== workflow.simulationId) return;

    setWorkflow(previous => {
      if (previous.simulationId !== simulation.simulationId) return previous;
      const nextWarnings = extractWarnings(simulation);
      const nextMissingFields = simulation.missingFields || [];
      const nextPreparation = simulation.executionPreparation === undefined
        ? previous.executionPreparation : simulation.executionPreparation;
      if (
        previous.simulationTitle === simulation.title
        && previous.simulationStatus === simulation.status
        && serializeSnapshot(previous.parameters) === serializeSnapshot(simulation.parameters)
        && previous.isExecutable === simulation.isExecutable
        && serializeSnapshot(previous.missingFields) === serializeSnapshot(nextMissingFields)
        && serializeSnapshot(previous.warnings) === serializeSnapshot(nextWarnings)
        && serializeSnapshot(previous.executionPreparation ?? null) === serializeSnapshot(nextPreparation ?? null)
      ) return previous;

      return {
        ...previous,
        simulationTitle: simulation.title,
        simulationStatus: simulation.status,
        parameters: simulation.parameters,
        isExecutable: simulation.isExecutable,
        executionPreparation: nextPreparation,
        missingFields: nextMissingFields,
        warnings: nextWarnings,
      };
    });
  }, [jobResults.simulation, workflow.simulationId]);

  const refreshJobsForWorkbench = jobResults.refreshJobsAfterMutation;
  const refreshResultsForWorkbench = refreshSimulationResultsAfterMutation;
  const refreshJobLogForWorkbench = jobLog.refresh;
  const refreshCurrentChatMessagesForWorkbench = useCallback(async (): Promise<boolean | null> => {
    const expectedGeneration = sessionOperationGenerationRef.current;
    const expectedSessionId = sidebarWorkflowIdentityRef.current.chatSessionId;
    const expectedSimulationId = sidebarWorkflowIdentityRef.current.simulationId;
    if (!expectedSessionId) return null;

    const refreshSequence = currentChatMessageRefreshSequenceRef.current + 1;
    currentChatMessageRefreshSequenceRef.current = refreshSequence;
    const expectedMutationRevision =
      chatMessageMutationRevisionsRef.current.get(expectedSessionId) ?? 0;
    const isCurrentMessageRefresh = () => (
      currentChatMessageRefreshSequenceRef.current === refreshSequence
      && sessionOperationGenerationRef.current === expectedGeneration
      && (chatMessageMutationRevisionsRef.current.get(expectedSessionId) ?? 0)
        === expectedMutationRevision
      && sidebarWorkflowIdentityRef.current.chatSessionId === expectedSessionId
      && sidebarWorkflowIdentityRef.current.simulationId === expectedSimulationId
    );

    try {
      const { items } = await getChatSessionMessages(expectedSessionId);
      if (!isCurrentMessageRefresh()) return null;

      const serverMessages = reconcileChatSessionMessages(expectedSessionId, items);
      setMessages(current => mergeRefreshedChatMessages(current, serverMessages));
      setChatMessageHistoryReadySessionId(expectedSessionId);
      return serverMessages.some(message => (
        message.processingStatus === 'pending'
        || message.deliveryStatus === 'sending'
      ));
    } catch (refreshError) {
      if (!isCurrentMessageRefresh()) return null;
      throw refreshError;
    }
  }, [reconcileChatSessionMessages]);

  const refreshCurrentSessionForWorkbench = useCallback(async (
    options: WorkbenchSessionRefreshOptions = {},
  ) => {
    if (isSessionRestoringRef.current) return;

    const {
      includeMessages = true,
      reconcileCompletedChat = false,
    } = options;

    const expectedGeneration = sessionOperationGenerationRef.current;
    const expectedSessionId = sidebarWorkflowIdentityRef.current.chatSessionId;
    const expectedSimulationId = sidebarWorkflowIdentityRef.current.simulationId;
    const expectedSimulationStatus = sidebarWorkflowIdentityRef.current.simulationStatus;
    const expectedParametersSnapshot = serializeSnapshot(workflow.parameters);
    const expectedIsExecutable = workflow.isExecutable;
    const expectedMissingFieldsSnapshot = serializeSnapshot(workflow.missingFields);
    const refreshSequence = currentSessionRefreshSequenceRef.current + 1;
    currentSessionRefreshSequenceRef.current = refreshSequence;
    const expectedChatMessageMutationRevision = expectedSessionId
      ? chatMessageMutationRevisionsRef.current.get(expectedSessionId) ?? 0
      : 0;
    let loadedSession: ChatSessionSummary | null = null;
    if (!expectedSessionId) return;
    const isCurrentRefresh = () => (
      currentSessionRefreshSequenceRef.current === refreshSequence
      && sessionOperationGenerationRef.current === expectedGeneration
      && (chatMessageMutationRevisionsRef.current.get(expectedSessionId) ?? 0)
        === expectedChatMessageMutationRevision
      && sidebarWorkflowIdentityRef.current.chatSessionId === expectedSessionId
      && sidebarWorkflowIdentityRef.current.simulationId === expectedSimulationId
    );

    try {
      const sessionRequest = getChatSession(expectedSessionId);
      const messagesRequest = includeMessages
        ? refreshCurrentChatMessagesForWorkbench()
        : Promise.resolve(null);
      const [sessionResult, messagesResult] = await Promise.allSettled([
        sessionRequest,
        messagesRequest,
      ]);
      if (!isCurrentRefresh()) return;

      if (sessionResult.status === 'rejected') throw sessionResult.reason;
      loadedSession = sessionResult.value;
      const session = sessionResult.value;
      setCurrentChatSession(session);
      if (messagesResult.status === 'rejected') throw messagesResult.reason;
      setError(null);

      if (!session.linkedSimulationId) {
        if (expectedSimulationId) {
          invalidateOperationsForRelationshipChange();
          cleanupActiveResources();
          resetVisualizationViewState();
          setSelectedResultSummary(null);
          setSelectedResultDetail(null);
        }
        setWorkflow(prev => prev.chatSessionId === expectedSessionId
          ? {
              ...INITIAL_WORKFLOW,
              chatSessionId: expectedSessionId,
              currentStep: statusLabels.idle,
            }
          : prev);
        return;
      }

      const simulationEventRevision = getSimulationEventRevision();
      const simulation = await getSimulation(session.linkedSimulationId);
      if (!isCurrentRefresh()) return;
      const relationshipChanged = expectedSimulationId !== simulation.simulationId;
      if (
        !relationshipChanged
        && getSimulationEventRevision() !== simulationEventRevision
      ) return;
      if (relationshipChanged) {
        invalidateOperationsForRelationshipChange();
        cleanupActiveResources();
        resetVisualizationViewState();
        setSelectedResultSummary(null);
        setSelectedResultDetail(null);
      }
      const simulationStage = mapSimulationStageToWorkflowStage(simulation.status);
      const hasRefreshedCanonicalParameters =
        getEditableCanonicalSimulationParameters(simulation.parameters) !== null;
      const pendingReceipt = pendingAppliedChatReceiptRef.current;
      const hasNewAppliedReceipt = pendingReceipt?.sessionId === expectedSessionId
        && pendingReceipt.simulationId === simulation.simulationId;
      const didReconcileCompletedChatSnapshot = (reconcileCompletedChat || hasNewAppliedReceipt)
        && hasRefreshedCanonicalParameters
        && (
          relationshipChanged
          || hasNewAppliedReceipt
          || serializeSnapshot(simulation.parameters) !== expectedParametersSnapshot
          || hasUnappliedCanonicalParameterValues(simulation.parameters, appliedEditableParamsRef.current)
          || simulation.isExecutable !== expectedIsExecutable
          || serializeSnapshot(simulation.missingFields || []) !== expectedMissingFieldsSnapshot
        );
      if (didReconcileCompletedChatSnapshot) {
        clearSupersededParameterErrors();
        if (hasNewAppliedReceipt) pendingAppliedChatReceiptRef.current = null;
        clearParameterDraft(simulation.simulationId);
        clearParameterDraft(null);
        clearRecentSimulationFile(simulation.simulationId);
        resetVisualizationPreparationState();
        resetVisualizationViewState();
        setIsEditing(false);
        setInputPreviewRefreshKey(key => key + 1);
        if (relationshipChanged) {
          // The accepted message already refreshed session ordering metadata.
          // Let the identity transition refresh only the Simulation catalog.
          skipNextSessionListTransitionRefreshRef.current = true;
        } else if (expectedSimulationStatus === simulation.status) {
          // A canonical replacement can keep the same parent status. In that
          // case there is no workflow transition to invalidate the catalog.
          setSimulationListRefreshKey(key => key + 1);
        }
      }
      setWorkflow(prev => {
        if (prev.chatSessionId !== expectedSessionId) return prev;
        if (prev.simulationId !== simulation.simulationId) {
          return {
            ...INITIAL_WORKFLOW,
            chatSessionId: expectedSessionId,
            simulationId: simulation.simulationId,
            simulationTitle: simulation.title,
            simulationStatus: simulation.status,
            parameters: simulation.parameters,
            isExecutable: simulation.isExecutable,
            executionPreparation: simulation.executionPreparation,
            missingFields: simulation.missingFields || [],
            warnings: extractWarnings(simulation),
            visualizationAvailability: 'checking',
            stage: simulationStage,
            currentStep: statusLabels[simulationStage] || '',
          };
        }
        const shouldRestoreChatWorkflow = prev.stage === 'chatting'
          && !isWorkflowJobActive(prev.jobStatus, prev.stage);
        return {
          ...prev,
          simulationTitle: simulation.title,
          simulationStatus: simulation.status,
          parameters: simulation.parameters,
          isExecutable: simulation.isExecutable,
          executionPreparation: simulation.executionPreparation,
          missingFields: simulation.missingFields || [],
          warnings: extractWarnings(simulation),
          ...(shouldRestoreChatWorkflow ? {
            stage: simulationStage,
            currentStep: statusLabels[simulationStage] || '',
            error: null,
            errorDetails: null,
          } : {}),
        };
      });
    } catch (refreshError) {
      if (!isCurrentRefresh()) return;
      if (reconcileCompletedChat) setSimulationListRefreshKey(key => key + 1);
      const normalized = normalizeApiError(refreshError);
      if (normalized.status === 404) {
        if (!loadedSession) {
          setSessionListRefreshKey(key => key + 1);
          setSimulationListRefreshKey(key => key + 1);
          resetDeletedCurrentSession(expectedSessionId, expectedSimulationId);
          return;
        }

        try {
          const latestSession = await getChatSession(expectedSessionId);
          if (!isCurrentRefresh()) return;
          if (latestSession.linkedSimulationId !== loadedSession.linkedSimulationId) {
            void refreshCurrentSessionForWorkbenchRef.current();
            return;
          }
        } catch (sessionRecheckError) {
          if (!isCurrentRefresh()) return;
          if (normalizeApiError(sessionRecheckError).status === 404) {
            setSessionListRefreshKey(key => key + 1);
            setSimulationListRefreshKey(key => key + 1);
            resetDeletedCurrentSession(expectedSessionId, expectedSimulationId);
            return;
          }
        }
      }
      setError(normalized.userMessage);
    }
  }, [
    clearParameterDraft,
    clearRecentSimulationFile,
    cleanupActiveResources,
    clearSupersededParameterErrors,
    getSimulationEventRevision,
    invalidateOperationsForRelationshipChange,
    refreshCurrentChatMessagesForWorkbench,
    resetDeletedCurrentSession,
    resetVisualizationPreparationState,
    resetVisualizationViewState,
    statusLabels,
    workflow.isExecutable,
    workflow.missingFields,
    workflow.parameters,
  ]);
  refreshCurrentSessionForWorkbenchRef.current = refreshCurrentSessionForWorkbench;

  useEffect(() => {
    if (
      !workflow.chatSessionId
      || !isCurrentChatMessageHistoryReady
    ) return;

    const sessionId = workflow.chatSessionId;
    let observedPending = shouldObserveChatCompletionRef.current;
    let didReconcileCompletion = false;
    const subscription = subscribeChatSessionEvents(sessionId, {
      onEvent: event => {
        if (sidebarWorkflowIdentityRef.current.chatSessionId !== sessionId) return;
        if (event.type !== 'snapshot' && event.type !== 'updated') {
          // Resource errors are followed by a transport close. Let the shared
          // transport decide whether token refresh/reconnect can recover, and
          // surface only its terminal onError so transient failures cannot
          // overwrite unrelated workflow errors.
          return;
        }

        // A WebSocket snapshot is newer than every message GET that started
        // before it. Invalidate those reads before applying this snapshot so a
        // late focus/restore response cannot overwrite terminal messages.
        currentChatMessageRefreshSequenceRef.current += 1;
        const serverMessages = reconcileChatSessionMessages(sessionId, event.data.items);
        setMessages(current => mergeRefreshedChatMessages(current, serverMessages));
        setChatMessageHistoryReadySessionId(sessionId);
        const hasPending = serverMessages.some(message => (
          message.processingStatus === 'pending'
          || message.deliveryStatus === 'sending'
        ));
        const completionWasObserved = (observedPending || shouldObserveChatCompletionRef.current)
          && !hasPending;
        const pendingReceipt = pendingAppliedChatReceiptRef.current;
        const hasNewAppliedReceipt = pendingReceipt?.sessionId === sessionId
          && pendingReceipt.simulationId === sidebarWorkflowIdentityRef.current.simulationId;
        observedPending = hasPending;
        if (hasPending) didReconcileCompletion = false;
        if (!hasNewAppliedReceipt && (!completionWasObserved || didReconcileCompletion)) return;

        didReconcileCompletion = true;
        if (isSessionRestoringRef.current) {
          deferredChatSessionRefreshRef.current = {
            sessionId,
            reconcileCompletedChat: true,
          };
        } else {
          void refreshCurrentSessionForWorkbenchRef.current({
            includeMessages: false,
            reconcileCompletedChat: true,
          });
        }
      },
      onError: socketError => {
        if (
          !socketError.retryable
          && sidebarWorkflowIdentityRef.current.chatSessionId === sessionId
        ) {
          setError(normalizeApiError(socketError).userMessage);
        }
      },
    });

    return () => {
      subscription.cleanup();
    };
  }, [
    isCurrentChatMessageHistoryReady,
    reconcileChatSessionMessages,
    workflow.chatSessionId,
  ]);

  const runWorkbenchRefresh = useCallback((includeJobLog: boolean) => {
    if (isSessionRestoring) return;

    const expectedSessionGeneration = sessionOperationGenerationRef.current;
    const expectedSessionId = sidebarWorkflowIdentityRef.current.chatSessionId;
    const expectedSimulationId = sidebarWorkflowIdentityRef.current.simulationId;
    const identityKey = [
      expectedSessionGeneration,
      expectedSessionId ?? 'no-session',
      expectedSimulationId ?? 'no-simulation',
    ].join(':');
    const inFlightRefresh = workbenchRefreshInFlightRef.current;
    if (inFlightRefresh?.identityKey === identityKey) {
      if (includeJobLog) void refreshJobLogForWorkbench();
      return;
    }
    const now = Date.now();
    const previousRefresh = lastWorkbenchRefreshRef.current;
    if (
      previousRefresh?.identityKey === identityKey
      && now - previousRefresh.startedAt < WORKBENCH_FOCUS_REFRESH_THROTTLE_MS
    ) return;
    lastWorkbenchRefreshRef.current = { identityKey, startedAt: now };

    const pendingJobReconciliation = pendingJobRestoreRef.current;
    if (
      pendingJobReconciliation?.reconciliationPaused
      && pendingJobReconciliation.chatSessionId === expectedSessionId
      && pendingJobReconciliation.simulationId === expectedSimulationId
    ) {
      pendingJobReconciliation.reconciliationAttempt = 0;
      pendingJobReconciliation.reconciliationStartedAt = now;
      pendingJobReconciliation.reconciliationPaused = false;
      setPendingJobReconciliationRetryKey(key => key + 1);
    }

    workbenchRefreshSequenceRef.current += 1;
    const refreshEventKey = [
      'workbench-refresh',
      expectedSimulationId ?? 'no-simulation',
      workbenchRefreshSequenceRef.current,
    ].join(':');
    setSessionListRefreshKey(key => key + 1);
    setSimulationListRefreshKey(key => key + 1);
    const refreshPromise = Promise.all([
      refreshJobsForWorkbench(`${refreshEventKey}:jobs`),
      refreshResultsForWorkbench(`${refreshEventKey}:results`),
      includeJobLog ? refreshJobLogForWorkbench() : Promise.resolve(),
      refreshCurrentSessionForWorkbench(),
    ])
      .then(() => undefined)
      .catch(() => undefined);
    workbenchRefreshInFlightRef.current = { identityKey, promise: refreshPromise };
    void refreshPromise.finally(() => {
      if (workbenchRefreshInFlightRef.current?.promise === refreshPromise) {
        workbenchRefreshInFlightRef.current = null;
      }
    });
  }, [
    refreshJobLogForWorkbench,
    refreshJobsForWorkbench,
    refreshResultsForWorkbench,
    refreshCurrentSessionForWorkbench,
    isSessionRestoring,
  ]);
  const refreshWorkbench = useCallback(() => {
    runWorkbenchRefresh(true);
    if (workflow.visualizationResultId) void refreshVisualization(workflow.visualizationResultId);
  }, [runWorkbenchRefresh, workflow.visualizationResultId]);

  useEffect(() => {
    const refreshVisibleWorkbench = () => {
      if (document.visibilityState !== 'visible') return;
      runWorkbenchRefresh(false);
    };
    window.addEventListener('focus', refreshVisibleWorkbench);
    document.addEventListener('visibilitychange', refreshVisibleWorkbench);
    return () => {
      window.removeEventListener('focus', refreshVisibleWorkbench);
      document.removeEventListener('visibilitychange', refreshVisibleWorkbench);
    };
  }, [runWorkbenchRefresh]);

  const chatPanelHeightClass = 'h-full min-h-0';
  const showRunProgress = workflow.stage === 'submitting'
    || workflow.stage === 'queued'
    || workflow.stage === 'running';
  const workflowFallbackError = workflow.error
    ? {
        code: 'WORKFLOW_ACTION_ERROR',
        message: workflow.error,
      }
    : null;
  const workbenchFallbackError = error
    ? {
        code: 'WORKBENCH_ACTION_ERROR',
        message: error,
      }
    : null;
  const isSimulationFailureOutcome = workflow.stage === 'failed'
    && (
      workflow.jobStatus === 'failed'
      || workflow.simulationStatus === 'failed'
    )
    && (
      workflow.errorDetails === null
      || workflow.errorDetails.code === 'SIMULATION_RESTORE_FAILED'
      || workflow.errorDetails.code === 'SIMULATION_JOB_RESTORE_FAILED'
    );
  const workflowActionError = isSimulationFailureOutcome
    ? null
    : workflow.errorDetails ?? workflowFallbackError;
  const workflowContextError = isWorkflowSnapshotRestoring
    ? null
    : workflowActionError ?? workbenchFallbackError;
  const workbenchActionError = runReviewError
    ? runReviewFailureDetails?.message === runReviewError
      ? runReviewFailureDetails
      : {
          code: 'SIMULATION_RUN_REVIEW_ERROR',
          message: runReviewError,
        }
    : isWorkflowSnapshotRestoring
      ? null
      : workflowActionError
        ?? parameterReviewErrorDetails
        ?? parameterSaveErrorDetails
        ?? workbenchFallbackError;

  const parameterDefaults = useMemo(() => {
    if (!currentTemplateDetail) return null;
    return new Map(
      currentTemplateDetail.requestPayload.parameters.map(
        parameter => [getManualParameterIdentityKey(parameter), parameter.value],
      ),
    );
  }, [currentTemplateDetail]);

  // 선택 case 의 기본 TDB. 사용자가 catalog 에서 따로 고르지 않으면 이 값이 실행에 쓰인다.
  const templateDefaultTdbFile = currentTemplateDetail?.tdbFile ?? null;

  const parameterPanelNode = editableParams ? (
    <ParameterPanel
      editableParams={editableParams}
      activeParameterSectionId={parameterSectionNavigation.activeSectionId}
      parameterSectionIdPrefix={parameterSectionNavigation.idPrefix}
      inputFileContent={workflow.inputFileContent}
      isInputPreviewLoading={isInputPreviewLoading}
      inputPreviewError={inputPreviewErrorDetails}
      parameterDefaults={parameterDefaults}
      inputTemplates={manualInputTemplates}
      templateDefaultTdbFile={templateDefaultTdbFile}
      thermodynamicDatabases={thermodynamicDatabases}
      isLoadingThermodynamicDatabases={isLoadingThermodynamicDatabases}
      thermodynamicDatabaseError={thermodynamicDatabaseError}
      thermodynamicDatabaseCapabilities={thermodynamicDatabaseCapabilities}
      isLoadingThermodynamicDatabaseCapabilities={isLoadingThermodynamicDatabaseCapabilities}
      thermodynamicDatabaseCapabilitiesError={thermodynamicDatabaseCapabilitiesError}
      selectedTdbFile={selectedTdbFile === undefined ? effectiveExecutionTdbFile : selectedTdbFile}
      isBlankTemplateSelected={isBlankTemplateSelected}
      autoFocusFirstParameter={!workflow.simulationId}
      hasUnsavedChanges={isEditing}
      parameterDiagnostics={parameterDiagnostics}
      reviewRequiredParameterInputNames={reviewRequiredParameterInputNames}
      reviewPendingInputName={parameterReviewPendingInputName}
      compositionValidationError={parameterCompositionValidationError}
      validationErrorDetails={parameterPanelError}
      inputPayloadImportResult={inputPayloadImportResult}
      inputPayloadImportErrorDetails={inputPayloadImportErrorDetails}
      isLoading={isParameterEditorBusy}
      warnings={workflow.warnings}
      onInputTemplateChange={handleInputTemplateChange}
      onTdbFileChange={value => { resetRunRequestState(); setSelectedTdbFile(value); }}
      onCreateBlankParameters={handleCreateBlankParameters}
      onImportHistoricalParameters={handleOpenHistoricalImport}
      onImportInputPayloadFile={handleImportSimulationInputFile}
      onParameterValueChange={handleParameterValueChange}
      profileSessionKey={workflow.simulationId ?? workflow.chatSessionId ?? ''}
      chatProfileText={[...messages].reverse().find(message => message.role === 'assistant')?.content}
      onThermalProfileChange={thermalProfile => updateEditableParams(params => ({ ...params, thermalProfile }))}
      onParameterListValueChange={handleParameterListValueChange}
      onConfirmParameterReview={handleConfirmParameterReview}
      onConfirmParameterReviews={handleConfirmParameterReview}
    />
  ) : null;

  const actionScopedSessionId = chatStateSessionId;
  const isCurrentSessionMutationPending = isSessionRestoring
    || isWorkflowSnapshotUnresolved
    || isChatMessagePending
    || isCurrentSessionChatMessagePending
    || shouldShowAssistantPending
    || isCurrentSessionDeletePending
    || isParameterWorkPending
    || isRunRequestPending
    || isRunReviewVerifying
    || workflow.stage === 'submitting'
    || (!!actionScopedSessionId && sessionMutationLockIds.has(actionScopedSessionId));
  const sessionMutationLockedIds = useMemo(() => {
    const lockedIds = new Set([
      ...sessionMutationLockIds,
      ...chatMessagePendingSessionIds,
      ...serverPendingChatSessionIds,
    ]);
    if (shouldShowAssistantPending && actionScopedSessionId) {
      lockedIds.add(actionScopedSessionId);
    }
    if ((isSessionRestoring || isWorkflowSnapshotUnresolved) && actionScopedSessionId) {
      lockedIds.add(actionScopedSessionId);
    }
    return lockedIds;
  }, [
    actionScopedSessionId,
    chatMessagePendingSessionIds,
    isSessionRestoring,
    isWorkflowSnapshotUnresolved,
    serverPendingChatSessionIds,
    sessionMutationLockIds,
    shouldShowAssistantPending,
  ]);

  const renderChatPanel = (isActive: boolean) => (
    <ChatPanel
      className={chatPanelHeightClass}
      isActive={isActive}
      messages={messages}
      isWorkflowActive={isWorkflowActive}
      displayNickname={displayNickname}
      examplePrompts={examplePrompts}
      isMessagePending={isChatMessagePending}
      isSendBlocked={isChatSendBlocked}
      sendBlockedReason={isEditing && !hasExecutionOwnedChatState
        ? t('simulation2.chat.unsavedParametersHint')
        : null}
      isAwaitingAssistantResponse={shouldShowAssistantPending}
      chatSessionId={workflow.chatSessionId}
      input={input}
      onInputChange={setInput}
      currentSession={currentChatSession}
      isBackendActionPending={isBackendActionPending || isCurrentSessionMutationPending}
      onDeleteSessionStarted={handleSessionDeleteStarted}
      onDeleteSessionFailed={handleSessionDeleteFailed}
      onDeletedSession={handleDeletedSession}
      onRenamedSession={handleRenamedSession}
      onSendMessage={sendMessage}
      onRestoreFailedMessage={restoreFailedMessageDraft}
      canRateAssistantMessages={canUseFeedback}
    />
  );

  const handleSelectedResultFieldChange = useCallback((field: string | null) => {
    setSelectedResultField(field);
    setVisualizationPaneFields(prev => {
      const nextFields = [...prev];
      while (nextFields.length < 4) nextFields.push(null);
      nextFields[activeVisualizationPaneIndex] = field;
      return nextFields;
    });
    setVisualizationPaneDerivedSources(previousSources => {
      if (previousSources[activeVisualizationPaneIndex] === null) return previousSources;

      const nextSources = [...previousSources];
      nextSources[activeVisualizationPaneIndex] = null;
      return nextSources;
    });
    setVisualizationPaneDohyenOperation(activeVisualizationPaneIndex, null);
  }, [activeVisualizationPaneIndex, setVisualizationPaneDohyenOperation]);

  const handleSelectedResultDetailChange = useCallback((detail: ResultDetail) => {
    if (
      detail.resultId !== selectedResultSummary?.resultId
      || detail.simulationId !== workflow.simulationId
    ) return;
    setSelectedResultDetail(detail);
  }, [selectedResultSummary?.resultId, workflow.simulationId]);

  const handleSelectedVisualizationPaneChange = useCallback((paneIndex: number) => {
    const nextPaneIndex = clampVisualizationPaneIndex(effectiveVisualizationSplitMode, paneIndex);
    setSelectedVisualizationPane(nextPaneIndex);
    setSelectedResultField(currentField => visualizationPaneFields[nextPaneIndex] ?? currentField);
  }, [effectiveVisualizationSplitMode, visualizationPaneFields]);

  const handleVisualizationPaneTimestepChange = useCallback((
    paneIndex: number,
    timestep: number | null,
  ) => {
    setVisualizationPaneTimesteps(previousTimesteps => {
      if (previousTimesteps[paneIndex] === timestep) return previousTimesteps;

      const nextTimesteps = [...previousTimesteps];
      while (nextTimesteps.length < 4) nextTimesteps.push(null);
      nextTimesteps[paneIndex] = timestep;
      visualizationPaneTimestepsRef.current = nextTimesteps;
      return nextTimesteps;
    });
    setVisualizationPaneDerivedSources(previousSources => {
      const currentSource = previousSources[paneIndex];
      if (!currentSource || currentSource.timestep === timestep) return previousSources;

      const nextSources = [...previousSources];
      nextSources[paneIndex] = null;
      return nextSources;
    });

    const currentOperation = visualizationPaneDohyenOperationsRef.current[paneIndex];
    if (currentOperation && currentOperation.timestep !== timestep) {
      setVisualizationPaneDohyenOperation(paneIndex, null);
    }
  }, [setVisualizationPaneDohyenOperation]);

  const handleElectricPotentialConversionStateChange = useCallback((
    event: ElectricPotentialConversionEvent,
  ) => {
    if (event.status === 'restore') {
      setVisualizationPaneDerivedSources(previousSources => {
        const currentSource = previousSources[event.paneIndex];
        if (
          !currentSource
          || currentSource.resultId !== event.resultId
          || currentSource.timestep !== event.timestep
        ) return previousSources;

        const nextSources = [...previousSources];
        nextSources[event.paneIndex] = null;
        return nextSources;
      });
      setVisualizationPaneDohyenOperation(event.paneIndex, null);
      return;
    }

    if (event.status === 'activate-cached') {
      const isCurrentViewerSelection = visualizationResultIdRef.current === event.resultId
        && visualizationPaneTimestepsRef.current[event.paneIndex] === event.timestep;
      if (!isCurrentViewerSelection) return;

      setVisualizationPaneDerivedSources(previousSources => {
        const nextSources = [...previousSources];
        while (nextSources.length < 4) nextSources.push(null);
        nextSources[event.paneIndex] = {
          field: ELECTRIC_POTENTIAL_FIELD,
          resultId: event.resultId,
          timestep: event.timestep,
        };
        return nextSources;
      });
      setVisualizationPaneDohyenOperation(event.paneIndex, {
        phase: 'loading',
        resultId: event.resultId,
        timestep: event.timestep,
      });
      return;
    }

    if (event.status === 'processing') {
      setVisualizationPaneDohyenOperation(event.paneIndex, {
        phase: 'processing',
        resultId: event.resultId,
        timestep: event.timestep,
      });
      return;
    }

    const currentOperation = visualizationPaneDohyenOperationsRef.current[event.paneIndex];
    const isCurrentOperation = currentOperation?.resultId === event.resultId
      && currentOperation.timestep === event.timestep;
    if (!isCurrentOperation) return;

    if (event.status === 'idle') {
      setVisualizationPaneDohyenOperation(event.paneIndex, null);
      return;
    }

    const isCurrentViewerSelection = visualizationResultIdRef.current === event.resultId
      && visualizationPaneTimestepsRef.current[event.paneIndex] === event.timestep;
    if (!isCurrentViewerSelection) {
      setVisualizationPaneDohyenOperation(event.paneIndex, null);
      return;
    }

    setVisualizationPaneDerivedSources(previousSources => {
      const nextSources = [...previousSources];
      while (nextSources.length < 4) nextSources.push(null);
      nextSources[event.paneIndex] = {
        field: ELECTRIC_POTENTIAL_FIELD,
        resultId: event.resultId,
        timestep: event.timestep,
      };
      return nextSources;
    });
    setVisualizationPaneDohyenOperation(event.paneIndex, {
      phase: 'loading',
      resultId: event.resultId,
      timestep: event.timestep,
    });
  }, [setVisualizationPaneDohyenOperation]);

  const handleVisualizationPaneTimestepRendered = useCallback((
    paneIndex: number,
    fieldName: string | null,
    timestep: number,
  ) => {
    const currentOperation = visualizationPaneDohyenOperationsRef.current[paneIndex];
    if (
      fieldName !== ELECTRIC_POTENTIAL_FIELD
      || currentOperation?.phase !== 'loading'
      || currentOperation.timestep !== timestep
    ) return;
    setVisualizationPaneDohyenOperation(paneIndex, null);
  }, [setVisualizationPaneDohyenOperation]);

  const handleVisualizationPaneLoadingError = useCallback((
    paneIndex: number,
    fieldName: string | null,
  ) => {
    const currentOperation = visualizationPaneDohyenOperationsRef.current[paneIndex];
    if (fieldName !== ELECTRIC_POTENTIAL_FIELD || currentOperation?.phase !== 'loading') return;

    setVisualizationPaneDohyenOperation(paneIndex, null);
    setVisualizationPaneDerivedSources(previousSources => {
      const currentSource = previousSources[paneIndex];
      if (
        currentSource?.resultId !== currentOperation.resultId
        || currentSource.timestep !== currentOperation.timestep
      ) return previousSources;

      const nextSources = [...previousSources];
      nextSources[paneIndex] = null;
      return nextSources;
    });
  }, [setVisualizationPaneDohyenOperation]);

  const handleVisualizationSplitModeChange = useCallback((mode: VisualizationSplitMode) => {
    const nextEffectiveMode = getSupportedVisualizationSplitMode(mode, visualizationSplitCapabilities);
    const nextPaneIndex = clampVisualizationPaneIndex(nextEffectiveMode, selectedVisualizationPane);
    setRequestedVisualizationSplitMode(mode);
    setSelectedVisualizationPane(nextPaneIndex);
    setSelectedResultField(currentField => visualizationPaneFields[nextPaneIndex] ?? currentField);
  }, [selectedVisualizationPane, visualizationPaneFields, visualizationSplitCapabilities]);

  const handleVisualizationSplitCapabilitiesChange = useCallback((
    capabilities: VisualizationSplitCapabilities,
  ) => {
    setVisualizationSplitCapabilities(currentCapabilities => (
      currentCapabilities['split-2'] === capabilities['split-2']
      && currentCapabilities['split-4'] === capabilities['split-4']
        ? currentCapabilities
        : capabilities
    ));
  }, []);

  useEffect(() => {
    const nextPaneIndex = clampVisualizationPaneIndex(
      effectiveVisualizationSplitMode,
      selectedVisualizationPane,
    );
    setSelectedResultField(currentField => visualizationPaneFields[nextPaneIndex] ?? currentField);
  }, [effectiveVisualizationSplitMode, selectedVisualizationPane, visualizationPaneFields]);

  const visualizationOwnerJobStatus = selectedResultDetail?.resultId === workflow.visualizationResultId
    ? selectedResultDetail.jobId === workflow.jobId
      ? workflow.jobStatus
      : selectedResultDetail.summary.jobStatus ?? null
    : selectedResultSummary?.resultId === workflow.visualizationResultId
      && selectedResultSummary.jobId === workflow.jobId
      ? workflow.jobStatus
      : null;
  const visualizationUsesCurrentJobGrid = !!workflow.jobId && (
    (
      selectedResultDetail?.resultId === workflow.visualizationResultId
      && selectedResultDetail.jobId === workflow.jobId
    )
    || (
      selectedResultSummary?.resultId === workflow.visualizationResultId
      && selectedResultSummary.jobId === workflow.jobId
    )
  );
  const visualizationResultSelectorProps = {
    options: visualizationJobOptions,
    selectedJobId: visualizationJobTargetId,
    isLoadingJobs: !!workflow.simulationId && jobResults.jobsLoading,
    hasJobsError: !!jobResults.jobsError,
    disabled: isBackendActionPending && pendingAction !== 'open-viz',
    onSelectedJobChange: handleVisualizationJobTargetChange,
  };
  const mobileVisualizationResultSelector = isMobilePresentation ? (
    <MobileVisualizationResultSelector {...visualizationResultSelectorProps} />
  ) : null;
  const handleCheckpointStateChange = (state: JobCheckpointState) => {
    const operation = state.checkpoint?.operationId;
    if (state.status === 'running' && operation && state.checkpoint?.outputHistory) {
      const resultIds = new Set((jobResults.results ?? []).filter(result => result.jobId === state.jobId).map(result => result.resultId));
      if (selectedResultDetail?.jobId === state.jobId) resultIds.add(selectedResultDetail.resultId);
      let viewerChanged = false;
      resultIds.forEach(resultId => {
        const changed = markResultCheckpointGeneration(resultId, operation);
        if (changed && resultId === workflow.visualizationResultId) viewerChanged = true;
      });
      if (viewerChanged) setViewerCheckpointRevision(`${state.jobId}:${operation}`);
    }
    setWorkflow(previous => previous.jobId !== state.jobId ? previous : ({
      ...previous, jobStatus: state.status, stage: mapJobStatusToWorkflowStage(state.status, previous.stage),
      cancelRequested: false, error: null, errorDetails: null,
    }));
    setJobResultRefreshKey(key => key + 1);
    setSimulationListRefreshKey(key => key + 1);
    void jobResults.refreshJobs();
    retryJobRefresh();
  };
  const orderedFields = useCompositionFields(workflow.fieldsAvailable, currentVisualizationJobId ?? readOnlyResultJobId);
  const resultWorkspaceProps = {
    sessionId: actionScopedSessionId,
    openSelectedQualityViewer: selectedResultSummary ? () => { void openResultVisualization(selectedResultSummary, selectedResultField); } : undefined,
    getQualityFrames: () => {
      const distinct = new Map<string, ResultRenderedFrame>();
      const active = renderedResultFramesRef.current.get(activeVisualizationPaneIndex);
      for (const frame of [active, ...renderedResultFramesRef.current.values()]) {
        if (!frame) continue;
        if (frame.resultId !== workflow.visualizationResultId || frame.sourceKind !== 'original') continue;
        distinct.set(JSON.stringify([frame.fieldName, frame.arrayAssociation, frame.component, frame.outputTimestep]), frame);
      }
      return [...distinct.values()].slice(0, 4);
    },
    onPrepareQualityDraft: (assessment: Assessment) => {
      const frame = renderedResultFramesRef.current.get(activeVisualizationPaneIndex);
      if (assessment.sessionId !== workflow.chatSessionId || frame?.resultId !== assessment.resultId
        || workflow.visualizationResultId !== assessment.resultId || workbenchTab !== 'results'
        || input.trim() || isChatSendBlocked) return false;
      setInput(language === 'en'
        ? `Using this result and Assessment ID ${assessment.assessmentId}, draft the next simulation parameters. Show the evidence and expected change for each proposal. Prepare a draft only.`
        : `이 결과와 평가 ID ${assessment.assessmentId} 기준으로 다음 시뮬레이션 파라미터 초안을 만들어줘. 제안별 근거와 예상 변화를 설명하고 초안까지만 작성해줘.`);
      handleFloatingChatOpenChange(true);
      return true;
    },
    visualizationJobId: viewerJobId,
    selectedResultSummary,
    selectedResultDetail,
    requestResultDetail: loadResultDetail,
    selectedResultField,
    initialGrid: visualizationUsesCurrentJobGrid ? initialGridConfiguration : null,
    onSelectedResultFieldChange: handleSelectedResultFieldChange,
    onSelectedResultDetailChange: handleSelectedResultDetailChange,
    showVisualization,
    visualizationResultId: workflow.visualizationResultId,
    visualizationJobStatus: visualizationOwnerJobStatus,
    visualizationCacheStrategy: workbenchSettingsController.settings.vtkCacheStrategy,
    visualizationGeometryDetail: workbenchSettingsController.settings.vtkGeometryDetail,
    visualizationRenderingBackend: vtkRenderingBackend,
    visualizationRenderResolutionScale: workbenchSettingsController.settings.vtkRenderResolutionScale,
    preferExternalVisualizationTools: true,
    visualizationToolsPortalElement,
    visualizationStatusPortalElement,
    isViewerUiVisible: isVisualizationUiVisible,
    keyboardShortcutsEnabled: workbenchTab === 'results' && !tutorialDisplayState.blocking,
    visualizationToolbarStartContent: (
      <>
        {mobileVisualizationResultSelector}
        {VIEWER_UI_TOGGLE_ENABLED && <Button
          type="button"
          variant="outline"
          size={isMobilePresentation ? 'icon' : 'default'}
          className="h-9 shrink-0 gap-1.5 rounded-[var(--pfm-radius-control,8px)] px-2.5 text-xs [@media(pointer:coarse)]:h-11"
          aria-label={t(isVisualizationUiVisible ? 'simulation2.vtk.hideUi' : 'simulation2.vtk.showUi')}
          title={t(isVisualizationUiVisible ? 'simulation2.vtk.hideUi' : 'simulation2.vtk.showUi')}
          onClick={() => setIsVisualizationUiVisible(visible => !visible)}
        >
          {isVisualizationUiVisible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
          {!isMobilePresentation && t(isVisualizationUiVisible ? 'simulation2.vtk.hideUi' : 'simulation2.vtk.showUi')}
        </Button>}
      </>
    ),
    visualizationSplitMode: effectiveVisualizationSplitMode,
    visualizationSplitCapabilities,
    visualizationPaneFields,
    visualizationPaneTimesteps,
    visualizationPaneFieldOverrides: visualizationPaneDerivedSources.map((source, paneIndex) => (
      source
      && source.resultId === workflow.visualizationResultId
      && source.timestep === visualizationPaneTimesteps[paneIndex]
        ? source.field
        : null
    )),
    visualizationPaneLoadingLabels: visualizationPaneDohyenOperations.map((operation, paneIndex) => (
      operation
      && operation.resultId === workflow.visualizationResultId
      && operation.timestep === visualizationPaneTimesteps[paneIndex]
        ? t('simulation2.electricPotential.processing')
        : null
    )),
    selectedVisualizationPane: activeVisualizationPaneIndex,
    onSelectedVisualizationPaneChange: handleSelectedVisualizationPaneChange,
    onVisualizationPaneTimestepChange: handleVisualizationPaneTimestepChange,
    onVisualizationPaneTimestepRendered: handleVisualizationPaneTimestepRendered,
    onVisualizationPaneRenderedFrameChange: handleVisualizationPaneRenderedFrameChange,
    onVisualizationPaneLoadingError: handleVisualizationPaneLoadingError,
    onVisualizationSplitModeChange: isMobilePresentation
      ? undefined
      : handleVisualizationSplitModeChange,
    onVisualizationSplitCapabilitiesChange: handleVisualizationSplitCapabilitiesChange,
    fieldsAvailable: orderedFields,
  };
  const jobLogConsolePanelProps = {
    open: isJobLogPanelOpen && workbenchTab === 'results' && !tutorialDisplayState.blocking,
    onOpenChange: setIsJobLogPanelOpen,
    jobId: resultJobLogJobId,
    jobTargets: jobLogTargetOptions,
    selectedJobTargetId: selectedJobLogTargetId,
    automaticJobTargetId: automaticJobLogJobId,
    isJobTargetsLoading: jobResults.jobsLoading,
    jobTargetsError: jobResults.jobsError,
    data: jobLog.data,
    error: jobLog.error,
    olderError: jobLog.olderError,
    isLoading: jobLog.isLoading,
    isRefreshing: jobLog.isRefreshing,
    isLoadingOlder: jobLog.isLoadingOlder,
    isFollowing: jobLog.isFollowing,
    hasOlder: jobLog.hasOlder,
    olderLoadVersion: jobLog.olderLoadVersion,
    onJobTargetChange: handleJobLogTargetChange,
    onRefresh: jobLog.refresh,
    onLoadOlder: jobLog.loadOlder,
  };

  const openSavedViewer = useCallback(async (selection: ViewerWorkspaceSelection, isCurrent: () => boolean) => {
    const generation = sessionOperationGenerationRef.current;
    const detail = await getResult(selection.frame.resultId, { sync: false });
    if (!isCurrent() || generation !== sessionOperationGenerationRef.current) return;
    if (detail.jobId !== selection.jobId || detail.simulationId !== selection.simulationId) throw new Error('저장한 실행과 결과 연결을 다시 확인해 주세요.');
    setRequestedVisualizationSplitMode('single');
    setSelectedVisualizationPane(0);
    setSelectedJobId(selection.jobId);
    await openResultVisualization({ resultId: detail.resultId, jobId: detail.jobId, status: detail.status, createdAt: detail.completedAt ?? '' },
      selection.frame.fieldName, { initialOutputTimestep: selection.frame.outputTimestep, isCurrent });
  }, [openResultVisualization]);
  const savedViewer = useViewerWorkspace({ initialSnapshotId, entrySessionId,
    sessionTitle: currentChatSession?.sessionId === workflow.chatSessionId ? currentChatSession.title : undefined,
    sessionId: workflow.chatSessionId,
    simulationId: workflow.simulationId ?? (currentChatSession?.sessionId === workflow.chatSessionId ? currentChatSession.linkedSimulationId : null),
    // Viewer source restoration does not require an editable parameter dictionary.
    ready: !isSessionRestoring && workflowSnapshotRestorePhase !== 'loading' && !isBackendActionPending,
    navigate: handleSelectSession, open: openSavedViewer });
  const selectTreeItem = (sessionId: string, jobId: string | null, selectDefault: () => void) => {
    void savedViewer.selectFromTree(sessionId, jobId, restoreFailed => {
      if (restoreFailed) toast({ title: '저장한 화면을 복원하지 못했습니다.',
        description: '기본 화면을 엽니다. 저장한 작업 목록에서 원본 상태를 확인해 주세요.', variant: 'destructive' });
      selectDefault();
    });
  };
  const wasSavedViewerSavingRef = useRef(false);
  useEffect(() => {
    if (wasSavedViewerSavingRef.current && !savedViewer.controller.saving
      && savedViewer.controller.message) {
      toast({ title: '작업 저장', description: savedViewer.controller.message });
    }
    wasSavedViewerSavingRef.current = savedViewer.controller.saving;
  }, [savedViewer.controller.message, savedViewer.controller.saving, toast]);

  const dismissSavedViewerRestoration = savedViewer.dismissRestoration;
  const openEvidenceFrame = useCallback(async (source: AnalysisEvidenceSource, isCurrent: () => boolean) => {
    const generation = sessionOperationGenerationRef.current;
    const detail = await getResult(source.resultId, { sync: false });
    if (!isCurrent() || generation !== sessionOperationGenerationRef.current) return;
    if (detail.jobId !== source.jobId || detail.simulationId !== source.simulationId) throw new Error('근거의 실행과 결과 연결을 다시 확인해 주세요.');
    dismissSavedViewerRestoration();
    setRequestedVisualizationSplitMode('single'); setSelectedVisualizationPane(0); setSelectedJobId(source.jobId);
    await openResultVisualization({ resultId: detail.resultId, jobId: detail.jobId, status: detail.status, createdAt: detail.completedAt ?? '' },
      source.fieldName, { initialOutputTimestep: source.outputTimestep, isCurrent });
  }, [openResultVisualization, dismissSavedViewerRestoration]);
  const revealEvidence = useCallback(() => { setIsFloatingChatOpen(false); setWorkbenchTab('chat'); }, []);
  const parameterEvidence = useParameterEvidence(workflow.chatSessionId, revealEvidence);
  const { close: closeParameterEvidence, open: openParameterEvidenceRecord } = parameterEvidence;
  const revealAnalysisEvidence = useCallback(() => { closeParameterEvidence(); revealEvidence(); }, [closeParameterEvidence, revealEvidence]);
  const analysisEvidence = useAnalysisEvidence(workflow.chatSessionId, openEvidenceFrame, revealAnalysisEvidence);
  const closeAnalysisEvidence = analysisEvidence.close;
  const openParameterEvidence = useCallback((messageId: string) => { openParameterEvidenceRecord(messageId); closeAnalysisEvidence(); }, [closeAnalysisEvidence, openParameterEvidenceRecord]);

  const researchApplicationBlocked = !workflow.simulationId || isExecutionTdbUnresolved || isEditing || isParameterOperationPending || isParameterDraftHydrating
    || isWorkflowSnapshotUnresolved || isChatMessagePending || isSessionRestoring || isChatSessionSelectionTransition
    || !isCurrentChatMessageHistoryReady || hasBlockingServerPendingMessage || isCurrentSessionChatMessagePending
    || isCurrentSessionDeletePending || isRunRequestPending || isRunReviewOpen || isRunReviewVerifying
    || isBackendActionPending || hasExecutionOwnedChatState || executionPreparation.busy || !!executionPreparation.review;
  const researchCurrentStateKey = serializeSnapshot({ sessionId: workflow.chatSessionId, simulationId: workflow.simulationId,
    parameters: workflow.parameters, preparation: workflow.executionPreparation, status: workflow.simulationStatus });
  const researchActions = {
    sessionId: workflow.chatSessionId, currentStateKey: researchCurrentStateKey, blocked: researchApplicationBlocked,
    currentSnapshotFingerprint: workflow.executionPreparation?.snapshotFingerprint ?? null,
    applyingMessageId: researchApplicationOwner?.sessionId === workflow.chatSessionId ? researchApplicationOwner.messageId : null,
    acquireLock: (messageId: string) => {
      const sessionId = workflow.chatSessionId;
      if (!sessionId || researchApplicationBlocked || researchApplicationLockRef.current) return null;
      const token = Symbol('research-draft-apply'); researchApplicationLockRef.current = token;
      const releaseSession = acquireSessionMutationLock(sessionId);
      setResearchApplicationOwner({ sessionId, messageId });
      let released = false;
      return () => {
        if (released) return; released = true; releaseSession();
        if (researchApplicationLockRef.current === token) {
          researchApplicationLockRef.current = null; setResearchApplicationOwner(null);
        }
      };
    },
    onApplied: (detail: SimulationDetail) => {
      if (detail.chatSessionId !== sidebarWorkflowIdentityRef.current.chatSessionId
        || detail.simulationId !== sidebarWorkflowIdentityRef.current.simulationId) return;
      const canonical = getEditableCanonicalSimulationParameters(detail.parameters);
      clearParameterDraft(detail.simulationId); clearParameterDraft(null); clearRecentSimulationFile(detail.simulationId);
      appliedEditableParamsRef.current = canonical ? cloneEditableParams(canonical) : null;
      setEditableParams(canonical); setIsEditing(false); setInputPayloadImportResult(null); setInputPayloadImportErrorDetails(null);
      // A previous draft's Job override must not shadow this draft's saved TDB.
      setSelectedTdbFile(undefined);
      setInputPreviewRefreshKey(key => key + 1); setSimulationListRefreshKey(key => key + 1);
      setWorkflow(previous => previous.simulationId === detail.simulationId && previous.chatSessionId === detail.chatSessionId ? {
        ...previous, simulationTitle: detail.title, simulationStatus: detail.status, parameters: detail.parameters,
        isExecutable: detail.isExecutable, executionPreparation: detail.executionPreparation, missingFields: detail.missingFields,
        warnings: extractWarnings(detail), inputFileContent: null,
        stage: previous.jobStatus && isActiveJobStatus(previous.jobStatus) ? previous.stage : mapSimulationStageToWorkflowStage(detail.status),
        currentStep: language === 'ko' ? '원본 초안을 파라미터에 반영했습니다. 실행 준비와 시작은 별도 단계입니다.' : 'The original draft is reflected in the parameters. Preparation and Start are separate actions.',
        error: null, errorDetails: null,
      } : previous);
    },
    onViewParameters: () => handleWorkbenchTabChange('parameters'),
    onPrepare: () => { if (!preparationBlocked) void executionPreparation.open(); },
    canPrepare: !preparationBlocked && requiresExecutionPreparation(workflow.executionPreparation),
    reviewBlocked: isChatSendBlocked || isChatMessagePending || executionPreparation.busy || !!executionPreparation.review,
    onReview: async (request: ResearchDraftReviewRequest) => {
      if (isChatSendBlocked || isChatMessagePending || executionPreparation.busy || executionPreparation.review) return;
      revealEvidence();
      const content = language === 'ko'
        ? `선택한 원본 초안의 조성과 TDB로 ${request.temperatureMinK}–${request.temperatureMaxK} K, ${request.temperaturePoints}개 계산점, 압력 ${request.pressurePa} Pa에서 평형 몰 상분율을 검토해 주세요. 입력 적용과 시뮬레이션 시작은 별도로 진행하겠습니다.`
        : `Review equilibrium molar phase fractions for the selected original draft using its composition and TDB, from ${request.temperatureMinK} to ${request.temperatureMaxK} K with ${request.temperaturePoints} points at ${request.pressurePa} Pa. Input application and simulation Start are separate actions.`;
      await sendMessage(content, request);
    },
  };

  // ---------- Render ----------
  return (
    <ResearchDraftActionsContext.Provider value={researchActions}>
    <ViewerWorkspaceContext.Provider value={savedViewer.controller}>
    <AnalysisEvidenceContext.Provider value={analysisEvidence}>
    <ReviewedReferenceContext.Provider value={reviewedReference}>
    <ParameterEvidenceContext.Provider value={{ ...parameterEvidence, open: openParameterEvidence }}>
    <ParameterEvidenceMobileHost mobile={isMobilePresentation} />
    <AnalysisEvidenceMobileHost mobile={isMobilePresentation} />
    {userId && userRole && canUseFeedback && <FeedbackBoardDialog user={{ userId, role: userRole }} open={isFeedbackOpen} onOpenChange={setIsFeedbackOpen} />}
    {userId && userRole && <ExperimentBoardDialog user={{ userId, role: userRole }} open={isExperimentBoardOpen} onOpenChange={setIsExperimentBoardOpen} />}
    <CreateChatSessionDialog
      open={isCreateSessionDialogOpen}
      creating={isCreatingChatSession}
      error={createSessionError}
      onOpenChange={(open) => {
        setIsCreateSessionDialogOpen(open);
        if (!open) setCreateSessionError(null);
      }}
      onCreate={handleCreateSession}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const returnTarget = createSessionOpenerRef.current;
        createSessionOpenerRef.current = null;
        if (returnTarget?.isConnected && !returnTarget.matches(':disabled')) {
          returnTarget.focus();
        }
      }}
    />
    <HistoricalExperimentImportDialog
      open={isHistoricalImportOpen}
      onOpenChange={setIsHistoricalImportOpen}
      onImport={handleImportHistoricalExperiment}
      onSelectFallbackTemplate={handleStartManualDraftWithTemplate}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const returnTarget = historicalImportOpenerRef.current;
        historicalImportOpenerRef.current = null;
        if (returnTarget?.isConnected && !returnTarget.matches(':disabled')) {
          returnTarget.focus();
        }
      }}
    />
    <ExecutionPreparationDialog
      open={!!executionPreparation.review && !executionPreparation.mpiSelectionOpen}
      busy={executionPreparation.busy} error={executionPreparation.error}
      fingerprint={executionPreparation.review?.detail.executionPreparation?.snapshotFingerprint ?? null}
      values={executionPreparation.review?.values ?? []}
      options={executionPreparation.review?.options ?? { tdbFile: effectiveExecutionTdbFile, mpiNodes: [] }}
      onCancel={executionPreparation.cancel} onConfirm={() => void executionPreparation.prepare()}
      onManualMpi={() => executionPreparation.setMpiSelectionOpen(true)}
      onAutomaticMpi={() => executionPreparation.setMpiNodes([])}
    />
    <PreRunReviewDialog
      open={executionPreparation.mpiSelectionOpen} isVerifying={false} error={null}
      labels={{ title: language === 'ko' ? '실행 준비: MPI 노드 선택' : 'Preparation: select MPI nodes',
        description: language === 'ko' ? '준비에 사용할 노드를 선택합니다. 시뮬레이션을 제출하지 않습니다.' : 'Select preparation options without submitting a simulation.',
        confirm: language === 'ko' ? '선택하고 검토로 돌아가기' : 'Return to review' }}
      canViewNodeCpuUsage={canViewNodeMonitoring} nodeCpuUsageItems={preRunNodeCpuUsageQuery.data?.nodes}
      isLoadingNodeCpuUsage={preRunNodeCpuUsageQuery.isLoading} isNodeCpuUsageError={preRunNodeCpuUsageQuery.isError}
      onOpenChange={executionPreparation.setMpiSelectionOpen} onConfirm={executionPreparation.setMpiNodes}
    />
    <PreRunReviewDialog
      open={isRunReviewOpen}
      isVerifying={isRunReviewVerifying}
      error={runReviewError}
      canViewNodeCpuUsage={canViewNodeMonitoring}
      nodeCpuUsageItems={preRunNodeCpuUsageQuery.data?.nodes}
      isLoadingNodeCpuUsage={preRunNodeCpuUsageQuery.isLoading}
      isNodeCpuUsageError={preRunNodeCpuUsageQuery.isError}
      onOpenChange={handleRunReviewOpenChange}
      onConfirm={mpiNodes => confirmSimulationRun(createRunJobMetadata(mpiNodes, false))}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const returnTarget = runReviewOpenerRef.current;
        runReviewOpenerRef.current = null;
        returnTarget?.focus();
      }}
    />
    <IntegratedJobsContext.Provider value={currentSimulationJobs}>
    <VtkRequestCacheProvider
      persistentMaxContentBytes={vtkIndexedDbCacheMaxBytes}
      cacheScopeKey={workflow.visualizationResultId}
      cacheRetentionPolicy={workbenchSettingsController.settings.vtkCacheRetentionPolicy}
    >
    <PfmWorkbenchLayout
      sidebarSelectionSignal={sidebarSelectionSignal}
      sidebarEdgeRevealEnabled={workbenchTab === 'chat' || workbenchTab === 'parameters'}
      contextPanelEnabled={workbenchTab === 'results' || workbenchTab === 'nodeMonitoring'}
      toolbarActions={(
        <>
          <WorkbenchSecondaryActions
            onRefresh={refreshWorkbench}
            onOpenFeedback={canUseFeedback ? openFeedbackSheet : undefined}
            onOpenExperimentBoard={userId ? () => setIsExperimentBoardOpen(true) : undefined}
          />
          <WorkbenchHelpMenu
            onTutorialDisplayStateChange={handleTutorialDisplayStateChange}
          />
          {isMobilePresentation === false && (
            <WorkbenchSettingsDialog />
          )}
          <a
            href="https://cmsl.kookmin.ac.kr/"
            className="flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--pfm-radius-control,8px)] px-2 text-xs font-medium text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            title={t('simulation2.homePageLink')}
            data-workbench-home-link="true"
          >
            {t('simulation2.homePageLink')}
          </a>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 shrink-0 gap-1.5 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs font-medium text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary [@media(pointer:coarse)]:h-11"
            onClick={() => void logout()}
            title={t('logout')}
            aria-label={t('logout')}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden min-[1440px]:inline">{t('logout')}</span>
          </Button>
        </>
      )}
      sidebar={(
        <SimulationTreeSidebar
          currentSessionId={actionScopedSessionId}
          currentSimulationId={workflow.simulationId}
          currentSimulationTitle={workflow.simulationTitle}
          currentSimulationStatus={workflow.simulationStatus}
          currentJobId={viewedWorkspaceJobId}
          jobResults={jobResults}
          refreshKey={sessionListRefreshKey}
          simulationRefreshKey={simulationListRefreshKey}
          jobResultRefreshKey={jobResultRefreshKey}
          actionsDisabled={isBackendActionPending}
          sessionMutationLockedIds={sessionMutationLockedIds}
          visualizationSelectionDisabled={isBackendActionPending && pendingAction !== 'open-viz'}
          optimisticallyDeletingSessionId={optimisticallyDeletingSessionId}
          isOptimisticSessionDeletePending={isSessionDeletePending}
          onSelectSession={id => selectTreeItem(id, null, () => handleSelectSession(id))}
          onSelectSimulation={handleSelectSidebarSimulation}
          onSelectJob={(id, simulationId, job) => selectTreeItem(id, job.id, () => handleSelectSidebarJob(id, simulationId, job))}
          onNewSession={handleNewSession}
          onCancelJob={cancelJobById}
          onRenameJob={renameJobById}
          onDeleteSessionStarted={handleSessionDeleteStarted}
          onDeleteSessionFailed={handleSessionDeleteFailed}
          onDeletedSession={handleDeletedSession}
          onBulkDeleteSessionsStarted={handleBulkDeleteSessionsStarted}
          onBulkDeletedSessions={handleBulkDeletedSessions}
          onRenamedSession={handleRenamedSession}
        />
      )}
      contextPanel={(
        <ContextPanel
          activeTab={workbenchTab}
          visualizationPanel={(
            <VisualizationContextPanel
              simulationId={workflow.simulationId}
              adminOwnerUserId={userRole === 'admin' ? userId : null}
              runningJobNodes={runningJobNodes}
              hasJobSnapshot={jobResults.jobs !== null}
              hasJobNodesError={Boolean(jobResults.jobsError)}
              areJobNodesLoading={jobResults.jobsLoading}
              onRefreshRunningJobNodes={() => { void jobResults.refreshJobs(); }}
              isImported={visualizationOwnerJobStatus === 'imported'}
              runProgress={(
                <RunProgressSection
                  simulationId={workflow.simulationId}
                  jobId={workflow.jobId}
                  clusterDirectory={clusterDirectory}
                  statusLabel={statusLabels[workflow.stage] || statusLabels.idle}
                  events={workflow.events}
                  isWorkflowPending={isSessionRestoring
                    || isWorkflowSnapshotRestoring
                    || isParameterWorkPending
                    || isChatMessagePending
                    || isStartSimulationPending
                    || isBackendActionPending}
                  showRunProgress={showRunProgress}
                  workflowError={workflowContextError}
                />
              )}
              resultSelectorProps={visualizationResultSelectorProps}
              resultId={workflow.visualizationResultId}
              downloadContent={!isMobilePresentation && !showVisualization && visualizationJobTargetId ? (
                <IntegratedDataDownloadButton jobId={visualizationJobTargetId} jobLabel={selectedVisualizationJobOption?.jobTitle ?? visualizationJobTargetId} />
              ) : null}
              resultSummaryContent={runningNodesValue => (
                <div className="space-y-3">
                  <ResultWorkspace
                    mode="explorer"
                    className="space-y-3"
                    {...resultWorkspaceProps}
                    runningNodesValue={runningNodesValue}
                  />
                  <JobResultListCard
                    compact
                    bare
                    borderless
                    simulationId={workflow.simulationId}
                    jobResults={jobResults}
                    simulationTitle={workflow.simulationTitle}
                    actionsDisabled={isBackendActionPending}
                    onCancelJob={cancelJobById}
                    onSelectJob={handleSelectJobFromResultList}
                    onSelectResult={handleSelectResult}
                    canOpenFeedbackSheet={canUseFeedback}
                    onOpenFeedbackSheet={openFeedbackSheet}
                    selectedResultId={selectedResultSummary?.resultId ?? null}
                    selectedJobId={selectedJobId}
                    resultSyncFeedback={jobResultSyncFeedback}
                  />
                </div>
              )}
              selectedField={selectedResultField}
              fieldsAvailable={orderedFields}
              selectedPaneIndex={activeVisualizationPaneIndex}
              electricPotentialTimestep={selectedVisualizationTimestep}
              isElectricPotentialActive={isSelectedPaneElectricPotentialActive}
              onElectricPotentialConversionStateChange={handleElectricPotentialConversionStateChange}
              onFieldChange={handleSelectedResultFieldChange}
              onToolsPortalElementChange={setVisualizationToolsPortalElement}
            />
          )}
          nodeMonitoringPanel={(
            <div className="h-full min-h-0 overflow-x-hidden overflow-y-auto overscroll-y-contain p-3">
              <NodeMonitoringSummaryPanel
                compact
                count={nodeMonitoringQueries.count}
                cpuUsage={nodeMonitoringQueries.cpuUsage}
                isRefreshing={nodeMonitoringQueries.isRefreshing}
                onRefresh={nodeMonitoringQueries.refetchAll}
                title={t('simulation2.node.queryTitle')}
                description={t('simulation2.node.queryDescription')}
              />
            </div>
          )}
        />
      )}
    >
      {({
        navigationLeadingAction,
        navigationTrailingActions,
        isWorkbenchFullscreen,
        onToggleWorkbenchFullscreen,
      }) => (
      <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <WorkbenchTabs
        isVisualizationFullscreen={isWorkbenchFullscreen}
        navigationLeadingAction={navigationLeadingAction}
        navigationTrailingActions={navigationTrailingActions}
        mobileTitle={workflow.simulationTitle}
        activeTab={workbenchTab}
        isMobilePresentation={isMobilePresentation}
        simulationStatus={workflow.simulationStatus}
        onTabChange={handleWorkbenchTabChange}
        chatView={(
          <ChatWorkbenchView>
            {workbenchTab === 'chat' || !isFloatingChatOpen
              ? renderChatPanel(workbenchTab === 'chat')
              : null}
          </ChatWorkbenchView>
        )}
        parameterView={(
          <ParameterEvidenceDesktopHost mobile={isMobilePresentation}>
          <AnalysisEvidenceDesktopHost mobile={isMobilePresentation}>
          <ParametersWorkbenchView
            parameterNavigation={({ collapsed, onCollapsedChange }) => (
              <ParameterSectionTabs
                sections={parameterSectionNavigation.sections}
                activeSectionId={parameterSectionNavigation.activeSectionId}
                idPrefix={parameterSectionNavigation.idPrefix}
                ariaLabel={language === 'ko' ? '파라미터 편집기 섹션' : 'Parameter editor sections'}
                collapsed={collapsed}
                onCollapsedChange={onCollapsedChange}
                onSectionChange={parameterSectionNavigation.setActiveSectionId}
              />
            )}
            parameterPanel={parameterPanelNode}
            inputPayloadImportError={inputPayloadImportErrorDetails
              ? <ApiErrorNotice error={inputPayloadImportErrorDetails} compact />
              : null}
            hasParameters={!!editableParams}
            isLoading={isSessionRestoring
              || isWorkflowSnapshotUnresolved
              || isParameterWorkPending
              || isChatMessagePending}
            isSaveParametersDisabled={isSaveParametersDisabled}
            isSaveParametersPending={isParameterEditorBusy}
            saveParametersBlockedReason={parameterSaveActionBlockedReason}
            onSaveParameters={handleSaveParameters}
            onConfirmAllParameters={() => handleConfirmParameterReview([...reviewRequiredParameterInputNames])}
            reviewParameterCount={reviewRequiredParameterInputNames.size}
            isConfirmParametersDisabled={isParameterEditorBusy || isEditing || Boolean(parameterReviewPendingInputName)}
            onCreateManualDraft={handleCreateManualDraft}
            onImportInputPayloadFile={handleImportSimulationInputFile}
            onShowChat={() => setWorkbenchTab('chat')}
          />
          </AnalysisEvidenceDesktopHost>
          </ParameterEvidenceDesktopHost>
        )}
        visualizationView={(
          <VisualizationWorkbenchView
            showVisualization={showVisualization}
            isViewerUiVisible={isVisualizationUiVisible}
            isAwaitingResult={isAwaitingVisualizationResult}
            pendingResultJobTitle={selectedVisualizationJobOption?.jobTitle ?? null}
            isFullscreen={isWorkbenchFullscreen}
            preparationState={visualizationPreparationState}
            mobileToolbarContent={mobileVisualizationResultSelector}
            onStatusPortalElementChange={setVisualizationStatusPortalElement}
            onToggleFullscreen={onToggleWorkbenchFullscreen}
          >
            <ResultWorkspace
              mode="viewer"
              key={viewerCheckpointRevision ?? "initial-execution"}
              className="h-full min-h-0"
              {...resultWorkspaceProps}
            />
          </VisualizationWorkbenchView>
        )}
        resultFooter={(
          <>
          {!workflow.simulationId && !isSessionRestoring && actionScopedSessionId && currentChatSession?.sessionId === actionScopedSessionId && currentChatSession.linkedSimulationId && (
            <RunQualitySavedResults sessionId={actionScopedSessionId} simulationId={currentChatSession.linkedSimulationId}
              openResult={result => { void openResultVisualization(result, null, {selectOwningJob:false}); }}/>
          )}
          {refreshFeedback.jobId === workflow.jobId && <JobRefreshNotice
            {...refreshFeedback} onRetry={retryJobRefresh} />}
          {visualizationOwnerJobStatus === 'imported' ? <p className="p-3 text-xs text-muted-foreground">{language === 'en' ? 'Viewing an imported result. Opening it does not start a new calculation.' : '보관·업로드한 결과를 보고 있습니다. 이 결과를 열어도 새 계산은 실행되지 않습니다.'}</p> : (
          <WorkbenchRunControls
            canRun={canStartSimulation}
            runReason={canStartSimulation
              ? t('simulation2.parameters.runReady')
              : parameterRunBlockedReason || (isEditing
                ? t('simulation2.parameters.runBlockedUnsaved')
                : displayMissingFields.length > 0
                  ? t('simulation2.parameters.runBlockedMissing')
                  : t('simulation2.toolbar.startNeedsParametersTitle'))}
            isStarting={isStartSimulationPending || isRunReviewOpen}
            isExecutionActive={hasExecutionOwnedChatState}
            canStop={canStopJob}
            stopDisabled={isStopJobDisabled}
            isStopping={isCancelRequestPending || pendingAction === 'cancel-job'}
            stopTitle={stopJobButtonTitle}
            onRun={(mode) => void requestSimulationRun(mode)}
            onStop={() => void stopWorkflow()}
            checkpointControl={workflow.jobId && workflow.jobStatus ? (
              <JobCheckpointControls
                jobId={workflow.jobId}
                status={workflow.jobStatus}
                disabled={isBackendActionPending}
                onChanged={handleCheckpointStateChange}
              />
            ) : null}
            preparationControl={requiresExecutionPreparation(workflow.executionPreparation) && !hasExecutionOwnedChatState ? (
              <div className="flex min-w-0 flex-col items-end gap-1">
                <Button type="button" variant="outline" className="min-h-11 px-3"
                  disabled={preparationBlocked || executionPreparation.busy}
                  onClick={() => void executionPreparation.open()}>
                  {executionPreparation.busy ? (language === 'ko' ? '준비 확인 중…' : 'Preparing…') : (language === 'ko' ? '실행 준비' : 'Prepare')}
                </Button>
                {executionPreparation.error && !executionPreparation.review && <p role="alert" className="max-w-64 text-xs text-destructive">{executionPreparation.error}</p>}
              </div>
            ) : null}
            mobileLogControl={isMobilePresentation ? (
              <JobLogConsolePanel {...jobLogConsolePanelProps} presentation="mobile-sheet" />
            ) : null}
          />
          )}
          </>
        )}
        showNodeMonitoringTab={canViewNodeMonitoring}
        nodeMonitoringView={(
          <NodeCpuUsagePanel cpuUsage={nodeMonitoringQueries.cpuUsage} />
        )}
        vtkUploadView={<LocalVtkUploadView active={workbenchTab === 'vtkUpload'} sessionId={actionScopedSessionId} onImported={handleImportedResult} />}
        settingsView={<WorkbenchSettingsPage />}
          />
        </div>
        {workbenchTab === 'results' && !isWorkbenchFullscreen && !isMobilePresentation && (
          <JobLogConsolePanel {...jobLogConsolePanelProps} />
        )}
      </div>
      )}
    </PfmWorkbenchLayout>
    </VtkRequestCacheProvider>
    </IntegratedJobsContext.Provider>
    <FloatingChatPopup
      visible={workbenchTab !== 'chat'}
      reserveBottomNavigation={isMobilePresentation}
      open={isFloatingChatOpen}
      onOpenChange={handleFloatingChatOpenChange}
      onTriggerElementChange={setFloatingChatTriggerElement}
    >
      {isFloatingChatOpen ? renderChatPanel(true) : null}
    </FloatingChatPopup>
    <FloatingChatFirstUseSpotlight
      open={isFloatingChatFirstUseOpen}
      target={floatingChatTriggerElement}
    />
    <WorkbenchActionErrorPopup error={workbenchActionError} />
    <AlertDialog
      open={!!parameterConflictAlert}
      onOpenChange={(open) => {
        if (!open) setParameterConflictAlert(null);
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const returnTarget = parameterConflictReturnFocusRef.current;
          parameterConflictReturnFocusRef.current = null;
          if (returnTarget?.isConnected && !returnTarget.matches(':disabled')) {
            returnTarget.focus();
            return;
          }
          document.querySelector<HTMLElement>('[role="tab"][data-state="active"]')?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t('simulation2.parameters.conflictTitle')}</AlertDialogTitle>
          <AlertDialogDescription className="whitespace-pre-wrap break-words">
            {parameterConflictAlert?.message}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {parameterConflictAlert ? `${parameterConflictAlert.code} · HTTP 409` : ''}
        </div>
        <AlertDialogFooter>
          <AlertDialogAction className="[@media(pointer:coarse)]:min-h-11">
            {t('simulation2.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <AlertDialog
      open={!!cancelConfirmation}
      onOpenChange={(open) => {
        if (!open && cancelConfirmationRef.current) resolveCancelConfirmation(false);
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const returnTarget = cancelConfirmationReturnFocusRef.current;
          cancelConfirmationReturnFocusRef.current = null;
          if (returnTarget?.isConnected && !returnTarget.matches(':disabled')) {
            returnTarget.focus();
            return;
          }
          document.querySelector<HTMLElement>('[role="tab"][data-state="active"]')?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t('simulation2.cancelReview.title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('simulation2.cancelReview.description')} {cancelConfirmation?.jobId}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="rounded-lg border border-[color:color-mix(in_srgb,var(--pfm-status-warning,#a15c07)_30%,transparent)] bg-[var(--pfm-status-warning-soft,#fef3c7)] px-3 py-2 text-sm text-[var(--pfm-status-warning,#a15c07)]">
          {t('simulation2.cancelReview.warning')}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel className="[@media(pointer:coarse)]:min-h-11">
            {t('simulation2.cancelReview.keepRunning')}
          </AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90 [@media(pointer:coarse)]:min-h-11"
            onClick={() => resolveCancelConfirmation(true)}
          >
            {t('simulation2.cancelReview.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </ParameterEvidenceContext.Provider>
    </ReviewedReferenceContext.Provider>
    </AnalysisEvidenceContext.Provider>
    </ViewerWorkspaceContext.Provider>
    </ResearchDraftActionsContext.Provider>
  );
}
