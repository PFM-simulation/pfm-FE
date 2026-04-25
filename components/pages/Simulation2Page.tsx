'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ScrollArea, scrollScrollAreaToBottom } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Send, Bot, User, Loader2, Sparkles, Cpu, StopCircle,
  CheckCircle2, Circle, Play, Eye, AlertCircle, Maximize2, Minimize2,
  Palette, Layers, Clock, FileText, Copy, ChevronDown, ChevronUp,
  Pencil, RotateCcw, Download, Plus, Trash2, HelpCircle
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { SessionListCard } from '@/components/simulation/SessionListCard';
import {
  getChatSession,
  getChatSessionMessages,
} from '@/lib/api/chatSessions';
import {
  getSimulation,
  listSimulationJobs,
} from '@/lib/api/simulations';
import { refreshAccessToken } from '@/lib/auth';

const PFM_LLM_URL = process.env.NEXT_PUBLIC_PFM_LLM_URL!;

function buildAuthHeaders(token: string | null): Record<string, string> {
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

function getAuthHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? sessionStorage.getItem('access_token') : null;
  return buildAuthHeaders(token);
}

// ---------- Types matching new specification ----------

type SimulationStatus = 'draft' | 'ready' | 'queued' | 'running' | 'completed' | 'failed';
type JobStatus = 'submitted' | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
type VisualizationStatus = 'created' | 'active' | 'closed' | 'failed';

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

interface WorkflowState {
  chatSessionId: string | null;
  simulationId: string | null;
  simulationTitle: string | null;
  simulationStatus: SimulationStatus | null;
  jobId: string | null;
  jobStatus: JobStatus | null;
  resultId: string | null;
  visualizationId: string | null;
  visualizationStatus: VisualizationStatus | null;
  viewerUrl: string | null;
  websocketUrl: string | null;
  stage: WorkflowStage;
  progress: number;
  currentStep: string;
  error: string | null;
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
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

interface EditableParams {
  alloySystem: string;
  composition: Composition;
  gridSize: [number, number, number];
  coolingRate: number;
  dimension: string;
  simulationType: string;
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
      return `추가 정보가 필요합니다: ${parsed.missingFields.join(', ')}`;
    }

    if (parsed?.simulationDraft?.simulationId) {
      return '시뮬레이션 초안이 생성되었습니다. 파라미터를 확인한 뒤 계속 진행합니다.';
    }

    return '';
  } catch {
    return normalized;
  }
}

// ---------- Stage display ----------

const WORKFLOW_STAGES: { key: WorkflowStage; label: string }[] = [
  { key: 'chatting', label: 'AI 분석' },
  { key: 'draft', label: '파라미터 설정' },
  { key: 'submitting', label: '작업 제출' },
  { key: 'running', label: '시뮬레이션 실행' },
  { key: 'visualizing', label: '시각화 준비' },
  { key: 'ready', label: '완료' },
];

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

function getStageIndex(stage: WorkflowStage): number {
  const idx = WORKFLOW_STAGES.findIndex(s => s.key === stage);
  if (stage === 'queued') return WORKFLOW_STAGES.findIndex(s => s.key === 'running');
  if (stage === 'completed') return WORKFLOW_STAGES.findIndex(s => s.key === 'visualizing');
  if (stage === 'failed') return WORKFLOW_STAGES.findIndex(s => s.key === 'running');
  return idx;
}

function StageIcon({ stage, currentStage }: { stage: typeof WORKFLOW_STAGES[0]; currentStage: WorkflowStage }) {
  const stageIdx = WORKFLOW_STAGES.findIndex(s => s.key === stage.key);
  const currentIdx = getStageIndex(currentStage);
  const isCompleted = currentIdx > stageIdx;
  const isCurrent = currentIdx === stageIdx;
  const isFailed = currentStage === 'failed';

  if (isCompleted) return <CheckCircle2 className="h-4 w-4 text-green-500" />;
  if (isCurrent && isFailed) return <AlertCircle className="h-4 w-4 text-red-500" />;
  if (isCurrent) return <Loader2 className="h-4 w-4 text-primary animate-spin" />;
  return <Circle className="h-4 w-4 text-muted-foreground/40" />;
}

// ---------- API helpers ----------

const PFM_NO_REFRESH_PATHS = new Set([
  '/api/v1/auth/refresh',
  '/api/v1/auth/login',
]);

function applyNewAccessTokenFromResponse(res: Response) {
  if (typeof window === 'undefined') return;
  const newToken = res.headers.get('X-New-Access-Token');
  if (newToken) {
    sessionStorage.setItem('access_token', newToken);
  }
}

async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${PFM_LLM_URL}${path}`;
  const initialToken =
    typeof window !== 'undefined' ? sessionStorage.getItem('access_token') : null;

  let res = await fetch(url, {
    ...options,
    headers: { ...buildAuthHeaders(initialToken), ...(options.headers || {}) },
  });
  applyNewAccessTokenFromResponse(res);

  if (res.status === 401 && !PFM_NO_REFRESH_PATHS.has(path)) {
    try {
      const refreshed = await refreshAccessToken();
      res = await fetch(url, {
        ...options,
        headers: {
          ...buildAuthHeaders(refreshed.accessToken),
          ...(options.headers || {}),
        },
      });
      applyNewAccessTokenFromResponse(res);
    } catch {
      // refresh 실패: 원본 401을 그대로 throw
    }
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    let errorMsg = `서버 오류 (${res.status})`;
    try {
      const parsed = JSON.parse(body);
      errorMsg = parsed?.error?.message || errorMsg;
    } catch {
      if (body) errorMsg += `: ${body}`;
    }
    throw new Error(errorMsg);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return undefined as unknown as T;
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
  visualizationId: null,
  visualizationStatus: null,
  viewerUrl: null,
  websocketUrl: null,
  stage: 'idle',
  progress: 0,
  currentStep: '',
  error: null,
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
};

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

// ---------- Component ----------

interface Simulation2PageProps {
  initialSessionId?: string | null;
}

export function Simulation2Page({ initialSessionId = null }: Simulation2PageProps = {}) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionListRefreshKey, setSessionListRefreshKey] = useState(0);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [trameFullscreen, setTrameFullscreen] = useState(false);
  const [showInputFile, setShowInputFile] = useState(false);
  const [isEditingInputFile, setIsEditingInputFile] = useState(false);
  const [editedInputFileContent, setEditedInputFileContent] = useState('');
  const [vizField, setVizField] = useState('phase');
  const [vizColormap, setVizColormap] = useState('coolwarm');
  const [vizTimestep, setVizTimestep] = useState(0);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const visualizationTriggeredRef = useRef<boolean>(false);
  const wsRef = useRef<WebSocket | null>(null);
  const wsRetryRef = useRef(0);
  const wsReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsManualCloseRef = useRef(false);
  const lastAssistantNoteRef = useRef<string | null>(null);
  const reportedReadyRef = useRef<string | null>(null);
  const [editableParams, setEditableParams] = useState<EditableParams | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  const [workflow, setWorkflow] = useState<WorkflowState>(INITIAL_WORKFLOW);

  const examplePrompts = [
    "Al-Si 7% 합금의 등축정 응고 시뮬레이션",
    "Al-Mg 5% 고용체 응고 시뮬레이션",
    "Al-Cu 4% 석출 경화 합금 시뮬레이션",
    "Fe-Nd-B 자석 합금 시뮬레이션",
  ];

  // ---------- Server health check ----------
  useEffect(() => {
    const checkServer = async () => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        // Simple connectivity check - try to reach the server
        const res = await fetch(`${PFM_LLM_URL}/api/v1/auth/me`, {
          signal: controller.signal,
          headers: getAuthHeaders(),
        });
        clearTimeout(timeout);
        // 401 means server is reachable (just not authenticated), 200 means fully online
        setServerStatus(res.ok || res.status === 401 ? 'online' : 'offline');
      } catch {
        setServerStatus('offline');
      }
    };
    checkServer();
    const interval = setInterval(checkServer, 30000);
    return () => clearInterval(interval);
  }, []);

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
          simulationType: sim.simulationType,
          alloySystem: sim.alloySystem,
          composition: sim.composition,
          parameters: (sim.parameters as Record<string, unknown>) || {},
          isExecutable: sim.isExecutable,
          missingFields: sim.missingFields || [],
          inputFileContent: null, // input-preview useEffect 가 다시 가져옴
          stage: restoredStage,
          currentStep: STATUS_LABELS[restoredStage] || '',
          error: null,
          events: [],
        }));

        // 5) Status-based follow-up actions
        if (sim.status === 'queued' || sim.status === 'running') {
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
              startJobPollingRef.current(activeJob.jobId, sim.simulationId);
            }
          } catch (jobErr) {
            console.warn('[restore] failed to fetch jobs', jobErr);
          }
        } else if (sim.status === 'completed') {
          await fetchResultsAndVisualizeRef.current(sim.simulationId);
        } else if (sim.status === 'failed') {
          setWorkflow(prev => ({
            ...prev,
            stage: 'failed',
            error: '이전 시뮬레이션이 실패했습니다.',
            currentStep: STATUS_LABELS.failed,
          }));
        }
        // 'draft' / 'ready' → no further action; user edits or submits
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
  }, [initialSessionId, workflow.chatSessionId]);

  // ---------- Session cleanup / reset (Phase 5) ----------
  // 클라이언트 자원만 정리. 시각화 세션 서버 종료(DELETE /visualizations/{id})는 M1 의 영역.
  const cleanupActiveResources = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    visualizationTriggeredRef.current = false;
    lastAssistantNoteRef.current = null;
    reportedReadyRef.current = null;
  }, []);

  // 세션 전환 시 6개 setter + cleanup 을 한 곳으로 묶어 누수/중복 방지.
  const resetSessionState = useCallback(() => {
    cleanupActiveResources();
    setMessages([]);
    setWorkflow(INITIAL_WORKFLOW);
    setError(null);
    setIsLoading(false);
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
    if (!workflow.chatSessionId && messages.length === 0) {
      // 이미 빈 상태 → URL 만 정리
      if (initialSessionId) router.replace('/simulation2');
      return;
    }
    resetSessionState();
    router.replace('/simulation2');
  }, [workflow.chatSessionId, messages.length, initialSessionId, router, resetSessionState]);

  // ---------- Sync editable params from workflow ----------
  useEffect(() => {
    if (workflow.simulationId && !isEditing) {
      if (workflow.alloySystem || workflow.composition) {
        setEditableParams({
          alloySystem: workflow.alloySystem || '',
          composition: workflow.composition || { solutes: {}, solvent: '' },
          gridSize: workflow.parameters.gridSize || [500, 1, 500],
          coolingRate: workflow.parameters.coolingRate ?? 5.0,
          dimension: workflow.parameters.dimension || '2D',
          simulationType: workflow.simulationType || '',
        });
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

  // ---------- Auto-scroll ----------
  useEffect(() => {
    scrollScrollAreaToBottom(scrollAreaRef.current);
  }, [messages, workflow.stage, workflow.events, isLoading]);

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

  // ---------- Announce completion ----------
  useEffect(() => {
    if (workflow.stage === 'ready' && workflow.visualizationId && reportedReadyRef.current !== workflow.visualizationId) {
      reportedReadyRef.current = workflow.visualizationId;
      appendAssistantMessage('시뮬레이션이 완료되었습니다. 위의 시각화 영역에서 결과를 확인하세요.');
    }
  }, [workflow.stage, workflow.visualizationId, appendAssistantMessage]);

  // ---------- Cleanup ----------
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  // ---------- Stop / Cancel ----------
  const stopWorkflow = useCallback(async () => {
    // Cancel running job
    if (workflow.jobId && workflow.jobStatus && !['completed', 'failed', 'cancelled'].includes(workflow.jobStatus)) {
      try {
        await apiRequest(`/api/v1/jobs/${workflow.jobId}/cancel`, { method: 'POST' });
      } catch (err) {
        console.error('Failed to cancel job:', err);
      }
    }
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setWorkflow(prev => ({ ...prev, stage: 'cancelled', currentStep: '사용자에 의해 취소됨' }));
    setIsLoading(false);
  }, [workflow.jobId, workflow.jobStatus]);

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
    try {
      const data = await apiRequest<{ items: { resultId: string; status: string }[] }>(
        `/api/v1/simulations/${simulationId}/results`,
      );
      const completedResult = data.items?.find(r => r.status === 'completed');
      if (completedResult) {
        setWorkflow(prev => ({ ...prev, resultId: completedResult.resultId }));
        await createVisualization(completedResult.resultId);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [createVisualization]);

  // ---------- Fetch results (terminal-state fallback) ----------
  const fetchResultsAndVisualize = useCallback(async (simulationId: string) => {
    try {
      const data = await apiRequest<{ items: { resultId: string; status: string }[] }>(
        `/api/v1/simulations/${simulationId}/results`,
      );
      const completedResult = data.items?.find(r => r.status === 'completed');
      if (completedResult) {
        setWorkflow(prev => ({ ...prev, resultId: completedResult.resultId }));
        await createVisualization(completedResult.resultId);
      } else {
        setWorkflow(prev => ({ ...prev, stage: 'completed', currentStep: '시뮬레이션 완료 (결과 대기 중)' }));
      }
    } catch (err: any) {
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: `결과 조회 실패: ${err.message}`,
      }));
    }
  }, [createVisualization]);

  // ---------- Start job polling ----------
  const startJobPolling = useCallback((jobId: string, simulationId: string) => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    visualizationTriggeredRef.current = false;

    pollIntervalRef.current = setInterval(async () => {
      const status = await pollJobStatus(jobId);
      await fetchJobEvents(jobId);

      if (!visualizationTriggeredRef.current) {
        const triggered = await tryTriggerVisualization(simulationId);
        if (triggered) visualizationTriggeredRef.current = true;
      }

      if (status === 'completed' || status === 'failed' || status === 'cancelled') {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
        if (status === 'completed' && !visualizationTriggeredRef.current) {
          await fetchResultsAndVisualize(simulationId);
        }
        setIsLoading(false);
      }
    }, 3000);
  }, [pollJobStatus, fetchJobEvents, tryTriggerVisualization, fetchResultsAndVisualize]);

  // ---------- Stable refs for restore useEffect (Phase 4) ----------
  // restore useEffect 가 startJobPolling/fetchResultsAndVisualize 를 호출할 때
  // 이 함수들이 재생성될 때마다 effect 가 재실행되면 race + 무한 fetch 발생.
  // ref 로 mirror 하여 의존성 배열에서 제외.
  const startJobPollingRef = useRef(startJobPolling);
  const fetchResultsAndVisualizeRef = useRef(fetchResultsAndVisualize);
  useEffect(() => {
    startJobPollingRef.current = startJobPolling;
    fetchResultsAndVisualizeRef.current = fetchResultsAndVisualize;
  }, [startJobPolling, fetchResultsAndVisualize]);

  // ---------- Submit job ----------
  const submitJob = useCallback(async (simulationId: string) => {
    setWorkflow(prev => ({ ...prev, stage: 'submitting', currentStep: STATUS_LABELS.submitting }));
    try {
      const data = await apiRequest(`/api/v1/simulations/${simulationId}/jobs`, {
        method: 'POST',
        body: JSON.stringify({ autoVisualization: true }),
      });

      setWorkflow(prev => ({
        ...prev,
        jobId: data.jobId,
        jobStatus: data.status,
        stage: 'queued',
        currentStep: STATUS_LABELS.queued,
      }));

      startJobPolling(data.jobId, simulationId);
    } catch (err: any) {
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: `작업 제출 실패: ${err.message}`,
        currentStep: STATUS_LABELS.failed,
      }));
      setIsLoading(false);
    }
  }, [startJobPolling]);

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

  // Connect WS when visualization is active
  useEffect(() => {
    if (workflow.visualizationId && workflow.stage === 'ready') {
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
  }, [workflow.visualizationId, workflow.stage, connectVisualizationWS]);

  // ---------- Control visualization ----------
  const controlVisualization = useCallback(async (params: {
    field?: string;
    colormap?: string;
    viewAngle?: string;
    timestep?: number;
  }) => {
    if (!workflow.visualizationId) return;
    try {
      await apiRequest(`/api/v1/visualizations/${workflow.visualizationId}`, {
        method: 'PATCH',
        body: JSON.stringify(params),
      });
    } catch (err) {
      console.error('Visualization control error:', err);
    }
  }, [workflow.visualizationId]);

  // ---------- Main workflow: send message ----------
  const sendMessage = async (messageContent?: string) => {
    const content = messageContent || input.trim();
    if (!content || isLoading) return;

    lastAssistantNoteRef.current = null;
    setMessages(prev => [...prev, { role: 'user', content, timestamp: new Date() }]);
    setInput('');
    setIsLoading(true);
    setError(null);

    // Reset completion guard
    reportedReadyRef.current = null;

    try {
      let sessionId = workflow.chatSessionId;

      // Step 1: Create chat session if needed
      if (!sessionId) {
        const title = content.slice(0, 200);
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
        }));

        // Step 3: Fetch simulation details to check if executable
        const simDetail = await apiRequest(`/api/v1/simulations/${simId}`);

        setWorkflow(prev => ({
          ...prev,
          simulationTitle: simDetail.title,
          simulationStatus: simDetail.status,
          simulationType: simDetail.simulationType,
          alloySystem: simDetail.alloySystem,
          composition: simDetail.composition,
          parameters: simDetail.parameters || {},
          isExecutable: simDetail.isExecutable,
          missingFields: simDetail.missingFields || [],
          stage: simDetail.isExecutable ? 'draft' : 'chatting',
          currentStep: simDetail.isExecutable
            ? '파라미터가 준비되었습니다. 실행하려면 메시지를 보내거나 아래에서 확인하세요.'
            : `추가 정보가 필요합니다: ${(simDetail.missingFields || []).join(', ')}`,
        }));

        // Auto-submit if executable
        if (simDetail.isExecutable) {
          await submitJob(simId);
          return; // polling will handle the rest
        }
      }

      setIsLoading(false);
    } catch (err: any) {
      const errorMsg = err.message || '요청 처리 중 오류가 발생했습니다.';
      setError(errorMsg);
      setWorkflow(prev => ({ ...prev, stage: 'failed', error: errorMsg, currentStep: STATUS_LABELS.failed }));
      appendAssistantMessage(`요청을 처리하지 못했습니다.\n${errorMsg}`);
      if (errorMsg.includes('Failed to fetch') || errorMsg.includes('NetworkError')) {
        setServerStatus('offline');
      }
      setIsLoading(false);
    }
  };

  // ---------- Update simulation parameters and re-submit ----------
  const updateAndSubmit = useCallback(async (params: EditableParams) => {
    if (!workflow.simulationId) return;
    setIsLoading(true);
    setError(null);

    try {
      const patchBody: Record<string, any> = {
        parameters: {
          simulationType: params.simulationType || undefined,
          alloySystem: params.alloySystem || undefined,
          composition: params.composition,
          coolingRate: params.coolingRate,
          dimension: params.dimension,
          gridSize: params.gridSize,
        },
      };

      const simDetail = await apiRequest(`/api/v1/simulations/${workflow.simulationId}`, {
        method: 'PATCH',
        body: JSON.stringify(patchBody),
      });

      setWorkflow(prev => ({
        ...prev,
        simulationStatus: simDetail.status,
        simulationType: simDetail.simulationType,
        alloySystem: simDetail.alloySystem,
        composition: simDetail.composition,
        parameters: simDetail.parameters || {},
        isExecutable: simDetail.isExecutable,
        missingFields: simDetail.missingFields || [],
        inputFileContent: null,
      }));

      if (simDetail.isExecutable) {
        await submitJob(workflow.simulationId);
      } else {
        appendAssistantMessage(`누락된 필드가 있습니다: ${(simDetail.missingFields || []).join(', ')}`);
        setIsLoading(false);
      }
    } catch (err: any) {
      setError(err.message);
      setWorkflow(prev => ({ ...prev, stage: 'failed', error: err.message }));
      setIsLoading(false);
    }
  }, [workflow.simulationId, submitJob, appendAssistantMessage]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // ---------- Derived state ----------
  const isWorkflowActive = workflow.stage !== 'idle';
  const isVisualizationReady = workflow.stage === 'ready' && workflow.viewerUrl;
  const showVisualization = !!workflow.viewerUrl && ['ready', 'visualizing'].includes(workflow.stage);

  // ---------- Render ----------
  return (
    <div className="container py-4 md:py-8 px-4 max-w-7xl">
      <header className="text-center mb-6 md:mb-8">
        <div className="inline-flex items-center gap-2 px-3 md:px-4 py-1.5 md:py-2 bg-primary/10 rounded-full mb-3 md:mb-4">
          <Sparkles className="h-3 w-3 md:h-4 md:w-4 text-primary" />
          <span className="text-xs md:text-sm font-medium text-primary">AI-Powered Simulation</span>
        </div>
        <h1 className="text-2xl md:text-4xl font-bold tracking-tight text-primary">
          PFM Simulation Assistant
        </h1>
        <p className="text-muted-foreground mt-2 text-sm md:text-lg px-4 md:px-0">
          자연어로 요청하면 AI가 시뮬레이션을 자동 실행하고 3D 결과를 시각화합니다
        </p>
      </header>

      <div className="flex flex-col gap-4 md:gap-6 lg:grid lg:grid-cols-4">
        {/* Sidebar */}
        <div className="relative z-20 lg:col-span-1 space-y-3 md:space-y-4">
          <SessionListCard
            currentSessionId={workflow.chatSessionId}
            onSelect={handleSelectSession}
            onNew={handleNewSession}
            refreshKey={sessionListRefreshKey}
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <Cpu className="h-4 w-4" />
                시뮬레이션 예시
              </CardTitle>
              <CardDescription className="text-xs">
                클릭하면 자동으로 시뮬레이션이 실행됩니다
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {examplePrompts.map((prompt, index) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  className="w-full text-left h-auto py-2 px-3 text-xs whitespace-normal justify-start"
                  onClick={() => sendMessage(prompt)}
                  disabled={isLoading}
                >
                  {prompt}
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">서버 상태</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-center gap-2">
                <div className={`h-2 w-2 rounded-full ${
                  serverStatus === 'online' ? 'bg-green-500 animate-pulse' :
                  serverStatus === 'offline' ? 'bg-red-500' :
                  'bg-yellow-500 animate-pulse'
                }`} />
                <span className="text-xs text-muted-foreground">
                  {serverStatus === 'online' ? 'DGX Spark 연결됨' :
                   serverStatus === 'offline' ? '서버 연결 불가' :
                   '확인 중...'}
                </span>
              </div>
              {workflow.simulationId && (
                <div className="text-xs text-muted-foreground">
                  Simulation: {workflow.simulationTitle || workflow.simulationId}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Editable Parameters Card */}
          {editableParams && (
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm">생성된 파라미터</CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setIsEditing(!isEditing)}
                    title={isEditing ? '편집 취소' : '파라미터 편집'}
                  >
                    <Pencil className={`h-3 w-3 ${isEditing ? 'text-primary' : ''}`} />
                  </Button>
                </div>
                {workflow.missingFields.length > 0 && (
                  <p className="text-[10px] text-amber-500">
                    누락: {workflow.missingFields.join(', ')}
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {isEditing ? (
                  <>
                    <div className="space-y-2">
                      <div>
                        <Label className="text-[10px] text-muted-foreground">합금계</Label>
                        <Input
                          className="h-7 text-xs"
                          value={editableParams.alloySystem}
                          onChange={(e) => setEditableParams({ ...editableParams, alloySystem: e.target.value })}
                        />
                      </div>

                      <div>
                        <Label className="text-[10px] text-muted-foreground">용매 (Solvent)</Label>
                        <Input
                          className="h-7 text-xs"
                          value={editableParams.composition.solvent}
                          onChange={(e) => setEditableParams({
                            ...editableParams,
                            composition: { ...editableParams.composition, solvent: e.target.value.toUpperCase() },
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
                                newSolutes[e.target.value.toUpperCase()] = val;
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
                            const newSolutes = { ...editableParams.composition.solutes, NEW: 0 };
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
                        await updateAndSubmit(editableParams);
                      }}
                    >
                      <RotateCcw className="h-3 w-3 mr-1.5" />
                      {isLoading ? '중단 후 재실행' : '수정사항으로 재실행'}
                    </Button>
                  </>
                ) : (
                  <>
                    {editableParams.alloySystem && (
                      <div className="text-xs"><span className="font-medium">합금계:</span> {editableParams.alloySystem}</div>
                    )}
                    {Object.keys(editableParams.composition.solutes).length > 0 && (
                      <div className="text-xs">
                        <span className="font-medium">조성:</span>{' '}
                        {editableParams.composition.solvent && (
                          <span className="inline-block bg-muted rounded px-1.5 py-0.5 mr-1 mt-0.5">
                            {editableParams.composition.solvent} (solvent)
                          </span>
                        )}
                        {Object.entries(editableParams.composition.solutes).map(([el, wt]) => (
                          <span key={el} className="inline-block bg-muted rounded px-1.5 py-0.5 mr-1 mt-0.5">
                            {el}: {wt < 1 ? (wt * 100).toFixed(1) : wt}%
                          </span>
                        ))}
                      </div>
                    )}
                    {editableParams.coolingRate !== 0 && (
                      <div className="text-xs"><span className="font-medium">냉각속도:</span> {editableParams.coolingRate} K/s</div>
                    )}
                    <div className="text-xs"><span className="font-medium">격자:</span> {editableParams.gridSize.join(' x ')}</div>
                    <div className="text-xs"><span className="font-medium">차원:</span> {editableParams.dimension}</div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* Generated Input File */}
          {workflow.inputFileContent && (
            <Card className="relative z-20">
              <CardHeader className="relative cursor-pointer pb-2" onClick={() => setShowInputFile(!showInputFile)}>
                <div className="flex items-center justify-between gap-3">
                  <CardTitle className="min-w-0 text-sm">
                    <span className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      <span>AA_PFM_input.TXT</span>
                      {isEditingInputFile && <span className="text-[10px] font-normal text-orange-500">(편집 중)</span>}
                    </span>
                  </CardTitle>
                  <div className="relative z-30 flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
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
                      <Download className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={(e) => {
                        e.stopPropagation();
                        const content = isEditingInputFile ? editedInputFileContent : (workflow.inputFileContent || '');
                        navigator.clipboard.writeText(content);
                      }}
                      title="클립보드에 복사"
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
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
                      <Pencil className={`h-3 w-3 ${isEditingInputFile ? 'text-orange-500' : ''}`} />
                    </Button>
                    {showInputFile ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </div>
                </div>
              </CardHeader>
              {showInputFile && (
                <CardContent className="pt-0 space-y-2">
                  {isEditingInputFile ? (
                    <>
                      <textarea
                        className="w-full text-[10px] leading-tight bg-muted/50 rounded p-2 overflow-auto min-h-[400px] whitespace-pre font-mono border border-orange-300 focus:border-orange-500 focus:outline-none resize-y"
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
                    <pre className="text-[9px] leading-tight bg-muted/50 rounded p-2 overflow-auto max-h-[400px] whitespace-pre font-mono">
                      {workflow.inputFileContent}
                    </pre>
                  )}
                </CardContent>
              )}
            </Card>
          )}
        </div>

        {/* Main area */}
        <div className="relative z-0 lg:col-span-3 space-y-3 md:space-y-4">
          {/* Workflow progress card */}
          {isWorkflowActive && (
            <Card>
              <CardContent className="py-3 md:py-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs md:text-sm font-medium">{workflow.currentStep}</span>
                  {isLoading && (
                    <Button variant="ghost" size="sm" onClick={stopWorkflow} className="h-8">
                      <StopCircle className="h-3 w-3 md:h-4 md:w-4 mr-1" />
                      중단
                    </Button>
                  )}
                </div>

                {/* Stage stepper */}
                <div className="overflow-x-auto -mx-2 px-2 mb-3">
                  <div className="flex items-center gap-1 min-w-max md:min-w-0">
                    {WORKFLOW_STAGES.map((stage, idx) => (
                      <React.Fragment key={stage.key}>
                        <div className="flex items-center gap-1.5">
                          <StageIcon stage={stage} currentStage={workflow.stage} />
                          <span className={`text-[10px] md:text-xs whitespace-nowrap ${
                            getStageIndex(workflow.stage) >= idx
                              ? 'text-foreground font-medium'
                              : 'text-muted-foreground/50'
                          }`}>
                            {stage.label}
                          </span>
                        </div>
                        {idx < WORKFLOW_STAGES.length - 1 && (
                          <div className={`flex-1 h-px mx-1 min-w-[20px] md:min-w-0 ${
                            getStageIndex(workflow.stage) > idx ? 'bg-green-500' : 'bg-muted'
                          }`} />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Progress bar for running stage */}
                {(workflow.stage === 'running' || workflow.stage === 'queued') && (
                  <div className="space-y-1">
                    <Progress value={workflow.progress * 100} className="h-2" />
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>시뮬레이션 진행률</span>
                      <span>{Math.round(workflow.progress * 100)}%</span>
                    </div>
                  </div>
                )}

                {/* Error display */}
                {workflow.stage === 'failed' && workflow.error && (
                  <Alert variant="destructive" className="mt-2">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>오류</AlertTitle>
                    <AlertDescription className="text-xs">{workflow.error}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          )}

          {/* Visualization */}
          {showVisualization && (
            <Card className={trameFullscreen ? 'fixed inset-2 md:inset-4 z-50' : ''}>
              <CardHeader className="py-2 md:py-3 border-b flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <CardTitle className="text-xs md:text-sm flex items-center gap-2">
                  <Eye className="h-3 w-3 md:h-4 md:w-4 text-primary" />
                  <span className="hidden sm:inline">PFM 시뮬레이션 결과 (ParaView Trame)</span>
                  <span className="sm:hidden">시뮬레이션 결과</span>
                </CardTitle>
                <div className="flex items-center gap-1.5 md:gap-2 w-full sm:w-auto">
                  {workflow.fieldsAvailable.length > 0 && (
                    <div className="flex items-center gap-1">
                      <Layers className="h-3 w-3 text-muted-foreground hidden sm:block" />
                      <select
                        value={vizField}
                        onChange={(e) => {
                          setVizField(e.target.value);
                          controlVisualization({ field: e.target.value });
                        }}
                        className="text-[10px] md:text-xs border rounded px-2 py-1.5 md:py-1 bg-background flex-1 sm:flex-none min-h-[32px] md:min-h-0"
                      >
                        {workflow.fieldsAvailable.map(f => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <Palette className="h-3 w-3 text-muted-foreground hidden sm:block" />
                    <select
                      value={vizColormap}
                      onChange={(e) => {
                        setVizColormap(e.target.value);
                        controlVisualization({ colormap: e.target.value });
                      }}
                      className="text-[10px] md:text-xs border rounded px-2 py-1.5 md:py-1 bg-background flex-1 sm:flex-none min-h-[32px] md:min-h-0"
                    >
                      <option value="coolwarm">Coolwarm</option>
                      <option value="viridis">Viridis</option>
                      <option value="jet">Jet</option>
                      <option value="grayscale">Grayscale</option>
                    </select>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 md:h-7 md:w-7 flex-shrink-0"
                    onClick={() => setTrameFullscreen(!trameFullscreen)}
                  >
                    {trameFullscreen ? <Minimize2 className="h-3 w-3 md:h-4 md:w-4" /> : <Maximize2 className="h-3 w-3 md:h-4 md:w-4" />}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {workflow.viewerUrl ? (
                  <iframe
                    src={workflow.viewerUrl}
                    className={`w-full border-0 ${trameFullscreen ? 'h-[calc(100vh-6rem)] md:h-[calc(100vh-8rem)]' : 'h-[300px] sm:h-[400px] md:h-[500px]'}`}
                    allow="autoplay; fullscreen"
                    sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                  />
                ) : (
                  <div className={`w-full flex items-center justify-center bg-muted/20 ${trameFullscreen ? 'h-[calc(100vh-6rem)] md:h-[calc(100vh-8rem)]' : 'h-[300px] sm:h-[400px] md:h-[500px]'}`}>
                    <div className="text-center text-muted-foreground">
                      <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                      <p className="text-xs">시각화 준비 중...</p>
                    </div>
                  </div>
                )}
                {/* Timestep slider */}
                {workflow.totalTimesteps > 0 && (
                  <div className="px-3 md:px-4 py-2 border-t space-y-1">
                    <div className="flex items-center gap-2 md:gap-3">
                      <Clock className="h-3 w-3 md:h-4 md:w-4 text-muted-foreground flex-shrink-0" />
                      <input
                        type="range"
                        min={0}
                        max={workflow.totalTimesteps}
                        value={vizTimestep}
                        onChange={(e) => {
                          const ts = parseInt(e.target.value);
                          setVizTimestep(ts);
                          controlVisualization({ timestep: ts });
                        }}
                        className="flex-1 h-8 md:h-auto"
                      />
                      <span className="text-[10px] md:text-xs text-muted-foreground w-16 md:w-20 text-right flex-shrink-0">
                        {vizTimestep} / {workflow.totalTimesteps}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Chat / Input area */}
          <Card className={`flex min-h-0 flex-col ${showVisualization ? 'h-[250px] md:h-[250px]' : 'h-[400px] md:h-[500px]'}`}>
            <CardHeader className="border-b py-2 md:py-3">
              <CardTitle className="text-xs md:text-sm flex items-center gap-2">
                <Bot className="h-3 w-3 md:h-4 md:w-4 text-primary" />
                시뮬레이션 요청
              </CardTitle>
            </CardHeader>

            <CardContent className="flex min-h-0 flex-1 flex-col p-0">
              <ScrollArea className="min-h-0 flex-1 p-3 md:p-4" ref={scrollAreaRef}>
                {messages.length === 0 && !isWorkflowActive ? (
                  <div className="h-full flex items-center justify-center text-center text-muted-foreground px-4">
                    <div>
                      <Bot className="h-8 w-8 md:h-10 md:w-10 mx-auto mb-2 md:mb-3 opacity-50" />
                      <p className="font-medium text-sm md:text-base">PFM Simulation Assistant</p>
                      <p className="text-[10px] md:text-xs mt-1">
                        시뮬레이션하고 싶은 합금과 조건을 자연어로 입력하세요.<br />
                        AI가 자동으로 파라미터를 생성하고 시뮬레이션을 실행합니다.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 md:space-y-3">
                    {messages.map((msg, index) => {
                      if (msg.role === 'system') {
                        return (
                          <div
                            key={index}
                            className="text-[11px] text-muted-foreground italic text-center py-1.5 px-3"
                          >
                            {typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)}
                          </div>
                        );
                      }
                      return (
                        <div key={index} className={`flex gap-2 md:gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                          {msg.role === 'assistant' && (
                            <div className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                              <Bot className="h-3 w-3 md:h-3.5 md:w-3.5 text-primary" />
                            </div>
                          )}
                          <div className={`rounded-lg px-3 md:px-4 py-2 ${
                            msg.role === 'user'
                              ? 'max-w-[85%] bg-primary text-primary-foreground'
                              : 'max-w-[92%] border bg-muted'
                          }`}>
                            <p className="break-words whitespace-pre-wrap text-xs md:text-sm">{typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)}</p>
                            <span className="text-[9px] md:text-[10px] opacity-60 mt-1 block">
                              {msg.timestamp.toLocaleTimeString()}
                            </span>
                          </div>
                          {msg.role === 'user' && (
                            <div className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                              <User className="h-3 w-3 md:h-3.5 md:w-3.5 text-primary-foreground" />
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Job event log */}
                    {workflow.events.length > 0 && (
                      <div className="flex gap-2 md:gap-3 justify-start">
                        <div className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <Bot className="h-3 w-3 md:h-3.5 md:w-3.5 text-primary" />
                        </div>
                        <div className="max-w-[85%] rounded-lg px-3 md:px-4 py-2 bg-muted">
                          <div className="space-y-1">
                            {workflow.events.slice(-5).map((evt, i) => {
                              const isFailed = evt.type?.toLowerCase().includes('fail');
                              return (
                                <div key={i} className="text-[10px] md:text-xs text-muted-foreground flex items-center gap-1.5 md:gap-2">
                                  {isFailed
                                    ? <AlertCircle className="h-2.5 w-2.5 md:h-3 md:w-3 text-red-500 flex-shrink-0" />
                                    : <CheckCircle2 className="h-2.5 w-2.5 md:h-3 md:w-3 text-green-500 flex-shrink-0" />
                                  }
                                  <span className={`break-words ${isFailed ? 'text-red-500' : ''}`}>{typeof evt.message === 'string' ? evt.message : JSON.stringify(evt.message)}</span>
                                </div>
                              );
                            })}
                            {isLoading && (
                              <div className="text-[10px] md:text-xs text-primary flex items-center gap-1.5 md:gap-2">
                                <Loader2 className="h-2.5 w-2.5 md:h-3 md:w-3 animate-spin flex-shrink-0" />
                                <span className="break-words">{workflow.currentStep}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Missing fields notice */}
                    {workflow.missingFields.length > 0 && workflow.stage === 'chatting' && (
                      <div className="flex gap-2 md:gap-3 justify-start">
                        <div className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-amber-500/10 flex items-center justify-center flex-shrink-0">
                          <HelpCircle className="h-3 w-3 md:h-3.5 md:w-3.5 text-amber-500" />
                        </div>
                        <div className="max-w-[85%] rounded-lg px-3 md:px-4 py-2.5 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
                          <p className="text-[10px] md:text-xs font-medium text-amber-700 dark:text-amber-400 mb-2">
                            추가 정보가 필요합니다
                          </p>
                          <p className="text-[10px] md:text-xs text-amber-800 dark:text-amber-300">
                            누락된 필드: {workflow.missingFields.join(', ')}
                          </p>
                          <p className="mt-2 text-[9px] md:text-[10px] text-amber-500 dark:text-amber-600">
                            아래 입력창에 추가 정보를 입력해주세요.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Completion */}
                    {workflow.stage === 'ready' && (
                      <div className="flex gap-2 md:gap-3 justify-start">
                        <div className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-green-500/10 flex items-center justify-center flex-shrink-0">
                          <CheckCircle2 className="h-3 w-3 md:h-3.5 md:w-3.5 text-green-500" />
                        </div>
                        <div className="max-w-[85%] rounded-lg px-3 md:px-4 py-2 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800">
                          <p className="text-[10px] md:text-xs font-medium text-green-700 dark:text-green-400 mb-1">시뮬레이션 완료!</p>
                          <p className="text-[10px] md:text-xs text-muted-foreground">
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
              <div className="border-t p-2 md:p-3">
                <div className="flex gap-2">
                  <Textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="시뮬레이션할 합금과 조건을 입력하세요 (예: Al-Si 7% 합금 등축정 응고)"
                    className="min-h-[56px] md:min-h-[50px] resize-none text-xs md:text-sm"
                    disabled={isLoading}
                  />
                  {isLoading ? (
                    <Button
                      onClick={stopWorkflow}
                      variant="destructive"
                      size="icon"
                      className="h-[56px] w-[56px] md:h-[50px] md:w-[50px] flex-shrink-0"
                    >
                      <StopCircle className="h-5 w-5 md:h-5 md:w-5" />
                    </Button>
                  ) : (
                    <Button
                      onClick={() => sendMessage()}
                      disabled={!input.trim()}
                      size="icon"
                      className="h-[56px] w-[56px] md:h-[50px] md:w-[50px] flex-shrink-0"
                    >
                      <Play className="h-5 w-5 md:h-5 md:w-5" />
                    </Button>
                  )}
                </div>
                <p className="text-[9px] md:text-[10px] text-muted-foreground mt-1.5 text-center">
                  LLM + Lab Cluster PFM + ParaView Trame
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
