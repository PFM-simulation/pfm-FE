'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Play } from 'lucide-react';

import { WorkbenchSecondaryActions } from '@/components/simulation/workbench/WorkbenchSecondaryActions';
import { JobResultListCard } from '@/components/simulation/results/JobResultListCard';
import {
  getPfmChatDraftKey,
  usePfmDraftStore,
} from '@/components/simulation/sessions/usePfmDraftStore';
import { usePfmParameterDraftStore } from '@/components/simulation/sessions/usePfmParameterDraftStore';
import { useSimulationJobResults } from '@/components/simulation/sessions/useSimulationJobResults';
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
import { ChatContextPanel } from '@/components/simulation/workbench/ChatContextPanel';
import { ChatWorkbenchView } from '@/components/simulation/workbench/ChatWorkbenchView';
import { ContextPanel } from '@/components/simulation/workbench/ContextPanel';
import { PfmWorkbenchLayout } from '@/components/simulation/workbench/PfmWorkbenchLayout';
import { ParametersWorkbenchView } from '@/components/simulation/workbench/ParametersWorkbenchView';
import { ResultContextPanel } from '@/components/simulation/workbench/ResultContextPanel';
import { ResultExplorerWorkbenchView } from '@/components/simulation/workbench/ResultExplorerWorkbenchView';
import { SimulationTreeSidebar } from '@/components/simulation/workbench/SimulationTreeSidebar';
import { VisualizationContextPanel } from '@/components/simulation/workbench/VisualizationContextPanel';
import { VisualizationWorkbenchView } from '@/components/simulation/workbench/VisualizationWorkbenchView';
import { WorkbenchTabs } from '@/components/simulation/workbench/WorkbenchTabs';
import type { WorkbenchResultMode, WorkbenchTab } from '@/components/simulation/workbench/types';
import { NodeMonitoringQueryPanel } from '@/components/node-monitoring/NodeMonitoringQueryPanel';
import {
  clampVisualizationPaneIndex,
  DEFAULT_VISUALIZATION_SPLIT_CAPABILITIES,
  getSupportedVisualizationSplitMode,
  getVisualizationPaneLabels,
  type VisualizationSplitCapabilities,
  type VisualizationSplitMode,
} from '@/components/simulation/viewer/visualizationSplitLayout';
import { useVtkCachePreferences } from '@/components/simulation/viewer/useVtkCachePreferences';
import {
  createChatSession,
  getChatSession,
  getChatSessionMessages,
  sendChatSessionMessage,
  type ChatSessionSummary,
} from '@/lib/api/chatSessions';
import {
  createSimulation,
  getSimulation,
  getSimulationInputPreview,
  getSimulationInputTemplate,
  getSimulationParameterDictionary,
  LAB_SIMULATION_PREVIEW_FILENAME,
  listSimulationInputTemplates,
  replaceManualSimulationParameters,
  type SimulationInputTemplateSummary,
  updateSimulation,
  type SimulationSummary,
} from '@/lib/api/simulations';
import {
  extractLabSimulationParameterKeyFromValidationPath,
  isLabSimulationParameterKey,
  type LabSimulationParameterKey,
} from '@/lib/api/labSimulationParameterCatalog';
import {
  cancelJob,
  isActiveJobStatus,
  isCancellableJobStatus,
  isTerminalJobStatus,
  listSimulationJobs,
  submitSimulationJob,
  type JobSummary,
  type JobStatus,
} from '@/lib/api/jobs';
import {
  getResult,
  listSimulationResults,
  type ResultDetail,
  type ResultSummary,
} from '@/lib/api/results';
import { ApiError } from '@/lib/apiClient';
import {
  getInvalidFields,
  normalizeApiError,
} from '@/lib/api/errors';
import { useToast } from '@/hooks/use-toast';
import { canAccessNodeMonitoring } from '@/lib/api/nodeMonitoring';
import { canUseFeedbackFeature } from '@/lib/api/feedbackForms';
import type {
  BackendAction,
  ChatMessage,
  EditableSimulationParameters,
  LabSimulationParameterValues,
  ManualParameterValue,
  WorkflowState,
} from './simulation2/workflowTypes';
import {
  mapJobStatusToWorkflowStage,
  mapSimulationStageToWorkflowStage,
} from './simulation2/workflowMappers';
import { ChatPanel } from './simulation2/ChatPanel';
import { GeneratedInputFileCard } from './simulation2/GeneratedInputFileCard';
import { ParameterPanel } from './simulation2/ParameterPanel';
import { PreRunReviewDialog } from './simulation2/PreRunReviewDialog';
import {
  CORE_NUMERIC_DRAFT_PREFIX,
  getCoreNumericDraftKey,
  isInvalidCoreNumericDraft,
  parseCompleteNumericDraft,
} from './simulation2/parameterNumericDraft';
import {
  buildReplaceManualSimulationParametersBody,
  getEditableManualSimulationParameters,
  buildUpdateSimulationBody,
  createManualSimulationParameterDraftFromDictionary,
  createManualSimulationParameterDraftFromTemplate,
  hydrateLlmSimulationParameters,
} from './simulation2/simulationParameterMappers';
import { ResultWorkspace } from './simulation2/ResultWorkspace';
import { useJobMonitorSession } from './simulation2/useJobMonitorSession';
import {
  computeExpectedProcessCount,
  extractWarnings,
  formatAssistantContent,
  formatMissingFieldReviewMessage,
  getEffectiveMpiPartition,
  getVisibleMissingFields,
  hasLlmValidationField,
  normalizeComposition,
  toWorkflowErrorDetails,
} from './simulation2/workflowHelpers';

// ---------- Types matching new specification ----------

const AMBIGUOUS_CREATE_HTTP_STATUSES = new Set([408, 502, 504]);

function cloneManualParameterValue(value: ManualParameterValue): ManualParameterValue {
  if (Array.isArray(value)) {
    return value.map(cloneManualParameterValue);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [key, cloneManualParameterValue(nestedValue)]),
    );
  }
  return value;
}

function formatElementSymbol(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1).toLowerCase()}`;
}

function normalizeAlloySystem(value: string | null | undefined): string | null {
  if (value == null) return null;
  return value.replace(/\b[A-Za-z]{1,2}\b/g, match => formatElementSymbol(match));
}

function isManualParameterValue(value: unknown): value is ManualParameterValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isManualParameterValue);
  if (typeof value === 'object') return Object.values(value).every(isManualParameterValue);
  return false;
}

function cloneEditableParams(params: EditableSimulationParameters): EditableSimulationParameters {
  const composition = normalizeComposition(params.composition) || { solvent: '', solutes: {} };
  const extraParameters = Object.entries(params.extraParameters).reduce<LabSimulationParameterValues>(
    (acc, [key, value]) => {
      if (isLabSimulationParameterKey(key) && isManualParameterValue(value)) {
        acc[key] = cloneManualParameterValue(value);
      }
      return acc;
    },
    {},
  );

  return {
    ...params,
    alloySystem: normalizeAlloySystem(params.alloySystem) || '',
    inputTemplate: typeof params.inputTemplate === 'string' ? params.inputTemplate : '',
    composition: {
      solvent: composition.solvent,
      solutes: { ...composition.solutes },
    },
    gridSize: toEditableGridSize(params.gridSize),
    coolingRate: toEditablePositiveNumber(params.coolingRate),
    dimension: toEditableString(params.dimension),
    extraParameters,
    runtimeParameters: params.runtimeParameters?.map(parameter => ({
      parameterName: parameter.parameterName,
      occurrence: parameter.occurrence,
      value: parameter.value,
    })),
  };
}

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

interface ManualParameterParseResult {
  valid: boolean;
  value: ManualParameterValue;
}

function parseManualParameterValue(
  key: string,
  value: string,
  currentValue?: ManualParameterValue,
): ManualParameterParseResult {
  if (!isLabSimulationParameterKey(key)) {
    return { valid: false, value: currentValue ?? value };
  }

  const trimmed = value.trim();
  if (!trimmed) return { valid: true, value: '' };

  if (typeof currentValue === 'number') {
    const numericValue = parseCompleteNumericDraft(value);
    return numericValue === null
      ? { valid: false, value: currentValue }
      : { valid: true, value: numericValue };
  }

  if (typeof currentValue === 'boolean') {
    if (trimmed === 'true') return { valid: true, value: true };
    if (trimmed === 'false') return { valid: true, value: false };
    return { valid: false, value: currentValue };
  }

  if (Array.isArray(currentValue)) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return Array.isArray(parsed) && isManualParameterValue(parsed)
        ? { valid: true, value: parsed }
        : { valid: false, value: currentValue };
    } catch {
      return { valid: false, value: currentValue };
    }
  }

  if (typeof currentValue === 'object' && currentValue !== null) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return (
        typeof parsed === 'object'
        && parsed !== null
        && !Array.isArray(parsed)
        && isManualParameterValue(parsed)
      )
        ? { valid: true, value: parsed }
        : { valid: false, value: currentValue };
    } catch {
      return { valid: false, value: currentValue };
    }
  }

  return { valid: true, value };
}

function getManualParameterParseReference(
  currentValue: ManualParameterValue | undefined,
  appliedValue: ManualParameterValue | undefined,
): ManualParameterValue | undefined {
  return currentValue === '' && appliedValue !== undefined
    ? appliedValue
    : currentValue;
}

function toEditableGridAxis(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function toEditableGridSize(value: unknown): EditableSimulationParameters['gridSize'] {
  if (!Array.isArray(value) || value.length !== 3) return [null, null, null];

  return value.map(toEditableGridAxis) as EditableSimulationParameters['gridSize'];
}

function toEditablePositiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function toEditableString(value: unknown): string {
  return typeof value === 'string' ? value : '';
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

function getLatestActiveJobAttempt(items: JobSummary[]): JobSummary | null {
  return items
    .filter(item => isActiveJobStatus(item.status))
    .sort((left, right) => {
      const leftTime = Date.parse(left.submittedAt);
      const rightTime = Date.parse(right.submittedAt);
      return (Number.isFinite(rightTime) ? rightTime : 0)
        - (Number.isFinite(leftTime) ? leftTime : 0);
    })[0] ?? null;
}

// ---------- Helpers ----------

const INITIAL_WORKFLOW: WorkflowState = {
  chatSessionId: null,
  simulationId: null,
  simulationTitle: null,
  simulationStatus: null,
  jobId: null,
  jobStatus: null,
  resultId: null,
  visualizableResultId: null,
  visualizationAvailability: 'unavailable',
  visualizationId: null,
  visualizationStatus: null,
  stage: 'idle',
  progress: 0,
  currentStep: '',
  error: null,
  errorDetails: null,
  events: [],
  fieldsAvailable: [],
  totalTimesteps: 0,
  currentTimestep: 0,
  inputFileContent: null,
  simulationType: null,
  alloySystem: null,
  composition: null,
  parameters: {},
  isExecutable: false,
  missingFields: [],
  warnings: [],
};

function pickActiveJob<T extends { jobId: string; status: JobStatus; submittedAt: string }>(
  jobs: T[],
): T | undefined {
  const running = jobs.find(j => j.status === 'running');
  if (running) return running;
  const pending = jobs.find(j => j.status === 'submitted' || j.status === 'pending');
  if (pending) return pending;
  return [...jobs].sort((a, b) =>
    new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
  )[0];
}

function pickLatestCompletedResult(results: ResultSummary[]): ResultSummary | null {
  const completed = results.filter(result => result.status === 'completed');
  if (completed.length === 0) return null;

  return [...completed].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )[0];
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function getResultFieldCandidates(result: ResultDetail): string[] {
  const candidates: string[] = [];
  const fields = result.summary?.fields;
  if (Array.isArray(fields)) {
    candidates.push(...fields.filter(isNonEmptyString));
  }

  const fieldSummaries = result.summary?.fieldSummaries;
  if (Array.isArray(fieldSummaries)) {
    candidates.push(
      ...fieldSummaries
        .map(field => field.fieldName)
        .filter(isNonEmptyString),
    );
  }

  return Array.from(new Set(candidates.map(field => field.trim()).filter(Boolean)));
}

function pickDefaultVisualizationField(fields: string[], preferredField?: string | null): string | null {
  if (preferredField && fields.includes(preferredField)) return preferredField;
  return fields.find(field => field === 'phase') ?? fields[0] ?? null;
}

function getStopJobButtonTitle(status: JobStatus | null, translate: (key: string) => string) {
  if (status === 'submitted') return translate('simulation2.stopJob.submittedTitle');
  if (status === 'pending') return translate('simulation2.stopJob.pendingTitle');
  if (status === 'running') return translate('simulation2.stopJob.runningTitle');
  return translate('simulation2.stopJob.unavailableTitle');
}

function getStopJobButtonLabel(status: JobStatus | null, translate: (key: string) => string) {
  return status === 'running'
    ? translate('simulation2.stopJob.runningLabel')
    : translate('simulation2.stopJob.cancelLabel');
}

// ---------- Component ----------

interface Simulation2PageProps {
  initialSessionId?: string | null;
  nickname?: string | null;
  userRole?: string | null;
}

interface FeedbackPromptJob {
  jobId: string;
  status: JobStatus;
}

interface CancelConfirmationRequest {
  jobId: string;
  resolve: (confirmed: boolean) => void;
}

export function Simulation2Page({
  initialSessionId = null,
  nickname = null,
  userRole = null,
}: Simulation2PageProps = {}) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useOptionalLanguage();
  const {
    preferences: vtkCachePreferences,
  } = useVtkCachePreferences();
  const statusLabels = useMemo<Record<string, string>>(() => (
    Object.fromEntries(
      STATUS_LABEL_STAGES.map(stage => [stage, t(`simulation2.status.${stage}`)]),
    ) as Record<string, string>
  ), [t]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionListRefreshKey, setSessionListRefreshKey] = useState(0);
  const [sidebarSelectionSignal, setSidebarSelectionSignal] = useState(0);
  // 시뮬레이션 리스트는 새 시뮬 생성 / 잡 제출 / 종료 등에서 갱신.
  const [simulationListRefreshKey, setSimulationListRefreshKey] = useState(0);
  // 잡/결과 리스트는 잡 폴링 진행 중 주기적으로 갱신.
  const [jobResultRefreshKey, setJobResultRefreshKey] = useState(0);
  const [workflow, setWorkflow] = useState<WorkflowState>(INITIAL_WORKFLOW);
  const jobResults = useSimulationJobResults({
    simulationId: workflow.simulationId,
    refreshKey: jobResultRefreshKey,
  });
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
  const [isLoading, setIsLoading] = useState(false);
  const [isAwaitingAssistantResponse, setIsAwaitingAssistantResponse] = useState(false);
  const [pendingAction, setPendingAction] = useState<BackendAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastAssistantNoteRef = useRef<string | null>(null);
  const reportedReadyRef = useRef<string | null>(null);
  const availabilityCheckSeqRef = useRef(0);
  const pendingActionRef = useRef<BackendAction | null>(null);
  const outgoingMessageSequenceRef = useRef(0);
  const manualTemplateListRequestedRef = useRef(false);
  // restore useEffect 가 startJobMonitoring 을 호출하기 위한 ref.
  // 함수 자체는 후술이라 초기값은 임시 noop, 후속 useEffect 가 실제 함수로 mirror.
  const startJobMonitoringRef = useRef<((jobId: string, simulationId: string) => void) | null>(null);
  // 결과 리스트에서 직접 VTK 뷰어를 열기 위한 핸들러 mirror.
  const openDirectVisualizationRef = useRef<((resultId: string, preferredField?: string | null) => Promise<void>) | null>(null);
  const [editableParams, setEditableParams] = useState<EditableSimulationParameters | null>(null);
  const appliedEditableParamsRef = useRef<EditableSimulationParameters | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [manualParameterInputs, setManualParameterInputs] = useState<Record<string, string>>({});
  const [manualInputTemplates, setManualInputTemplates] = useState<SimulationInputTemplateSummary[]>([]);
  const [manualTemplateError, setManualTemplateError] = useState<string | null>(null);
  const [isManualTemplateLoading, setIsManualTemplateLoading] = useState(false);
  const [isRunReviewOpen, setIsRunReviewOpen] = useState(false);
  const [isRunReviewVerifying, setIsRunReviewVerifying] = useState(false);
  const [runReviewError, setRunReviewError] = useState<string | null>(null);
  const runReviewSnapshotRef = useRef<string | null>(null);
  const runReviewOpenerRef = useRef<HTMLElement | null>(null);
  const runSubmissionLockRef = useRef(false);
  const hasInvalidCoreNumericDraft = useMemo(() => (
    Object.entries(manualParameterInputs).some(([key, value]) => (
      key.startsWith(CORE_NUMERIC_DRAFT_PREFIX) && isInvalidCoreNumericDraft(key, value)
    ))
  ), [manualParameterInputs]);
  const invalidExtraParameterKeys = useMemo(() => (
    Object.entries(manualParameterInputs)
      .filter(([key, value]) => {
        if (key.startsWith(CORE_NUMERIC_DRAFT_PREFIX)) return false;
        if (!isLabSimulationParameterKey(key)) return true;

        return !parseManualParameterValue(
          key,
          value,
          getManualParameterParseReference(
            editableParams?.extraParameters[key],
            appliedEditableParamsRef.current?.extraParameters[key],
          ),
        ).valid;
      })
      .map(([key]) => key)
  ), [editableParams?.extraParameters, manualParameterInputs]);
  const hasInvalidScientificValues = useMemo(() => {
    if (!editableParams) return false;

    const gridValues = editableParams.gridSize;
    const populatedGridValues = gridValues.filter(
      (value): value is number => typeof value === 'number',
    );
    const hasInvalidGridOverride = populatedGridValues.some(
      value => !Number.isInteger(value) || value <= 0,
    );
    const soluteValues = Object.values(editableParams.composition.solutes);
    const hasInvalidSolute = soluteValues.some(
      value => !Number.isFinite(value) || value < 0 || value >= 1,
    );
    const soluteTotal = soluteValues.reduce((sum, value) => sum + value, 0);
    const hasInvalidCoolingRate = (
      editableParams.coolingRate !== null
      && (!Number.isFinite(editableParams.coolingRate) || editableParams.coolingRate <= 0)
    );

    return hasInvalidGridOverride
      || hasInvalidSolute
      || soluteTotal >= 1
      || hasInvalidCoolingRate;
  }, [editableParams]);
  const hasInvalidParameterDraft = (
    hasInvalidCoreNumericDraft
    || invalidExtraParameterKeys.length > 0
    || hasInvalidScientificValues
  );
  useEffect(() => {
    if (hasInvalidParameterDraft) setIsEditing(true);
  }, [hasInvalidParameterDraft]);
  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>('chat');
  const [workbenchResultMode, setWorkbenchResultMode] = useState<WorkbenchResultMode>('explorer');
  const [visualizationToolsPortalElement, setVisualizationToolsPortalElement] = useState<HTMLDivElement | null>(null);
  const [visualizationTimestepControlsPortalElement, setVisualizationTimestepControlsPortalElement] = useState<HTMLDivElement | null>(null);
  const [requestedVisualizationSplitMode, setRequestedVisualizationSplitMode] = useState<VisualizationSplitMode>('single');
  const [visualizationSplitCapabilities, setVisualizationSplitCapabilities] = useState<VisualizationSplitCapabilities>(
    DEFAULT_VISUALIZATION_SPLIT_CAPABILITIES,
  );
  const effectiveVisualizationSplitMode = getSupportedVisualizationSplitMode(
    requestedVisualizationSplitMode,
    visualizationSplitCapabilities,
  );
  const [selectedVisualizationPane, setSelectedVisualizationPane] = useState(0);
  const [visualizationPaneFields, setVisualizationPaneFields] = useState<Array<string | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [currentChatSession, setCurrentChatSession] = useState<ChatSessionSummary | null>(null);
  const [isCreateSessionDialogOpen, setIsCreateSessionDialogOpen] = useState(false);
  const [isCreatingChatSession, setIsCreatingChatSession] = useState(false);
  const [createSessionError, setCreateSessionError] = useState<string | null>(null);
  const createSessionOpenerRef = useRef<HTMLElement | null>(null);
  const [selectedResultSummary, setSelectedResultSummary] = useState<ResultSummary | null>(null);
  const [selectedResultField, setSelectedResultField] = useState<string | null>(null);
  const canViewNodeMonitoring = canAccessNodeMonitoring(userRole);
  const canUseFeedback = canUseFeedbackFeature(userRole);
  const canOpenExperimentDashboard = userRole === 'admin';
  const [cancelConfirmation, setCancelConfirmation] = useState<CancelConfirmationRequest | null>(null);
  const cancelConfirmationRef = useRef<CancelConfirmationRequest | null>(null);
  const cancelConfirmationReturnFocusRef = useRef<HTMLElement | null>(null);
  const [feedbackPromptJob, setFeedbackPromptJob] = useState<FeedbackPromptJob | null>(null);
  const promptedFeedbackJobIdsRef = useRef<Set<string>>(new Set());
  const feedbackPromptReturnFocusRef = useRef<HTMLElement | null>(null);
  const previousJobStatusRef = useRef<{ jobId: string | null; status: JobStatus | null }>({
    jobId: null,
    status: null,
  });
  const previousJobResultRefreshStateRef = useRef({
    simulationId: workflow.simulationId,
    jobId: workflow.jobId,
    jobStatus: workflow.jobStatus,
    visualizationId: workflow.visualizationId,
  });

  useEffect(() => {
    if (!canViewNodeMonitoring && workbenchTab === 'nodeMonitoring') {
      setWorkbenchTab('chat');
    }
  }, [canViewNodeMonitoring, workbenchTab]);

  const requestFeedbackForTerminalJob = useCallback((jobId: string | null, status: JobStatus | null) => {
    if (!canUseFeedback || !jobId || !status || !isTerminalJobStatus(status)) return;
    if (promptedFeedbackJobIdsRef.current.has(jobId)) return;

    promptedFeedbackJobIdsRef.current.add(jobId);
    feedbackPromptReturnFocusRef.current = document.activeElement instanceof HTMLElement
      && document.activeElement !== document.body
      ? document.activeElement
      : null;
    setFeedbackPromptJob({ jobId, status });
  }, [canUseFeedback]);

  const openFeedbackSheet = useCallback((jobId: string | null = null) => {
    setFeedbackPromptJob(null);
    const query = jobId ? `?jobId=${encodeURIComponent(jobId)}` : '';
    router.push(`/simulation2/feedback-sheet${query}`);
  }, [router]);

  const openExperimentDashboard = useCallback(() => {
    router.push('/simulation2/experiments');
  }, [router]);

  useEffect(() => {
    const previous = previousJobStatusRef.current;
    const currentJobId = workflow.jobId;
    const currentStatus = workflow.jobStatus;
    const reachedTerminalStatus = !!currentJobId
      && !!currentStatus
      && isTerminalJobStatus(currentStatus)
      && (
        previous.jobId !== currentJobId
        || !isTerminalJobStatus(previous.status)
      );

    if (reachedTerminalStatus) {
      requestFeedbackForTerminalJob(currentJobId, currentStatus);
    }

    previousJobStatusRef.current = {
      jobId: currentJobId,
      status: currentStatus,
    };
  }, [
    requestFeedbackForTerminalJob,
    workflow.jobId,
    workflow.jobStatus,
  ]);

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
  const isBackendActionPending = pendingAction !== null || isJobSubmissionUncertain;
  const workflowErrorCategory = useMemo(
    () => workflow.errorDetails ? normalizeApiError(workflow.errorDetails).category : null,
    [workflow.errorDetails],
  );
  const workflowInvalidFields = useMemo(
    () => new Set(
      workflow.errorDetails && workflowErrorCategory === 'validation'
        ? getInvalidFields(workflow.errorDetails)
        : [],
    ),
    [workflow.errorDetails, workflowErrorCategory],
  );

  const isInvalidParameterField = useCallback(
    (field: string) => {
      const catalogKey = extractLabSimulationParameterKeyFromValidationPath(field);
      const normalizeField = (value: string) => value
        .replace(/^(parameters|simulation)\./, '')
        .split('.')
        .filter(Boolean)
        .map(segment => segment.replace(/[^a-zA-Z0-9]/g, '').toLowerCase())
        .join('.');
      const normalizedField = normalizeField(field);

      return Array.from(workflowInvalidFields).some(candidate => {
        const candidateCatalogKey = extractLabSimulationParameterKeyFromValidationPath(candidate);
        if (catalogKey || candidateCatalogKey) {
          return catalogKey !== null && candidateCatalogKey === catalogKey;
        }

        const normalizedCandidate = normalizeField(candidate);
        return (
          normalizedCandidate === normalizedField
          || normalizedCandidate.startsWith(`${normalizedField}.`)
          || normalizedField.startsWith(`${normalizedCandidate}.`)
        );
      });
    },
    [workflowInvalidFields],
  );

  const getParameterInputClass = useCallback(
    (field: string, baseClass = 'h-7 text-xs') => (
      isInvalidParameterField(field)
        ? `${baseClass} border-destructive focus-visible:ring-destructive`
        : baseClass
    ),
    [isInvalidParameterField],
  );

  const beginBackendAction = useCallback((action: BackendAction) => {
    if (pendingActionRef.current) return false;
    pendingActionRef.current = action;
    setPendingAction(action);
    return true;
  }, []);

  const endBackendAction = useCallback(() => {
    pendingActionRef.current = null;
    setPendingAction(null);
  }, []);

  const resetVisualizationViewState = useCallback(() => {
    setSelectedResultField(null);
    setRequestedVisualizationSplitMode('single');
    setSelectedVisualizationPane(0);
    setVisualizationPaneFields([null, null, null, null]);
  }, []);

  const examplePrompts = [
    "Al-Si 7% 합금의 등축정 응고 시뮬레이션",
    "Al-Mg 5% 고용체 응고 시뮬레이션",
    "Al-Cu 4% 석출 경화 합금 시뮬레이션",
    "Fe-Nd-B 자석 합금 시뮬레이션",
  ];
  const displayNickname = useMemo(() => nickname?.trim() || t('simulation2.userFallback'), [nickname, t]);

  const displayMissingFields = useMemo(() => getVisibleMissingFields(workflow.missingFields), [workflow.missingFields]);
  const needsLlmValidationReview = useMemo(() => hasLlmValidationField(workflow.missingFields), [workflow.missingFields]);

  const checkVisualizationAvailability = useCallback(
    async (
      simulationId: string,
      opts: { markChecking?: boolean } = {},
    ): Promise<string | null> => {
      const { markChecking = true } = opts;
      const requestSeq = ++availabilityCheckSeqRef.current;

      if (markChecking) {
        setWorkflow(prev => (!prev.simulationId || prev.simulationId === simulationId)
          ? {
              ...prev,
              simulationId: prev.simulationId ?? simulationId,
              visualizableResultId: null,
              visualizationAvailability: 'checking',
            }
          : prev);
      }

      try {
        const { items } = await listSimulationResults(simulationId);
        const latestCompletedResult = pickLatestCompletedResult(items || []);

        setWorkflow(prev => requestSeq === availabilityCheckSeqRef.current
          && (!prev.simulationId || prev.simulationId === simulationId)
          ? {
              ...prev,
              simulationId: prev.simulationId ?? simulationId,
              resultId: latestCompletedResult?.resultId ?? prev.resultId,
              visualizableResultId: latestCompletedResult?.resultId ?? null,
              visualizationAvailability: latestCompletedResult ? 'available' : 'unavailable',
            }
          : prev);

        return latestCompletedResult?.resultId ?? null;
      } catch {
        setWorkflow(prev => requestSeq === availabilityCheckSeqRef.current
          && (!prev.simulationId || prev.simulationId === simulationId)
          ? {
              ...prev,
              simulationId: prev.simulationId ?? simulationId,
              visualizableResultId: null,
              visualizationAvailability: 'error',
            }
          : prev);
        return null;
      }
    },
    [],
  );

  const {
    startJobMonitoring,
    stopJobPollingFallback,
    closeJobMonitorWS,
    cleanupJobMonitorSession,
    invalidateJobMonitorToken,
  } = useJobMonitorSession({
    jobStatus: workflow.jobStatus,
    statusLabels,
    setWorkflow,
    setIsLoading,
    checkVisualizationAvailability,
  });

  useEffect(() => {
    cleanupExpiredDrafts();
    cleanupExpiredParameterDrafts();
  }, [cleanupExpiredDrafts, cleanupExpiredParameterDrafts]);

  useEffect(() => {
    const simulationId = workflow.simulationId;
    if (
      !simulationId
      || !uncertainJobSubmissions[simulationId]
      || !workflow.jobStatus
      || workflow.jobStatus === 'submitted'
    ) return;

    clearJobSubmissionUncertain(simulationId);
  }, [
    clearJobSubmissionUncertain,
    uncertainJobSubmissions,
    workflow.jobStatus,
    workflow.simulationId,
  ]);

  // ---------- Restore session from URL ----------
  useEffect(() => {
    if (!initialSessionId) return;
    if (workflow.chatSessionId === initialSessionId) return;

    let cancelled = false;
    const restore = async () => {
      setIsLoading(true);
      setError(null);
      try {
        // 1) Session meta + messages
        const [session, { items }] = await Promise.all([
          getChatSession(initialSessionId),
          getChatSessionMessages(initialSessionId),
        ]);
        if (cancelled) return;

        const restoredMessages: ChatMessage[] = items.map((m) => ({
          id: m.messageId,
          role: m.role,
          content: m.content,
          timestamp: new Date(m.createdAt),
          deliveryStatus: m.role === 'user' ? 'sent' : undefined,
        }));
        setCurrentChatSession(session);
        setMessages(restoredMessages);
        lastAssistantNoteRef.current = null;
        reportedReadyRef.current = null;

        // 2) No linked simulation → idle workflow
        if (!session.linkedSimulationId) {
          setWorkflow(prev => ({
            ...prev,
            chatSessionId: session.sessionId,
            simulationId: null,
            stage: 'idle',
            currentStep: statusLabels.idle,
            warnings: [],
          }));
          return;
        }

        // 3) Fetch simulation detail
        const sim = await getSimulation(session.linkedSimulationId);
        if (cancelled) return;

        // 4) Apply simulation fields to workflow
        const restoredStage = mapSimulationStageToWorkflowStage(sim.status);
        const restoredWarnings = extractWarnings(sim);
        setSelectedResultSummary(null);
        setSelectedResultField(null);
        resetVisualizationViewState();
        setWorkflow(prev => ({
          ...prev,
          chatSessionId: session.sessionId,
          simulationId: sim.simulationId,
          simulationTitle: sim.title,
          simulationStatus: sim.status,
          resultId: null,
          visualizableResultId: null,
          visualizationAvailability: 'checking',
          visualizationId: null,
          visualizationStatus: null,
          simulationType: sim.simulationType,
          alloySystem: normalizeAlloySystem(sim.alloySystem),
          composition: normalizeComposition(sim.composition, sim.alloySystem),
          parameters: (sim.parameters as Record<string, unknown>) || {},
          isExecutable: sim.isExecutable,
          missingFields: sim.missingFields || [],
          warnings: restoredWarnings,
          inputFileContent: null, // input-preview useEffect 가 다시 가져옴
          stage: restoredStage,
          currentStep: statusLabels[restoredStage] || '',
          error: null,
          events: [],
        }));
        void checkVisualizationAvailability(sim.simulationId);

        if (uncertainJobSubmissions[sim.simulationId]) {
          let activeAttempt: JobSummary | null = null;
          try {
            const { items: jobs } = await listSimulationJobs(sim.simulationId, { sync: false });
            if (cancelled) return;
            activeAttempt = getLatestActiveJobAttempt(jobs);
          } catch {
            // Keep the persisted uncertainty lock when reconciliation cannot complete.
          }

          if (activeAttempt) {
            if (activeAttempt.status !== 'submitted') {
              clearJobSubmissionUncertain(sim.simulationId);
            }
            const activeStage = mapJobStatusToWorkflowStage(
              activeAttempt.status,
              restoredStage,
            );
            setWorkflow(prev => ({
              ...prev,
              jobId: activeAttempt.jobId,
              jobStatus: activeAttempt.status,
              stage: activeStage,
              currentStep: statusLabels[activeStage] || '',
              error: null,
              errorDetails: null,
            }));
            startJobMonitoringRef.current?.(activeAttempt.jobId, sim.simulationId);
          } else {
            const uncertainMessage = t('simulation2.job.submissionUncertain');
            setWorkflow(prev => ({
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
            }));
          }
          return;
        }

        // 5) Status-based actions
        // 'running' 시뮬은 잡 polling 만 재개해 진행 상태/이벤트를 따라간다.
        // 시각화는 사용자가 [시각화 열기] 를 명시적으로 누를 때만 생성.
        if (sim.status === 'running') {
          try {
            const { items: jobs } = await listSimulationJobs(sim.simulationId, { sync: false });
            if (cancelled) return;
            const activeJob = pickActiveJob(jobs);
            if (activeJob) {
              setWorkflow(prev => ({
                ...prev,
                jobId: activeJob.jobId,
                jobStatus: activeJob.status,
              }));
              // 잡 상태 모니터링만 재개. 자동 viz 생성 없음.
              startJobMonitoringRef.current?.(activeJob.jobId, sim.simulationId);
            }
          } catch {
          }
        } else if (sim.status === 'queued') {
          // 활성 잡 ID 만 채워 둔다 (사이드바 잡 리스트와 중단 버튼 노출 조건에 필요).
          // 아직 실행 시작 전이므로 viz 는 없고 polling 도 시작하지 않음.
          try {
            const { items: jobs } = await listSimulationJobs(sim.simulationId, { sync: false });
            if (cancelled) return;
            const activeJob = pickActiveJob(jobs);
            if (activeJob) {
              setWorkflow(prev => ({
                ...prev,
                jobId: activeJob.jobId,
                jobStatus: activeJob.status,
              }));
              if (isActiveJobStatus(activeJob.status)) {
                startJobMonitoringRef.current?.(activeJob.jobId, sim.simulationId);
              }
            }
          } catch {
          }
        } else if (sim.status === 'failed') {
          setWorkflow(prev => ({
            ...prev,
            stage: 'failed',
            error: '이전 시뮬레이션이 실패했습니다.',
            currentStep: statusLabels.failed,
          }));
        }
        // 'draft' / 'ready' / 'completed' → no further action; user edits or submits
      } catch (err: unknown) {
        if (cancelled) return;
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
        if (!cancelled) setIsLoading(false);
      }
    };

    restore();
    return () => { cancelled = true; };
    // workflow.chatSessionId 변경 (resetSessionState 등) 으로 effect 재발사하지 않는다.
    // 그 경로에서 restore 가 두 번 시작되어 cancelled-gate 와 race 를 만들어 isLoading 이 true 로 잠김.
    // initialSessionId (URL) 변경에만 반응하면 충분.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSessionId]);

  // ---------- Session cleanup / reset (Phase 5) ----------
  // Direct VTK visualization reads API server result content only; there is no viewer session cleanup call.
  const cleanupActiveResources = useCallback(() => {
    cleanupJobMonitorSession();
    lastAssistantNoteRef.current = null;
    reportedReadyRef.current = null;
  }, [cleanupJobMonitorSession]);

  // 세션 전환 시 6개 setter + cleanup 을 한 곳으로 묶어 누수/중복 방지.
  const resetSessionState = useCallback(() => {
    cleanupActiveResources();
    setMessages([]);
    setCurrentChatSession(null);
    setWorkflow(INITIAL_WORKFLOW);
    setError(null);
    setIsLoading(false);
    setIsAwaitingAssistantResponse(false);
    setSelectedResultSummary(null);
    setSelectedResultField(null);
    resetVisualizationViewState();
    pendingActionRef.current = null;
    setPendingAction(null);
    setIsEditing(false);
    setEditableParams(null);
  }, [cleanupActiveResources, resetVisualizationViewState]);

  // ---------- Session selection ----------
  const handleSelectSession = useCallback((sid: string) => {
    setSidebarSelectionSignal(signal => signal + 1);
    if (sid === workflow.chatSessionId) return;
    resetSessionState();
    router.replace(`/simulation2?session=${sid}`);
  }, [router, workflow.chatSessionId, resetSessionState]);

  const handleNewSession = useCallback(() => {
    createSessionOpenerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setCreateSessionError(null);
    setIsCreateSessionDialogOpen(true);
  }, []);

  const handleCreateSession = useCallback(async (title: string) => {
    setIsCreatingChatSession(true);
    setCreateSessionError(null);

    try {
      const session = await createChatSession({ title });
      resetSessionState();
      clearChatInputDraft(null);
      setCurrentChatSession(session);
      setWorkflow({
        ...INITIAL_WORKFLOW,
        chatSessionId: session.sessionId,
        currentStep: statusLabels.idle,
      });
      setSessionListRefreshKey(key => key + 1);
      setIsCreateSessionDialogOpen(false);
      router.replace(`/simulation2?session=${encodeURIComponent(session.sessionId)}`);
    } catch (createError) {
      setCreateSessionError(normalizeApiError(createError).userMessage);
    } finally {
      setIsCreatingChatSession(false);
    }
  }, [clearChatInputDraft, resetSessionState, router, statusLabels.idle]);

  const handleDeletedSession = useCallback((session: ChatSessionSummary) => {
    if (session.sessionId !== workflow.chatSessionId) return;

    cleanupActiveResources();
    setCurrentChatSession(null);
    setWorkflow(INITIAL_WORKFLOW);
    setError(null);
    setIsLoading(false);
    setIsAwaitingAssistantResponse(false);
    setSelectedResultSummary(null);
    setSelectedResultField(null);
    resetVisualizationViewState();
    pendingActionRef.current = null;
    setPendingAction(null);
    setIsEditing(false);
    setEditableParams(null);
    clearChatInputDraft(session.sessionId);
    clearParameterDraft(session.linkedSimulationId ?? workflow.simulationId);
    clearRecentSimulationFile(session.linkedSimulationId ?? workflow.simulationId);
    router.replace('/simulation2');
  }, [
    cleanupActiveResources,
    clearChatInputDraft,
    clearParameterDraft,
    clearRecentSimulationFile,
    resetVisualizationViewState,
    router,
    workflow.chatSessionId,
    workflow.simulationId,
  ]);

  const handleRenamedSession = useCallback((
    previous: ChatSessionSummary,
    updated: ChatSessionSummary,
  ) => {
    setSimulationListRefreshKey(k => k + 1);
    setSessionListRefreshKey(k => k + 1);

    if (updated.sessionId !== workflow.chatSessionId) return;

    setCurrentChatSession(updated);
    setWorkflow(prev => ({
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
    }));
  }, [workflow.chatSessionId]);

  // ---------- Simulation selection from list ----------
  // SimulationSummary 에는 chatSessionId 가 없으니 detail 을 받아 chatSessionId 로 라우팅한다.
  // 채팅 세션과 연결되지 않은 수동 시뮬레이션은 현재 페이지가 session URL 만 받으므로 안내만 보여준다.
  const handleSelectSimulation = useCallback(async (sim: SimulationSummary) => {
    try {
      const detail = await getSimulation(sim.simulationId);
      if (detail.chatSessionId) {
        setSidebarSelectionSignal(signal => signal + 1);
        if (detail.chatSessionId === workflow.chatSessionId) return;
        resetSessionState();
        router.replace(`/simulation2?session=${detail.chatSessionId}`);
      } else {
        setError('이 시뮬레이션은 채팅 세션과 연결되어 있지 않아 직접 열 수 없습니다.');
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '시뮬레이션을 불러오지 못했습니다.';
      setError(msg);
    }
  }, [router, workflow.chatSessionId, resetSessionState]);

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
  // stop_pending 은 취소 완료 상태가 아니므로 기존 monitor가 terminal 상태를 확인하도록 유지한다.
  const cancelJobById = useCallback(async (jobId: string) => {
    const confirmed = await requestJobCancellation(jobId);
    if (!confirmed) return;
    if (!beginBackendAction('cancel-job')) return;
    try {
      const cancelResponse = await cancelJob(jobId);

      if (cancelResponse.status !== 'cancelled') {
        notifyStopPending();
        return;
      }

      requestFeedbackForTerminalJob(jobId, 'cancelled');

      if (jobId === workflow.jobId && isCancellableJobStatus(workflow.jobStatus)) {
        stopJobPollingFallback();
        closeJobMonitorWS();
        invalidateJobMonitorToken();
        setWorkflow(prev => ({
          ...prev,
          stage: 'cancelled',
          jobStatus: 'cancelled',
          currentStep: t('simulation2.status.cancelledByUser'),
          error: null,
          errorDetails: null,
        }));
        setIsLoading(false);
        if (workflow.simulationId) {
          void checkVisualizationAvailability(workflow.simulationId, { markChecking: false });
        }
      }
    } catch (err) {
      const normalized = normalizeApiError(err);
      const errorTag = ` (${normalized.code}${normalized.status ? ` · HTTP ${normalized.status}` : ''})`;
      setWorkflow(prev => ({
        ...prev,
        error: normalized.userMessage,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: prev.currentStep || normalized.userTitle,
      }));
      toast({
        title: '잡 취소 실패',
        description: `백엔드에 취소 요청이 도달하지 못했거나 처리되지 않았습니다${errorTag}. 잠시 후 다시 시도해주세요.`,
        variant: 'destructive',
      });
    } finally {
      setJobResultRefreshKey(k => k + 1);
      setSimulationListRefreshKey(k => k + 1);
      endBackendAction();
    }
  }, [
    beginBackendAction,
    checkVisualizationAvailability,
    closeJobMonitorWS,
    endBackendAction,
    invalidateJobMonitorToken,
    notifyStopPending,
    requestJobCancellation,
    requestFeedbackForTerminalJob,
    stopJobPollingFallback,
    t,
    toast,
    workflow.jobId,
    workflow.jobStatus,
    workflow.simulationId,
  ]);

  const handleSelectResult = useCallback((result: ResultSummary) => {
    setSelectedResultSummary(result);
    setSelectedResultField(null);
    setWorkbenchResultMode('explorer');
    setWorkbenchTab('results');
  }, []);

  // ---------- Open visualization for a completed result ----------
  // Result 탭에서 사용자가 시각화 액션을 눌렀을 때 API 서버의 result content를
  // VTK.js 뷰어가 직접 읽을 수 있도록 로컬 viewer state만 연다.
  const openResultVisualization = useCallback(async (result: ResultSummary, preferredFieldOverride?: string | null) => {
    if (result.status !== 'completed') return;
    if (!beginBackendAction('open-viz')) return;

    try {
      setSelectedResultSummary(result);
      setWorkflow(prev => ({
        ...prev,
        resultId: result.resultId,
        visualizableResultId: result.resultId,
        visualizationAvailability: 'available',
        error: null,
        errorDetails: null,
      }));
      const preferredField = preferredFieldOverride ?? (
        selectedResultSummary?.resultId === result.resultId
          ? selectedResultField
          : null
      );
      await openDirectVisualizationRef.current?.(result.resultId, preferredField);
      setWorkbenchResultMode('visualization');
      setWorkbenchTab('results');
    } finally {
      endBackendAction();
    }
  }, [
    beginBackendAction,
    endBackendAction,
    selectedResultField,
    selectedResultSummary?.resultId,
  ]);

  const handleOpenResultVisualization = useCallback((result: ResultSummary, preferredField?: string | null) => {
    void openResultVisualization(result, preferredField ?? selectedResultField);
  }, [openResultVisualization, selectedResultField]);

  // ---------- Sync editable params from workflow ----------
  useEffect(() => {
    if (workflow.simulationId && !isEditing) {
      const nextEditableParams = getEditableManualSimulationParameters(workflow.parameters)
        ?? hydrateLlmSimulationParameters({
          simulationType: workflow.simulationType,
          alloySystem: workflow.alloySystem,
          composition: workflow.composition,
          parameters: workflow.parameters,
        });
      appliedEditableParamsRef.current = cloneEditableParams(nextEditableParams);
      const persistedDraft = getParameterDraft(workflow.simulationId);
      if (persistedDraft) {
        const restoredParams = cloneEditableParams(persistedDraft.params);
        const restoredIsDirty = !areEditableParamsEqual(restoredParams, nextEditableParams)
          || Object.entries(persistedDraft.manualParameterInputs).some(([key, rawValue]) => {
            if (key.startsWith(CORE_NUMERIC_DRAFT_PREFIX)) {
              return isInvalidCoreNumericDraft(key, rawValue);
            }
            if (!isLabSimulationParameterKey(key)) return true;

            return !parseManualParameterValue(
              key,
              rawValue,
              getManualParameterParseReference(
                restoredParams.extraParameters[key],
                nextEditableParams.extraParameters[key],
              ),
            ).valid;
          });
        setEditableParams(restoredParams);
        setManualParameterInputs(persistedDraft.manualParameterInputs);
        setIsEditing(restoredIsDirty);
        if (!restoredIsDirty) clearParameterDraft(workflow.simulationId);
        return;
      }

      setEditableParams(nextEditableParams);
      setManualParameterInputs({});
      setIsEditing(false);
    }
  }, [
    getParameterDraft,
    clearParameterDraft,
    workflow.simulationId,
    workflow.alloySystem,
    workflow.composition,
    workflow.parameters,
    workflow.simulationType,
    isEditing,
  ]);

  useEffect(() => {
    if (!isEditing || !editableParams) return;

    setParameterDraft(
      workflow.simulationId,
      cloneEditableParams(editableParams),
      manualParameterInputs,
    );
  }, [
    editableParams,
    isEditing,
    manualParameterInputs,
    setParameterDraft,
    workflow.simulationId,
  ]);

  useEffect(() => {
    if (
      !editableParams
      || manualInputTemplates.length > 0
      || manualTemplateListRequestedRef.current
    ) return;

    let isCancelled = false;
    manualTemplateListRequestedRef.current = true;
    setIsManualTemplateLoading(true);
    setManualTemplateError(null);

    void listSimulationInputTemplates()
      .then((response) => {
        if (isCancelled) return;
        setIsManualTemplateLoading(false);
        setManualInputTemplates(response.templates);
      })
      .catch((templateError: unknown) => {
        if (isCancelled) return;
        setIsManualTemplateLoading(false);
        setManualTemplateError(normalizeApiError(templateError).message);
      });

    return () => {
      isCancelled = true;
    };
  }, [editableParams, manualInputTemplates.length]);

  // ---------- Fetch input file preview ----------
  useEffect(() => {
    const simulationId = workflow.simulationId;
    if (!simulationId || workflow.inputFileContent) return;
    if (!workflow.isExecutable) return;
    if (!['ready', 'queued', 'running', 'completed'].includes(workflow.simulationStatus || '')) return;

    let cancelled = false;
    const fetchPreview = async () => {
      try {
        const data = await getSimulationInputPreview(simulationId);
        if (!cancelled && data?.content) {
          setWorkflow(prev => ({ ...prev, inputFileContent: data.content }));
          setRecentSimulationFile({
            simulationId,
            fileId: LAB_SIMULATION_PREVIEW_FILENAME,
            name: LAB_SIMULATION_PREVIEW_FILENAME,
            source: 'generated-input',
            content: data.content,
            metadata: {
              simulationStatus: workflow.simulationStatus,
              isExecutable: workflow.isExecutable,
            },
          });
        }
      } catch {
        // input preview not available yet, ignore
      }
    };
    fetchPreview();
    return () => { cancelled = true; };
  }, [
    setRecentSimulationFile,
    workflow.simulationId,
    workflow.simulationStatus,
    workflow.isExecutable,
    workflow.inputFileContent,
  ]);

  // ---------- Helper: append assistant message (deduplicated) ----------
  const appendAssistantMessage = useCallback((content: unknown, id?: string) => {
    const normalized = formatAssistantContent(content);
    if (!normalized) return;
    if (lastAssistantNoteRef.current === normalized) return;
    lastAssistantNoteRef.current = normalized;
    setMessages(prev => [...prev, { id, role: 'assistant', content: normalized, timestamp: new Date() }]);
  }, []);

  // ---------- Report errors to chat ----------
  useEffect(() => {
    if (workflow.stage === 'failed' && workflow.error) {
      const normalizedError = workflow.error.trim();
      if (lastAssistantNoteRef.current?.includes(normalizedError)) return;
      appendAssistantMessage(`워크플로우 실행 중 오류가 발생했습니다.\n${workflow.error}`);
    }
  }, [workflow.stage, workflow.error, appendAssistantMessage]);

  // ---------- Announce completion ----------
  useEffect(() => {
    if (workflow.stage === 'ready' && workflow.visualizationId && reportedReadyRef.current !== workflow.visualizationId) {
      reportedReadyRef.current = workflow.visualizationId;
      appendAssistantMessage('시뮬레이션이 완료되었습니다. 위의 시각화 영역에서 결과를 확인하세요.');
    }
  }, [workflow.stage, workflow.visualizationId, appendAssistantMessage]);

  // ---------- Auto-refresh sidebar lists on workflow transitions ----------
  // 시뮬 생성 / 잡 제출 / 잡 종료 / 결과 산출 등 핵심 전이 시점에 리스트를 갱신.
  useEffect(() => {
    setSimulationListRefreshKey(k => k + 1);
  }, [workflow.simulationId, workflow.simulationStatus]);
  useEffect(() => {
    const previous = previousJobResultRefreshStateRef.current;
    const current = {
      simulationId: workflow.simulationId,
      jobId: workflow.jobId,
      jobStatus: workflow.jobStatus,
      visualizationId: workflow.visualizationId,
    };
    previousJobResultRefreshStateRef.current = current;

    if (previous.simulationId !== current.simulationId) return;
    if (
      previous.jobId === current.jobId
      && previous.jobStatus === current.jobStatus
      && previous.visualizationId === current.visualizationId
    ) return;

    setJobResultRefreshKey(key => key + 1);
  }, [workflow.simulationId, workflow.jobId, workflow.jobStatus, workflow.visualizationId]);

  // ---------- Cleanup ----------
  useEffect(() => {
    return () => {
      cleanupJobMonitorSession();
    };
  }, [cleanupJobMonitorSession]);

  // ---------- Stop / Cancel ----------
  const stopWorkflow = useCallback(async () => {
    if (!workflow.jobId || !isCancellableJobStatus(workflow.jobStatus)) return true;
    const confirmed = await requestJobCancellation(workflow.jobId);
    if (!confirmed) return false;
    if (!beginBackendAction('cancel-job')) return false;

    try {
      try {
        const cancelResponse = await cancelJob(workflow.jobId);
        if (cancelResponse.status !== 'cancelled') {
          notifyStopPending();
          return false;
        }
      } catch (err) {
        // Cancel 이 백엔드까지 도달하지 못했거나 처리되지 않았다.
        // 로컬 cleanup 을 진행하면 UI 는 cancelled 인데 실제 잡은 살아있게 되어 사용자가 속는다.
        // → 토스트로 알리고 polling/WS 그대로 유지. 사용자가 다시 시도하거나, 폴링이 자연스럽게 cancelled 를 감지하면 정리됨.
        const normalized = normalizeApiError(err);
        const errorTag = ` (${normalized.code}${normalized.status ? ` · HTTP ${normalized.status}` : ''})`;
        setWorkflow(prev => ({
          ...prev,
          error: normalized.userMessage,
          errorDetails: toWorkflowErrorDetails(err),
          currentStep: prev.currentStep || normalized.userTitle,
        }));
        toast({
          title: '잡 취소 실패',
          description: `백엔드에 취소 요청이 도달하지 못했거나 처리되지 않았습니다${errorTag}. 잠시 후 중단 버튼을 다시 눌러주세요.`,
          variant: 'destructive',
        });
        return false;
      }

      // Cancel 이 성공한 뒤에만 로컬 자원과 상태를 정리한다.
      stopJobPollingFallback();
      closeJobMonitorWS();
      invalidateJobMonitorToken();
      // jobStatus 도 'cancelled' 로 즉시 갱신해야 canStopJob 가드가 풀려 중단 버튼들이 사라진다.
      // simulationStatus 는 명세상 백엔드가 결과 레코드 기준으로 completed/failed 로 재계산하지만
      // 프론트는 그 시점을 모르므로 stale 인 채로 둔다 (다음 사용자 액션 / 새로고침 시 갱신됨).
      setWorkflow(prev => ({
        ...prev,
        stage: 'cancelled',
        jobStatus: 'cancelled',
        currentStep: t('simulation2.status.cancelledByUser'),
      }));
      requestFeedbackForTerminalJob(workflow.jobId, 'cancelled');
      if (workflow.simulationId) {
        void checkVisualizationAvailability(workflow.simulationId, { markChecking: false });
      }
      setJobResultRefreshKey(k => k + 1);
      setSimulationListRefreshKey(k => k + 1);
      setIsLoading(false);
      return true;
    } finally {
      endBackendAction();
    }
  }, [
    beginBackendAction,
    checkVisualizationAvailability,
    closeJobMonitorWS,
    endBackendAction,
    invalidateJobMonitorToken,
    notifyStopPending,
    requestJobCancellation,
    requestFeedbackForTerminalJob,
    stopJobPollingFallback,
    t,
    toast,
    workflow.jobId,
    workflow.jobStatus,
    workflow.simulationId,
  ]);

  // ---------- Open direct VTK visualization ----------
  const openDirectVisualization = useCallback(async (resultId: string, preferredField: string | null = null) => {
    setWorkflow(prev => ({ ...prev, stage: 'visualizing', currentStep: statusLabels.visualizing }));
    try {
      const resultDetail = await getResult(resultId);
      const fieldCandidates = getResultFieldCandidates(resultDetail);
      const field = pickDefaultVisualizationField(fieldCandidates, preferredField);
      if (!field) {
        setSelectedResultField(null);
        setVisualizationPaneFields([null, null, null, null]);
        setWorkflow(prev => ({
          ...prev,
          stage: 'completed',
          visualizationAvailability: 'unavailable',
          visualizationId: null,
          visualizationStatus: null,
          fieldsAvailable: [],
          error: t('simulation2.status.noVisualizableFields'),
          errorDetails: null,
          currentStep: t('simulation2.status.noVisualizableFields'),
        }));
        return;
      }

      setSelectedResultField(field);
      setVisualizationPaneFields([field, field, field, field]);
      setWorkflow(prev => ({
        ...prev,
        resultId,
        visualizableResultId: resultId,
        visualizationAvailability: 'available',
        visualizationId: `direct:${resultId}`,
        visualizationStatus: 'active',
        fieldsAvailable: fieldCandidates,
        currentTimestep: 0,
        totalTimesteps: 0,
        stage: 'ready',
        currentStep: statusLabels.ready,
        error: null,
        errorDetails: null,
      }));
      setWorkbenchResultMode('visualization');
      setWorkbenchTab('results');
    } catch (err: unknown) {
      const normalized = normalizeApiError(err);
      setWorkflow(prev => ({
        ...prev,
        stage: 'completed',
        error: `시각화 준비 실패: ${normalized.message}`,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: normalized.userTitle,
      }));
    }
  }, [statusLabels, t]);


  // ---------- Mirror startJobMonitoring / direct visualization into refs ----------
  // restore useEffect 와 openResultVisualization 핸들러가 후술 함수를 호출할 수 있게 함수 정의 직후 ref 갱신.
  useEffect(() => {
    startJobMonitoringRef.current = startJobMonitoring;
    openDirectVisualizationRef.current = openDirectVisualization;
  }, [startJobMonitoring, openDirectVisualization]);

  // ---------- Submit job ----------
  const submitJob = useCallback(async (simulationId: string) => {
    setWorkflow(prev => ({
      ...prev,
      stage: 'submitting',
      currentStep: statusLabels.submitting,
      error: null,
      errorDetails: null,
      resultId: null,
      visualizableResultId: null,
      visualizationAvailability: 'checking',
    }));
    try {
      const data = await submitSimulationJob(simulationId, {
        // 시각화는 사용자가 명시적으로 [시각화 열기] 를 눌러야 생성. 백엔드 자동 viz 도 비활성.
        autoVisualization: false,
      });

      const newWarnings = extractWarnings(data);
      clearJobSubmissionUncertain(simulationId);

      setWorkflow(prev => ({
        ...prev,
        jobId: data.jobId,
        jobStatus: data.status,
        stage: 'queued',
        currentStep: statusLabels.queued,
        error: null,
        errorDetails: null,
        warnings: newWarnings,
      }));

      void checkVisualizationAvailability(simulationId);
      startJobMonitoring(data.jobId, simulationId);
    } catch (err: unknown) {
      const normalized = normalizeApiError(err);
      const isValidation = normalized.category === 'validation';
      const shouldReconcileSubmission = (
        (
          normalized.status !== undefined
          && AMBIGUOUS_CREATE_HTTP_STATUSES.has(normalized.status)
        )
        || normalized.category === 'upstream'
        || (normalized.category === 'unknown' && normalized.status === undefined)
      );
      if (shouldReconcileSubmission) {
        markJobSubmissionUncertain(simulationId);
        let activeAttempt: JobSummary | null = null;
        try {
          const jobs = await listSimulationJobs(simulationId, { sync: false });
          activeAttempt = getLatestActiveJobAttempt(jobs.items);
        } catch {
          // The original create remains ambiguous. A failed read must never trigger another POST.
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
        if (activeAttempt) {
          if (activeAttempt.status !== 'submitted') {
            clearJobSubmissionUncertain(simulationId);
          }
          const activeStage = activeAttempt.status === 'running' ? 'running' : 'queued';
          setWorkflow(prev => ({
            ...prev,
            jobId: activeAttempt.jobId,
            jobStatus: activeAttempt.status,
            stage: activeStage,
            currentStep: uncertainMessage,
            error: uncertainMessage,
            errorDetails: uncertaintyDetails,
          }));
          startJobMonitoring(activeAttempt.jobId, simulationId);
        } else {
          setWorkflow(prev => ({
            ...prev,
            jobId: null,
            jobStatus: 'submitted',
            stage: 'queued',
            currentStep: uncertainMessage,
            error: uncertainMessage,
            errorDetails: uncertaintyDetails,
          }));
          setIsLoading(false);
        }
        return;
      }

      setWorkflow(prev => ({
        ...prev,
        stage: isValidation ? 'draft' : 'failed',
        error: `작업 제출 실패: ${normalized.message}`,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: isValidation ? normalized.userTitle : statusLabels.failed,
      }));
      if (isValidation) {
        setIsEditing(true);
      }
      setIsLoading(false);
    }
  }, [
    checkVisualizationAvailability,
    clearJobSubmissionUncertain,
    markJobSubmissionUncertain,
    startJobMonitoring,
    statusLabels,
    t,
  ]);

  // ---------- Main workflow: send message ----------
  const sendMessage = async (messageContent?: string) => {
    const content = messageContent || input.trim();
    if (!content || isLoading || isJobSubmissionUncertain) return;
    const initialChatSessionId = workflow.chatSessionId;
    let activeChatSessionId = workflow.chatSessionId;
    let hasMessageReachedBackend = false;
    outgoingMessageSequenceRef.current += 1;
    const clientMessageId = `outgoing-${Date.now()}-${outgoingMessageSequenceRef.current}`;

    lastAssistantNoteRef.current = null;
    setMessages(prev => [...prev, {
      clientId: clientMessageId,
      role: 'user',
      content,
      timestamp: new Date(),
      deliveryStatus: 'sending',
    }]);
    setInput('');
    setIsLoading(true);
    setIsAwaitingAssistantResponse(true);
    setError(null);
    setWorkflow(prev => ({
      ...prev,
      error: null,
      errorDetails: null,
    }));

    // Reset completion guard
    reportedReadyRef.current = null;

    try {
      let sessionId = workflow.chatSessionId;

      // Step 1: Create chat session if needed
      if (!sessionId) {
        const title = sanitizeSimulationTitle(content).slice(0, 200);
        setWorkflow(prev => ({
          ...prev,
          stage: 'chatting',
          currentStep: t('simulation2.status.sessionCreating'),
          error: null,
          errorDetails: null,
          events: [],
        }));

        const sessionData = await createChatSession({ title });

        sessionId = sessionData.sessionId;
        activeChatSessionId = sessionData.sessionId;
        setCurrentChatSession(sessionData);
        setWorkflow(prev => ({ ...prev, chatSessionId: sessionId }));
        setSessionListRefreshKey(k => k + 1);
      }

      // Step 2: Send message → get LLM response + simulation draft
      setWorkflow(prev => ({
        ...prev,
        stage: 'chatting',
        currentStep: statusLabels.chatting,
        error: null,
        errorDetails: null,
      }));

      const msgData = await sendChatSessionMessage(sessionId, { content });
      hasMessageReachedBackend = true;
      setMessages(prev => prev.map(message => (
        message.clientId === clientMessageId
          ? {
              ...message,
              id: msgData.userMessage.messageId,
              deliveryStatus: 'sent',
              deliveryError: undefined,
            }
          : message
      )));
      setIsAwaitingAssistantResponse(false);

      // Show assistant response
      if (msgData.assistantMessage?.content) {
        appendAssistantMessage(msgData.assistantMessage.content, msgData.assistantMessage.messageId);
      }

      // Update simulation info
      const simulationDraft = msgData.simulationDraft;
      if (simulationDraft) {
        const simId = simulationDraft.simulationId;
        clearParameterDraft(simId);
        clearParameterDraft(null);
        clearRecentSimulationFile(simId);
        setWorkflow(prev => ({
          ...prev,
          simulationId: simId,
          simulationStatus: simulationDraft.status,
          resultId: null,
          visualizableResultId: null,
          visualizationAvailability: 'checking',
          warnings: [],
        }));

        // Step 3: Fetch simulation details to check if executable
        const simDetail = await getSimulation(simId);
        const simWarnings = extractWarnings(simDetail);

        setWorkflow(prev => ({
          ...prev,
          simulationTitle: simDetail.title,
          simulationStatus: simDetail.status,
          simulationType: simDetail.simulationType,
          alloySystem: normalizeAlloySystem(simDetail.alloySystem),
          composition: normalizeComposition(simDetail.composition, simDetail.alloySystem),
          parameters: simDetail.parameters || {},
          isExecutable: simDetail.isExecutable,
          missingFields: simDetail.missingFields || [],
          warnings: simWarnings,
          // 채팅으로 파라미터가 바뀌면 input preview 캐시 무효화 → useEffect 가 재 fetch
          inputFileContent: null,
          stage: 'draft',
          currentStep: simDetail.isExecutable
            ? '파라미터가 준비되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.'
            : formatMissingFieldReviewMessage(simDetail.missingFields || []),
          error: null,
          errorDetails: null,
        }));
        void checkVisualizationAvailability(simId);
        // 편집 중이었다면 해제 → editableParams sync useEffect 가 새 값을 반영
        setIsEditing(false);
      }

      clearChatInputDraft(initialChatSessionId);
      clearChatInputDraft(activeChatSessionId);
      setIsLoading(false);
    } catch (err: unknown) {
      const normalized = normalizeApiError(err);
      const errorMsg = normalized.message || t('simulation2.requestErrorFallback');
      if (hasMessageReachedBackend) {
        clearChatInputDraft(initialChatSessionId);
        clearChatInputDraft(activeChatSessionId);
      } else {
        setChatInputDraft(activeChatSessionId, content);
        setMessages(prev => prev.map(message => (
          message.clientId === clientMessageId
            ? { ...message, deliveryStatus: 'failed', deliveryError: errorMsg }
            : message
        )));
      }
      setError(errorMsg);
      setIsAwaitingAssistantResponse(false);
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: errorMsg,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: statusLabels.failed,
      }));
      appendAssistantMessage(`요청을 처리하지 못했습니다.\n${errorMsg}`);
      setIsLoading(false);
    }
  };

  const restoreFailedMessageDraft = useCallback((message: ChatMessage) => {
    setInput(message.content);
    setChatInputDraft(workflow.chatSessionId, message.content);
    setMessages(previous => previous.filter(item => item.clientId !== message.clientId));
    document.getElementById('simulation-chat-message')?.focus();
  }, [setChatInputDraft, setInput, workflow.chatSessionId]);

  // ---------- Update simulation parameters ----------
  const ensureManualSimulation = useCallback(async (params: EditableSimulationParameters) => {
    if (workflow.simulationId) return workflow.simulationId;

    const title = sanitizeSimulationTitle(
      `${params.alloySystem || 'Manual PFM'}${params.dimension ? ` ${params.dimension}` : ''} manual simulation`,
    );
    const simDetail = await createSimulation({
      title,
    });
    const createdWarnings = extractWarnings(simDetail);

    setWorkflow(prev => ({
      ...prev,
      simulationId: simDetail.simulationId,
      simulationTitle: simDetail.title,
      simulationStatus: simDetail.status,
      resultId: null,
      visualizableResultId: null,
      visualizationAvailability: 'unavailable',
      simulationType: simDetail.simulationType,
      alloySystem: normalizeAlloySystem(simDetail.alloySystem),
      composition: normalizeComposition(simDetail.composition, simDetail.alloySystem),
      parameters: simDetail.parameters || {},
      isExecutable: simDetail.isExecutable,
      missingFields: simDetail.missingFields || [],
      warnings: createdWarnings,
      stage: 'draft',
      currentStep: t('simulation2.status.manualDraftCreated'),
    }));
    moveParameterDraft(null, simDetail.simulationId);

    return simDetail.simulationId as string;
  }, [moveParameterDraft, t, workflow.simulationId]);

  const updateSimulationParameters = useCallback(async (params: EditableSimulationParameters) => {
    setIsLoading(true);
    setError(null);

    try {
      const normalizedParams = cloneEditableParams(params);
      const simulationId = await ensureManualSimulation(normalizedParams);
      const replacementBody = buildReplaceManualSimulationParametersBody(normalizedParams);
      const simDetail = replacementBody
        ? await replaceManualSimulationParameters(simulationId, replacementBody)
        : await updateSimulation(simulationId, buildUpdateSimulationBody(normalizedParams));
      const savedManualParams = getEditableManualSimulationParameters(simDetail.parameters);

      const patchWarnings = extractWarnings(simDetail);
      clearParameterDraft(simulationId);
      clearParameterDraft(null);
      clearRecentSimulationFile(simulationId);

      setWorkflow(prev => ({
        ...prev,
        simulationStatus: simDetail.status,
        simulationType: simDetail.simulationType,
        alloySystem: normalizeAlloySystem(simDetail.alloySystem),
        composition: normalizeComposition(simDetail.composition, simDetail.alloySystem),
        parameters: simDetail.parameters || {},
        isExecutable: simDetail.isExecutable,
        missingFields: simDetail.missingFields || [],
        stage: 'draft',
        currentStep: simDetail.isExecutable
          ? '파라미터가 저장되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.'
          : formatMissingFieldReviewMessage(simDetail.missingFields || []),
        error: null,
        errorDetails: null,
        inputFileContent: null,
        warnings: patchWarnings,
      }));

      if (savedManualParams) {
        appliedEditableParamsRef.current = cloneEditableParams(savedManualParams);
        setEditableParams(savedManualParams);
      }

      if (!simDetail.isExecutable && simDetail.chatSessionId) {
        appendAssistantMessage(formatMissingFieldReviewMessage(simDetail.missingFields || []));
      }

      setIsEditing(false);
      setIsLoading(false);
    } catch (err: unknown) {
      const normalized = normalizeApiError(err);
      const isValidation = normalized.category === 'validation';
      setError(normalized.message);
      setWorkflow(prev => ({
        ...prev,
        stage: isValidation ? 'draft' : 'failed',
        error: normalized.message,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: isValidation ? normalized.userTitle : statusLabels.failed,
      }));
      setIsEditing(true);
      setIsLoading(false);
    }
  }, [
    appendAssistantMessage,
    clearParameterDraft,
    clearRecentSimulationFile,
    ensureManualSimulation,
    statusLabels,
  ]);

  const getCurrentRunReviewSnapshot = useCallback(() => serializeSnapshot({
    simulationId: workflow.simulationId,
    simulationType: workflow.simulationType,
    alloySystem: normalizeAlloySystem(workflow.alloySystem),
    composition: normalizeComposition(workflow.composition),
    parameters: workflow.parameters,
    isExecutable: workflow.isExecutable,
    missingFields: workflow.missingFields,
    inputFileContent: workflow.inputFileContent,
  }), [
    workflow.alloySystem,
    workflow.composition,
    workflow.inputFileContent,
    workflow.isExecutable,
    workflow.missingFields,
    workflow.parameters,
    workflow.simulationId,
    workflow.simulationType,
  ]);
  const hasCurrentManualParameterContract = useMemo(
    () => getEditableManualSimulationParameters(workflow.parameters) !== null,
    [workflow.parameters],
  );
  const requiresManualParameterContract = editableParams?.runtimeParameters !== undefined
    || hasCurrentManualParameterContract;

  const requestSimulationRun = useCallback(() => {
    if (
      !workflow.simulationId
      || workflow.stage !== 'draft'
      || isLoading
      || isEditing
      || hasInvalidParameterDraft
      || isJobSubmissionUncertain
      || (requiresManualParameterContract && !hasCurrentManualParameterContract)
    ) return;

    runReviewOpenerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    runReviewSnapshotRef.current = getCurrentRunReviewSnapshot();
    setRunReviewError(null);
    setIsRunReviewOpen(true);
  }, [
    getCurrentRunReviewSnapshot,
    hasInvalidParameterDraft,
    hasCurrentManualParameterContract,
    requiresManualParameterContract,
    isEditing,
    isJobSubmissionUncertain,
    isLoading,
    workflow.simulationId,
    workflow.stage,
  ]);

  const handleRunReviewOpenChange = useCallback((open: boolean) => {
    if (isRunReviewVerifying) return;
    setIsRunReviewOpen(open);
    if (!open) {
      runReviewSnapshotRef.current = null;
      setRunReviewError(null);
    }
  }, [isRunReviewVerifying]);

  const confirmSimulationRun = useCallback(async () => {
    const simulationId = workflow.simulationId;
    const reviewedSnapshot = runReviewSnapshotRef.current;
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

    runSubmissionLockRef.current = true;
    setIsRunReviewVerifying(true);
    setRunReviewError(null);

    try {
      const simulationDetail = await getSimulation(simulationId);
      if (
        requiresManualParameterContract
        && !getEditableManualSimulationParameters(simulationDetail.parameters)
      ) {
        setRunReviewError(t('simulation2.parameters.runBlockedManualContract'));
        setWorkflow(prev => ({
          ...prev,
          parameters: simulationDetail.parameters || {},
          isExecutable: simulationDetail.isExecutable,
          missingFields: simulationDetail.missingFields || [],
        }));
        return;
      }
      const inputPreview = simulationDetail.isExecutable
        ? await getSimulationInputPreview(simulationId)
        : null;
      const serverSnapshot = serializeSnapshot({
        simulationId: simulationDetail.simulationId,
        simulationType: simulationDetail.simulationType,
        alloySystem: normalizeAlloySystem(simulationDetail.alloySystem),
        composition: normalizeComposition(simulationDetail.composition, simulationDetail.alloySystem),
        parameters: simulationDetail.parameters,
        isExecutable: simulationDetail.isExecutable,
        missingFields: simulationDetail.missingFields,
        inputFileContent: inputPreview?.content ?? null,
      });

      if (serverSnapshot !== reviewedSnapshot) {
        setWorkflow(prev => prev.simulationId === simulationId ? {
          ...prev,
          simulationTitle: simulationDetail.title,
          simulationStatus: simulationDetail.status,
          simulationType: simulationDetail.simulationType,
          alloySystem: normalizeAlloySystem(simulationDetail.alloySystem),
          composition: normalizeComposition(simulationDetail.composition, simulationDetail.alloySystem),
          parameters: simulationDetail.parameters || {},
          isExecutable: simulationDetail.isExecutable,
          missingFields: simulationDetail.missingFields || [],
          warnings: extractWarnings(simulationDetail),
          inputFileContent: inputPreview?.content ?? null,
        } : prev);
        clearParameterDraft(simulationId);
        setIsEditing(false);
        if (inputPreview) {
          setRecentSimulationFile({
            simulationId,
            fileId: LAB_SIMULATION_PREVIEW_FILENAME,
            name: LAB_SIMULATION_PREVIEW_FILENAME,
            source: 'generated-input',
            content: inputPreview.content,
            metadata: {
              generatedAt: inputPreview.generatedAt,
              summary: inputPreview.summary,
              simulationStatus: simulationDetail.status,
              isExecutable: simulationDetail.isExecutable,
            },
          });
        } else {
          clearRecentSimulationFile(simulationId);
        }
        setRunReviewError(t('simulation2.runReview.changed'));
        return;
      }

      setIsRunReviewOpen(false);
      runReviewSnapshotRef.current = null;
      setIsEditing(false);
      setIsLoading(true);
      setError(null);
      lastAssistantNoteRef.current = null;
      await submitJob(simulationId);
    } catch {
      setRunReviewError(t('simulation2.runReview.verifyFailed'));
    } finally {
      setIsRunReviewVerifying(false);
      runSubmissionLockRef.current = false;
    }
  }, [
    clearParameterDraft,
    clearRecentSimulationFile,
    getCurrentRunReviewSnapshot,
    isJobSubmissionUncertain,
    requiresManualParameterContract,
    setRecentSimulationFile,
    submitJob,
    t,
    workflow.simulationId,
  ]);

  const updateEditableParams = useCallback((
    updater: (params: EditableSimulationParameters) => EditableSimulationParameters,
  ) => {
    setEditableParams(prev => {
      if (!prev) return prev;
      return updater(prev);
    });
  }, []);

  const handleCreateManualDraft = useCallback(async () => {
    if (editableParams || isLoading) return;

    setIsLoading(true);
    setManualTemplateError(null);
    setError(null);

    try {
      const [dictionary, templateList] = await Promise.all([
        getSimulationParameterDictionary(),
        listSimulationInputTemplates(),
      ]);
      const persistedDraft = getParameterDraft(workflow.simulationId);
      const dictionaryDraft = createManualSimulationParameterDraftFromDictionary(dictionary);
      const canRestoreDraft = !!persistedDraft
        && persistedDraft.params.parameterDictionaryVersion
          === dictionaryDraft.parameterDictionaryVersion;
      const nextEditableParams = canRestoreDraft
        ? cloneEditableParams(persistedDraft.params)
        : dictionaryDraft;

      manualTemplateListRequestedRef.current = true;
      setManualInputTemplates(templateList.templates);
      setManualParameterInputs({});
      setEditableParams(nextEditableParams);
      appliedEditableParamsRef.current = workflow.simulationId
        ? getEditableManualSimulationParameters(workflow.parameters)
        : null;
      setWorkflow(prev => ({
        ...prev,
        stage: 'draft',
        currentStep: t('simulation2.status.manualDraftEditing'),
        error: null,
        errorDetails: null,
        warnings: [],
      }));

    } catch (templateError: unknown) {
      const normalized = normalizeApiError(templateError);
      setManualTemplateError(normalized.message);
      setError(normalized.message);
      setWorkflow(prev => ({
        ...prev,
        error: normalized.message,
        errorDetails: toWorkflowErrorDetails(templateError),
      }));
    } finally {
      setIsLoading(false);
    }
  }, [
    editableParams,
    getParameterDraft,
    isLoading,
    t,
    workflow.parameters,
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
      clearParameterDraft(workflow.simulationId);
    }
  }, [clearParameterDraft, editableParams, workflow.simulationId]);

  const handleAlloySystemChange = useCallback((value: string) => {
    updateEditableParams(params => ({
      ...params,
      alloySystem: normalizeAlloySystem(value) || '',
    }));
  }, [updateEditableParams]);

  const handleSolventChange = useCallback((value: string) => {
    updateEditableParams(params => ({
      ...params,
      composition: {
        ...params.composition,
        solvent: formatElementSymbol(value),
      },
    }));
  }, [updateEditableParams]);

  const handleSoluteElementChange = useCallback((previousElement: string, nextElement: string) => {
    const formattedNextElement = formatElementSymbol(nextElement);
    setManualParameterInputs(prev => {
      const previousKey = getCoreNumericDraftKey(`composition.solutes.${previousElement}`);
      if (!(previousKey in prev) || formattedNextElement === previousElement) return prev;
      const next = { ...prev };
      const rawValue = next[previousKey];
      delete next[previousKey];
      next[getCoreNumericDraftKey(`composition.solutes.${formattedNextElement}`)] = rawValue;
      return next;
    });
    updateEditableParams(params => {
      const currentSolutes = params.composition.solutes;
      const hasPreviousElement = Object.prototype.hasOwnProperty.call(currentSolutes, previousElement);
      if (!hasPreviousElement) return params;

      const nextSoluteEntries = Object.entries(currentSolutes).reduce<Array<[string, number]>>((entries, [element, value]) => {
        if (element === previousElement) {
          entries.push([formattedNextElement, value]);
        } else if (element !== formattedNextElement) {
          entries.push([element, value]);
        }
        return entries;
      }, []);

      return {
        ...params,
        composition: {
          ...params.composition,
          solutes: Object.fromEntries(nextSoluteEntries),
        },
      };
    });
  }, [updateEditableParams]);

  const handleSoluteWeightChange = useCallback((element: string, value: string) => {
    const draftKey = getCoreNumericDraftKey(`composition.solutes.${element}`);
    setManualParameterInputs(prev => ({ ...prev, [draftKey]: value }));
    const parsedValue = parseCompleteNumericDraft(value);
    if (parsedValue === null) {
      setIsEditing(true);
      return;
    }
    updateEditableParams(params => ({
      ...params,
      composition: {
        ...params.composition,
        solutes: {
          ...params.composition.solutes,
          [element]: parsedValue,
        },
      },
    }));
  }, [updateEditableParams]);

  const handleRemoveSolute = useCallback((element: string) => {
    setManualParameterInputs(prev => {
      const draftKey = getCoreNumericDraftKey(`composition.solutes.${element}`);
      if (!(draftKey in prev)) return prev;
      const next = { ...prev };
      delete next[draftKey];
      return next;
    });
    updateEditableParams(params => {
      const nextSolutes = { ...params.composition.solutes };
      delete nextSolutes[element];
      return {
        ...params,
        composition: {
          ...params.composition,
          solutes: nextSolutes,
        },
      };
    });
  }, [updateEditableParams]);

  const handleAddSolute = useCallback(() => {
    updateEditableParams(params => ({
      ...params,
      composition: {
        ...params.composition,
        solutes: {
          ...params.composition.solutes,
          New: 0,
        },
      },
    }));
  }, [updateEditableParams]);

  const handleCoolingRateChange = useCallback((value: string) => {
    const draftKey = getCoreNumericDraftKey('coolingRate');
    setManualParameterInputs(prev => ({ ...prev, [draftKey]: value }));
    if (!value.trim()) {
      updateEditableParams(params => ({
        ...params,
        coolingRate: null,
      }));
      return;
    }
    const parsedValue = parseCompleteNumericDraft(value);
    if (parsedValue === null || parsedValue <= 0) {
      setIsEditing(true);
      return;
    }
    updateEditableParams(params => ({
      ...params,
      coolingRate: parsedValue,
    }));
  }, [updateEditableParams]);

  const handleDimensionChange = useCallback((value: string) => {
    updateEditableParams(params => ({
      ...params,
      dimension: value,
    }));
  }, [updateEditableParams]);

  const handleGridSizeChange = useCallback((index: number, value: string) => {
    const draftKey = getCoreNumericDraftKey(`gridSize.${index}`);
    setManualParameterInputs(prev => ({ ...prev, [draftKey]: value }));
    if (!value.trim()) {
      updateEditableParams(params => {
        const nextGrid = [...params.gridSize] as EditableSimulationParameters['gridSize'];
        nextGrid[index] = null;
        return {
          ...params,
          gridSize: nextGrid,
        };
      });
      return;
    }
    const parsedValue = parseCompleteNumericDraft(value, true);
    if (parsedValue === null || parsedValue <= 0) {
      setIsEditing(true);
      return;
    }
    updateEditableParams(params => {
      const nextGrid = [...params.gridSize] as EditableSimulationParameters['gridSize'];
      nextGrid[index] = parsedValue;
      return {
        ...params,
        gridSize: nextGrid,
      };
    });
  }, [updateEditableParams]);

  const handleInputTemplateChange = useCallback(async (
    value: EditableSimulationParameters['inputTemplate'],
  ) => {
    if (editableParams?.runtimeParameters === undefined) {
      updateEditableParams(params => ({
        ...params,
        inputTemplate: value,
      }));
      return;
    }
    if (!value || isManualTemplateLoading || isLoading) return;
    if (
      manualInputTemplates.length > 0
      && !manualInputTemplates.some(template => template.inputTemplate === value)
    ) return;

    setIsManualTemplateLoading(true);
    setManualTemplateError(null);

    try {
      const template = await getSimulationInputTemplate(value);
      setManualParameterInputs({});
      setEditableParams(createManualSimulationParameterDraftFromTemplate(template));
      setWorkflow(prev => ({
        ...prev,
        error: null,
        errorDetails: null,
        currentStep: t('simulation2.status.manualDraftEditing'),
      }));
    } catch (templateError: unknown) {
      const normalized = normalizeApiError(templateError);
      setManualTemplateError(normalized.message);
      setWorkflow(prev => ({
        ...prev,
        error: normalized.message,
        errorDetails: toWorkflowErrorDetails(templateError),
      }));
    } finally {
      setIsManualTemplateLoading(false);
    }
  }, [
    editableParams?.runtimeParameters,
    isLoading,
    isManualTemplateLoading,
    manualInputTemplates,
    t,
    updateEditableParams,
  ]);

  const handleRuntimeParameterValueChange = useCallback((
    parameterName: string,
    occurrence: number,
    value: string | null,
  ) => {
    updateEditableParams(params => ({
      ...params,
      runtimeParameters: params.runtimeParameters?.map(parameter => (
        parameter.parameterName === parameterName && parameter.occurrence === occurrence
          ? { ...parameter, value }
          : parameter
      )),
    }));
  }, [updateEditableParams]);

  const handleSimulationTypeChange = useCallback((value: EditableSimulationParameters['simulationType']) => {
    updateEditableParams(params => ({
      ...params,
      simulationType: value,
    }));
  }, [updateEditableParams]);

  const handleExtraParameterChange = useCallback((key: LabSimulationParameterKey, rawValue: string) => {
    setManualParameterInputs(prev => ({ ...prev, [key]: rawValue }));
    updateEditableParams(params => {
      const currentValue = params.extraParameters[key];
      const parsed = parseManualParameterValue(
        key,
        rawValue,
        getManualParameterParseReference(
          currentValue,
          appliedEditableParamsRef.current?.extraParameters[key],
        ),
      );
      return {
        ...params,
        extraParameters: {
          ...params.extraParameters,
          [key]: parsed.valid ? parsed.value : currentValue ?? rawValue,
        },
      };
    });
  }, [updateEditableParams]);

  const handleSaveParameters = useCallback(async () => {
    if (
      !editableParams
      || hasInvalidParameterDraft
      || isJobSubmissionUncertain
    ) return;

    if (workflow.jobId && isCancellableJobStatus(workflow.jobStatus)) {
      const didStopWorkflow = await stopWorkflow();
      if (!didStopWorkflow) return;
    }
    lastAssistantNoteRef.current = null;
    await updateSimulationParameters(editableParams);
  }, [
    editableParams,
    hasInvalidParameterDraft,
    isJobSubmissionUncertain,
    stopWorkflow,
    updateSimulationParameters,
    workflow.jobId,
    workflow.jobStatus,
  ]);

  // ---------- Derived state ----------
  const isWorkflowActive = workflow.stage !== 'idle';
  // 시각화 표시는 직접 VTK viewer state만 본다. 잡 stage 는 여기 영향을 주지 않는다.
  const showVisualization = !!workflow.resultId
    && !!selectedResultField
    && workflow.visualizationStatus === 'active';
  const activeVisualizationPaneIndex = clampVisualizationPaneIndex(
    effectiveVisualizationSplitMode,
    selectedVisualizationPane,
  );
  const selectedVisualizationPaneLabel = getVisualizationPaneLabels(
    effectiveVisualizationSplitMode,
    t,
  )[activeVisualizationPaneIndex] ?? '-';

  const canStartSimulation = !!workflow.simulationId
    && workflow.stage === 'draft'
    && !isEditing
    && !hasInvalidParameterDraft
    && (!requiresManualParameterContract || hasCurrentManualParameterContract)
    && !isJobSubmissionUncertain;
  const parameterRunBlockedReason = useMemo(() => {
    if (canStartSimulation) return '';
    if (
      isLoading
      || isBackendActionPending
      || workflow.stage === 'chatting'
      || workflow.stage === 'submitting'
      || workflow.stage === 'visualizing'
    ) {
      return workflow.currentStep || t('simulation2.parameters.runBlockedPending');
    }
    if (isEditing) return t('simulation2.parameters.runBlockedUnsaved');
    if (!workflow.simulationId) return t('simulation2.parameters.runBlockedEmpty');
    if (requiresManualParameterContract && !hasCurrentManualParameterContract) {
      return t('simulation2.parameters.runBlockedManualContract');
    }
    if (workflow.stage === 'queued' || workflow.stage === 'running') {
      return t('simulation2.parameters.runBlockedActive');
    }
    if (workflow.stage === 'completed' || workflow.stage === 'ready') {
      return t('simulation2.parameters.runBlockedCompleted');
    }
    if (workflow.stage === 'failed') {
      return workflow.error || t('simulation2.parameters.runBlockedFailed');
    }
    if (workflow.stage === 'cancelled') {
      return t('simulation2.parameters.runBlockedCancelled');
    }
    if (workflowErrorCategory === 'validation' || workflow.stage === 'draft') {
      return t('simulation2.parameters.runBlockedValidation');
    }
    return workflow.currentStep || t('simulation2.toolbar.startNeedsParametersTitle');
  }, [
    canStartSimulation,
    hasCurrentManualParameterContract,
    requiresManualParameterContract,
    isBackendActionPending,
    isEditing,
    isLoading,
    t,
    workflow.currentStep,
    workflow.error,
    workflow.simulationId,
    workflow.stage,
    workflowErrorCategory,
  ]);
  const parameterPanelMpiPartition = getEffectiveMpiPartition(workflow.parameters);
  const parameterPanelExpectedProcessCount = parameterPanelMpiPartition
    ? computeExpectedProcessCount(workflow.parameters)
    : null;
  const parameterPanelValidationError = workflow.errorDetails && workflowErrorCategory === 'validation'
    ? workflow.errorDetails
    : null;

  // ---------- Action toolbar derived state ----------
  // 채팅 입력 위 액션 바에 노출할 버튼들의 표시 조건. 책임을 작게 쪼개 단일 버튼 과부하를 피한다.
  const canStopJob = !!workflow.jobId
    && isCancellableJobStatus(workflow.jobStatus);
  const canRequestStopJob = canStopJob;
  const isStopJobDisabled = isBackendActionPending || !canRequestStopJob;
  const stopJobButtonTitle = isBackendActionPending
    ? t('simulation2.requestPending')
    : getStopJobButtonTitle(workflow.jobStatus, t);
  const stopJobButtonLabel = getStopJobButtonLabel(workflow.jobStatus, t);
  const canCloseViz = showVisualization;
  // viz 가 아직 안 떠 있고 결과가 산출됐을 가능성이 있는 시뮬레이션 (running / completed) 일 때 노출.
  // 잡 polling 이 stage 는 갱신하지만 simulationStatus 는 백엔드 fetch 시점에만 갱신되어 stale 가능.
  // running/completed 외에 cancelled 도 포함 — 명세상 cancel 시 부분 결과가 있으면 result.status='completed' 로
  // 잡혀 viz 를 열 수 있다.
  const canShowOpenViz = !!workflow.simulationId && !showVisualization;
  const canOpenViz = canShowOpenViz
    && workflow.visualizationAvailability === 'available'
    && !!workflow.visualizableResultId;
  const openVizButtonTitle = canOpenViz
    ? t('simulation2.openVisualization')
    : workflow.visualizationAvailability === 'checking'
      ? t('simulation2.visualization.checkingAvailability')
      : workflow.visualizationAvailability === 'error'
        ? t('simulation2.visualization.availabilityError')
        : t('simulation2.visualization.noCompletedResult');

  // ---------- Action toolbar handlers ----------
  // 활성 VTK viewer 닫기: 서버 세션이 없으므로 로컬 state만 정리한다.
  const closeCurrentVisualization = useCallback(async () => {
    if (!showVisualization) return;
    if (!beginBackendAction('close-viz')) return;

    try {
      resetVisualizationViewState();
      setWorkflow(prev => ({
        ...prev,
        visualizationId: null,
        visualizationStatus: null,
        fieldsAvailable: [],
        currentTimestep: 0,
        totalTimesteps: 0,
        error: null,
        errorDetails: null,
      }));
    } finally {
      endBackendAction();
    }
  }, [beginBackendAction, endBackendAction, resetVisualizationViewState, showVisualization]);

  // 가장 최근 완료 결과로 직접 VTK viewer 열기. 결과 목록 조회는 availability 확인에만 쓰고,
  // 실제 표시 field는 openDirectVisualization 내부에서 result detail 기준으로 결정한다.
  const openLatestResultVisualization = useCallback(async () => {
    const resultId = workflow.visualizableResultId;
    if (!workflow.simulationId || workflow.visualizationAvailability !== 'available' || !resultId) return;
    if (!beginBackendAction('open-viz')) return;

    try {
      setWorkflow(prev => ({
        ...prev,
        resultId,
        visualizationId: null,
        visualizationStatus: null,
        fieldsAvailable: [],
        currentTimestep: 0,
        totalTimesteps: 0,
        error: null,
        errorDetails: null,
      }));
      await openDirectVisualizationRef.current?.(resultId);
    } finally {
      endBackendAction();
    }
  }, [
    beginBackendAction,
    workflow.simulationId,
    workflow.visualizableResultId,
    workflow.visualizationAvailability,
    endBackendAction,
  ]);

  const refreshWorkbench = useCallback(() => {
    setSessionListRefreshKey(key => key + 1);
    setSimulationListRefreshKey(key => key + 1);
    setJobResultRefreshKey(key => key + 1);
    if (workflow.simulationId) {
      void checkVisualizationAvailability(workflow.simulationId, { markChecking: false });
    }
  }, [checkVisualizationAvailability, workflow.simulationId]);

  const chatPanelHeightClass = 'h-full min-h-0';
  const statusLabel = workflow.currentStep || statusLabels[workflow.stage] || statusLabels.idle;

  const parameterPanelNode = editableParams ? (
    <ParameterPanel
      editableParams={editableParams}
      inputTemplates={manualInputTemplates}
      autoFocusAlloySystem={!workflow.simulationId}
      hasUnsavedChanges={isEditing}
      validationErrorDetails={parameterPanelValidationError}
      displayMissingFields={displayMissingFields}
      getParameterInputClass={getParameterInputClass}
      isParameterFieldInvalid={isInvalidParameterField}
      manualParameterInputs={manualParameterInputs}
      hasInvalidNumericDraft={hasInvalidParameterDraft}
      invalidExtraParameterKeys={invalidExtraParameterKeys}
      isLoading={isLoading}
      isTemplateLoading={isManualTemplateLoading}
      templateLoadError={manualTemplateError}
      isSubmissionLocked={isJobSubmissionUncertain}
      mpiPartition={parameterPanelMpiPartition}
      expectedProcessCount={parameterPanelExpectedProcessCount}
      warnings={workflow.warnings}
      onAlloySystemChange={handleAlloySystemChange}
      onSolventChange={handleSolventChange}
      onSoluteElementChange={handleSoluteElementChange}
      onSoluteWeightChange={handleSoluteWeightChange}
      onRemoveSolute={handleRemoveSolute}
      onAddSolute={handleAddSolute}
      onCoolingRateChange={handleCoolingRateChange}
      onDimensionChange={handleDimensionChange}
      onGridSizeChange={handleGridSizeChange}
      onInputTemplateChange={handleInputTemplateChange}
      onSimulationTypeChange={handleSimulationTypeChange}
      onExtraParameterChange={handleExtraParameterChange}
      onRuntimeParameterValueChange={handleRuntimeParameterValueChange}
      onSaveParameters={handleSaveParameters}
    />
  ) : null;

  const inputFileCardNode = workflow.inputFileContent ? (
    <GeneratedInputFileCard content={workflow.inputFileContent} />
  ) : null;

  const chatPanelNode = (
    <ChatPanel
      className={chatPanelHeightClass}
      isActive={workbenchTab === 'chat'}
      messages={messages}
      isWorkflowActive={isWorkflowActive}
      displayNickname={displayNickname}
      examplePrompts={examplePrompts}
      isLoading={isLoading}
      isAwaitingAssistantResponse={isAwaitingAssistantResponse}
      workflow={workflow}
      displayMissingFields={displayMissingFields}
      needsLlmValidationReview={needsLlmValidationReview}
      globalError={error}
      input={input}
      onInputChange={setInput}
      currentSession={currentChatSession}
      isBackendActionPending={isBackendActionPending}
      onShowParameters={() => setWorkbenchTab('parameters')}
      onDeletedSession={handleDeletedSession}
      onRenamedSession={handleRenamedSession}
      onSendMessage={sendMessage}
      onRestoreFailedMessage={restoreFailedMessageDraft}
      canStartSimulation={canStartSimulation}
      isEditing={isEditing}
      onStartSimulation={requestSimulationRun}
      canStopJob={canStopJob}
      isStopJobDisabled={isStopJobDisabled}
      stopJobButtonTitle={stopJobButtonTitle}
      stopJobButtonLabel={stopJobButtonLabel}
      isCancelJobPending={pendingAction === 'cancel-job'}
      onStopWorkflow={stopWorkflow}
      canShowOpenViz={canShowOpenViz}
      canOpenViz={canOpenViz}
      openVizButtonTitle={openVizButtonTitle}
      isOpenVizPending={pendingAction === 'open-viz'}
      onOpenLatestResultVisualization={openLatestResultVisualization}
      canCloseViz={canCloseViz}
      isCloseVizPending={pendingAction === 'close-viz'}
      onCloseCurrentVisualization={closeCurrentVisualization}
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
  }, [activeVisualizationPaneIndex]);

  const handleSelectedVisualizationPaneChange = useCallback((paneIndex: number) => {
    const nextPaneIndex = clampVisualizationPaneIndex(effectiveVisualizationSplitMode, paneIndex);
    setSelectedVisualizationPane(nextPaneIndex);
    setSelectedResultField(currentField => visualizationPaneFields[nextPaneIndex] ?? currentField);
  }, [effectiveVisualizationSplitMode, visualizationPaneFields]);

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

  const resultWorkspaceProps = {
    selectedResultSummary,
    actionsDisabled: isBackendActionPending,
    selectedResultField,
    visualizationPending: pendingAction === 'open-viz',
    onSelectedResultFieldChange: handleSelectedResultFieldChange,
    onOpenResultVisualization: handleOpenResultVisualization,
    showVisualization,
    canStopJob,
    isStopJobDisabled,
    stopJobButtonTitle,
    isCancelJobPending: pendingAction === 'cancel-job',
    onStopWorkflow: stopWorkflow,
    visualizationResultId: workflow.resultId,
    preferExternalVisualizationTools: true,
    visualizationToolsPortalElement,
    visualizationTimestepControlsPortalElement,
    visualizationSplitMode: effectiveVisualizationSplitMode,
    visualizationPaneFields,
    selectedVisualizationPane: activeVisualizationPaneIndex,
    onSelectedVisualizationPaneChange: handleSelectedVisualizationPaneChange,
    onVisualizationSplitCapabilitiesChange: handleVisualizationSplitCapabilitiesChange,
    vtkCachePreferences,
    fieldsAvailable: workflow.fieldsAvailable,
  };

  // ---------- Render ----------
  return (
    <>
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
    <PreRunReviewDialog
      open={isRunReviewOpen}
      simulationTitle={workflow.simulationTitle || t('simulation2.title')}
      simulationId={workflow.simulationId}
      parameterCount={Object.keys(workflow.parameters).length}
      hasInputPreview={!!workflow.inputFileContent}
      warningCount={workflow.warnings.length}
      isVerifying={isRunReviewVerifying}
      error={runReviewError}
      onOpenChange={handleRunReviewOpenChange}
      onConfirm={confirmSimulationRun}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const returnTarget = runReviewOpenerRef.current;
        runReviewOpenerRef.current = null;
        returnTarget?.focus();
      }}
    />
    <PfmWorkbenchLayout
      workspaceTitle={workflow.simulationTitle || t('simulation2.title')}
      workspaceSubtitle={statusLabel}
      sidebarSelectionSignal={sidebarSelectionSignal}
      toolbarActions={(
        <>
          <Button
            type="button"
            size="sm"
            className="h-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary,#07539a)] px-3 text-xs font-semibold text-white shadow-none hover:brightness-95 disabled:bg-[var(--pfm-surface-inset,#eef3f8)] disabled:text-[var(--pfm-text-muted,#5d6b7c)] disabled:opacity-100 [@media(pointer:coarse)]:h-12"
            disabled={isLoading || !canStartSimulation || isEditing}
            onClick={requestSimulationRun}
            title={canStartSimulation ? t('simulation2.toolbar.startReadyTitle') : t('simulation2.toolbar.startNeedsParametersTitle')}
          >
            {isLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
            {t('simulation2.toolbar.start')}
          </Button>
          <WorkbenchSecondaryActions
            onRefresh={refreshWorkbench}
            onOpenExperimentDashboard={canOpenExperimentDashboard
              ? openExperimentDashboard
              : undefined}
            onOpenFeedbackSheet={canUseFeedback
              ? () => openFeedbackSheet(workflow.jobId)
              : undefined}
          />
        </>
      )}
      sidebar={(
        <SimulationTreeSidebar
          currentSessionId={workflow.chatSessionId}
          currentSimulationId={workflow.simulationId}
          currentSimulationTitle={workflow.simulationTitle}
          currentSimulationStatus={workflow.simulationStatus}
          currentJobId={workflow.jobId}
          jobResults={jobResults}
          refreshKey={sessionListRefreshKey}
          simulationRefreshKey={simulationListRefreshKey}
          jobResultRefreshKey={jobResultRefreshKey}
          actionsDisabled={isBackendActionPending}
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          onSelectSimulation={handleSelectSimulation}
          onCancelJob={cancelJobById}
          onDeletedSession={handleDeletedSession}
          onRenamedSession={handleRenamedSession}
        />
      )}
      contextPanel={(
        <ContextPanel
          activeTab={workbenchTab}
          resultMode={workbenchResultMode}
          chatPanel={(
            <ChatContextPanel
              simulationId={workflow.simulationId}
              jobId={workflow.jobId}
              statusLabel={statusLabel}
              inputFileContent={workflow.inputFileContent}
              canStartSimulation={canStartSimulation}
              isLoading={isLoading}
              isEditing={isEditing}
              onStartSimulation={requestSimulationRun}
              onShowVisualizationTab={() => {
                setWorkbenchResultMode('visualization');
                setWorkbenchTab('results');
              }}
              onShowResultExplorerTab={() => {
                setWorkbenchResultMode('explorer');
                setWorkbenchTab('results');
              }}
            />
          )}
          visualizationPanel={(
            <VisualizationContextPanel
              resultId={workflow.resultId}
              selectedField={selectedResultField}
              fieldsAvailable={workflow.fieldsAvailable}
              visualizationStatus={workflow.visualizationStatus}
              canOpenVisualization={canOpenViz}
              canCloseVisualization={canCloseViz}
              openVisualizationTitle={openVizButtonTitle}
              isOpeningVisualization={pendingAction === 'open-viz'}
              isClosingVisualization={pendingAction === 'close-viz'}
              splitMode={effectiveVisualizationSplitMode}
              splitCapabilities={visualizationSplitCapabilities}
              selectedPaneLabel={selectedVisualizationPaneLabel}
              onFieldChange={handleSelectedResultFieldChange}
              onOpenVisualization={openLatestResultVisualization}
              onCloseVisualization={closeCurrentVisualization}
              onSplitModeChange={handleVisualizationSplitModeChange}
              onShowResultExplorerTab={() => {
                setWorkbenchResultMode('explorer');
                setWorkbenchTab('results');
              }}
              onToolsPortalElementChange={setVisualizationToolsPortalElement}
              onTimestepControlsPortalElementChange={setVisualizationTimestepControlsPortalElement}
            />
          )}
          resultPanel={(
            <ResultContextPanel
              selectedResult={selectedResultSummary}
              selectedField={selectedResultField}
              visualizationPending={pendingAction === 'open-viz'}
              actionsDisabled={isBackendActionPending}
              onOpenVisualization={handleOpenResultVisualization}
              onShowVisualizationTab={() => {
                setWorkbenchResultMode('visualization');
                setWorkbenchTab('results');
              }}
            />
          )}
          nodeMonitoringPanel={(
            <div className="space-y-4 rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-4">
              <div>
                <p className="text-sm font-semibold text-[var(--pfm-text,#132238)]">{t('simulation2.node.title')}</p>
                <p className="mt-1 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
                  {t('simulation2.node.description')}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] text-xs [@media(pointer:coarse)]:h-11"
                onClick={() => setWorkbenchTab('nodeMonitoring')}
              >
                {t('simulation2.node.open')}
              </Button>
            </div>
          )}
        />
      )}
    >
      <WorkbenchTabs
        activeTab={workbenchTab}
        resultMode={workbenchResultMode}
        onTabChange={setWorkbenchTab}
        onResultModeChange={setWorkbenchResultMode}
        chatView={(
          <ChatWorkbenchView>
            {chatPanelNode}
          </ChatWorkbenchView>
        )}
        parameterView={(
          <ParametersWorkbenchView
            parameterPanel={parameterPanelNode}
            inputFileCard={inputFileCardNode}
            hasParameters={!!editableParams}
            canStartSimulation={canStartSimulation}
            isLoading={isLoading}
            isEditing={isEditing}
            missingFields={displayMissingFields}
            runBlockedReason={parameterRunBlockedReason}
            onStartSimulation={requestSimulationRun}
            onCreateManualDraft={handleCreateManualDraft}
            onShowChat={() => setWorkbenchTab('chat')}
          />
        )}
        visualizationView={(
          <VisualizationWorkbenchView
            showVisualization={showVisualization}
            canOpenVisualization={canOpenViz}
            openVisualizationTitle={openVizButtonTitle}
            visualizationPending={pendingAction === 'open-viz'}
            onOpenVisualization={openLatestResultVisualization}
          >
            <ResultWorkspace
              mode="viewer"
              className="h-full min-h-0"
              {...resultWorkspaceProps}
            />
          </VisualizationWorkbenchView>
        )}
        resultExplorerView={(
          <ResultExplorerWorkbenchView hasSelectedResult={!!selectedResultSummary}>
            <div className="grid min-w-0 gap-3">
              <JobResultListCard
                simulationId={workflow.simulationId}
                jobResults={jobResults}
                simulationTitle={workflow.simulationTitle}
                refreshKey={jobResultRefreshKey}
                actionsDisabled={isBackendActionPending}
                onCancelJob={cancelJobById}
                onSelectResult={handleSelectResult}
                onOpenResultVisualization={handleOpenResultVisualization}
                canOpenFeedbackSheet={canUseFeedback}
                onOpenFeedbackSheet={openFeedbackSheet}
                selectedResultId={selectedResultSummary?.resultId ?? null}
              />
              <ResultWorkspace
                mode="explorer"
                className="space-y-3"
                {...resultWorkspaceProps}
              />
            </div>
          </ResultExplorerWorkbenchView>
        )}
        showNodeMonitoringTab={canViewNodeMonitoring}
        nodeMonitoringView={(
          <div className="h-full min-h-0 overflow-x-hidden overflow-y-auto overscroll-y-contain p-3">
            <NodeMonitoringQueryPanel
              enabled={canViewNodeMonitoring && workbenchTab === 'nodeMonitoring'}
              title={t('simulation2.node.queryTitle')}
              description={t('simulation2.node.queryDescription')}
            />
          </div>
        )}
      />
    </PfmWorkbenchLayout>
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
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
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
    <AlertDialog
      open={!!feedbackPromptJob}
      onOpenChange={(open) => {
        if (!open) setFeedbackPromptJob(null);
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const returnTarget = feedbackPromptReturnFocusRef.current;
          feedbackPromptReturnFocusRef.current = null;
          if (returnTarget?.isConnected && !returnTarget.matches(':disabled')) {
            returnTarget.focus();
            return;
          }
          document.querySelector<HTMLElement>('[role="tab"][data-state="active"]')?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>피드백을 남기겠습니까?</AlertDialogTitle>
          <AlertDialogDescription>
            {feedbackPromptJob
              ? `작업 ${feedbackPromptJob.jobId}이 ${statusLabels[feedbackPromptJob.status]} 상태로 종료되었습니다. 피드백 시트를 열어 실행 결과를 기록할 수 있습니다.`
              : ''}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="[@media(pointer:coarse)]:min-h-11">나중에</AlertDialogCancel>
          <AlertDialogAction
            className="[@media(pointer:coarse)]:min-h-11"
            onClick={() => {
              if (feedbackPromptJob) openFeedbackSheet(feedbackPromptJob.jobId);
            }}
          >
            Sheet 열기
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
