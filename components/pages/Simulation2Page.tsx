'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { ScrollArea, scrollScrollAreaToBottom } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  Send, Bot, User, Loader2, Sparkles, StopCircle,
  CheckCircle2, Play, Eye, EyeOff, AlertCircle, Maximize2, Minimize2,
  FileText, Copy, ChevronDown, ChevronUp,
  Pencil, Download, Plus, Trash2, HelpCircle, RotateCcw, MessageSquare
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { BugReportButton } from '@/components/simulation/BugReportButton';
import { WorkspaceTabsCard, type WorkspaceTabKey } from '@/components/simulation/WorkspaceTabsCard';
import { SessionListCard } from '@/components/simulation/SessionListCard';
import { MarkdownMessage } from '@/components/simulation/MarkdownMessage';
import { ResultExplorerPanel } from '@/components/simulation/ResultExplorerPanel';
import {
  VISUALIZATION_COLORMAPS,
  VisualizationControlBar,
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
  normalizeSimulationCompositionDto,
  updateSimulation,
  type Composition,
  type SimulationSummary,
} from '@/lib/api/simulations';
import {
  cancelJob,
  createJobMonitorWebSocketUrl,
  getJob,
  isActiveJobStatus,
  isCancellableJobStatus,
  isTerminalJobStatus,
  listJobEvents,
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
  createVisualizationWebSocketUrl,
  deleteVisualization,
  deleteVisualizationKeepalive,
  downloadVisualizationScreenshot,
  getVisualization,
  updateVisualization,
  type UpdateVisualizationBody,
} from '@/lib/api/visualizations';
import { getAccessToken, refreshAccessToken } from '@/lib/auth';
import { ApiError } from '@/lib/apiClient';
import {
  getInvalidFields,
  normalizeApiError,
} from '@/lib/api/errors';
import { extractTrameSessionId } from '@/lib/api/labserver';
import { AdvancedTramePanel } from '@/components/simulation/trame/AdvancedTramePanel';
import { useToast } from '@/hooks/use-toast';
import type {
  BackendAction,
  JobMonitorToken,
  SimulationStatus,
  SimulationWarning,
  WorkflowErrorDetails,
  WorkflowStage,
  WorkflowState,
} from './simulation2/workflowTypes';
import {
  getJobMonitorStatusHint,
  mapJobStatusToWorkflowStage,
  mapSimulationStageToWorkflowStage,
} from './simulation2/workflowMappers';
import {
  createJobMonitorToken as createJobMonitorTokenModel,
  invalidateJobMonitorToken as invalidateJobMonitorTokenModel,
  isCurrentJobMonitorToken as isCurrentJobMonitorTokenModel,
} from './simulation2/jobMonitorSession';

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
interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

type ManualParameterValue = string | number | string[] | number[];

interface EditableParams {
  alloySystem: string;
  composition: Composition;
  gridSize: [number, number, number];
  coolingRate: number;
  dimension: string;
  simulationType: string;
  extraParameters: Record<string, ManualParameterValue>;
}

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

function normalizeComposition(
  composition: Composition | Record<string, unknown> | null | undefined,
  alloySystem?: string | null,
): Composition | null {
  return normalizeSimulationCompositionDto(composition, alloySystem);
}

function isManualParameterValue(value: unknown): value is ManualParameterValue {
  return (
    typeof value === 'string'
    || typeof value === 'number'
    || (Array.isArray(value) && value.every(item => typeof item === 'string' || typeof item === 'number'))
  );
}

function cloneEditableParams(params: EditableParams): EditableParams {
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

function formatManualParameterValue(value: ManualParameterValue) {
  return Array.isArray(value) ? value.join(', ') : String(value);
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

function isHiddenMissingField(field: string): boolean {
  return field.toLowerCase() === 'llmvalidation';
}

function hasLlmValidationField(fields: string[]): boolean {
  return fields.some(isHiddenMissingField);
}

function getVisibleMissingFields(fields: string[]): string[] {
  return fields.filter(field => !isHiddenMissingField(field));
}

function formatMissingFieldReviewMessage(fields: string[]): string {
  const visibleFields = getVisibleMissingFields(fields);
  if (visibleFields.length === 0) {
    if (hasLlmValidationField(fields)) {
      return '필수 파라미터는 채워졌습니다. 값의 범위와 조합을 마지막으로 검토해주세요.';
    }

    return '파라미터 검토 단계입니다. 파라미터 패널에서 마지막 확인을 진행해주세요.';
  }

  return `누락된 파라미터를 검토하고 보완해주세요: ${visibleFields.join(', ')}`;
}

function formatAssistantContent(content: unknown): string {
  if (typeof content !== 'string') {
    return JSON.stringify(content, null, 2);
  }

  const normalized = content.trim();
  if (!normalized) return '';

  const jsonFenceMatch = normalized.match(/```json\s*([\s\S]*?)\s*```/i);
  const jsonCandidate = jsonFenceMatch?.[1]?.trim() || normalized;

  try {
    const parsed = JSON.parse(jsonCandidate);
    if (typeof parsed === 'string') return parsed.trim();

    if (parsed?.message && typeof parsed.message === 'string') return parsed.message.trim();
    if (parsed?.assistantMessage && typeof parsed.assistantMessage === 'string') return parsed.assistantMessage.trim();
    if (parsed?.summary && typeof parsed.summary === 'string') return parsed.summary.trim();
    if (parsed?.reply && typeof parsed.reply === 'string') return parsed.reply.trim();
    if (parsed?.content && typeof parsed.content === 'string') return parsed.content.trim();

    if (parsed?.missingFields && Array.isArray(parsed.missingFields) && parsed.missingFields.length > 0) {
      return formatMissingFieldReviewMessage(parsed.missingFields);
    }

    if (parsed?.simulationDraft?.simulationId) {
      return '시뮬레이션 초안이 생성되었습니다. 파라미터를 확인한 뒤 계속 진행합니다.';
    }

    return '';
  } catch {
    return normalized;
  }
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

// ---------- Warning / details extraction helpers ----------

function extractWarnings(payload: unknown): SimulationWarning[] {
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as Record<string, unknown>;
  const candidate = (obj.warnings ?? (obj.details as any)?.warnings) as unknown;
  if (!Array.isArray(candidate)) return [];
  return candidate.map((w) => {
    if (typeof w === 'string') return { message: w };
    if (w && typeof w === 'object') {
      const wo = w as Record<string, unknown>;
      return {
        message:
          (typeof wo.message === 'string' && wo.message) ||
          (typeof wo.reason === 'string' && wo.reason) ||
          JSON.stringify(wo),
        field: typeof wo.field === 'string' ? wo.field : undefined,
        reason: typeof wo.reason === 'string' ? wo.reason : undefined,
        from: wo.from ?? wo.before ?? wo.original,
        to: wo.to ?? wo.after ?? wo.corrected,
      };
    }
    return { message: String(w) };
  });
}

function computeExpectedProcessCount(parameters: Record<string, any>): number | null {
  const part = parameters?.mpiPartition;
  if (!Array.isArray(part) || part.length === 0) return null;
  let count = 1;
  for (const v of part) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    count *= n;
  }
  return count;
}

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

function toWorkflowErrorDetails(error: unknown): WorkflowErrorDetails {
  const normalized = normalizeApiError(error);
  return {
    code: normalized.code,
    message: normalized.message,
    details: normalized.details ?? undefined,
    status: normalized.status,
  };
}

function toDisplayError(error: string | unknown): WorkflowErrorDetails {
  if (typeof error === 'string') {
    return {
      code: 'UNKNOWN_ERROR',
      message: error,
    };
  }

  return toWorkflowErrorDetails(error);
}

function createVisualizationWebSocketError(closeCode: number): WorkflowErrorDetails {
  return {
    code: 'UPSTREAM_LAB_ERROR',
    message: '실시간 시각화 연결이 불안정합니다. viewer는 계속 사용할 수 있습니다.',
    details: {
      operation: 'visualizationWebSocket',
      retryable: false,
      failureCategory: 'upstream_unavailable',
      actionGuide: '시각화 동기화를 다시 시도하거나 잠시 후 viewer를 새로 여세요.',
      closeCode,
    },
  };
}

function saveBlobDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

const JOB_POLL_INTERVAL_MS = 3000;
const JOB_WS_DETAIL_THROTTLE_MS = 2500;
const JOB_WS_RECONNECT_DELAYS = [1000, 2000, 5000] as const;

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

const CHAT_TEXTAREA_MIN_HEIGHT = 45;
const CHAT_TEXTAREA_MAX_ROWS = 8;

function getCssPixelValue(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function resizeChatTextarea(textarea: HTMLTextAreaElement) {
  textarea.style.height = 'auto';

  const style = window.getComputedStyle(textarea);
  const lineHeight = getCssPixelValue(style.lineHeight) || 20;
  const verticalPadding = getCssPixelValue(style.paddingTop) + getCssPixelValue(style.paddingBottom);
  const verticalBorder = getCssPixelValue(style.borderTopWidth) + getCssPixelValue(style.borderBottomWidth);
  const maxHeight = (lineHeight * CHAT_TEXTAREA_MAX_ROWS) + verticalPadding + verticalBorder;
  const nextHeight = Math.min(Math.max(textarea.scrollHeight, CHAT_TEXTAREA_MIN_HEIGHT), maxHeight);

  textarea.style.height = `${nextHeight}px`;
  textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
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
  const [showInputFile, setShowInputFile] = useState(false);
  const [isEditingInputFile, setIsEditingInputFile] = useState(false);
  const [editedInputFileContent, setEditedInputFileContent] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const visualizationTriggeredRef = useRef<boolean>(false);
  const jobMonitorWsRef = useRef<WebSocket | null>(null);
  const jobMonitorJobIdRef = useRef<string | null>(null);
  const jobMonitorRetryRef = useRef(0);
  const jobMonitorReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jobMonitorManualCloseRef = useRef(false);
  const jobMonitorLastDetailFetchRef = useRef(0);
  const jobMonitorTokenGenerationRef = useRef(0);
  const jobMonitorTokenRef = useRef<JobMonitorToken | null>(null);
  const workflowJobStatusRef = useRef<JobStatus | null>(null);
  const visualizationWsRef = useRef<WebSocket | null>(null);
  const visualizationWsRetryRef = useRef(0);
  const visualizationWsReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visualizationWsManualCloseRef = useRef(false);
  const lastAssistantNoteRef = useRef<string | null>(null);
  const reportedReadyRef = useRef<string | null>(null);
  const availabilityCheckSeqRef = useRef(0);
  const pendingActionRef = useRef<BackendAction | null>(null);
  // viz 메타데이터(필드/타임스텝) 정기 동기화용
  const vizSyncIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const visualizationSyncInFlightRef = useRef<string | null>(null);
  const visualizationSyncSeqRef = useRef(0);
  // 현재 활성 viz id 를 ref 로 mirror — 세션 전환/언로드 시 cleanup 콜백이
  // closure stale 없이 최신 id 를 읽고 DELETE 호출하기 위함.
  const visualizationIdRef = useRef<string | null>(null);
  const staleVisualizationIdsRef = useRef<Set<string>>(new Set());
  // restore useEffect 가 startJobMonitoring 을 호출하기 위한 ref.
  // 함수 자체는 후술이라 초기값은 임시 noop, 후속 useEffect 가 실제 함수로 mirror.
  const startJobMonitoringRef = useRef<((jobId: string, simulationId: string) => void) | null>(null);
  // 결과 리스트에서 viz 열기 핸들러도 createVisualization 을 후술 사용해야 해서 ref 로 mirror.
  const createVisualizationRef = useRef<((resultId: string, preferredField?: string | null) => Promise<void>) | null>(null);
  const [editableParams, setEditableParams] = useState<EditableParams | null>(null);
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

  const resizeChatInput = useCallback(() => {
    if (!textareaRef.current) return;
    resizeChatTextarea(textareaRef.current);
  }, []);

  const jobMonitorTokenRefs = useMemo(() => ({
    generationRef: jobMonitorTokenGenerationRef,
    tokenRef: jobMonitorTokenRef,
  }), []);

  const createJobMonitorToken = useCallback((jobId: string, simulationId: string): JobMonitorToken => (
    createJobMonitorTokenModel(jobMonitorTokenRefs, jobId, simulationId)
  ), [jobMonitorTokenRefs]);

  const isCurrentJobMonitorToken = useCallback((token: JobMonitorToken | null | undefined) => {
    return isCurrentJobMonitorTokenModel(jobMonitorTokenRefs, token);
  }, [jobMonitorTokenRefs]);

  const invalidateJobMonitorToken = useCallback((token?: JobMonitorToken | null) => {
    invalidateJobMonitorTokenModel(jobMonitorTokenRefs, token);
  }, [jobMonitorTokenRefs]);

  useEffect(() => {
    resizeChatInput();
  }, [input, resizeChatInput]);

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
        const session = await getChatSession(initialSessionId);
        if (cancelled) return;

        const { items } = await getChatSessionMessages(initialSessionId);
        if (cancelled) return;

        const restoredMessages: ChatMessage[] = items.map((m) => ({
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
  useEffect(() => {
    workflowJobStatusRef.current = workflow.jobStatus;
  }, [workflow.jobStatus]);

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

  // ---------- Session cleanup / reset (Phase 5) ----------
  // 클라이언트 자원 정리 + 활성 viz 세션도 서버에 DELETE 요청해 Trame 누수 방지.
  const cleanupActiveResources = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (jobMonitorReconnectTimerRef.current) {
      clearTimeout(jobMonitorReconnectTimerRef.current);
      jobMonitorReconnectTimerRef.current = null;
    }
    if (jobMonitorWsRef.current) {
      jobMonitorManualCloseRef.current = true;
      jobMonitorWsRef.current.close();
      jobMonitorWsRef.current = null;
    }
    jobMonitorJobIdRef.current = null;
    jobMonitorRetryRef.current = 0;
    jobMonitorLastDetailFetchRef.current = 0;
    invalidateJobMonitorToken();
    if (visualizationWsReconnectTimerRef.current) {
      clearTimeout(visualizationWsReconnectTimerRef.current);
      visualizationWsReconnectTimerRef.current = null;
    }
    if (visualizationWsRef.current) {
      visualizationWsManualCloseRef.current = true;
      visualizationWsRef.current.close();
      visualizationWsRef.current = null;
    }
    if (vizSyncIntervalRef.current) {
      clearInterval(vizSyncIntervalRef.current);
      vizSyncIntervalRef.current = null;
    }
    visualizationSyncInFlightRef.current = null;
    visualizationSyncSeqRef.current += 1;
    closeVisualizationSession(visualizationIdRef.current);
    visualizationIdRef.current = null;
    visualizationTriggeredRef.current = false;
    lastAssistantNoteRef.current = null;
    reportedReadyRef.current = null;
  }, [closeVisualizationSession, invalidateJobMonitorToken]);

  // 페이지 unload (탭 닫기 / 새로고침 / 다른 페이지로 이동) 시에도 viz 세션 종료.
  // fetch keepalive 를 써야 unload 가 진행되는 동안 요청이 끊기지 않는다.
  useEffect(() => {
    const handler = () => {
      closeVisualizationSession(visualizationIdRef.current, { unloadMode: true });
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [closeVisualizationSession]);

  const stopJobPollingFallback = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  const closeJobMonitorWS = useCallback(() => {
    if (jobMonitorReconnectTimerRef.current) {
      clearTimeout(jobMonitorReconnectTimerRef.current);
      jobMonitorReconnectTimerRef.current = null;
    }
    if (jobMonitorWsRef.current) {
      jobMonitorManualCloseRef.current = true;
      jobMonitorWsRef.current.close();
      jobMonitorWsRef.current = null;
    }
    jobMonitorJobIdRef.current = null;
    jobMonitorRetryRef.current = 0;
    jobMonitorLastDetailFetchRef.current = 0;
  }, []);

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
          gridSize: workflow.parameters.gridSize || [500, 1, 500],
          coolingRate: workflow.parameters.coolingRate ?? 5.0,
          dimension: workflow.parameters.dimension || '2D',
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
  const appendAssistantMessage = useCallback((content: unknown) => {
    const normalized = formatAssistantContent(content);
    if (!normalized) return;
    if (lastAssistantNoteRef.current === normalized) return;
    lastAssistantNoteRef.current = normalized;
    setMessages(prev => [...prev, { role: 'assistant', content: normalized, timestamp: new Date() }]);
  }, []);

  // ---------- Report errors to chat ----------
  useEffect(() => {
    if (workflow.stage === 'failed' && workflow.error) {
      const normalizedError = workflow.error.trim();
      if (lastAssistantNoteRef.current?.includes(normalizedError)) return;
      appendAssistantMessage(`워크플로우 실행 중 오류가 발생했습니다.\n${workflow.error}`);
    }
  }, [workflow.stage, workflow.error, appendAssistantMessage]);

  useEffect(() => {
    scrollScrollAreaToBottom(chatScrollRef.current);
  }, [messages, isAwaitingAssistantResponse, workflow.events, workflow.stage]);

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
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      if (jobMonitorReconnectTimerRef.current) clearTimeout(jobMonitorReconnectTimerRef.current);
      if (jobMonitorWsRef.current) {
        jobMonitorManualCloseRef.current = true;
        jobMonitorWsRef.current.close();
      }
      invalidateJobMonitorToken();
      if (visualizationWsReconnectTimerRef.current) clearTimeout(visualizationWsReconnectTimerRef.current);
      if (visualizationWsRef.current) {
        visualizationWsManualCloseRef.current = true;
        visualizationWsRef.current.close();
      }
      if (vizSyncIntervalRef.current) clearInterval(vizSyncIntervalRef.current);
      visualizationSyncInFlightRef.current = null;
      visualizationSyncSeqRef.current += 1;
      // 언마운트 시점 (라우트 이동 등) 에도 viz 세션 종료 시도.
      // beforeunload 와 cleanupActiveResources 에서 못 잡은 경로를 보완한다.
      if (visualizationIdRef.current) {
        closeVisualizationSession(visualizationIdRef.current, { unloadMode: true });
        visualizationIdRef.current = null;
      }
    };
  }, [closeVisualizationSession, invalidateJobMonitorToken]);

  // ---------- Stop / Cancel ----------
  const stopWorkflow = useCallback(async () => {
    if (!workflow.jobId || !isCancellableJobStatus(workflow.jobStatus)) return;
    if (!beginBackendAction('cancel-job')) return;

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
        return;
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

  // ---------- Poll job status ----------
  const pollJobStatus = useCallback(async (jobId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    try {
      const data = await getJob(jobId, { sync: false });
      if (!isCurrentJobMonitorToken(token)) return null;

      setWorkflow(prev => {
        if (!isCurrentJobMonitorToken(token)) return prev;
        const newJobStatus = data.status;
        const newStage = mapJobStatusToWorkflowStage(newJobStatus, prev.stage);

        return {
          ...prev,
          jobId: data.jobId || prev.jobId,
          jobStatus: newJobStatus,
          stage: newStage,
          progress: data.progress ?? prev.progress,
          resultId: data.resultId ?? prev.resultId,
          currentStep: data.currentStep || STATUS_LABELS[newStage] || prev.currentStep,
          error: data.errorMessage || prev.error,
        };
      });

      return data.status;
    } catch {
      return null;
    }
  }, [isCurrentJobMonitorToken]);

  // ---------- Fetch job events ----------
  const fetchJobEvents = useCallback(async (jobId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return;

    try {
      const data = await listJobEvents(jobId, { sync: false });
      if (!isCurrentJobMonitorToken(token)) return;
      setWorkflow(prev => (
        isCurrentJobMonitorToken(token)
          ? { ...prev, events: data.items || [] }
          : prev
      ));
    } catch { /* ignore */ }
  }, [isCurrentJobMonitorToken]);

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
    } catch (err: any) {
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

  // ---------- Start job polling fallback ----------
  // 잡 상태와 이벤트만 모니터링. 시각화 자동 생성은 사용자 액션 ([시각화 열기]) 에 위임.
  const startJobPollingFallback = useCallback((jobId: string, simulationId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return;

    stopJobPollingFallback();
    let terminalAvailabilityChecks = 0;

    pollIntervalRef.current = setInterval(async () => {
      if (!isCurrentJobMonitorToken(token)) {
        stopJobPollingFallback();
        return;
      }

      const status = await pollJobStatus(jobId, token);
      if (!isCurrentJobMonitorToken(token)) return;
      await fetchJobEvents(jobId, token);
      if (!isCurrentJobMonitorToken(token)) return;
      const resultId = await checkVisualizationAvailability(simulationId, { markChecking: false });
      if (!isCurrentJobMonitorToken(token)) return;

      if (isTerminalJobStatus(status)) {
        closeJobMonitorWS();
        if ((status === 'completed' || status === 'cancelled') && !resultId) {
          terminalAvailabilityChecks += 1;
          setIsLoading(false);
          if (terminalAvailabilityChecks < 5) return;
        }

        stopJobPollingFallback();
        setIsLoading(false);
        invalidateJobMonitorToken(token);
      }
    }, JOB_POLL_INTERVAL_MS);
  }, [
    checkVisualizationAvailability,
    closeJobMonitorWS,
    fetchJobEvents,
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    pollJobStatus,
    stopJobPollingFallback,
  ]);

  const refreshJobMonitorSnapshot = useCallback(async (jobId: string, simulationId: string, token?: JobMonitorToken | null) => {
    if (!isCurrentJobMonitorToken(token)) return null;

    const status = await pollJobStatus(jobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    await fetchJobEvents(jobId, token);
    if (!isCurrentJobMonitorToken(token)) return null;
    const resultId = await checkVisualizationAvailability(simulationId, { markChecking: false });
    if (!isCurrentJobMonitorToken(token)) return null;

    if (isTerminalJobStatus(status)) {
      closeJobMonitorWS();
      if ((status === 'completed' || status === 'cancelled') && !resultId) {
        startJobPollingFallback(jobId, simulationId, token);
      } else {
        stopJobPollingFallback();
        setIsLoading(false);
        invalidateJobMonitorToken(token);
      }
    }

    return status;
  }, [
    checkVisualizationAvailability,
    closeJobMonitorWS,
    fetchJobEvents,
    invalidateJobMonitorToken,
    isCurrentJobMonitorToken,
    pollJobStatus,
    startJobPollingFallback,
    stopJobPollingFallback,
  ]);

  const connectJobMonitorWS = useCallback((jobId: string, simulationId: string, token?: JobMonitorToken | null) => {
    if (typeof WebSocket === 'undefined') return;
    if (!isCurrentJobMonitorToken(token)) return;

    const existingWs = jobMonitorWsRef.current;
    if (
      existingWs
      && jobMonitorJobIdRef.current === jobId
      && (existingWs.readyState === WebSocket.OPEN || existingWs.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (jobMonitorReconnectTimerRef.current) {
      clearTimeout(jobMonitorReconnectTimerRef.current);
      jobMonitorReconnectTimerRef.current = null;
    }

    if (existingWs) {
      jobMonitorManualCloseRef.current = true;
      existingWs.close();
      jobMonitorWsRef.current = null;
    }

    const accessToken = getAccessToken();
    if (!accessToken) return;

    const wsUrl = createJobMonitorWebSocketUrl(jobId, {
      accessToken,
      sync: false,
    });

    jobMonitorManualCloseRef.current = false;
    jobMonitorJobIdRef.current = jobId;

    try {
      const ws = new WebSocket(wsUrl);
      jobMonitorWsRef.current = ws;

      ws.onopen = () => {
        if (!isCurrentJobMonitorToken(token)) {
          ws.close();
          return;
        }
        jobMonitorRetryRef.current = 0;
        stopJobPollingFallback();
        void refreshJobMonitorSnapshot(jobId, simulationId, token);
      };

      ws.onmessage = (event) => {
        if (!isCurrentJobMonitorToken(token)) return;

        let parsed: unknown = null;
        try {
          parsed = JSON.parse(event.data);
        } catch {
          return;
        }

        const hint = getJobMonitorStatusHint(parsed);
        if (hint.status || hint.currentStep || hint.progress !== null || hint.errorMessage) {
          setWorkflow(prev => {
            if (!isCurrentJobMonitorToken(token)) return prev;
            const nextStatus = hint.status ?? prev.jobStatus;
            const nextStage = nextStatus
              ? mapJobStatusToWorkflowStage(nextStatus, prev.stage)
              : prev.stage;

            return {
              ...prev,
              jobStatus: nextStatus,
              stage: nextStage,
              progress: hint.progress ?? prev.progress,
              currentStep: hint.currentStep || STATUS_LABELS[nextStage] || prev.currentStep,
              error: hint.errorMessage || prev.error,
            };
          });
        }

        const shouldFetchNow =
          hint.status != null && isTerminalJobStatus(hint.status);
        const now = Date.now();
        if (
          shouldFetchNow
          || now - jobMonitorLastDetailFetchRef.current >= JOB_WS_DETAIL_THROTTLE_MS
        ) {
          jobMonitorLastDetailFetchRef.current = now;
          void refreshJobMonitorSnapshot(jobId, simulationId, token);
        }
      };

      ws.onclose = (event) => {
        if (jobMonitorWsRef.current !== ws) return;
        jobMonitorWsRef.current = null;
        jobMonitorJobIdRef.current = null;

        if (jobMonitorManualCloseRef.current) {
          jobMonitorManualCloseRef.current = false;
          return;
        }

        if (!isCurrentJobMonitorToken(token)) return;

        if (isTerminalJobStatus(workflowJobStatusRef.current)) return;

        if (event.code === 1008 && jobMonitorRetryRef.current < JOB_WS_RECONNECT_DELAYS.length) {
          const delay = JOB_WS_RECONNECT_DELAYS[jobMonitorRetryRef.current];
          jobMonitorRetryRef.current += 1;
          jobMonitorReconnectTimerRef.current = setTimeout(async () => {
            jobMonitorReconnectTimerRef.current = null;
            if (!isCurrentJobMonitorToken(token)) return;
            try {
              await refreshAccessToken();
              if (!isCurrentJobMonitorToken(token)) return;
              connectJobMonitorWS(jobId, simulationId, token);
            } catch {
              startJobPollingFallback(jobId, simulationId, token);
            }
          }, delay);
          return;
        }

        if (isActiveJobStatus(workflowJobStatusRef.current) || event.code === 1013 || event.code === 1000) {
          startJobPollingFallback(jobId, simulationId, token);
        }
      };

      ws.onerror = () => {
        if (jobMonitorWsRef.current !== ws) return;
        if (!isCurrentJobMonitorToken(token)) return;
        if (isActiveJobStatus(workflowJobStatusRef.current)) {
          startJobPollingFallback(jobId, simulationId, token);
        }
      };
    } catch {
      startJobPollingFallback(jobId, simulationId, token);
    }
  }, [
    isCurrentJobMonitorToken,
    refreshJobMonitorSnapshot,
    startJobPollingFallback,
    stopJobPollingFallback,
  ]);

  const startJobMonitoring = useCallback((jobId: string, simulationId: string) => {
    const token = createJobMonitorToken(jobId, simulationId);
    startJobPollingFallback(jobId, simulationId, token);
    connectJobMonitorWS(jobId, simulationId, token);
  }, [connectJobMonitorWS, createJobMonitorToken, startJobPollingFallback]);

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
    } catch (err: any) {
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

  const clearStaleVisualizationSession = useCallback((visualizationId: string) => {
    staleVisualizationIdsRef.current.add(visualizationId);
    if (visualizationSyncInFlightRef.current === visualizationId) {
      visualizationSyncInFlightRef.current = null;
    }
    visualizationSyncSeqRef.current += 1;
    if (visualizationIdRef.current !== visualizationId) return;

    if (vizSyncIntervalRef.current) {
      clearInterval(vizSyncIntervalRef.current);
      vizSyncIntervalRef.current = null;
    }
    if (visualizationWsReconnectTimerRef.current) {
      clearTimeout(visualizationWsReconnectTimerRef.current);
      visualizationWsReconnectTimerRef.current = null;
    }
    if (visualizationWsRef.current) {
      visualizationWsManualCloseRef.current = true;
      visualizationWsRef.current.close();
      visualizationWsRef.current = null;
    }
    visualizationWsRetryRef.current = 0;
    visualizationIdRef.current = null;
    visualizationTriggeredRef.current = false;
    resetVisualizationControlState();
    setVisualizationControlError('시각화 세션을 찾을 수 없습니다. 시각화 열기를 다시 눌러 새 세션을 생성하세요.');

    setWorkflow(prev => {
      if (prev.visualizationId !== visualizationId) return prev;

      let stage: WorkflowStage = prev.stage;
      if (prev.jobStatus === 'running') stage = 'running';
      else if (prev.jobStatus === 'pending' || prev.jobStatus === 'submitted') stage = 'queued';
      else if (prev.jobStatus === 'failed') stage = 'failed';
      else if (prev.jobStatus === 'cancelled') stage = 'cancelled';
      else if (prev.jobStatus === 'completed') stage = 'completed';
      else if (prev.simulationStatus === 'running') stage = 'running';
      else if (prev.simulationStatus === 'queued') stage = 'queued';
      else if (prev.simulationStatus === 'failed') stage = 'failed';
      else if (
        prev.simulationStatus === 'completed'
        || prev.stage === 'ready'
        || prev.stage === 'visualizing'
      ) {
        stage = 'completed';
      }

      const hasResultToReopen = !!(prev.visualizableResultId || prev.resultId);

      return {
        ...prev,
        visualizationAvailability: hasResultToReopen ? 'available' : prev.visualizationAvailability,
        visualizationId: null,
        visualizationStatus: null,
        viewerUrl: null,
        websocketUrl: null,
        trameSessionId: null,
        fieldsAvailable: [],
        currentTimestep: 0,
        totalTimesteps: 0,
        stage,
        currentStep: STATUS_LABELS[stage] || prev.currentStep,
      };
    });
  }, [resetVisualizationControlState]);

  // ---------- Connect visualization WebSocket ----------
  const connectVisualizationWS = useCallback((visualizationId: string) => {
    if (visualizationWsReconnectTimerRef.current) {
      clearTimeout(visualizationWsReconnectTimerRef.current);
      visualizationWsReconnectTimerRef.current = null;
    }
    if (visualizationWsRef.current) {
      visualizationWsManualCloseRef.current = true;
      visualizationWsRef.current.close();
      visualizationWsRef.current = null;
    }
    visualizationWsManualCloseRef.current = false;

    const wsUrl = createVisualizationWebSocketUrl(visualizationId, {
      accessToken: getAccessToken(),
    });

    try {
      const ws = new WebSocket(wsUrl);
      visualizationWsRef.current = ws;

      ws.onopen = () => {
        visualizationWsRetryRef.current = 0;
        setVisualizationConnectionError(null);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'frame' && msg.frame_base64) {
            // handle real-time frames if server sends them
          }
          if (msg.fieldsAvailable) {
            setWorkflow(prev => ({ ...prev, fieldsAvailable: msg.fieldsAvailable }));
          }
          if (msg.totalTimesteps) {
            setWorkflow(prev => ({ ...prev, totalTimesteps: msg.totalTimesteps }));
          }
        } catch { /* skip malformed messages */ }
      };

      ws.onclose = (ev) => {
        if (visualizationWsRef.current !== ws) return;
        visualizationWsRef.current = null;
        if (visualizationWsManualCloseRef.current) {
          visualizationWsManualCloseRef.current = false;
          return;
        }
        if (visualizationIdRef.current !== visualizationId) return;
        if (ev.code === 1000) return;
        if (visualizationWsRetryRef.current >= 3) {
          console.warn('[PFM] Visualization WebSocket reconnect aborted (max retries)');
          setVisualizationConnectionError(createVisualizationWebSocketError(ev.code));
          return;
        }
        const backoffSchedule = [1000, 2000, 4000];
        const delay = backoffSchedule[visualizationWsRetryRef.current] ?? 4000;
        visualizationWsRetryRef.current += 1;
        visualizationWsReconnectTimerRef.current = setTimeout(async () => {
          visualizationWsReconnectTimerRef.current = null;
          if (visualizationIdRef.current !== visualizationId) return;
          try {
            // 1008 = policy violation (인증/권한 거부) → token refresh 후 재연결
            if (ev.code === 1008) {
              await refreshAccessToken();
            }
            connectVisualizationWS(visualizationId);
          } catch (err) {
            console.warn('[PFM] Visualization WebSocket reconnect failed:', err);
            setVisualizationConnectionError(err);
          }
        }, delay);
      };
      ws.onerror = () => {
        if (visualizationWsRef.current !== ws) return;
        console.warn('[PFM] Visualization WebSocket failed');
      };
    } catch {
      console.warn('[PFM] Failed to create visualization WebSocket');
      setVisualizationConnectionError(createVisualizationWebSocketError(1013));
    }
  }, []);

  // Connect WS when visualization is active.
  // 잡 stage 와 분리. visualizationStatus 가 closed/failed 가 아니면 viz 가 살아있다고 본다.
  // 잡이 completed 로 끝나도 (stage='completed') WS 가 끊기지 않아 메타데이터 push 가 유지된다.
  useEffect(() => {
    if (workflow.visualizationId
        && workflow.visualizationStatus !== 'failed'
        && workflow.visualizationStatus !== 'closed') {
      connectVisualizationWS(workflow.visualizationId);
    }
    return () => {
      if (visualizationWsReconnectTimerRef.current) {
        clearTimeout(visualizationWsReconnectTimerRef.current);
        visualizationWsReconnectTimerRef.current = null;
      }
      if (visualizationWsRef.current) {
        visualizationWsManualCloseRef.current = true;
        visualizationWsRef.current.close();
        visualizationWsRef.current = null;
      }
      visualizationWsRetryRef.current = 0;
    };
  }, [workflow.visualizationId, workflow.visualizationStatus, connectVisualizationWS]);

  // ---------- Sync visualization metadata from server ----------
  // 명세상 visualization detail 조회가 호출 시점에 Trame 에서 메타데이터를 다시 읽어 DB 갱신 후 응답한다.
  // POST /visualizations 응답에는 fieldsAvailable / totalTimesteps / currentTimestep 가 없으므로 이 GET 이 단일 진실원천.
  const syncVisualizationFromServer = useCallback(async (visualizationId: string) => {
    if (staleVisualizationIdsRef.current.has(visualizationId)) return;
    if (visualizationIdRef.current !== visualizationId) return;
    if (visualizationSyncInFlightRef.current === visualizationId) return;

    const requestSeq = ++visualizationSyncSeqRef.current;
    visualizationSyncInFlightRef.current = visualizationId;

    try {
      const data = await getVisualization(visualizationId);
      if (requestSeq !== visualizationSyncSeqRef.current) return;
      if (staleVisualizationIdsRef.current.has(visualizationId)) return;
      if (visualizationIdRef.current !== visualizationId) return;

      setWorkflow(prev => ({
        ...prev,
        visualizationStatus: data.status ?? prev.visualizationStatus,
        viewerUrl: data.viewerUrl ?? prev.viewerUrl,
        websocketUrl: data.websocketUrl ?? prev.websocketUrl,
        trameSessionId: data.viewerUrl ? extractTrameSessionId(data.viewerUrl) : prev.trameSessionId,
        fieldsAvailable: Array.isArray(data.fieldsAvailable) && data.fieldsAvailable.length > 0
          ? data.fieldsAvailable
          : prev.fieldsAvailable,
        currentTimestep: typeof data.currentTimestep === 'number' ? data.currentTimestep : prev.currentTimestep,
        totalTimesteps: typeof data.totalTimesteps === 'number' ? data.totalTimesteps : prev.totalTimesteps,
      }));
    } catch (err) {
      if (requestSeq !== visualizationSyncSeqRef.current) return;
      if (isMissingVisualizationSessionError(err)) {
        clearStaleVisualizationSession(visualizationId);
        return;
      }
      console.warn('[PFM] Visualization sync failed:', err);
    } finally {
      if (visualizationSyncInFlightRef.current === visualizationId) {
        visualizationSyncInFlightRef.current = null;
      }
    }
  }, [clearStaleVisualizationSession]);

  // Periodically sync viz metadata while viz is alive.
  // POST /visualizations 응답엔 fieldsAvailable / totalTimesteps / currentTimestep 가 없고
  // WS push 만으론 totalTimesteps 가 stale 한 100 에서 멈추는 케이스가 있어 GET 으로 주기 갱신.
  useEffect(() => {
    if (vizSyncIntervalRef.current) {
      clearInterval(vizSyncIntervalRef.current);
      vizSyncIntervalRef.current = null;
    }

    const vizId = workflow.visualizationId;
    if (!vizId) return;
    if (workflow.visualizationStatus === 'failed' || workflow.visualizationStatus === 'closed') return;

    // 첫 진입 즉시 1회
    syncVisualizationFromServer(vizId);
    vizSyncIntervalRef.current = setInterval(() => {
      syncVisualizationFromServer(vizId);
    }, 7000);

    return () => {
      if (vizSyncIntervalRef.current) {
        clearInterval(vizSyncIntervalRef.current);
        vizSyncIntervalRef.current = null;
      }
    };
  }, [workflow.visualizationId, workflow.visualizationStatus, syncVisualizationFromServer]);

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
        appendAssistantMessage(msgData.assistantMessage.content);
      }

      // Update simulation info
      if (msgData.simulationDraft) {
        const simId = msgData.simulationDraft.simulationId;
        setWorkflow(prev => ({
          ...prev,
          simulationId: simId,
          simulationStatus: msgData.simulationDraft.status,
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
    } catch (err: any) {
      const errorMsg = err.message || '요청 처리 중 오류가 발생했습니다.';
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
  const ensureManualSimulation = useCallback(async (params: EditableParams) => {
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

  const updateSimulationParameters = useCallback(async (params: EditableParams) => {
    setIsLoading(true);
    setError(null);

    try {
      const normalizedParams = cloneEditableParams(params);
      const simulationId = await ensureManualSimulation(normalizedParams);
      const patchBody: Record<string, any> = {
        parameters: {
          simulationType: normalizedParams.simulationType || undefined,
          alloySystem: normalizedParams.alloySystem || undefined,
          composition: normalizedParams.composition,
          coolingRate: normalizedParams.coolingRate,
          dimension: normalizedParams.dimension,
          gridSize: normalizedParams.gridSize,
          ...normalizedParams.extraParameters,
        },
      };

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
    } catch (err: any) {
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      sendMessage();
    }
  };

  // ---------- Derived state ----------
  const isWorkflowActive = workflow.stage !== 'idle';
  const isVisualizationReady = workflow.stage === 'ready' && workflow.viewerUrl;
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
            currentSimulationId={workflow.simulationId}
            onSelectSimulation={handleSelectSimulation}
            simulationRefreshKey={simulationListRefreshKey}
            currentSimulationTitle={workflow.simulationTitle}
            jobResultRefreshKey={jobResultRefreshKey}
            actionsDisabled={isBackendActionPending}
            onCancelJob={cancelJobById}
            onSelectResult={handleSelectResult}
            onOpenResultVisualization={handleOpenResultVisualization}
            selectedResultId={selectedResultSummary?.resultId ?? null}
          />

          {/* Editable Parameters Card */}
          {editableParams && (
            <Collapsible open={isGeneratedParametersCardOpen} onOpenChange={setIsGeneratedParametersCardOpen}>
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="text-sm">생성된 파라미터</CardTitle>
                      {displayMissingFields.length > 0 && (
                        <p className="text-[10px] text-amber-500">
                          누락: {displayMissingFields.join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => {
                          setIsEditing(!isEditing);
                          setIsGeneratedParametersCardOpen(true);
                        }}
                        title={isEditing ? '편집 취소' : '파라미터 편집'}
                      >
                        <Pencil className={`h-3 w-3 ${isEditing ? 'text-primary' : ''}`} />
                      </Button>
                      <CollapsibleTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          aria-label={isGeneratedParametersCardOpen ? '생성된 파라미터 접기' : '생성된 파라미터 펼치기'}
                          title={isGeneratedParametersCardOpen ? '접기' : '펼치기'}
                        >
                          {isGeneratedParametersCardOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </Button>
                      </CollapsibleTrigger>
                    </div>
                  </div>
                </CardHeader>
                <CollapsibleContent>
                  <CardContent className="space-y-2 pt-0">
                {workflow.errorDetails && workflowErrorCategory === 'validation' && (
                  <ApiErrorNotice
                    error={workflow.errorDetails}
                    showDetails
                    compact
                  />
                )}
                {isEditing ? (
                  <>
                    <div className="space-y-2">
                      <div>
                        <Label className="text-[10px] text-muted-foreground">합금계</Label>
                        <Input
                          className={getParameterInputClass('alloySystem')}
                          value={editableParams.alloySystem}
                          onChange={(e) => setEditableParams({
                            ...editableParams,
                            alloySystem: normalizeAlloySystem(e.target.value) || '',
                          })}
                        />
                      </div>

                      <div>
                        <Label className="text-[10px] text-muted-foreground">용매 (Solvent)</Label>
                        <Input
                          className={getParameterInputClass('composition')}
                          value={editableParams.composition.solvent}
                          onChange={(e) => setEditableParams({
                            ...editableParams,
                            composition: { ...editableParams.composition, solvent: formatElementSymbol(e.target.value) },
                          })}
                        />
                      </div>

                      <div>
                        <Label className="text-[10px] text-muted-foreground">용질 조성 (Solutes)</Label>
                        {Object.entries(editableParams.composition.solutes).map(([el, wt]) => (
                          <div key={el} className="flex items-center gap-1 mt-1">
                            <Input
                              className={getParameterInputClass('composition', 'h-7 w-16 text-xs')}
                              value={el}
                              onChange={(e) => {
                                const newSolutes = { ...editableParams.composition.solutes };
                                const val = newSolutes[el];
                                delete newSolutes[el];
                                newSolutes[formatElementSymbol(e.target.value)] = val;
                                setEditableParams({
                                  ...editableParams,
                                  composition: { ...editableParams.composition, solutes: newSolutes },
                                });
                              }}
                            />
                            <Input
                              className={getParameterInputClass('composition', 'h-7 flex-1 text-xs')}
                              type="number"
                              step="0.01"
                              value={wt}
                              onChange={(e) => {
                                const newSolutes = { ...editableParams.composition.solutes };
                                newSolutes[el] = parseFloat(e.target.value) || 0;
                                setEditableParams({
                                  ...editableParams,
                                  composition: { ...editableParams.composition, solutes: newSolutes },
                                });
                              }}
                            />
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 flex-shrink-0"
                              onClick={() => {
                                const newSolutes = { ...editableParams.composition.solutes };
                                delete newSolutes[el];
                                setEditableParams({
                                  ...editableParams,
                                  composition: { ...editableParams.composition, solutes: newSolutes },
                                });
                              }}
                            >
                              <Trash2 className="h-3 w-3 text-muted-foreground" />
                            </Button>
                          </div>
                        ))}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 text-[10px] mt-1 w-full"
                          onClick={() => {
                            const newSolutes = { ...editableParams.composition.solutes, New: 0 };
                            setEditableParams({
                              ...editableParams,
                              composition: { ...editableParams.composition, solutes: newSolutes },
                            });
                          }}
                        >
                          <Plus className="h-3 w-3 mr-1" /> 원소 추가
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label className="text-[10px] text-muted-foreground">냉각속도 (K/s)</Label>
                          <Input
                            className={getParameterInputClass('coolingRate')}
                            type="number"
                            value={editableParams.coolingRate}
                            onChange={(e) => setEditableParams({ ...editableParams, coolingRate: parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] text-muted-foreground">차원</Label>
                          <select
                            value={editableParams.dimension}
                            onChange={(e) => setEditableParams({ ...editableParams, dimension: e.target.value })}
                            className={getParameterInputClass('dimension', 'h-7 w-full rounded border bg-background px-2 text-xs')}
                          >
                            <option value="2D">2D</option>
                            <option value="3D">3D</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <Label className="text-[10px] text-muted-foreground">격자 (X x Y x Z)</Label>
                        <div className="flex items-center gap-1">
                          {[0, 1, 2].map((i) => (
                            <Input
                              key={i}
                              className={getParameterInputClass('gridSize')}
                              type="number"
                              value={editableParams.gridSize[i]}
                              onChange={(e) => {
                                const newGrid = [...editableParams.gridSize] as [number, number, number];
                                newGrid[i] = parseInt(e.target.value) || 0;
                                setEditableParams({ ...editableParams, gridSize: newGrid });
                              }}
                            />
                          ))}
                        </div>
                      </div>

                      {Object.entries(editableParams.extraParameters).length > 0 && (
                        <div>
                          <Label className="text-[10px] text-muted-foreground">추가 실행 파라미터</Label>
                          <div className="mt-1 space-y-1">
                            {Object.entries(editableParams.extraParameters).map(([key, value]) => (
                              <div key={key} className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_auto] items-center gap-1">
                                <span className="truncate text-[10px] text-muted-foreground" title={key}>{key}</span>
                                <Input
                                  className={getParameterInputClass(key)}
                                  type={typeof value === 'number' ? 'number' : 'text'}
                                  step={typeof value === 'number' ? 'any' : undefined}
                                  value={manualParameterInputs[key] ?? formatManualParameterValue(value)}
                                  onChange={(e) => {
                                    const rawValue = e.target.value;
                                    setManualParameterInputs(prev => ({ ...prev, [key]: rawValue }));
                                    setEditableParams(prev => prev ? ({
                                      ...prev,
                                      extraParameters: {
                                        ...prev.extraParameters,
                                        [key]: parseManualParameterValue(key, rawValue),
                                      },
                                    }) : null);
                                  }}
                                />
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  onClick={() => {
                                    const nextExtra = { ...editableParams.extraParameters };
                                    delete nextExtra[key];
                                    setManualParameterInputs(prev => {
                                      const nextInputs = { ...prev };
                                      delete nextInputs[key];
                                      return nextInputs;
                                    });
                                    setEditableParams({ ...editableParams, extraParameters: nextExtra });
                                  }}
                                >
                                  <Trash2 className="h-3 w-3 text-muted-foreground" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <Button
                      size="sm"
                      className="w-full h-8 text-xs mt-2"
                      disabled={isLoading}
                      onClick={async () => {
                        setIsEditing(false);
                        if (isLoading) {
                          await stopWorkflow();
                          await new Promise(r => setTimeout(r, 100));
                        }
                        lastAssistantNoteRef.current = null;
                        await updateSimulationParameters(editableParams);
                      }}
                    >
                      <CheckCircle2 className="h-3 w-3 mr-1.5" />
                      {isLoading ? '저장 중...' : '파라미터 저장'}
                    </Button>
                  </>
                ) : (
                  <>
                    {editableParams.alloySystem && (
                      <div className="text-xs"><span className="font-medium">합금계:</span> {normalizeAlloySystem(editableParams.alloySystem)}</div>
                    )}
                    {Object.keys(editableParams.composition.solutes).length > 0 && (
                      <div className="text-xs">
                        <span className="font-medium">조성:</span>{' '}
                        {editableParams.composition.solvent && (
                          <span className="inline-block bg-muted rounded px-1.5 py-0.5 mr-1 mt-0.5">
                            {formatElementSymbol(editableParams.composition.solvent)} (solvent)
                          </span>
                        )}
                        {Object.entries(editableParams.composition.solutes).map(([el, wt]) => (
                          <span key={el} className="inline-block bg-muted rounded px-1.5 py-0.5 mr-1 mt-0.5">
                            {formatElementSymbol(el)}: {wt < 1 ? (wt * 100).toFixed(1) : wt}%
                          </span>
                        ))}
                      </div>
                    )}
                    {editableParams.coolingRate !== 0 && (
                      <div className="text-xs"><span className="font-medium">냉각속도:</span> {editableParams.coolingRate} K/s</div>
                    )}
                    <div className="text-xs"><span className="font-medium">격자:</span> {editableParams.gridSize.join(' x ')}</div>
                    <div className="text-xs"><span className="font-medium">차원:</span> {editableParams.dimension}</div>
                    {Array.isArray(workflow.parameters.mpiPartition) && (() => {
                      const part = workflow.parameters.mpiPartition as unknown[];
                      const procCount = computeExpectedProcessCount(workflow.parameters);
                      return (
                        <div className="text-xs">
                          <span className="font-medium">예상 프로세스 수:</span>{' '}
                          {procCount ?? '-'}{' '}
                          <span className="text-muted-foreground">(mpiPartition: [{part.join(', ')}])</span>
                        </div>
                      );
                    })()}
                    {Object.entries(editableParams.extraParameters).length > 0 && (
                      <div className="space-y-1 text-xs">
                        <div className="font-medium">파라미터 이름: 값</div>
                        {Object.entries(editableParams.extraParameters).map(([key, value]) => (
                          <div key={key} className="rounded bg-muted px-1.5 py-0.5">
                            <span className="font-medium">{key}:</span>{' '}
                            <span>{formatManualParameterValue(value)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {workflow.stage === 'draft' && workflow.simulationId && (
                      <Button
                        size="sm"
                        className="mt-2 h-8 w-full text-xs"
                        disabled={isLoading || !canStartSimulation || isEditing}
                        onClick={startSimulation}
                      >
                        <Play className="h-3 w-3 mr-1.5" />
                        {canStartSimulation ? '시뮬레이션 시작' : '파라미터 검토 필요'}
                      </Button>
                    )}
                  </>
                )}
                  </CardContent>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          )}

          {/* Generated Input File */}
          {workflow.inputFileContent && (
            <Card className="relative z-20 overflow-hidden max-lg:col-span-2 max-md:col-span-1">
              <CardHeader className="relative cursor-pointer p-4 pb-2" onClick={() => setShowInputFile(!showInputFile)}>
                <div className="flex min-w-0 items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2 text-sm font-semibold leading-tight tracking-tight">
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 truncate">AA_PFM_input.TXT</span>
                      {isEditingInputFile && <span className="shrink-0 text-[10px] font-normal text-orange-500">(편집 중)</span>}
                    </div>
                  </div>
                  <div className="relative z-30 flex shrink-0 items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        const content = isEditingInputFile ? editedInputFileContent : (workflow.inputFileContent || '');
                        const blob = new Blob([content], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'AA_PFM_input.TXT';
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      title="다운로드"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        const content = isEditingInputFile ? editedInputFileContent : (workflow.inputFileContent || '');
                        navigator.clipboard.writeText(content);
                      }}
                      title="클립보드에 복사"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isEditingInputFile) {
                          setEditedInputFileContent(workflow.inputFileContent || '');
                          setIsEditingInputFile(true);
                          setShowInputFile(true);
                        } else {
                          setIsEditingInputFile(false);
                        }
                      }}
                      title={isEditingInputFile ? '편집 취소' : '편집'}
                    >
                      <Pencil className={`h-3.5 w-3.5 ${isEditingInputFile ? 'text-orange-500' : ''}`} />
                    </Button>
                    <span className="flex h-7 w-5 shrink-0 items-center justify-center text-muted-foreground">
                      {showInputFile ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                  </div>
                </div>
              </CardHeader>
              {showInputFile && (
                <CardContent className="space-y-2 p-4 pt-2">
                  {isEditingInputFile ? (
                    <>
                      <textarea
                        className="min-h-[320px] w-full resize-y overflow-auto rounded border border-orange-300 bg-muted/50 p-2 font-mono text-[10px] leading-tight focus:border-orange-500 focus:outline-none"
                        value={editedInputFileContent}
                        onChange={(e) => setEditedInputFileContent(e.target.value)}
                        spellCheck={false}
                      />
                      <div className="flex gap-2 justify-end">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => {
                            setIsEditingInputFile(false);
                            setEditedInputFileContent('');
                          }}
                        >
                          취소
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => {
                            setWorkflow(prev => ({ ...prev, inputFileContent: editedInputFileContent }));
                            setIsEditingInputFile(false);
                          }}
                        >
                          저장
                        </Button>
                      </div>
                    </>
                  ) : (
                    <pre className="max-h-[360px] max-w-full overflow-auto rounded bg-muted/50 p-2 font-mono text-[10px] leading-tight">
                      {workflow.inputFileContent}
                    </pre>
                  )}
                </CardContent>
              )}
            </Card>
          )}
        </div>

        {/* Main area */}
        <div className="relative z-0 min-w-0 space-y-4 max-md:space-y-3">
          {selectedResultSummary && (
            <ResultExplorerPanel
              resultId={selectedResultSummary.resultId}
              initialResult={selectedResultSummary}
              actionsDisabled={isBackendActionPending}
              selectedField={selectedResultField}
              visualizationPending={pendingAction === 'open-viz'}
              onSelectedFieldChange={setSelectedResultField}
              onOpenVisualization={handleOpenResultVisualization}
            />
          )}

          {/* Visualization */}
          {showVisualization && (
            <>
              <Card>
                <CardHeader className="border-b flex flex-row items-center justify-between gap-2 py-3 max-sm:flex-col max-sm:items-start max-md:py-2">
                  <CardTitle className="flex items-center gap-2 text-sm max-md:text-xs">
                    <Eye className="h-4 w-4 text-primary max-md:h-3 max-md:w-3" />
                    <span className="inline max-sm:hidden">PFM 시뮬레이션 결과 (ParaView Trame)</span>
                    <span className="hidden max-sm:inline">시뮬레이션 결과</span>
                  </CardTitle>
                  <div className="flex w-auto items-center gap-2 max-sm:w-full max-md:gap-1.5">
                    {/* 시각화 도중 잡이 아직 살아 있으면 즉시 중단할 수 있게 노출 */}
                    {canStopJob && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 flex-shrink-0 px-2 text-red-500 hover:bg-red-500/10 hover:text-red-600 max-md:h-8"
                        onClick={stopWorkflow}
                        disabled={isStopJobDisabled}
                        title={stopJobButtonTitle}
                      >
                        {pendingAction === 'cancel-job' ? (
                          <Loader2 className="mr-1 h-4 w-4 animate-spin max-md:h-3 max-md:w-3" />
                        ) : (
                          <StopCircle className="mr-1 h-4 w-4 max-md:h-3 max-md:w-3" />
                        )}
                        <span className="text-xs max-md:text-[10px]">중단</span>
                      </Button>
                    )}
                    {/* 동기화: 현재 viz 세션을 닫고 같은 result 로 새 viz 세션을 연다 */}
                    {workflow.resultId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 flex-shrink-0 px-2 max-md:h-8"
                        onClick={resyncVisualization}
                        disabled={isBackendActionPending}
                        title={isBackendActionPending ? '요청 처리 중' : '시각화 동기화 (현재 세션 종료 후 재생성)'}
                      >
                        {pendingAction === 'resync-viz' ? (
                          <Loader2 className="mr-1 h-4 w-4 animate-spin max-md:h-3 max-md:w-3" />
                        ) : (
                          <RotateCcw className="mr-1 h-4 w-4 max-md:h-3 max-md:w-3" />
                        )}
                        <span className="text-xs max-md:text-[10px]">동기화</span>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 flex-shrink-0 max-md:h-8 max-md:w-8"
                      onClick={() => setTrameFullscreen(true)}
                      title="전체화면으로 보기"
                    >
                      <Maximize2 className="h-4 w-4 max-md:h-3 max-md:w-3" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <VisualizationControlBar
                    fieldsAvailable={workflow.fieldsAvailable}
                    selectedField={visualizationControlField}
                    selectedColormap={visualizationControlColormap}
                    currentTimestep={workflow.currentTimestep}
                    totalTimesteps={workflow.totalTimesteps > 0 ? workflow.totalTimesteps : null}
                    disabled={
                      isBackendActionPending
                      || !workflow.visualizationId
                      || workflow.visualizationStatus === 'failed'
                      || workflow.visualizationStatus === 'closed'
                    }
                    pendingAction={visualizationControlPending}
                    error={visualizationControlError}
                    onFieldChange={handleVisualizationFieldChange}
                    onColormapChange={handleVisualizationColormapChange}
                    onTimestepCommit={handleVisualizationTimestepCommit}
                    onCameraAction={handleVisualizationCameraAction}
                    onScreenshotDownload={handleVisualizationScreenshotDownload}
                  />
                  {(visualizationActionError || visualizationConnectionError) && (
                    <div className="border-t p-3">
                      <ApiErrorNotice
                        error={visualizationActionError || visualizationConnectionError}
                        showDetails
                        compact
                      />
                    </div>
                  )}
                  {workflow.viewerUrl && !trameFullscreen ? (
                    <iframe
                      src={workflow.viewerUrl}
                      title="PFM 시뮬레이션 결과"
                      className="h-[500px] w-full border-0 max-md:h-[400px] max-sm:h-[300px]"
                      allow="autoplay; fullscreen"
                      sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                    />
                  ) : trameFullscreen ? (
                    <div className="flex h-[500px] w-full items-center justify-center bg-muted/20 text-xs text-muted-foreground max-md:h-[400px] max-sm:h-[300px]">
                      전체화면에서 시각화 표시 중
                    </div>
                  ) : (
                    <div className="flex h-[500px] w-full items-center justify-center bg-muted/20 max-md:h-[400px] max-sm:h-[300px]">
                      <div className="text-center text-muted-foreground">
                        <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                        <p className="text-xs">시각화 준비 중...</p>
                      </div>
                    </div>
                  )}
                  <div className="border-t p-4">
                    <AdvancedTramePanel
                      sessionId={workflow.trameSessionId}
                      fieldsAvailable={workflow.fieldsAvailable}
                    />
                  </div>
                </CardContent>
              </Card>

              <Dialog open={trameFullscreen} onOpenChange={setTrameFullscreen}>
                <DialogContent className="flex h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:rounded-lg [&>button]:hidden">
                  <div className="flex items-center justify-between gap-2 border-b px-4 py-3 max-sm:flex-col max-sm:items-start max-md:px-3 max-md:py-2">
                    <DialogTitle className="flex min-w-0 items-center gap-2 text-sm max-md:text-xs">
                      <Eye className="h-4 w-4 text-primary max-md:h-3 max-md:w-3" />
                      <span className="inline max-sm:hidden">PFM 시뮬레이션 결과 (ParaView Trame)</span>
                      <span className="hidden max-sm:inline">시뮬레이션 결과</span>
                    </DialogTitle>
                    <div className="flex w-auto items-center gap-2 max-sm:w-full max-md:gap-1.5">
                      {canStopJob && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 flex-shrink-0 px-2 text-red-500 hover:bg-red-500/10 hover:text-red-600 max-md:h-8"
                          onClick={stopWorkflow}
                          disabled={isStopJobDisabled}
                          title={stopJobButtonTitle}
                        >
                          {pendingAction === 'cancel-job' ? (
                            <Loader2 className="mr-1 h-4 w-4 animate-spin max-md:h-3 max-md:w-3" />
                          ) : (
                            <StopCircle className="mr-1 h-4 w-4 max-md:h-3 max-md:w-3" />
                          )}
                          <span className="text-xs max-md:text-[10px]">중단</span>
                        </Button>
                      )}
                      {workflow.resultId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 flex-shrink-0 px-2 max-md:h-8"
                          onClick={resyncVisualization}
                          disabled={isBackendActionPending}
                          title={isBackendActionPending ? '요청 처리 중' : '시각화 동기화 (현재 세션 종료 후 재생성)'}
                        >
                          {pendingAction === 'resync-viz' ? (
                            <Loader2 className="mr-1 h-4 w-4 animate-spin max-md:h-3 max-md:w-3" />
                          ) : (
                            <RotateCcw className="mr-1 h-4 w-4 max-md:h-3 max-md:w-3" />
                          )}
                          <span className="text-xs max-md:text-[10px]">동기화</span>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 flex-shrink-0 max-md:h-8 max-md:w-8"
                        onClick={() => setTrameFullscreen(false)}
                        title="전체화면 닫기"
                      >
                        <Minimize2 className="h-4 w-4 max-md:h-3 max-md:w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="min-h-0 flex-1">
                    {workflow.viewerUrl ? (
                      <iframe
                        src={workflow.viewerUrl}
                        title="PFM 시뮬레이션 결과 전체화면"
                        className="h-full w-full border-0"
                        allow="autoplay; fullscreen"
                        sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-muted/20">
                        <div className="text-center text-muted-foreground">
                          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                          <p className="text-xs">시각화 준비 중...</p>
                        </div>
                      </div>
                    )}
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}

          {/* Chat / Input area */}
          {/* 시각화 중에도 채팅 영역을 충분히 확보. 이전엔 250px 로 줄어들어 메시지 확인이 어려웠다. */}
          <Card className={`flex min-h-0 flex-col overflow-hidden ${chatPanelHeightClass}`}>
            <CardHeader className="border-b py-3 max-md:py-2">
              <div className="flex min-w-0 items-center justify-between gap-3">
                <CardTitle className="flex min-w-0 items-center gap-2 text-sm max-md:text-xs">
                  <Bot className="h-6 w-6 shrink-0 text-primary max-md:h-5 max-md:w-5" />
                  <span className="truncate">시뮬레이션 요청</span>
                </CardTitle>
                <Popover open={isSessionPopoverOpen} onOpenChange={setIsSessionPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant={isSessionPopoverOpen ? 'secondary' : 'ghost'}
                      size="sm"
                      className="h-8 shrink-0 gap-1.5 px-2.5 text-xs max-sm:px-2"
                      aria-expanded={isSessionPopoverOpen}
                      title="내 세션"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden sm:inline">내 세션</span>
                      <span className="sm:hidden">세션</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="bottom"
                    align="end"
                    sideOffset={8}
                    className="max-h-[min(70vh,520px)] w-[min(360px,calc(100vw-2rem))] overflow-y-auto p-4"
                  >
                    <div className="mb-3 flex items-center gap-2 pr-1 text-sm font-semibold">
                      <MessageSquare className="h-4 w-4" />
                      <span>내 세션</span>
                    </div>
                    <SessionListCard
                      bare
                      currentSessionId={workflow.chatSessionId}
                      onSelect={handleSelectSessionFromPopover}
                      onNew={handleNewSessionFromPopover}
                      onDeleted={handleDeletedSession}
                      onRenamed={handleRenamedSession}
                      actionsDisabled={isBackendActionPending}
                      refreshKey={sessionListRefreshKey}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </CardHeader>

            <CardContent className="flex min-h-0 flex-1 flex-col p-0">
              <ScrollArea ref={chatScrollRef} className="min-h-0 flex-1 p-4 max-md:p-3">
                {messages.length === 0 && !isWorkflowActive ? (
                  <div className="space-y-3 max-md:space-y-2">
                    <div className="flex gap-3 justify-start max-md:gap-2">
                      <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                        <Bot className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
                      </div>
                      <div className="max-w-[92%] rounded-lg border bg-muted px-4 py-2 max-md:px-3">
                        <p className="break-words whitespace-pre-wrap text-sm font-medium text-foreground max-md:text-xs">
                          안녕하세요, {displayNickname}님! 오늘은 어떤 시뮬레이션을 실험하시고 싶으신가요?
                        </p>
                      </div>
                    </div>
                    <div className="grid max-w-[560px] gap-2 pl-10 max-md:pl-8 max-sm:pl-0">
                      {examplePrompts.map((prompt, index) => (
                        <Button
                          key={index}
                          variant="outline"
                          size="sm"
                          className="h-auto justify-start whitespace-normal px-3 py-2 text-left text-xs leading-relaxed"
                          onClick={() => sendMessage(prompt)}
                          disabled={isLoading}
                        >
                          {prompt}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 max-md:space-y-2">
                    {messages.map((msg, index) => {
                      const messageText = typeof msg.content === 'string' ? msg.content : (msg.content ? JSON.stringify(msg.content) : '');
                      if (msg.role === 'system') {
                        return (
                          <div
                            key={index}
                            className="text-[11px] text-muted-foreground italic text-center py-1.5 px-3"
                          >
                            {messageText}
                          </div>
                        );
                      }
                      return (
                        <div key={index} className={`flex gap-3 max-md:gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                          {msg.role === 'assistant' && (
                            <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                              <Bot className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
                            </div>
                          )}
                          <div className={`rounded-lg px-4 py-2 max-md:px-3 ${
                            msg.role === 'user'
                              ? 'max-w-[85%] bg-primary text-primary-foreground'
                              : 'max-w-[92%] border bg-muted'
                          }`}>
                            {msg.role === 'assistant' ? (
                              <MarkdownMessage content={messageText} />
                            ) : (
                              <p className="break-words whitespace-pre-wrap text-sm max-md:text-xs">{messageText}</p>
                            )}
                            <span className="mt-1 block text-[10px] opacity-60 max-md:text-[9px]">
                              {msg.timestamp.toLocaleTimeString()}
                            </span>
                          </div>
                          {msg.role === 'user' && (
                            <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                              <User className="h-3.5 w-3.5 text-primary-foreground max-md:h-3 max-md:w-3" />
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {isAwaitingAssistantResponse && (
                      <div className="flex gap-3 justify-start max-md:gap-2" role="status" aria-live="polite">
                        <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                          <Bot className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
                        </div>
                        <div className="max-w-[92%] rounded-lg border border-primary/15 bg-muted px-4 py-2.5 max-md:px-3">
                          <div className="flex items-center gap-2 text-sm text-muted-foreground max-md:text-xs">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary flex-shrink-0" />
                            <span className="break-words">챗봇이 답변을 생성중입니다.</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Job event log */}
                    {workflow.events.length > 0 && (
                      <div className="flex gap-3 justify-start max-md:gap-2">
                        <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                          <Bot className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
                        </div>
                        <div className="max-w-[85%] rounded-lg bg-muted px-4 py-2 max-md:px-3">
                          <div className="space-y-1">
                            {workflow.events.slice(-5).map((evt, i) => {
                              const isFailed = evt.type?.toLowerCase().includes('fail');
                              return (
                                <div key={i} className="flex items-center gap-2 text-xs text-muted-foreground max-md:gap-1.5 max-md:text-[10px]">
                                  {isFailed
                                    ? <AlertCircle className="h-3 w-3 text-red-500 flex-shrink-0 max-md:h-2.5 max-md:w-2.5" />
                                    : <CheckCircle2 className="h-3 w-3 text-green-500 flex-shrink-0 max-md:h-2.5 max-md:w-2.5" />
                                  }
                                  <span className={`break-words ${isFailed ? 'text-red-500' : ''}`}>{typeof evt.message === 'string' ? evt.message : JSON.stringify(evt.message)}</span>
                                </div>
                              );
                            })}
                            {isLoading && (
                              <div className="flex items-center gap-2 text-xs text-primary max-md:gap-1.5 max-md:text-[10px]">
                                <Loader2 className="h-3 w-3 animate-spin flex-shrink-0 max-md:h-2.5 max-md:w-2.5" />
                                <span className="break-words">{workflow.currentStep}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Missing fields notice */}
                    {workflow.missingFields.length > 0 && workflow.stage === 'draft' && (
                      <div className="flex gap-3 justify-start max-md:gap-2">
                        <div className="h-7 w-7 rounded-full bg-amber-500/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                          <HelpCircle className="h-3.5 w-3.5 text-amber-500 max-md:h-3 max-md:w-3" />
                        </div>
                        <div className="max-w-[85%] rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 dark:border-amber-800 dark:bg-amber-950/20 max-md:px-3">
                          <p className="mb-2 text-xs font-medium text-amber-700 dark:text-amber-400 max-md:text-[10px]">
                            {needsLlmValidationReview && displayMissingFields.length === 0
                              ? '파라미터 값 검토가 필요합니다'
                              : '파라미터 검토가 필요합니다'}
                          </p>
                          {displayMissingFields.length > 0 && (
                            <p className="text-xs text-amber-800 dark:text-amber-300 max-md:text-[10px]">
                              누락된 파라미터: {displayMissingFields.join(', ')}
                            </p>
                          )}
                          <p className="mt-2 text-[10px] text-amber-500 dark:text-amber-600 max-md:text-[9px]">
                            {needsLlmValidationReview && displayMissingFields.length === 0
                              ? '필수 항목은 채워졌습니다. 숫자 범위와 파라미터 조합이 물리적으로 타당한지 확인해주세요.'
                              : '파라미터 패널에서 값을 직접 입력하거나 기본값을 적용해주세요.'}
                          </p>
                        </div>
                      </div>
                    )}

                    {workflow.errorDetails && (
                      <div className="flex gap-3 justify-start max-md:gap-2">
                        <div className="h-7 w-7 rounded-full bg-destructive/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                          <AlertCircle className="h-3.5 w-3.5 text-destructive max-md:h-3 max-md:w-3" />
                        </div>
                        <div className="max-w-[92%] flex-1">
                          <ApiErrorNotice error={workflow.errorDetails} showDetails compact />
                        </div>
                      </div>
                    )}

                    {workflow.error && !workflow.errorDetails && (
                      <div className="flex gap-3 justify-start max-md:gap-2">
                        <div className="h-7 w-7 rounded-full bg-destructive/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                          <AlertCircle className="h-3.5 w-3.5 text-destructive max-md:h-3 max-md:w-3" />
                        </div>
                        <div className="max-w-[92%] flex-1">
                          <ApiErrorNotice error={toDisplayError(workflow.error)} compact />
                        </div>
                      </div>
                    )}

                    {canStartSimulation && (
                      <div className="flex gap-3 justify-start max-md:gap-2">
                        <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                          <Play className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
                        </div>
                        <div className="max-w-[85%] rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 max-md:px-3">
                          <p className="mb-2 text-xs font-medium text-primary max-md:text-[10px]">
                            시뮬레이션 시작 대기 중
                          </p>
                          <p className="mb-2 text-xs text-muted-foreground max-md:text-[10px]">
                            파라미터 검토가 끝나면 아래 버튼으로 실행을 시작하세요.
                          </p>
                          <Button
                            size="sm"
                            className="h-8 text-xs"
                            disabled={isLoading || isEditing}
                            onClick={startSimulation}
                          >
                            <Play className="h-3 w-3 mr-1.5" />
                            시뮬레이션 시작
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Completion */}
                    {workflow.stage === 'ready' && (
                      <div className="flex gap-3 justify-start max-md:gap-2">
                        <div className="h-7 w-7 rounded-full bg-green-500/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                          <CheckCircle2 className="h-3.5 w-3.5 text-green-500 max-md:h-3 max-md:w-3" />
                        </div>
                        <div className="max-w-[85%] rounded-lg border border-green-200 bg-green-50 px-4 py-2 dark:border-green-800 dark:bg-green-950/20 max-md:px-3">
                          <p className="mb-1 text-xs font-medium text-green-700 dark:text-green-400 max-md:text-[10px]">시뮬레이션 완료!</p>
                          <p className="text-xs text-muted-foreground max-md:text-[10px]">
                            위의 3D 뷰어에서 결과를 확인하세요. 필드, 컬러맵, 타임스텝을 변경할 수 있습니다.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </ScrollArea>

              {/* Global error */}
              {error && !workflow.error && (
                <div className="px-4 pb-2">
                  <ApiErrorNotice error={error} compact />
                </div>
              )}

              {/* Input area */}
              <div className="border-t px-3 pb-1 pt-3 max-md:px-2 max-md:pt-2">
                {/* Action toolbar — 책임별로 분리된 버튼들. 조건 충족 시에만 노출. */}
                {(canStopJob || canShowOpenViz || canCloseViz) && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {canStopJob && (
                      <Button
                        onClick={stopWorkflow}
                        variant="destructive"
                        size="sm"
                        className="h-8 text-xs max-md:text-[11px]"
                        disabled={isStopJobDisabled}
                        title={stopJobButtonTitle}
                      >
                        {pendingAction === 'cancel-job' ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                        ) : (
                          <StopCircle className="h-3.5 w-3.5 mr-1" />
                        )}
                        {stopJobButtonLabel}
                      </Button>
                    )}
                    {canShowOpenViz && (
                      <Button
                        onClick={openLatestResultVisualization}
                        disabled={isBackendActionPending || !canOpenViz}
                        variant={canOpenViz ? 'default' : 'secondary'}
                        size="sm"
                        title={isBackendActionPending ? '요청 처리 중' : openVizButtonTitle}
                        className={`h-8 text-xs max-md:text-[11px] ${canOpenViz && !isBackendActionPending ? '' : 'cursor-not-allowed opacity-60'}`}
                      >
                        {pendingAction === 'open-viz' ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                        ) : canOpenViz ? (
                          <Eye className="h-3.5 w-3.5 mr-1" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 mr-1" />
                        )}
                        시각화 열기
                      </Button>
                    )}
                    {canCloseViz && (
                      <Button
                        onClick={closeCurrentVisualization}
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs max-md:text-[11px]"
                        disabled={isBackendActionPending}
                        title={isBackendActionPending ? '요청 처리 중' : '시각화 종료'}
                      >
                        {pendingAction === 'close-viz' ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 mr-1" />
                        )}
                        시각화 종료
                      </Button>
                    )}
                  </div>
                )}

                {/* Send only — 채팅 보내기 단일 책임 */}
                <div className="flex gap-2 items-end">
                  <Textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="시뮬레이션할 합금과 조건을 입력하세요 (예: Al-Si 7% 합금 등축정 응고)"
                    className="h-[45px] min-h-[45px] resize-none overflow-hidden text-sm [@media(pointer:coarse)]:text-xs"
                    disabled={isLoading}
                  />
                  <Button
                    onClick={() => sendMessage()}
                    disabled={!input.trim() || isLoading}
                    size={null}
                    className="h-[45px] w-[45px] flex-shrink-0 p-0 [&_svg]:h-5 [&_svg]:w-5 [@media(pointer:coarse)]:h-[80px] [@media(pointer:coarse)]:w-[80px] [@media(pointer:coarse)]:[&_svg]:h-6 [@media(pointer:coarse)]:[&_svg]:w-6"
                    title="메시지 전송"
                  >
                    {isLoading
                      ? <Loader2 className="animate-spin" />
                      : <Send />}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
