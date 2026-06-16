'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { BugReportButton } from '@/components/simulation/BugReportButton';
import { WorkspaceTabsCard, type WorkspaceTabKey } from '@/components/simulation/WorkspaceTabsCard';
import {
  VISUALIZATION_COLORMAPS,
  type VisualizationControlAction,
} from '@/components/simulation/VisualizationControlBar';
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
  updateSimulation,
  type SimulationSummary,
} from '@/lib/api/simulations';
import {
  cancelJob,
  isActiveJobStatus,
  isCancellableJobStatus,
  listSimulationJobs,
  submitSimulationJob,
  type JobStatus,
} from '@/lib/api/jobs';
import {
  getResult,
  listSimulationResults,
  type ResultDetail,
  type ResultSummary,
} from '@/lib/api/results';
import {
  createVisualization as createVisualizationApi,
  deleteVisualization,
  deleteVisualizationKeepalive,
  downloadVisualizationScreenshot,
  getVisualization,
  updateVisualization,
  type UpdateVisualizationBody,
} from '@/lib/api/visualizations';
import { ApiError } from '@/lib/apiClient';
import {
  getInvalidFields,
  normalizeApiError,
} from '@/lib/api/errors';
import { extractTrameSessionId } from '@/lib/api/labserver';
import { useToast } from '@/hooks/use-toast';
import type {
  BackendAction,
  ChatMessage,
  EditableSimulationParameters,
  ManualParameterValue,
  WorkflowParameters,
  WorkflowState,
} from './simulation2/workflowTypes';
import {
  mapSimulationStageToWorkflowStage,
} from './simulation2/workflowMappers';
import { ChatPanel } from './simulation2/ChatPanel';
import { GeneratedInputFileCard } from './simulation2/GeneratedInputFileCard';
import { ParameterPanel } from './simulation2/ParameterPanel';
import { buildUpdateSimulationBody } from './simulation2/simulationParameterMappers';
import { ResultWorkspace } from './simulation2/ResultWorkspace';
import { useJobMonitorSession } from './simulation2/useJobMonitorSession';
import { useVisualizationSession } from './simulation2/useVisualizationSession';
import {
  computeExpectedProcessCount,
  extractWarnings,
  formatAssistantContent,
  formatMissingFieldReviewMessage,
  getVisibleMissingFields,
  hasLlmValidationField,
  normalizeComposition,
  saveBlobDownload,
  toWorkflowErrorDetails,
} from './simulation2/workflowHelpers';

// ---------- Types matching new specification ----------

const DEFAULT_VISUALIZATION_COLORMAP = VISUALIZATION_COLORMAPS[0];
const DEFAULT_VISUALIZATION_VIEW_ANGLE = 'xz';
const VISUALIZATION_CAMERA_UPDATES: Record<
  Exclude<VisualizationControlAction, 'field' | 'colormap' | 'timestep' | 'screenshot'>,
  UpdateVisualizationBody
> = {
  'camera-reset': { reset: true },
  'rotate-left': { deltaAzimuth: -15 },
  'rotate-right': { deltaAzimuth: 15 },
  'rotate-up': { deltaElevation: 15 },
  'rotate-down': { deltaElevation: -15 },
  'zoom-in': { zoom: 1.2 },
  'zoom-out': { zoom: 0.8 },
};

// Lab Server trame session_id (viz_xxxx). 오케스트레이션 viewerUrl에서 파생.
// null이면 고급 trame 컨트롤/export/composite를 비활성 처리한다.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStatusCode(value: unknown, expected: number): boolean {
  if (typeof value === 'number') return value === expected;
  if (typeof value === 'string') return Number(value) === expected;
  return false;
}

function hasUpstreamStatus(details: unknown, expected: number): boolean {
  if (!isRecord(details)) return false;
  return isStatusCode(details.upstreamStatus, expected)
    || isStatusCode(details.upstream_status, expected)
    || isStatusCode(details.statusCode, expected)
    || isStatusCode(details.status_code, expected);
}

function includesSessionNotFound(value: unknown): boolean {
  if (typeof value === 'string') return value.toLowerCase().includes('session not found');
  if (isRecord(value)) return Object.values(value).some(includesSessionNotFound);
  return false;
}

function isUpstreamMissingVisualizationSession(code: unknown, details: unknown): boolean {
  return code === 'UPSTREAM_LAB_ERROR'
    && (hasUpstreamStatus(details, 404) || includesSessionNotFound(details));
}

function hasTopLevelStatus(error: Record<string, unknown>, expected: number): boolean {
  return isStatusCode(error.status, expected)
    || isStatusCode(error.statusCode, expected)
    || isStatusCode(error.status_code, expected);
}

function isMissingVisualizationSessionError(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status === 404 || error.code === 'NOT_FOUND') return true;
    return isUpstreamMissingVisualizationSession(error.code, error.details);
  }

  if (!isRecord(error)) return false;

  const code = error.code;
  const details = error.details;

  if (hasTopLevelStatus(error, 404) || code === 'NOT_FOUND') return true;
  return isUpstreamMissingVisualizationSession(code, details);
}

const EXTRA_PARAMETER_DEFAULTS = {
  phases: ['LIQUID', 'ALPHA'],
  matrixPhase: 'LIQUID',
  nucleationUndercooling: 5.0,
  gridSpacing: 3e-8,
  mpiPartition: [1, 1, 1],
  interfaceWidth: 3.0,
  nucleationCheckInterval: 100,
  criticalDrivingForce: 6.5e6,
  tempMin: 300,
  tempMax: 933,
  thermoCalcInterval: 100,
  outputInterval: 1000,
} satisfies Record<string, ManualParameterValue>;

function cloneManualParameterValue(value: ManualParameterValue): ManualParameterValue {
  return Array.isArray(value) ? value.slice() as ManualParameterValue : value;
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
  return (
    typeof value === 'string'
    || typeof value === 'number'
    || (Array.isArray(value) && value.every(item => typeof item === 'string' || typeof item === 'number'))
  );
}

function cloneEditableParams(params: EditableSimulationParameters): EditableSimulationParameters {
  const composition = normalizeComposition(params.composition) || { solvent: '', solutes: {} };

  return {
    ...params,
    alloySystem: normalizeAlloySystem(params.alloySystem) || '',
    composition: {
      solvent: composition.solvent,
      solutes: { ...composition.solutes },
    },
    gridSize: [...params.gridSize] as [number, number, number],
    extraParameters: Object.fromEntries(
      Object.entries(params.extraParameters).map(([key, value]) => [
        key,
        cloneManualParameterValue(value),
      ]),
    ),
  };
}

function getExtraParameterDefault(key: string): ManualParameterValue | undefined {
  if (!Object.prototype.hasOwnProperty.call(EXTRA_PARAMETER_DEFAULTS, key)) {
    return undefined;
  }

  return EXTRA_PARAMETER_DEFAULTS[key as keyof typeof EXTRA_PARAMETER_DEFAULTS];
}

function parseManualParameterValue(key: string, value: string): ManualParameterValue {
  if (key === 'phases') {
    if (!value.trim()) return [];
    return value.split(',').map(item => item.trim().toUpperCase()).filter(Boolean);
  }
  if (key === 'mpiPartition') {
    if (!value.trim()) return [];
    return value
      .split(',')
      .map(item => parseInt(item.trim(), 10))
      .filter(Number.isFinite);
  }
  const defaultValue = getExtraParameterDefault(key);
  if (typeof defaultValue === 'number') {
    const parsed = Number(value);
    return value.trim() !== '' && Number.isFinite(parsed) ? parsed : NaN;
  }
  return value;
}

function toEditableGridSize(value: WorkflowParameters['gridSize']): [number, number, number] {
  if (!Array.isArray(value) || value.length !== 3) return [500, 1, 500];

  const parsed = value.map(item => Number(item));
  if (parsed.some(item => !Number.isFinite(item))) return [500, 1, 500];

  return parsed as [number, number, number];
}

function toEditableNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function toEditableString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback;
}

// ---------- Status labels ----------

const STATUS_LABELS: Record<string, string> = {
  idle: '대기 중',
  chatting: 'AI가 요청을 분석 중...',
  draft: '시뮬레이션 파라미터 설정 중',
  submitting: '실행 작업 제출 중...',
  queued: '시뮬레이션 대기 중...',
  running: '시뮬레이션 실행 중...',
  completed: '시뮬레이션 완료',
  visualizing: '시각화 세션 생성 중...',
  ready: '시각화 준비 완료!',
  failed: '오류 발생',
  cancelled: '취소됨',
};

// ---------- API helpers ----------

function sanitizeSimulationTitle(title: string): string {
  const sanitized = title
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\s._-]/gu, '')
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
  resultId: null,
  visualizableResultId: null,
  visualizationAvailability: 'unavailable',
  visualizationId: null,
  visualizationStatus: null,
  viewerUrl: null,
  websocketUrl: null,
  trameSessionId: null,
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

function getStopJobButtonTitle(status: JobStatus | null) {
  if (status === 'submitted') return '제출된 작업 취소';
  if (status === 'pending') return '대기 중 작업 취소';
  if (status === 'running') return '시뮬레이션 중단';
  return '취소할 수 없는 작업입니다';
}

function getStopJobButtonLabel(status: JobStatus | null) {
  return status === 'running' ? '시뮬레이션 중단' : '작업 취소';
}

// ---------- Component ----------

interface Simulation2PageProps {
  initialSessionId?: string | null;
  nickname?: string | null;
}

export function Simulation2Page({ initialSessionId = null, nickname = null }: Simulation2PageProps = {}) {
  const router = useRouter();
  const { toast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionListRefreshKey, setSessionListRefreshKey] = useState(0);
  // 시뮬레이션 리스트는 새 시뮬 생성 / 잡 제출 / 종료 등에서 갱신.
  const [simulationListRefreshKey, setSimulationListRefreshKey] = useState(0);
  // 잡/결과 리스트는 잡 폴링 진행 중 주기적으로 갱신.
  const [jobResultRefreshKey, setJobResultRefreshKey] = useState(0);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAwaitingAssistantResponse, setIsAwaitingAssistantResponse] = useState(false);
  const [pendingAction, setPendingAction] = useState<BackendAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trameFullscreen, setTrameFullscreen] = useState(false);
  const visualizationTriggeredRef = useRef<boolean>(false);
  const lastAssistantNoteRef = useRef<string | null>(null);
  const reportedReadyRef = useRef<string | null>(null);
  const availabilityCheckSeqRef = useRef(0);
  const pendingActionRef = useRef<BackendAction | null>(null);
  // viz 메타데이터(필드/타임스텝) 정기 동기화용
  // 현재 활성 viz id 를 ref 로 mirror — 세션 전환/언로드 시 cleanup 콜백이
  // closure stale 없이 최신 id 를 읽고 DELETE 호출하기 위함.
  const visualizationIdRef = useRef<string | null>(null);
  const staleVisualizationIdsRef = useRef<Set<string>>(new Set());
  // restore useEffect 가 startJobMonitoring 을 호출하기 위한 ref.
  // 함수 자체는 후술이라 초기값은 임시 noop, 후속 useEffect 가 실제 함수로 mirror.
  const startJobMonitoringRef = useRef<((jobId: string, simulationId: string) => void) | null>(null);
  // 결과 리스트에서 viz 열기 핸들러도 createVisualization 을 후술 사용해야 해서 ref 로 mirror.
  const createVisualizationRef = useRef<((resultId: string, preferredField?: string | null) => Promise<void>) | null>(null);
  const [editableParams, setEditableParams] = useState<EditableSimulationParameters | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isGeneratedParametersCardOpen, setIsGeneratedParametersCardOpen] = useState(false);
  const [manualParameterInputs, setManualParameterInputs] = useState<Record<string, string>>({});
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTabKey>('simulations');
  const [isSessionPopoverOpen, setIsSessionPopoverOpen] = useState(false);
  const [selectedResultSummary, setSelectedResultSummary] = useState<ResultSummary | null>(null);
  const [selectedResultField, setSelectedResultField] = useState<string | null>(null);
  const [visualizationControlField, setVisualizationControlField] = useState<string | null>(null);
  const [visualizationControlColormap, setVisualizationControlColormap] = useState<string>(DEFAULT_VISUALIZATION_COLORMAP);
  const [visualizationControlPending, setVisualizationControlPending] = useState<VisualizationControlAction | null>(null);
  const [visualizationControlError, setVisualizationControlError] = useState<string | null>(null);
  const [visualizationActionError, setVisualizationActionError] = useState<unknown | null>(null);
  const [visualizationConnectionError, setVisualizationConnectionError] = useState<unknown | null>(null);

  const [workflow, setWorkflow] = useState<WorkflowState>(INITIAL_WORKFLOW);
  const isBackendActionPending = pendingAction !== null;
  const workflowErrorCategory = useMemo(
    () => workflow.errorDetails ? normalizeApiError(workflow.errorDetails).category : null,
    [workflow.errorDetails],
  );
  const workflowInvalidFields = useMemo(
    () => new Set(workflow.errorDetails ? getInvalidFields(workflow.errorDetails) : []),
    [workflow.errorDetails],
  );

  const isInvalidParameterField = useCallback(
    (field: string) => (
      workflowInvalidFields.has(field)
      || workflowInvalidFields.has(`parameters.${field}`)
      || workflowInvalidFields.has(`simulation.${field}`)
    ),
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

  const resetVisualizationControlState = useCallback(() => {
    setVisualizationControlField(null);
    setVisualizationControlColormap(DEFAULT_VISUALIZATION_COLORMAP);
    setVisualizationControlPending(null);
    setVisualizationControlError(null);
    setVisualizationActionError(null);
    setVisualizationConnectionError(null);
  }, []);

  const examplePrompts = [
    "Al-Si 7% 합금의 등축정 응고 시뮬레이션",
    "Al-Mg 5% 고용체 응고 시뮬레이션",
    "Al-Cu 4% 석출 경화 합금 시뮬레이션",
    "Fe-Nd-B 자석 합금 시뮬레이션",
  ];
  const displayNickname = useMemo(() => nickname?.trim() || '연구원', [nickname]);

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
      } catch (err) {
        console.warn('[PFM] visualization availability check failed:', err);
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
    statusLabels: STATUS_LABELS,
    setWorkflow,
    setIsLoading,
    checkVisualizationAvailability,
  });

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
        }));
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
            currentStep: STATUS_LABELS.idle,
          }));
          return;
        }

        // 3) Fetch simulation detail
        const sim = await getSimulation(session.linkedSimulationId);
        if (cancelled) return;

        // 4) Apply simulation fields to workflow
        const restoredStage = mapSimulationStageToWorkflowStage(sim.status);
        setSelectedResultSummary(null);
        setSelectedResultField(null);
        resetVisualizationControlState();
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
          viewerUrl: null,
          websocketUrl: null,
          trameSessionId: null,
          simulationType: sim.simulationType,
          alloySystem: normalizeAlloySystem(sim.alloySystem),
          composition: normalizeComposition(sim.composition, sim.alloySystem),
          parameters: (sim.parameters as Record<string, unknown>) || {},
          isExecutable: sim.isExecutable,
          missingFields: sim.missingFields || [],
          inputFileContent: null, // input-preview useEffect 가 다시 가져옴
          stage: restoredStage,
          currentStep: STATUS_LABELS[restoredStage] || '',
          error: null,
          events: [],
        }));
        void checkVisualizationAvailability(sim.simulationId);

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
          } catch (jobErr) {
            console.warn('[restore] failed to resume running simulation', jobErr);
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
          } catch (jobErr) {
            console.warn('[restore] failed to fetch jobs', jobErr);
          }
        } else if (sim.status === 'failed') {
          setWorkflow(prev => ({
            ...prev,
            stage: 'failed',
            error: '이전 시뮬레이션이 실패했습니다.',
            currentStep: STATUS_LABELS.failed,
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
          currentStep: STATUS_LABELS.failed,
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

  // ---------- Visualization session lifecycle ----------
  // workflow.visualizationId 를 ref 에 mirror.
  useEffect(() => {
    visualizationIdRef.current = workflow.visualizationId;
  }, [workflow.visualizationId]);

  // unloadMode=true 인 경우 페이지 unload 도중 끊기지 않도록 keepalive 삭제 요청 사용.
  // 베스트 에포트 — 실패해도 Trame timeout 으로 결국 정리됨.
  const closeVisualizationSession = useCallback(
    async (vizId: string | null | undefined, opts: { unloadMode?: boolean } = {}) => {
      if (!vizId) return;
      if (opts.unloadMode) {
        deleteVisualizationKeepalive(vizId);
      } else {
        try {
          await deleteVisualization(vizId);
        } catch { /* noop */ }
      }
    },
    [],
  );

  const {
    cleanupVisualizationSession,
    clearStaleVisualizationSession,
    syncVisualizationFromServer,
  } = useVisualizationSession({
    visualizationId: workflow.visualizationId,
    visualizationStatus: workflow.visualizationStatus,
    statusLabels: STATUS_LABELS,
    visualizationIdRef,
    visualizationTriggeredRef,
    staleVisualizationIdsRef,
    setWorkflow,
    setVisualizationControlError,
    setVisualizationConnectionError,
    resetVisualizationControlState,
    isMissingVisualizationSessionError,
  });

  // ---------- Session cleanup / reset (Phase 5) ----------
  // 클라이언트 자원 정리 + 활성 viz 세션도 서버에 DELETE 요청해 Trame 누수 방지.
  const cleanupActiveResources = useCallback(() => {
    cleanupJobMonitorSession();
    cleanupVisualizationSession();
    closeVisualizationSession(visualizationIdRef.current);
    visualizationIdRef.current = null;
    visualizationTriggeredRef.current = false;
    lastAssistantNoteRef.current = null;
    reportedReadyRef.current = null;
  }, [cleanupJobMonitorSession, cleanupVisualizationSession, closeVisualizationSession]);

  // 페이지 unload (탭 닫기 / 새로고침 / 다른 페이지로 이동) 시에도 viz 세션 종료.
  // fetch keepalive 를 써야 unload 가 진행되는 동안 요청이 끊기지 않는다.
  useEffect(() => {
    const handler = () => {
      closeVisualizationSession(visualizationIdRef.current, { unloadMode: true });
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [closeVisualizationSession]);

  // 세션 전환 시 6개 setter + cleanup 을 한 곳으로 묶어 누수/중복 방지.
  const resetSessionState = useCallback(() => {
    cleanupActiveResources();
    setMessages([]);
    setWorkflow(INITIAL_WORKFLOW);
    setError(null);
    setIsLoading(false);
    setIsAwaitingAssistantResponse(false);
    setSelectedResultSummary(null);
    setSelectedResultField(null);
    resetVisualizationControlState();
    pendingActionRef.current = null;
    setPendingAction(null);
    setIsEditing(false);
    setEditableParams(null);
  }, [cleanupActiveResources, resetVisualizationControlState]);

  // ---------- Session selection ----------
  const handleSelectSession = useCallback((sid: string) => {
    if (sid === workflow.chatSessionId) return;
    resetSessionState();
    router.replace(`/simulation2?session=${sid}`);
  }, [router, workflow.chatSessionId, resetSessionState]);

  const handleNewSession = useCallback(() => {
    // 항상 resetSessionState 호출. 기존엔 chatSessionId+messages 가 비어있으면 skip 했는데,
    // restore 가 진행 중이라 둘 다 비어있는 경우 setIsLoading(false) 가 호출되지 않아
    // 채팅 입력이 비활성화로 잠기는 race 가 있었다.
    // resetSessionState 자체는 idempotent 라 추가 호출이 부작용 없음.
    resetSessionState();
    router.replace('/simulation2');
  }, [router, resetSessionState]);

  const handleSelectSessionFromPopover = useCallback((sid: string) => {
    setIsSessionPopoverOpen(false);
    handleSelectSession(sid);
  }, [handleSelectSession]);

  const handleNewSessionFromPopover = useCallback(() => {
    setIsSessionPopoverOpen(false);
    handleNewSession();
  }, [handleNewSession]);

  const handleDeletedSession = useCallback((session: ChatSessionSummary) => {
    if (session.sessionId !== workflow.chatSessionId) return;

    cleanupActiveResources();
    setWorkflow(INITIAL_WORKFLOW);
    setError(null);
    setIsLoading(false);
    setIsAwaitingAssistantResponse(false);
    setSelectedResultSummary(null);
    setSelectedResultField(null);
    resetVisualizationControlState();
    pendingActionRef.current = null;
    setPendingAction(null);
    setIsEditing(false);
    setEditableParams(null);
    setIsSessionPopoverOpen(false);
    router.replace('/simulation2');
  }, [cleanupActiveResources, resetVisualizationControlState, router, workflow.chatSessionId]);

  const handleRenamedSession = useCallback((
    previous: ChatSessionSummary,
    updated: ChatSessionSummary,
  ) => {
    setSimulationListRefreshKey(k => k + 1);
    setSessionListRefreshKey(k => k + 1);

    if (updated.sessionId !== workflow.chatSessionId) return;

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

  // ---------- Cancel job from list ----------
  // 잡 취소 요청 후 리스트 갱신.
  // 활성 워크플로우 잡이라도 폴링 루프가 다음 틱에 cancelled 상태를 감지해 폴링/WS 자체 정리한다.
  const cancelJobById = useCallback(async (jobId: string) => {
    if (!beginBackendAction('cancel-job')) return;
    try {
      await cancelJob(jobId);
      if (jobId === workflow.jobId && isCancellableJobStatus(workflow.jobStatus)) {
        stopJobPollingFallback();
        closeJobMonitorWS();
        invalidateJobMonitorToken();
        setWorkflow(prev => ({
          ...prev,
          stage: 'cancelled',
          jobStatus: 'cancelled',
          currentStep: '사용자에 의해 취소됨',
        }));
        setIsLoading(false);
        if (workflow.simulationId) {
          void checkVisualizationAvailability(workflow.simulationId, { markChecking: false });
        }
      }
    } catch (err) {
      console.error('[PFM] cancel job failed:', err);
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
    stopJobPollingFallback,
    toast,
    workflow.jobId,
    workflow.jobStatus,
    workflow.simulationId,
  ]);

  const handleSelectResult = useCallback((result: ResultSummary) => {
    setSelectedResultSummary(result);
    setSelectedResultField(null);
    setWorkspaceTab('lab');
  }, []);

  // ---------- Open visualization for a completed result ----------
  // Result 탭에서 사용자가 별도 시각화 액션을 눌렀을 때 viz 세션을 새로 만들어 iframe 에 연결.
  // 기존 viz 가 떠 있으면 서버에 DELETE 보내 정리 후 진행 → Trame 자원 누적 방지.
  const openResultVisualization = useCallback(async (result: ResultSummary, preferredFieldOverride?: string | null) => {
    if (result.status !== 'completed') return;
    if (!beginBackendAction('open-viz')) return;

    try {
      setSelectedResultSummary(result);
      const previousVizId = visualizationIdRef.current;
      if (previousVizId) {
        await closeVisualizationSession(previousVizId);
        visualizationIdRef.current = null;
        setWorkflow(prev => ({
          ...prev,
          visualizationId: null,
          visualizationStatus: null,
          viewerUrl: null,
          websocketUrl: null,
          trameSessionId: null,
          fieldsAvailable: [],
          currentTimestep: 0,
          totalTimesteps: 0,
        }));
      }

      // polling/availability 흐름과 같은 result로 중복 생성되지 않도록 가드.
      visualizationTriggeredRef.current = true;
      setVisualizationControlError(null);
      setVisualizationActionError(null);
      setWorkflow(prev => ({
        ...prev,
        resultId: result.resultId,
        visualizableResultId: result.resultId,
        visualizationAvailability: 'available',
      }));
      const preferredField = preferredFieldOverride ?? (
        selectedResultSummary?.resultId === result.resultId
          ? selectedResultField
          : null
      );
      await createVisualizationRef.current?.(result.resultId, preferredField);
    } finally {
      endBackendAction();
    }
  }, [
    beginBackendAction,
    closeVisualizationSession,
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
      if (workflow.alloySystem || workflow.composition) {
        const coreParameterKeys = new Set(['simulationType', 'alloySystem', 'composition', 'coolingRate', 'dimension', 'gridSize']);
        const extraParameters = Object.entries(workflow.parameters).reduce<Record<string, ManualParameterValue>>((acc, [key, value]) => {
          if (!coreParameterKeys.has(key) && isManualParameterValue(value)) {
            acc[key] = value;
          }
          return acc;
        }, {});

        setEditableParams({
          alloySystem: normalizeAlloySystem(workflow.alloySystem) || '',
          composition: normalizeComposition(workflow.composition) || { solutes: {}, solvent: '' },
          gridSize: toEditableGridSize(workflow.parameters.gridSize),
          coolingRate: toEditableNumber(workflow.parameters.coolingRate, 5.0),
          dimension: toEditableString(workflow.parameters.dimension, '2D'),
          simulationType: workflow.simulationType || '',
          extraParameters,
        });
        setManualParameterInputs({});
      }
    }
  }, [workflow.simulationId, workflow.alloySystem, workflow.composition, workflow.parameters, workflow.simulationType, isEditing]);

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
        }
      } catch {
        // input preview not available yet, ignore
      }
    };
    fetchPreview();
    return () => { cancelled = true; };
  }, [workflow.simulationId, workflow.simulationStatus, workflow.isExecutable, workflow.inputFileContent]);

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
    setJobResultRefreshKey(k => k + 1);
  }, [workflow.simulationId, workflow.jobId, workflow.jobStatus, workflow.visualizationId]);

  // ---------- Cleanup ----------
  useEffect(() => {
    return () => {
      cleanupJobMonitorSession();
      cleanupVisualizationSession();
      // 언마운트 시점 (라우트 이동 등) 에도 viz 세션 종료 시도.
      // beforeunload 와 cleanupActiveResources 에서 못 잡은 경로를 보완한다.
      if (visualizationIdRef.current) {
        closeVisualizationSession(visualizationIdRef.current, { unloadMode: true });
        visualizationIdRef.current = null;
      }
    };
  }, [cleanupJobMonitorSession, cleanupVisualizationSession, closeVisualizationSession]);

  // ---------- Stop / Cancel ----------
  const stopWorkflow = useCallback(async () => {
    if (!workflow.jobId || !isCancellableJobStatus(workflow.jobStatus)) return true;
    if (!beginBackendAction('cancel-job')) return false;

    try {
      try {
        await cancelJob(workflow.jobId);
      } catch (err) {
        // Cancel 이 백엔드까지 도달하지 못했거나 처리되지 않았다.
        // 로컬 cleanup 을 진행하면 UI 는 cancelled 인데 실제 잡은 살아있게 되어 사용자가 속는다.
        // → 토스트로 알리고 polling/WS 그대로 유지. 사용자가 다시 시도하거나, 폴링이 자연스럽게 cancelled 를 감지하면 정리됨.
        console.error('Failed to cancel job:', err);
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
        currentStep: '사용자에 의해 취소됨',
      }));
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
    stopJobPollingFallback,
    toast,
    workflow.jobId,
    workflow.jobStatus,
    workflow.simulationId,
  ]);

  // ---------- Create visualization ----------
  const createVisualization = useCallback(async (resultId: string, preferredField: string | null = null) => {
    setWorkflow(prev => ({ ...prev, stage: 'visualizing', currentStep: STATUS_LABELS.visualizing }));
    setVisualizationActionError(null);
    setVisualizationConnectionError(null);
    try {
      const resultDetail = await getResult(resultId);
      const fieldCandidates = getResultFieldCandidates(resultDetail);
      const field = pickDefaultVisualizationField(fieldCandidates, preferredField);
      if (!field) {
        setVisualizationControlField(null);
        setVisualizationControlError('시각화 가능한 결과 필드가 없습니다.');
        setWorkflow(prev => ({
          ...prev,
          stage: prev.viewerUrl ? prev.stage : 'completed',
          visualizationAvailability: 'unavailable',
          fieldsAvailable: [],
          error: '시각화 가능한 결과 필드가 없습니다.',
          currentStep: '시각화 가능한 결과 필드가 없습니다.',
        }));
        return;
      }

      setSelectedResultField(field);
      const colormap = visualizationControlColormap || DEFAULT_VISUALIZATION_COLORMAP;
      const data = await createVisualizationApi(resultId, {
        field,
        colormap,
        viewAngle: DEFAULT_VISUALIZATION_VIEW_ANGLE,
      });

      let syncedDetail: Awaited<ReturnType<typeof getVisualization>> | null = null;
      try {
        syncedDetail = await getVisualization(data.visualizationId);
      } catch (syncErr) {
        if (isMissingVisualizationSessionError(syncErr)) {
          staleVisualizationIdsRef.current.add(data.visualizationId);
          setVisualizationControlField(null);
          setVisualizationControlError('시각화 세션을 찾을 수 없습니다. 시각화 열기를 다시 눌러 새 세션을 생성하세요.');
          setWorkflow(prev => ({
            ...prev,
            visualizableResultId: resultId,
            visualizationAvailability: 'available',
            visualizationId: null,
            visualizationStatus: null,
            viewerUrl: null,
            websocketUrl: null,
            trameSessionId: null,
            fieldsAvailable: fieldCandidates,
            currentTimestep: 0,
            totalTimesteps: 0,
            stage: prev.jobStatus === 'running'
              ? 'running'
              : prev.jobStatus === 'pending' || prev.jobStatus === 'submitted'
                ? 'queued'
                : 'completed',
            currentStep: prev.jobStatus === 'running'
              ? STATUS_LABELS.running
              : prev.jobStatus === 'pending' || prev.jobStatus === 'submitted'
                ? STATUS_LABELS.queued
                : STATUS_LABELS.completed,
          }));
          return;
        }
        console.warn('[PFM] Initial visualization metadata sync failed:', syncErr);
      }

      const syncedFields = Array.isArray(syncedDetail?.fieldsAvailable)
        && syncedDetail.fieldsAvailable.length > 0
        ? syncedDetail.fieldsAvailable
        : fieldCandidates;
      setVisualizationControlField(field);
      setVisualizationControlColormap(colormap);
      setVisualizationControlError(null);
      setWorkflow(prev => ({
        ...prev,
        visualizableResultId: resultId,
        visualizationAvailability: 'available',
        visualizationId: data.visualizationId,
        visualizationStatus: syncedDetail?.status ?? data.status,
        viewerUrl: syncedDetail?.viewerUrl ?? data.viewerUrl,
        websocketUrl: syncedDetail?.websocketUrl ?? data.websocketUrl,
        trameSessionId: extractTrameSessionId(syncedDetail?.viewerUrl ?? data.viewerUrl),
        fieldsAvailable: syncedFields,
        currentTimestep: typeof syncedDetail?.currentTimestep === 'number'
          ? syncedDetail.currentTimestep
          : prev.currentTimestep,
        totalTimesteps: typeof syncedDetail?.totalTimesteps === 'number'
          ? syncedDetail.totalTimesteps
          : prev.totalTimesteps,
        stage: 'ready',
        currentStep: STATUS_LABELS.ready,
        error: null,
        errorDetails: null,
      }));
    } catch (err: unknown) {
      const normalized = normalizeApiError(err);
      setVisualizationActionError(err);
      setWorkflow(prev => ({
        ...prev,
        stage: prev.viewerUrl ? prev.stage : 'completed',
        error: `시각화 생성 실패: ${normalized.message}`,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: normalized.userTitle,
      }));
    }
  }, [visualizationControlColormap]);


  // ---------- Mirror startJobMonitoring / createVisualization into refs ----------
  // restore useEffect 와 openResultVisualization 핸들러가 후술 함수를 호출할 수 있게 함수 정의 직후 ref 갱신.
  useEffect(() => {
    startJobMonitoringRef.current = startJobMonitoring;
    createVisualizationRef.current = createVisualization;
  }, [startJobMonitoring, createVisualization]);

  // ---------- Submit job ----------
  const submitJob = useCallback(async (simulationId: string) => {
    setWorkflow(prev => ({
      ...prev,
      stage: 'submitting',
      currentStep: STATUS_LABELS.submitting,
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

      setWorkflow(prev => ({
        ...prev,
        jobId: data.jobId,
        jobStatus: data.status,
        stage: 'queued',
        currentStep: STATUS_LABELS.queued,
        error: null,
        errorDetails: null,
        warnings: newWarnings.length > 0 ? newWarnings : prev.warnings,
      }));

      void checkVisualizationAvailability(simulationId);
      startJobMonitoring(data.jobId, simulationId);
    } catch (err: unknown) {
      const normalized = normalizeApiError(err);
      const isValidation = normalized.category === 'validation';
      setWorkflow(prev => ({
        ...prev,
        stage: isValidation ? 'draft' : 'failed',
        error: `작업 제출 실패: ${normalized.message}`,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: isValidation ? normalized.userTitle : STATUS_LABELS.failed,
      }));
      if (isValidation) {
        setIsEditing(true);
        setIsGeneratedParametersCardOpen(true);
      }
      setIsLoading(false);
    }
  }, [startJobMonitoring, checkVisualizationAvailability]);

  useEffect(() => {
    if (!workflow.visualizationId || workflow.fieldsAvailable.length === 0) return;
    setVisualizationControlField(prev => (
      prev && workflow.fieldsAvailable.includes(prev)
        ? prev
        : pickDefaultVisualizationField(workflow.fieldsAvailable)
    ));
  }, [workflow.fieldsAvailable, workflow.visualizationId]);

  const runVisualizationUpdate = useCallback(
    async (body: UpdateVisualizationBody, action: VisualizationControlAction) => {
      const vizId = visualizationIdRef.current;
      if (!vizId) return;

      setVisualizationControlPending(action);
      setVisualizationControlError(null);
      setVisualizationActionError(null);
      try {
        const updated = await updateVisualization(vizId, body);

        if (typeof updated.updated.field === 'string') {
          setVisualizationControlField(updated.updated.field);
        }
        if (typeof updated.updated.colormap === 'string') {
          setVisualizationControlColormap(updated.updated.colormap);
        }

        setWorkflow(prev => ({
          ...prev,
          visualizationStatus: updated.status ?? prev.visualizationStatus,
          currentTimestep: typeof updated.updated.timestep === 'number'
            ? updated.updated.timestep
            : prev.currentTimestep,
        }));
        await syncVisualizationFromServer(vizId);
      } catch (err) {
        if (isMissingVisualizationSessionError(err)) {
          clearStaleVisualizationSession(vizId);
          return;
        }
        const normalized = normalizeApiError(err);
        const message = normalized.message || '시각화 제어 요청에 실패했습니다.';
        setVisualizationControlError(message);
        setVisualizationActionError(err);
        toast({
          title: '시각화 제어 실패',
          description: message,
          variant: 'destructive',
        });
      } finally {
        setVisualizationControlPending(null);
      }
    },
    [clearStaleVisualizationSession, syncVisualizationFromServer, toast],
  );

  const handleVisualizationFieldChange = useCallback(
    (field: string) => {
      void runVisualizationUpdate({ field }, 'field');
    },
    [runVisualizationUpdate],
  );

  const handleVisualizationColormapChange = useCallback(
    (colormap: string) => {
      void runVisualizationUpdate({ colormap }, 'colormap');
    },
    [runVisualizationUpdate],
  );

  const handleVisualizationTimestepCommit = useCallback(
    (timestep: number) => {
      void runVisualizationUpdate({ timestep }, 'timestep');
    },
    [runVisualizationUpdate],
  );

  const handleVisualizationCameraAction = useCallback(
    (action: Exclude<VisualizationControlAction, 'field' | 'colormap' | 'timestep' | 'screenshot'>) => {
      void runVisualizationUpdate(VISUALIZATION_CAMERA_UPDATES[action], action);
    },
    [runVisualizationUpdate],
  );

  const handleVisualizationScreenshotDownload = useCallback(async () => {
    const vizId = visualizationIdRef.current;
    if (!vizId) return;

    setVisualizationControlPending('screenshot');
    setVisualizationControlError(null);
    setVisualizationActionError(null);
    try {
      const download = await downloadVisualizationScreenshot(vizId, { format: 'png' });
      saveBlobDownload(download.blob, download.filename);
    } catch (err) {
      if (isMissingVisualizationSessionError(err)) {
        clearStaleVisualizationSession(vizId);
        return;
      }
      const normalized = normalizeApiError(err);
      const message = normalized.message || '스크린샷 다운로드에 실패했습니다.';
      setVisualizationControlError(message);
      setVisualizationActionError(err);
      toast({
        title: '스크린샷 다운로드 실패',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setVisualizationControlPending(null);
    }
  }, [clearStaleVisualizationSession, toast]);

  // ---------- Main workflow: send message ----------
  const sendMessage = async (messageContent?: string) => {
    const content = messageContent || input.trim();
    if (!content || isLoading) return;

    lastAssistantNoteRef.current = null;
    setMessages(prev => [...prev, { role: 'user', content, timestamp: new Date() }]);
    setInput('');
    setIsLoading(true);
    setIsAwaitingAssistantResponse(true);
    setError(null);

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
          currentStep: '대화 세션 생성 중...',
          error: null,
          events: [],
        }));

        const sessionData = await createChatSession({ title });

        sessionId = sessionData.sessionId;
        setWorkflow(prev => ({ ...prev, chatSessionId: sessionId }));
        setSessionListRefreshKey(k => k + 1);
      }

      // Step 2: Send message → get LLM response + simulation draft
      setWorkflow(prev => ({ ...prev, stage: 'chatting', currentStep: STATUS_LABELS.chatting }));

      const msgData = await sendChatSessionMessage(sessionId, { content });
      setIsAwaitingAssistantResponse(false);

      // Show assistant response
      if (msgData.assistantMessage?.content) {
        appendAssistantMessage(msgData.assistantMessage.content, msgData.assistantMessage.messageId);
      }

      // Update simulation info
      const simulationDraft = msgData.simulationDraft;
      if (simulationDraft) {
        const simId = simulationDraft.simulationId;
        setWorkflow(prev => ({
          ...prev,
          simulationId: simId,
          simulationStatus: simulationDraft.status,
          resultId: null,
          visualizableResultId: null,
          visualizationAvailability: 'checking',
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
          warnings: simWarnings.length > 0 ? simWarnings : prev.warnings,
          // 채팅으로 파라미터가 바뀌면 input preview 캐시 무효화 → useEffect 가 재 fetch
          inputFileContent: null,
          stage: simDetail.isExecutable ? 'draft' : 'chatting',
          currentStep: simDetail.isExecutable
            ? '파라미터가 준비되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.'
            : formatMissingFieldReviewMessage(simDetail.missingFields || []),
        }));
        void checkVisualizationAvailability(simId);
        // 편집 중이었다면 해제 → editableParams sync useEffect 가 새 값을 반영
        setIsEditing(false);
      }

      setIsLoading(false);
    } catch (err: unknown) {
      const normalized = normalizeApiError(err);
      const errorMsg = normalized.message || '요청 처리 중 오류가 발생했습니다.';
      setError(errorMsg);
      setIsAwaitingAssistantResponse(false);
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: errorMsg,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: STATUS_LABELS.failed,
      }));
      appendAssistantMessage(`요청을 처리하지 못했습니다.\n${errorMsg}`);
      setIsLoading(false);
    }
  };

  // ---------- Update simulation parameters ----------
  const ensureManualSimulation = useCallback(async (params: EditableSimulationParameters) => {
    if (workflow.simulationId) return workflow.simulationId;

    const title = sanitizeSimulationTitle(`${params.alloySystem || 'Manual PFM'} ${params.dimension || '2D'} manual simulation`);
    const simDetail = await createSimulation({
      title,
      chatSessionId: workflow.chatSessionId || undefined,
    });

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
      stage: 'draft',
      currentStep: '수동 시뮬레이션 초안을 생성했습니다.',
    }));

    return simDetail.simulationId as string;
  }, [workflow.chatSessionId, workflow.simulationId]);

  const updateSimulationParameters = useCallback(async (params: EditableSimulationParameters) => {
    setIsLoading(true);
    setError(null);

    try {
      const normalizedParams = cloneEditableParams(params);
      const simulationId = await ensureManualSimulation(normalizedParams);
      const patchBody = buildUpdateSimulationBody(normalizedParams);

      const simDetail = await updateSimulation(simulationId, patchBody);

      const patchWarnings = extractWarnings(simDetail);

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
        warnings: patchWarnings.length > 0 ? patchWarnings : prev.warnings,
      }));

      if (!simDetail.isExecutable) {
        appendAssistantMessage(formatMissingFieldReviewMessage(simDetail.missingFields || []));
      }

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
        currentStep: isValidation ? normalized.userTitle : STATUS_LABELS.failed,
      }));
      if (isValidation) {
        setIsEditing(true);
        setIsGeneratedParametersCardOpen(true);
      }
      setIsLoading(false);
    }
  }, [ensureManualSimulation, appendAssistantMessage]);

  const startSimulation = useCallback(async () => {
    const hasOnlyValidationReview = hasLlmValidationField(workflow.missingFields)
      && getVisibleMissingFields(workflow.missingFields).length === 0;

    if (!workflow.simulationId || isLoading || (!workflow.isExecutable && !hasOnlyValidationReview)) return;

    setIsEditing(false);
    setIsLoading(true);
    setError(null);
    lastAssistantNoteRef.current = null;
    await submitJob(workflow.simulationId);
  }, [isLoading, submitJob, workflow.isExecutable, workflow.missingFields, workflow.simulationId]);

  const toggleParameterEditing = useCallback(() => {
    setIsEditing(prev => !prev);
    setIsGeneratedParametersCardOpen(true);
  }, []);

  const updateEditableParams = useCallback((
    updater: (params: EditableSimulationParameters) => EditableSimulationParameters,
  ) => {
    setEditableParams(prev => (prev ? updater(prev) : prev));
  }, []);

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
    updateEditableParams(params => {
      const nextSolutes = { ...params.composition.solutes };
      const currentValue = nextSolutes[previousElement];
      delete nextSolutes[previousElement];
      nextSolutes[formatElementSymbol(nextElement)] = currentValue;
      return {
        ...params,
        composition: {
          ...params.composition,
          solutes: nextSolutes,
        },
      };
    });
  }, [updateEditableParams]);

  const handleSoluteWeightChange = useCallback((element: string, value: string) => {
    updateEditableParams(params => ({
      ...params,
      composition: {
        ...params.composition,
        solutes: {
          ...params.composition.solutes,
          [element]: parseFloat(value) || 0,
        },
      },
    }));
  }, [updateEditableParams]);

  const handleRemoveSolute = useCallback((element: string) => {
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
    updateEditableParams(params => ({
      ...params,
      coolingRate: parseFloat(value) || 0,
    }));
  }, [updateEditableParams]);

  const handleDimensionChange = useCallback((value: string) => {
    updateEditableParams(params => ({
      ...params,
      dimension: value,
    }));
  }, [updateEditableParams]);

  const handleGridSizeChange = useCallback((index: number, value: string) => {
    updateEditableParams(params => {
      const nextGrid = [...params.gridSize] as [number, number, number];
      nextGrid[index] = parseInt(value, 10) || 0;
      return {
        ...params,
        gridSize: nextGrid,
      };
    });
  }, [updateEditableParams]);

  const handleExtraParameterChange = useCallback((key: string, rawValue: string) => {
    setManualParameterInputs(prev => ({ ...prev, [key]: rawValue }));
    updateEditableParams(params => ({
      ...params,
      extraParameters: {
        ...params.extraParameters,
        [key]: parseManualParameterValue(key, rawValue),
      },
    }));
  }, [updateEditableParams]);

  const handleRemoveExtraParameter = useCallback((key: string) => {
    setManualParameterInputs(prev => {
      const nextInputs = { ...prev };
      delete nextInputs[key];
      return nextInputs;
    });
    updateEditableParams(params => {
      const nextExtra = { ...params.extraParameters };
      delete nextExtra[key];
      return {
        ...params,
        extraParameters: nextExtra,
      };
    });
  }, [updateEditableParams]);

  const handleSaveParameters = useCallback(async () => {
    if (!editableParams) return;

    if (isLoading) {
      const didStopWorkflow = await stopWorkflow();
      if (!didStopWorkflow) return;
    }
    setIsEditing(false);
    lastAssistantNoteRef.current = null;
    await updateSimulationParameters(editableParams);
  }, [editableParams, isLoading, stopWorkflow, updateSimulationParameters]);

  // ---------- Derived state ----------
  const isWorkflowActive = workflow.stage !== 'idle';
  // 시각화 표시는 viewerUrl + visualizationStatus 만 본다. 잡 stage 는 여기 영향을 주지 않는다.
  // 랩서버가 jobStatus='running' 중 result.status='completed' 를 먼저 산출할 수 있어 stage 와 viz 의 라이프사이클은 분리된다.
  // 잡이 viz 이후 실패/취소되더라도 부분 결과 viewer 는 유지되고, 잡 상태는 별도 알림(workflow.error 등)으로 표시한다.
  const showVisualization = !!workflow.viewerUrl
    && workflow.visualizationStatus !== 'failed'
    && workflow.visualizationStatus !== 'closed';
  useEffect(() => {
    if (!showVisualization && trameFullscreen) {
      setTrameFullscreen(false);
    }
  }, [showVisualization, trameFullscreen]);

  const canStartSimulation = !!workflow.simulationId
    && workflow.stage === 'draft'
    && (workflow.isExecutable || (needsLlmValidationReview && displayMissingFields.length === 0));
  const parameterPanelMpiPartition = Array.isArray(workflow.parameters.mpiPartition)
    ? workflow.parameters.mpiPartition as unknown[]
    : null;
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
    ? '요청 처리 중'
    : getStopJobButtonTitle(workflow.jobStatus);
  const stopJobButtonLabel = getStopJobButtonLabel(workflow.jobStatus);
  const canCloseViz = !!workflow.visualizationId
    && workflow.visualizationStatus !== 'failed'
    && workflow.visualizationStatus !== 'closed';
  // viz 가 아직 안 떠 있고 결과가 산출됐을 가능성이 있는 시뮬레이션 (running / completed) 일 때 노출.
  // 잡 polling 이 stage 는 갱신하지만 simulationStatus 는 백엔드 fetch 시점에만 갱신되어 stale 가능.
  // running/completed 외에 cancelled 도 포함 — 명세상 cancel 시 부분 결과가 있으면 result.status='completed' 로
  // 잡혀 viz 를 열 수 있다.
  const canShowOpenViz = !!workflow.simulationId && !workflow.viewerUrl;
  const canOpenViz = canShowOpenViz
    && workflow.visualizationAvailability === 'available'
    && !!workflow.visualizableResultId;
  const openVizButtonTitle = canOpenViz
    ? '시각화 열기'
    : workflow.visualizationAvailability === 'checking'
      ? '시각화 가능 여부 확인 중'
      : workflow.visualizationAvailability === 'error'
        ? '시각화 가능 여부를 확인하지 못했습니다'
        : '완료된 결과가 없어 시각화를 열 수 없습니다';

  // ---------- Action toolbar handlers ----------
  // 활성 viz 닫기: 서버 DELETE + 로컬 state 정리. WS effect 가 cleanup 자동 발동.
  const closeCurrentVisualization = useCallback(async () => {
    const vizId = visualizationIdRef.current;
    if (!vizId) return;
    if (!beginBackendAction('close-viz')) return;

    try {
      await closeVisualizationSession(vizId);
      visualizationIdRef.current = null;
      visualizationTriggeredRef.current = false;
      resetVisualizationControlState();
      setWorkflow(prev => ({
        ...prev,
        visualizationId: null,
        visualizationStatus: null,
        viewerUrl: null,
        websocketUrl: null,
        trameSessionId: null,
        fieldsAvailable: [],
        currentTimestep: 0,
        totalTimesteps: 0,
      }));
    } finally {
      endBackendAction();
    }
  }, [beginBackendAction, closeVisualizationSession, endBackendAction, resetVisualizationControlState]);

  // 가장 최근 완료 결과로 viz 열기. 결과 목록 조회는 availability 확인에만 쓰고,
  // 실제 생성 field는 createVisualization 내부에서 result detail 기준으로 결정한다.
  const openLatestResultVisualization = useCallback(async () => {
    const resultId = workflow.visualizableResultId;
    if (!workflow.simulationId || workflow.visualizationAvailability !== 'available' || !resultId) return;
    if (!beginBackendAction('open-viz')) return;

    try {
      // 기존 viz 가 있으면 먼저 닫는다 (자원 누수 방지)
      if (visualizationIdRef.current) {
        await closeVisualizationSession(visualizationIdRef.current);
        visualizationIdRef.current = null;
      }
      // 사용자가 명시적으로 연 요청이므로 visualization 생성 가드를 세운다.
      visualizationTriggeredRef.current = true;
      setVisualizationControlError(null);
      setWorkflow(prev => ({
        ...prev,
        resultId,
        visualizationId: null,
        visualizationStatus: null,
        viewerUrl: null,
        websocketUrl: null,
        trameSessionId: null,
        fieldsAvailable: [],
        currentTimestep: 0,
        totalTimesteps: 0,
      }));
      await createVisualizationRef.current?.(resultId);
    } finally {
      endBackendAction();
    }
  }, [
    beginBackendAction,
    workflow.simulationId,
    workflow.visualizableResultId,
    workflow.visualizationAvailability,
    closeVisualizationSession,
    endBackendAction,
  ]);

  // 동기화: 같은 result 에 대해 현재 viz 세션을 닫고 새 viz 세션을 즉시 연다.
  // Trame 세션 상태가 어긋났거나 stale 한 메타데이터를 강제로 초기화하고 싶을 때 사용.
  const resyncVisualization = useCallback(async () => {
    const resultId = workflow.resultId;
    if (!resultId) return;
    if (!beginBackendAction('resync-viz')) return;

    try {
      if (visualizationIdRef.current) {
        await closeVisualizationSession(visualizationIdRef.current);
        visualizationIdRef.current = null;
      }
      visualizationTriggeredRef.current = true;
      setVisualizationControlError(null);
      setWorkflow(prev => ({
        ...prev,
        visualizationId: null,
        visualizationStatus: null,
        viewerUrl: null,
        websocketUrl: null,
        trameSessionId: null,
        fieldsAvailable: [],
        currentTimestep: 0,
        totalTimesteps: 0,
      }));
      await createVisualizationRef.current?.(resultId);
    } finally {
      endBackendAction();
    }
  }, [beginBackendAction, workflow.resultId, closeVisualizationSession, endBackendAction]);

  const handleInputFileContentSave = useCallback((content: string) => {
    setWorkflow(prev => ({ ...prev, inputFileContent: content }));
  }, []);

  const chatPanelHeightClass = 'h-[720px] min-h-[720px] max-h-[720px] [@media(pointer:coarse)]:h-[65svh] [@media(pointer:coarse)]:min-h-[65svh] [@media(pointer:coarse)]:max-h-[65svh]';

  // ---------- Render ----------
  return (
    <div className="container w-full max-w-[min(96rem,calc(100vw-2rem))] px-4 py-8 max-md:py-4 max-sm:px-3">
      <header className="mb-8 text-center max-md:mb-6 max-sm:mb-4">
        <div>
          <h1 className="text-[clamp(1.75rem,3vw,2.75rem)] font-bold tracking-tight text-primary">
            PFM Simulation Assistant
          </h1>
          <BugReportButton className="mt-4 h-8 text-xs max-md:mt-3" />
        </div>
      </header>

      <div className="grid grid-cols-[minmax(280px,360px)_minmax(0,1fr)] gap-6 max-xl:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] max-lg:grid-cols-1 max-md:gap-4">
        {/* Sidebar */}
        <div className="relative z-20 flex min-w-0 flex-col gap-4 max-lg:grid max-lg:grid-cols-2 max-lg:items-start max-md:flex max-md:gap-3">
          <WorkspaceTabsCard
            activeTab={workspaceTab}
            onTabChange={setWorkspaceTab}
            simulations={{
              currentSimulationId: workflow.simulationId,
              onSelectSimulation: handleSelectSimulation,
              simulationRefreshKey: simulationListRefreshKey,
            }}
            jobResults={{
              currentSimulationId: workflow.simulationId,
              currentSimulationTitle: workflow.simulationTitle,
              jobResultRefreshKey,
              actionsDisabled: isBackendActionPending,
              onCancelJob: cancelJobById,
              onSelectResult: handleSelectResult,
              onOpenResultVisualization: handleOpenResultVisualization,
              selectedResultId: selectedResultSummary?.resultId ?? null,
            }}
          />

          {/* Editable Parameters Card */}
          {editableParams && (
            <ParameterPanel
              editableParams={editableParams}
              open={isGeneratedParametersCardOpen}
              onOpenChange={setIsGeneratedParametersCardOpen}
              isEditing={isEditing}
              onToggleEditing={toggleParameterEditing}
              validationErrorDetails={parameterPanelValidationError}
              displayMissingFields={displayMissingFields}
              getParameterInputClass={getParameterInputClass}
              manualParameterInputs={manualParameterInputs}
              isLoading={isLoading}
              canStartSimulation={canStartSimulation}
              showStartSimulationButton={workflow.stage === 'draft' && !!workflow.simulationId}
              mpiPartition={parameterPanelMpiPartition}
              expectedProcessCount={parameterPanelExpectedProcessCount}
              onAlloySystemChange={handleAlloySystemChange}
              onSolventChange={handleSolventChange}
              onSoluteElementChange={handleSoluteElementChange}
              onSoluteWeightChange={handleSoluteWeightChange}
              onRemoveSolute={handleRemoveSolute}
              onAddSolute={handleAddSolute}
              onCoolingRateChange={handleCoolingRateChange}
              onDimensionChange={handleDimensionChange}
              onGridSizeChange={handleGridSizeChange}
              onExtraParameterChange={handleExtraParameterChange}
              onRemoveExtraParameter={handleRemoveExtraParameter}
              onSaveParameters={handleSaveParameters}
              onStartSimulation={startSimulation}
            />
          )}
          {workflow.inputFileContent && (
            <GeneratedInputFileCard
              content={workflow.inputFileContent}
              onSaveContent={handleInputFileContentSave}
            />
          )}
        </div>

        {/* Main area */}
        <div className="relative z-0 min-w-0 space-y-4 max-md:space-y-3">
          <ResultWorkspace
            selectedResultSummary={selectedResultSummary}
            actionsDisabled={isBackendActionPending}
            selectedResultField={selectedResultField}
            visualizationPending={pendingAction === 'open-viz'}
            onSelectedResultFieldChange={setSelectedResultField}
            onOpenResultVisualization={handleOpenResultVisualization}
            showVisualization={showVisualization}
            canStopJob={canStopJob}
            isStopJobDisabled={isStopJobDisabled}
            stopJobButtonTitle={stopJobButtonTitle}
            isCancelJobPending={pendingAction === 'cancel-job'}
            onStopWorkflow={stopWorkflow}
            hasResult={!!workflow.resultId}
            isBackendActionPending={isBackendActionPending}
            isResyncVisualizationPending={pendingAction === 'resync-viz'}
            onResyncVisualization={resyncVisualization}
            trameFullscreen={trameFullscreen}
            onTrameFullscreenChange={setTrameFullscreen}
            viewerUrl={workflow.viewerUrl}
            trameSessionId={workflow.trameSessionId}
            fieldsAvailable={workflow.fieldsAvailable}
            visualizationControlField={visualizationControlField}
            visualizationControlColormap={visualizationControlColormap}
            currentTimestep={workflow.currentTimestep}
            totalTimesteps={workflow.totalTimesteps > 0 ? workflow.totalTimesteps : null}
            isVisualizationControlDisabled={
              isBackendActionPending
              || !workflow.visualizationId
              || workflow.visualizationStatus === 'failed'
              || workflow.visualizationStatus === 'closed'
            }
            visualizationControlPending={visualizationControlPending}
            visualizationControlError={visualizationControlError}
            visualizationActionError={visualizationActionError}
            visualizationConnectionError={visualizationConnectionError}
            onVisualizationFieldChange={handleVisualizationFieldChange}
            onVisualizationColormapChange={handleVisualizationColormapChange}
            onVisualizationTimestepCommit={handleVisualizationTimestepCommit}
            onVisualizationCameraAction={handleVisualizationCameraAction}
            onVisualizationScreenshotDownload={handleVisualizationScreenshotDownload}
          />

          {/* Chat / Input area */}
          {/* 시각화 중에도 채팅 영역을 충분히 확보. 이전엔 250px 로 줄어들어 메시지 확인이 어려웠다. */}
          <ChatPanel
            className={chatPanelHeightClass}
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
            isSessionPopoverOpen={isSessionPopoverOpen}
            onSessionPopoverOpenChange={setIsSessionPopoverOpen}
            sessionListRefreshKey={sessionListRefreshKey}
            isBackendActionPending={isBackendActionPending}
            onSelectSession={handleSelectSessionFromPopover}
            onNewSession={handleNewSessionFromPopover}
            onDeletedSession={handleDeletedSession}
            onRenamedSession={handleRenamedSession}
            onSendMessage={sendMessage}
            canStartSimulation={canStartSimulation}
            isEditing={isEditing}
            onStartSimulation={startSimulation}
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
          />
        </div>
      </div>
    </div>
  );
}
