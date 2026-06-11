'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import {
  getChatSession,
  getChatSessionMessages,
  type ChatSessionSummary,
} from '@/lib/api/chatSessions';
import {
  getSimulation,
  listSimulationJobs,
  listSimulationResults,
  type SimulationSummary,
  type ResultSummary,
} from '@/lib/api/simulations';
import { refreshAccessToken } from '@/lib/auth';
import { ApiError, apiRequest, getAuthHeaders, PFM_API_BASE_URL } from '@/lib/apiClient';
import { useToast } from '@/hooks/use-toast';

const PFM_LLM_URL = PFM_API_BASE_URL;

// ---------- Types matching new specification ----------

type SimulationStatus = 'draft' | 'ready' | 'queued' | 'running' | 'completed' | 'failed';
type JobStatus = 'submitted' | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
type VisualizationStatus = 'created' | 'active' | 'closed' | 'failed';
type VisualizationAvailability = 'checking' | 'available' | 'unavailable' | 'error';
type BackendAction = 'cancel-job' | 'open-viz' | 'close-viz' | 'resync-viz';

// Overall workflow stage displayed to the user
type WorkflowStage =
  | 'idle'           // nothing happening
  | 'chatting'       // sending message / waiting for LLM
  | 'draft'          // simulation draft created, refining parameters
  | 'submitting'     // submitting job
  | 'queued'         // job queued
  | 'running'        // job running
  | 'completed'      // job completed
  | 'visualizing'    // creating visualization session
  | 'ready'          // visualization active
  | 'failed'
  | 'cancelled';

interface JobEvent {
  eventId: string;
  type: string;
  message: string;
  createdAt: string;
}

interface Composition {
  solutes: Record<string, number>;
  solvent: string;
}

interface SimulationWarning {
  field?: string;
  message: string;
  reason?: string;
  from?: unknown;
  to?: unknown;
}

interface WorkflowErrorDetails {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  status?: number;
}

interface WorkflowState {
  chatSessionId: string | null;
  simulationId: string | null;
  simulationTitle: string | null;
  simulationStatus: SimulationStatus | null;
  jobId: string | null;
  jobStatus: JobStatus | null;
  resultId: string | null;
  visualizableResultId: string | null;
  visualizationAvailability: VisualizationAvailability;
  visualizationId: string | null;
  visualizationStatus: VisualizationStatus | null;
  viewerUrl: string | null;
  websocketUrl: string | null;
  stage: WorkflowStage;
  progress: number;
  currentStep: string;
  error: string | null;
  errorDetails: WorkflowErrorDetails | null;
  events: JobEvent[];
  fieldsAvailable: string[];
  totalTimesteps: number;
  currentTimestep: number;
  inputFileContent: string | null;
  // Simulation detail fields
  simulationType: string | null;
  alloySystem: string | null;
  composition: Composition | null;
  parameters: Record<string, any>;
  isExecutable: boolean;
  missingFields: string[];
  warnings: SimulationWarning[];
}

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
    || isStatusCode(details.statusCode, expected)
    || isStatusCode(details.status_code, expected);
}

function isMissingVisualizationSessionError(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status === 404 || error.code === 'NOT_FOUND') return true;
    return error.code === 'UPSTREAM_LAB_ERROR' && hasUpstreamStatus(error.details, 404);
  }

  if (!isRecord(error)) return false;

  const status = error.status;
  const code = error.code;
  const details = error.details;

  if (isStatusCode(status, 404) || code === 'NOT_FOUND') return true;
  return code === 'UPSTREAM_LAB_ERROR' && hasUpstreamStatus(details, 404);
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

function normalizeComposition(composition: Composition | null | undefined): Composition | null {
  if (!composition) return null;

  const solutes = Object.entries(composition.solutes || {}).reduce<Record<string, number>>(
    (acc, [element, weight]) => {
      const symbol = formatElementSymbol(element);
      if (symbol) acc[symbol] = weight;
      return acc;
    },
    {},
  );

  return {
    solvent: formatElementSymbol(composition.solvent || ''),
    solutes,
  };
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

function mapSimulationStageToWorkflowStage(status: SimulationStatus): WorkflowStage {
  switch (status) {
    case 'draft':
    case 'ready':
      return 'draft';
    case 'queued':
      return 'queued';
    case 'running':
      return 'running';
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
    default:
      return 'idle';
  }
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
  const wsRef = useRef<WebSocket | null>(null);
  const wsRetryRef = useRef(0);
  const wsReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsManualCloseRef = useRef(false);
  const lastAssistantNoteRef = useRef<string | null>(null);
  const reportedReadyRef = useRef<string | null>(null);
  const availabilityCheckSeqRef = useRef(0);
  const pendingActionRef = useRef<BackendAction | null>(null);
  // viz 메타데이터(필드/타임스텝) 정기 동기화용
  const vizSyncIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // 현재 활성 viz id 를 ref 로 mirror — 세션 전환/언로드 시 cleanup 콜백이
  // closure stale 없이 최신 id 를 읽고 DELETE 호출하기 위함.
  const visualizationIdRef = useRef<string | null>(null);
  // restore useEffect 가 startJobPolling / tryTriggerVisualization 을 호출하기 위한 ref.
  // 함수 자체는 후술이라 초기값은 임시 noop, 후속 useEffect 가 실제 함수로 mirror.
  const startJobPollingRef = useRef<((jobId: string, simulationId: string) => void) | null>(null);
  const tryTriggerVisualizationRef = useRef<((simulationId: string) => Promise<boolean>) | null>(null);
  // 결과 리스트에서 viz 열기 핸들러도 createVisualization 을 후술 사용해야 해서 ref 로 mirror.
  const createVisualizationRef = useRef<((resultId: string) => Promise<void>) | null>(null);
  const [editableParams, setEditableParams] = useState<EditableParams | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isGeneratedParametersCardOpen, setIsGeneratedParametersCardOpen] = useState(false);
  const [manualParameterInputs, setManualParameterInputs] = useState<Record<string, string>>({});
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTabKey>('simulations');
  const [isSessionPopoverOpen, setIsSessionPopoverOpen] = useState(false);

  const [workflow, setWorkflow] = useState<WorkflowState>(INITIAL_WORKFLOW);
  const isBackendActionPending = pendingAction !== null;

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

  const resizeChatInput = useCallback(() => {
    if (!textareaRef.current) return;
    resizeChatTextarea(textareaRef.current);
  }, []);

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
          simulationType: sim.simulationType,
          alloySystem: normalizeAlloySystem(sim.alloySystem),
          composition: normalizeComposition(sim.composition),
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
            const { items: jobs } = await listSimulationJobs(sim.simulationId);
            if (cancelled) return;
            const activeJob = pickActiveJob(jobs);
            if (activeJob) {
              setWorkflow(prev => ({
                ...prev,
                jobId: activeJob.jobId,
                jobStatus: activeJob.status,
              }));
              // 잡 상태 모니터링만 재개. 자동 viz 생성 없음.
              startJobPollingRef.current?.(activeJob.jobId, sim.simulationId);
            }
          } catch (jobErr) {
            console.warn('[restore] failed to resume running simulation', jobErr);
          }
        } else if (sim.status === 'queued') {
          // 활성 잡 ID 만 채워 둔다 (사이드바 잡 리스트와 중단 버튼 노출 조건에 필요).
          // 아직 실행 시작 전이므로 viz 는 없고 polling 도 시작하지 않음.
          try {
            const { items: jobs } = await listSimulationJobs(sim.simulationId);
            if (cancelled) return;
            const activeJob = pickActiveJob(jobs);
            if (activeJob) {
              setWorkflow(prev => ({
                ...prev,
                jobId: activeJob.jobId,
                jobStatus: activeJob.status,
              }));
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

  // DELETE /api/v1/visualizations/{id} fire-and-forget.
  // unloadMode=true 인 경우 페이지 unload 도중 끊기지 않도록 raw fetch keepalive 사용.
  // 베스트 에포트 — 실패해도 Trame timeout 으로 결국 정리됨.
  const closeVisualizationSession = useCallback(
    async (vizId: string | null | undefined, opts: { unloadMode?: boolean } = {}) => {
      if (!vizId) return;
      if (opts.unloadMode) {
        try {
          fetch(`${PFM_LLM_URL}/api/v1/visualizations/${vizId}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
            keepalive: true,
          }).catch(() => {});
        } catch { /* noop */ }
      } else {
        try {
          await apiRequest(`/api/v1/visualizations/${vizId}`, { method: 'DELETE' });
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
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    closeVisualizationSession(visualizationIdRef.current);
    visualizationIdRef.current = null;
    visualizationTriggeredRef.current = false;
    lastAssistantNoteRef.current = null;
    reportedReadyRef.current = null;
  }, [closeVisualizationSession]);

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
    pendingActionRef.current = null;
    setPendingAction(null);
    setIsEditing(false);
    setEditableParams(null);
  }, [cleanupActiveResources]);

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
    pendingActionRef.current = null;
    setPendingAction(null);
    setIsEditing(false);
    setEditableParams(null);
    setIsSessionPopoverOpen(false);
    router.replace('/simulation2');
  }, [cleanupActiveResources, router, workflow.chatSessionId]);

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
  // POST /jobs/{id}/cancel 호출 후 리스트 갱신.
  // 활성 워크플로우 잡이라도 폴링 루프가 다음 틱에 cancelled 상태를 감지해 폴링/WS 자체 정리한다.
  const cancelJobById = useCallback(async (jobId: string) => {
    if (!beginBackendAction('cancel-job')) return;
    try {
      await apiRequest(`/api/v1/jobs/${jobId}/cancel`, { method: 'POST' });
    } catch (err) {
      console.error('[PFM] cancel job failed:', err);
    } finally {
      setJobResultRefreshKey(k => k + 1);
      setSimulationListRefreshKey(k => k + 1);
      endBackendAction();
    }
  }, [beginBackendAction, endBackendAction]);

  // ---------- Open visualization for a completed result ----------
  // Result 탭에서 사용자가 완료된 결과를 클릭했을 때 viz 세션을 새로 만들어 iframe 에 연결.
  // 기존 viz 가 떠 있으면 서버에 DELETE 보내 정리 후 진행 → Trame 자원 누적 방지.
  const openResultVisualization = useCallback(async (result: ResultSummary) => {
    if (result.status !== 'completed') return;
    if (!beginBackendAction('open-viz')) return;

    try {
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
        }));
      }

      // tryTriggerVisualization (폴링 루프) 가 동시에 또 발사되지 않도록 가드.
      visualizationTriggeredRef.current = true;
      setWorkflow(prev => ({
        ...prev,
        resultId: result.resultId,
        visualizableResultId: result.resultId,
        visualizationAvailability: 'available',
      }));
      await createVisualizationRef.current?.(result.resultId);
    } finally {
      endBackendAction();
    }
  }, [beginBackendAction, closeVisualizationSession, endBackendAction]);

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
    if (!workflow.simulationId || workflow.inputFileContent) return;
    if (!workflow.isExecutable) return;
    if (!['ready', 'queued', 'running', 'completed'].includes(workflow.simulationStatus || '')) return;

    let cancelled = false;
    const fetchPreview = async () => {
      try {
        const data = await apiRequest(
          `/api/v1/simulations/${workflow.simulationId}/input-preview`,
        );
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
      if (wsRef.current) wsRef.current.close();
      if (vizSyncIntervalRef.current) clearInterval(vizSyncIntervalRef.current);
      // 언마운트 시점 (라우트 이동 등) 에도 viz 세션 종료 시도.
      // beforeunload 와 cleanupActiveResources 에서 못 잡은 경로를 보완한다.
      if (visualizationIdRef.current) {
        closeVisualizationSession(visualizationIdRef.current, { unloadMode: true });
        visualizationIdRef.current = null;
      }
    };
  }, [closeVisualizationSession]);

  // ---------- Stop / Cancel ----------
  const stopWorkflow = useCallback(async () => {
    if (!workflow.jobId || workflow.jobStatus !== 'running') return;
    if (!beginBackendAction('cancel-job')) return;

    try {
      // 잡이 cancellable 일 때만 실제 cancel API 호출
      const cancellable = workflow.jobId
        && workflow.jobStatus
        && !['completed', 'failed', 'cancelled'].includes(workflow.jobStatus);

      if (cancellable) {
        try {
          await apiRequest<{ jobId: string; status: JobStatus; cancelledAt: string }>(
            `/api/v1/jobs/${workflow.jobId}/cancel`,
            { method: 'POST' },
          );
        } catch (err) {
          // Cancel 이 백엔드까지 도달하지 못했거나 처리되지 않았다.
          // 로컬 cleanup 을 진행하면 UI 는 cancelled 인데 실제 잡은 살아있게 되어 사용자가 속는다.
          // → 토스트로 알리고 polling/WS 그대로 유지. 사용자가 다시 시도하거나, 폴링이 자연스럽게 cancelled 를 감지하면 정리됨.
          console.error('Failed to cancel job:', err);
          const isApi = err instanceof ApiError;
          const errorTag = isApi
            ? ` (${err.code}${err.status ? ` · HTTP ${err.status}` : ''})`
            : '';
          toast({
            title: '잡 취소 실패',
            description: `백엔드에 취소 요청이 도달하지 못했거나 처리되지 않았습니다${errorTag}. 잠시 후 중단 버튼을 다시 눌러주세요.`,
            variant: 'destructive',
          });
          return;
        }
      }

      // Cancel 이 성공했거나 (또는 cancellable 이 아니어서 호출 자체를 안 했거나) → 로컬 자원 정리.
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      // jobStatus 도 'cancelled' 로 즉시 갱신해야 canStopJob 가드가 풀려 중단 버튼들이 사라진다.
      // simulationStatus 는 명세상 백엔드가 결과 레코드 기준으로 completed/failed 로 재계산하지만
      // 프론트는 그 시점을 모르므로 stale 인 채로 둔다 (다음 사용자 액션 / 새로고침 시 갱신됨).
      setWorkflow(prev => ({
        ...prev,
        stage: 'cancelled',
        jobStatus: cancellable ? 'cancelled' : prev.jobStatus,
        currentStep: '사용자에 의해 취소됨',
      }));
      setIsLoading(false);
    } finally {
      endBackendAction();
    }
  }, [beginBackendAction, endBackendAction, workflow.jobId, workflow.jobStatus, toast]);

  // ---------- Poll job status ----------
  const pollJobStatus = useCallback(async (jobId: string) => {
    try {
      const data = await apiRequest<{
        jobId: string;
        simulationId: string;
        status: JobStatus;
        progress: number | null;
        currentStep: string | null;
        errorMessage: string | null;
      }>(`/api/v1/jobs/${jobId}`);

      setWorkflow(prev => {
        const newJobStatus = data.status;
        let newStage = prev.stage;
        if (newJobStatus === 'running') newStage = 'running';
        else if (newJobStatus === 'completed') newStage = 'completed';
        else if (newJobStatus === 'failed') newStage = 'failed';
        else if (newJobStatus === 'cancelled') newStage = 'cancelled';
        else if (newJobStatus === 'pending' || newJobStatus === 'submitted') newStage = 'queued';

        return {
          ...prev,
          jobStatus: newJobStatus,
          stage: newStage,
          progress: data.progress ?? prev.progress,
          currentStep: data.currentStep || STATUS_LABELS[newStage] || prev.currentStep,
          error: data.errorMessage || prev.error,
        };
      });

      return data.status;
    } catch {
      return null;
    }
  }, []);

  // ---------- Fetch job events ----------
  const fetchJobEvents = useCallback(async (jobId: string) => {
    try {
      const data = await apiRequest<{ items: JobEvent[] }>(`/api/v1/jobs/${jobId}/events`);
      setWorkflow(prev => ({ ...prev, events: data.items || [] }));
    } catch { /* ignore */ }
  }, []);

  // ---------- Create visualization ----------
  const createVisualization = useCallback(async (resultId: string) => {
    setWorkflow(prev => ({ ...prev, stage: 'visualizing', currentStep: STATUS_LABELS.visualizing }));
    try {
      const data = await apiRequest(`/api/v1/results/${resultId}/visualizations`, {
        method: 'POST',
        body: JSON.stringify({
          field: 'phase',
          colormap: 'coolwarm',
          viewAngle: 'xz',
        }),
      });

      setWorkflow(prev => ({
        ...prev,
        visualizableResultId: resultId,
        visualizationAvailability: 'available',
        visualizationId: data.visualizationId,
        visualizationStatus: data.status,
        viewerUrl: data.viewerUrl,
        websocketUrl: data.websocketUrl,
        stage: 'ready',
        currentStep: STATUS_LABELS.ready,
      }));
    } catch (err: any) {
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: `시각화 생성 실패: ${err.message}`,
        currentStep: STATUS_LABELS.failed,
      }));
    }
  }, []);

  // ---------- Try trigger visualization based on RESULT status ----------
  // 잡이 still running이어도 결과(simulation_results)가 completed면 시각화를 만든다.
  // Why: 랩서버는 잡 종료 전에 결과를 먼저 산출하기도 하므로 잡 상태를 트리거로 쓰면 뷰가 생성되지 않는다.
  const tryTriggerVisualization = useCallback(async (simulationId: string): Promise<boolean> => {
    const resultId = await checkVisualizationAvailability(simulationId);
    if (!resultId) {
      return false;
    }

    await createVisualization(resultId);
    return true;
  }, [checkVisualizationAvailability, createVisualization]);

  // ---------- Start job polling ----------
  // 잡 상태와 이벤트만 모니터링. 시각화 자동 생성은 사용자 액션 ([시각화 열기]) 에 위임.
  const startJobPolling = useCallback((jobId: string, simulationId: string) => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    let terminalAvailabilityChecks = 0;

    pollIntervalRef.current = setInterval(async () => {
      const status = await pollJobStatus(jobId);
      await fetchJobEvents(jobId);
      const resultId = await checkVisualizationAvailability(simulationId, { markChecking: false });

      if (status === 'completed' || status === 'failed' || status === 'cancelled') {
        if ((status === 'completed' || status === 'cancelled') && !resultId) {
          terminalAvailabilityChecks += 1;
          setIsLoading(false);
          if (terminalAvailabilityChecks < 5) return;
        }

        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
        setIsLoading(false);
      }
    }, 3000);
  }, [pollJobStatus, fetchJobEvents, checkVisualizationAvailability]);

  // ---------- Mirror startJobPolling / tryTriggerVisualization / createVisualization into refs ----------
  // restore useEffect 와 openResultVisualization 핸들러가 후술 함수를 호출할 수 있게 함수 정의 직후 ref 갱신.
  useEffect(() => {
    startJobPollingRef.current = startJobPolling;
    tryTriggerVisualizationRef.current = tryTriggerVisualization;
    createVisualizationRef.current = createVisualization;
  }, [startJobPolling, tryTriggerVisualization, createVisualization]);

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
      const data = await apiRequest(`/api/v1/simulations/${simulationId}/jobs`, {
        method: 'POST',
        // 시각화는 사용자가 명시적으로 [시각화 열기] 를 눌러야 생성. 백엔드 자동 viz 도 비활성.
        body: JSON.stringify({ autoVisualization: false }),
      });

      const newWarnings = extractWarnings(data);

      setWorkflow(prev => ({
        ...prev,
        jobId: data.jobId,
        jobStatus: data.status,
        stage: 'queued',
        currentStep: STATUS_LABELS.queued,
        warnings: newWarnings.length > 0 ? newWarnings : prev.warnings,
      }));

      void checkVisualizationAvailability(simulationId);
      startJobPolling(data.jobId, simulationId);
    } catch (err: any) {
      const isApi = err instanceof ApiError;
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: `작업 제출 실패: ${err.message}`,
        errorDetails: isApi
          ? { code: err.code, message: err.message, details: err.details, status: err.status }
          : null,
        currentStep: STATUS_LABELS.failed,
      }));
      setIsLoading(false);
    }
  }, [startJobPolling, checkVisualizationAvailability]);

  const clearStaleVisualizationSession = useCallback((visualizationId: string) => {
    if (visualizationIdRef.current !== visualizationId) return;

    if (vizSyncIntervalRef.current) {
      clearInterval(vizSyncIntervalRef.current);
      vizSyncIntervalRef.current = null;
    }
    if (wsReconnectTimerRef.current) {
      clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsManualCloseRef.current = true;
      wsRef.current.close();
      wsRef.current = null;
    }
    wsRetryRef.current = 0;
    visualizationIdRef.current = null;
    visualizationTriggeredRef.current = false;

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
        fieldsAvailable: [],
        currentTimestep: 0,
        totalTimesteps: 0,
        stage,
        currentStep: STATUS_LABELS[stage] || prev.currentStep,
      };
    });
  }, []);

  // ---------- Connect visualization WebSocket ----------
  const connectVisualizationWS = useCallback((visualizationId: string) => {
    if (wsReconnectTimerRef.current) {
      clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsManualCloseRef.current = true;
      wsRef.current.close();
      wsRef.current = null;
    }
    wsManualCloseRef.current = false;

    const wsProtocol = PFM_LLM_URL.startsWith('https') ? 'wss' : 'ws';
    const wsHost = PFM_LLM_URL.replace(/^https?:\/\//, '');
    const wsToken = typeof window !== 'undefined' ? sessionStorage.getItem('access_token') : null;
    const tokenParam = wsToken ? `?accessToken=${wsToken}` : '';
    const wsUrl = `${wsProtocol}://${wsHost}/api/v1/visualizations/${visualizationId}/ws${tokenParam}`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        wsRetryRef.current = 0;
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
        wsRef.current = null;
        if (wsManualCloseRef.current) {
          wsManualCloseRef.current = false;
          return;
        }
        if (visualizationIdRef.current !== visualizationId) return;
        if (ev.code === 1000) return;
        if (wsRetryRef.current >= 3) {
          console.warn('[PFM] Visualization WebSocket reconnect aborted (max retries)');
          return;
        }
        const backoffSchedule = [1000, 2000, 4000];
        const delay = backoffSchedule[wsRetryRef.current] ?? 4000;
        wsRetryRef.current += 1;
        wsReconnectTimerRef.current = setTimeout(async () => {
          wsReconnectTimerRef.current = null;
          if (visualizationIdRef.current !== visualizationId) return;
          try {
            // 1008 = policy violation (인증/권한 거부) → token refresh 후 재연결
            if (ev.code === 1008) {
              await refreshAccessToken();
            }
            connectVisualizationWS(visualizationId);
          } catch (err) {
            console.warn('[PFM] Visualization WebSocket reconnect failed:', err);
          }
        }, delay);
      };
      ws.onerror = () => { console.warn('[PFM] Visualization WebSocket failed'); };
    } catch {
      console.warn('[PFM] Failed to create visualization WebSocket');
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
      if (wsReconnectTimerRef.current) {
        clearTimeout(wsReconnectTimerRef.current);
        wsReconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsManualCloseRef.current = true;
        wsRef.current.close();
        wsRef.current = null;
      }
      wsRetryRef.current = 0;
    };
  }, [workflow.visualizationId, workflow.visualizationStatus, connectVisualizationWS]);

  // ---------- Sync visualization metadata from server ----------
  // 명세상 GET /api/v1/visualizations/{id} 가 호출 시점에 Trame 에서 메타데이터를 다시 읽어 DB 갱신 후 응답한다.
  // POST /visualizations 응답에는 fieldsAvailable / totalTimesteps / currentTimestep 가 없으므로 이 GET 이 단일 진실원천.
  const syncVisualizationFromServer = useCallback(async (visualizationId: string) => {
    try {
      const data = await apiRequest<{
        visualizationId: string;
        resultId: string;
        status: VisualizationStatus;
        viewerUrl: string | null;
        websocketUrl: string | null;
        fieldsAvailable: string[];
        currentTimestep: number | null;
        totalTimesteps: number | null;
      }>(`/api/v1/visualizations/${visualizationId}`);

      setWorkflow(prev => ({
        ...prev,
        visualizationStatus: data.status ?? prev.visualizationStatus,
        viewerUrl: data.viewerUrl ?? prev.viewerUrl,
        websocketUrl: data.websocketUrl ?? prev.websocketUrl,
        fieldsAvailable: Array.isArray(data.fieldsAvailable) && data.fieldsAvailable.length > 0
          ? data.fieldsAvailable
          : prev.fieldsAvailable,
        currentTimestep: typeof data.currentTimestep === 'number' ? data.currentTimestep : prev.currentTimestep,
        totalTimesteps: typeof data.totalTimesteps === 'number' ? data.totalTimesteps : prev.totalTimesteps,
      }));
    } catch (err) {
      if (isMissingVisualizationSessionError(err)) {
        clearStaleVisualizationSession(visualizationId);
        return;
      }
      console.warn('[PFM] Visualization sync failed:', err);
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

        const sessionData = await apiRequest('/api/v1/chat-sessions', {
          method: 'POST',
          body: JSON.stringify({ title }),
        });

        sessionId = sessionData.sessionId;
        setWorkflow(prev => ({ ...prev, chatSessionId: sessionId }));
        setSessionListRefreshKey(k => k + 1);
      }

      // Step 2: Send message → get LLM response + simulation draft
      setWorkflow(prev => ({ ...prev, stage: 'chatting', currentStep: STATUS_LABELS.chatting }));

      const msgData = await apiRequest(`/api/v1/chat-sessions/${sessionId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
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
        const simDetail = await apiRequest(`/api/v1/simulations/${simId}`);
        const simWarnings = extractWarnings(simDetail);

        setWorkflow(prev => ({
          ...prev,
          simulationTitle: simDetail.title,
          simulationStatus: simDetail.status,
          simulationType: simDetail.simulationType,
          alloySystem: normalizeAlloySystem(simDetail.alloySystem),
          composition: normalizeComposition(simDetail.composition),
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
      const isApi = err instanceof ApiError;
      setError(errorMsg);
      setIsAwaitingAssistantResponse(false);
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: errorMsg,
        errorDetails: isApi
          ? { code: err.code, message: err.message, details: err.details, status: err.status }
          : null,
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
    const simDetail = await apiRequest('/api/v1/simulations', {
      method: 'POST',
      body: JSON.stringify({
        title,
        chatSessionId: workflow.chatSessionId || undefined,
      }),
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
      composition: normalizeComposition(simDetail.composition),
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

      const simDetail = await apiRequest(`/api/v1/simulations/${simulationId}`, {
        method: 'PATCH',
        body: JSON.stringify(patchBody),
      });

      const patchWarnings = extractWarnings(simDetail);

      setWorkflow(prev => ({
        ...prev,
        simulationStatus: simDetail.status,
        simulationType: simDetail.simulationType,
        alloySystem: normalizeAlloySystem(simDetail.alloySystem),
        composition: normalizeComposition(simDetail.composition),
        parameters: simDetail.parameters || {},
        isExecutable: simDetail.isExecutable,
        missingFields: simDetail.missingFields || [],
        stage: 'draft',
        currentStep: simDetail.isExecutable
          ? '파라미터가 저장되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.'
          : formatMissingFieldReviewMessage(simDetail.missingFields || []),
        inputFileContent: null,
        warnings: patchWarnings.length > 0 ? patchWarnings : prev.warnings,
      }));

      if (!simDetail.isExecutable) {
        appendAssistantMessage(formatMissingFieldReviewMessage(simDetail.missingFields || []));
      }

      setIsLoading(false);
    } catch (err: any) {
      const isApi = err instanceof ApiError;
      setError(err.message);
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: err.message,
        errorDetails: isApi
          ? { code: err.code, message: err.message, details: err.details, status: err.status }
          : null,
      }));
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
    && !!workflow.jobStatus
    && !['completed', 'failed', 'cancelled'].includes(workflow.jobStatus);
  const canRequestStopJob = canStopJob && workflow.jobStatus === 'running';
  const isStopJobDisabled = isBackendActionPending || !canRequestStopJob;
  const stopJobButtonTitle = isBackendActionPending
    ? '요청 처리 중'
    : canRequestStopJob
      ? '시뮬레이션 중단'
      : '백엔드 대기 중에는 중단할 수 없습니다';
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
      setWorkflow(prev => ({
        ...prev,
        visualizationId: null,
        visualizationStatus: null,
        viewerUrl: null,
        websocketUrl: null,
      }));
    } finally {
      endBackendAction();
    }
  }, [beginBackendAction, closeVisualizationSession, endBackendAction]);

  // 가장 최근 완료 결과로 viz 열기. tryTriggerVisualization 이 알아서 결과 조회 + 생성을 처리.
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
      // 가드 리셋 → tryTriggerVisualization 통과 가능
      visualizationTriggeredRef.current = true;
      setWorkflow(prev => ({
        ...prev,
        resultId,
        visualizationId: null,
        visualizationStatus: null,
        viewerUrl: null,
        websocketUrl: null,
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
      setWorkflow(prev => ({
        ...prev,
        visualizationId: null,
        visualizationStatus: null,
        viewerUrl: null,
        websocketUrl: null,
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
            onSelectResult={openResultVisualization}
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
                {isEditing ? (
                  <>
                    <div className="space-y-2">
                      <div>
                        <Label className="text-[10px] text-muted-foreground">합금계</Label>
                        <Input
                          className="h-7 text-xs"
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
                          className="h-7 text-xs"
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
                              className="h-7 text-xs w-16"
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
                              className="h-7 text-xs flex-1"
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
                            className="h-7 text-xs"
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
                            className="w-full h-7 text-xs border rounded px-2 bg-background"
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
                              className="h-7 text-xs"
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
                                  className="h-7 text-xs"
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
                  <Alert variant="destructive">
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription className="text-xs">{error}</AlertDescription>
                  </Alert>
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
                        시뮬레이션 중단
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
