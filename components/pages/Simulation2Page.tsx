'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Send, Bot, User, Loader2, Sparkles, Cpu, StopCircle,
  CheckCircle2, Circle, Play, Eye, AlertCircle, Maximize2, Minimize2,
  Palette, Layers, Clock, FileText, Copy, ChevronDown, ChevronUp,
  Pencil, RotateCcw, Download, Plus, Trash2, HelpCircle
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

const PFM_LLM_URL = process.env.NEXT_PUBLIC_PFM_LLM_URL || 'https://pfm.cmsl-kookmin.com';

// Pipeline status types matching backend PipelineStatus enum
type PipelineStatus =
  | 'idle' | 'pending' | 'parsing' | 'needs_clarification' | 'recommending' | 'creating'
  | 'queued' | 'running' | 'completed' | 'visualizing' | 'ready' | 'failed' | 'cancelled'
  | 'awaiting_approval';

interface PipelineEvent {
  timestamp: string;
  status: string;
  message: string;
  data?: any;
}

interface PipelineState {
  pipelineId: string | null;
  status: PipelineStatus;
  progress: number;
  currentStep: string;
  parsedRequest: any;
  simulationId: string | null;
  simulationName: string | null;
  viewerUrl: string | null;
  sessionId: string | null;
  events: PipelineEvent[];
  error: string | null;
  report: string | null;
  fieldsAvailable: string[];
  totalTimesteps: number;
  currentFrame: string | null;  // base64 PNG frame during running
  currentFrameTimestep: number;
  inputFileContent: string | null;
  conversationId: string | null;
  clarificationQuestions: string[];
}

interface UserMessage {
  content: string;
  timestamp: Date;
}

interface EditableParams {
  alloy_system: string;
  composition: Record<string, number>;
  grid_size: [number, number, number];
  cooling_rate: number;
  temperature_gradient: number;
  mpi_processes: number;
  simulation_name: string;
}

function extractEditableParams(pipeline: PipelineState): EditableParams | null {
  const fp = pipeline.parsedRequest;
  if (!fp) return null;
  return {
    alloy_system: fp.alloy_system || '',
    composition: fp.composition || {},
    grid_size: fp.grid_size || [120, 1, 120],
    cooling_rate: fp.cooling_rate ?? 5.0,
    temperature_gradient: fp.temperature_gradient ?? 5000.0,
    mpi_processes: fp.mpi_processes ?? 25,
    simulation_name: fp.simulation_name || '',
  };
}

function paramsToPrompt(params: EditableParams): string {
  const elements = Object.entries(params.composition)
    .map(([el, wt]) => `${el} ${(typeof wt === 'number' && wt < 1 ? wt * 100 : wt).toFixed(1)}%`)
    .join(', ');
  const parts = [
    `${params.alloy_system} 합금 (${elements}) 시뮬레이션`,
    `냉각속도 ${params.cooling_rate} K/s`,
    `온도구배 ${params.temperature_gradient} K/m`,
    `격자 ${params.grid_size.join('x')}`,
    `MPI ${params.mpi_processes}개 프로세스`,
  ];
  if (params.simulation_name) parts.push(`시뮬레이션 이름: ${params.simulation_name}`);
  return parts.join('. ');
}

const PIPELINE_STAGES: { key: PipelineStatus; label: string; icon: string }[] = [
  { key: 'parsing', label: 'AI 분석', icon: 'brain' },
  { key: 'needs_clarification', label: '추가 정보 확인', icon: 'help' },
  { key: 'recommending', label: '파라미터 최적화', icon: 'sparkle' },
  { key: 'awaiting_approval', label: '입력 파일 확인', icon: 'check' },
  { key: 'creating', label: '시뮬레이션 생성', icon: 'server' },
  { key: 'running', label: '시뮬레이션 실행', icon: 'play' },
  { key: 'visualizing', label: '시각화 준비', icon: 'eye' },
  { key: 'ready', label: '완료', icon: 'check' },
];

const STATUS_LABELS: Record<string, string> = {
  idle: '대기 중',
  pending: '파이프라인 시작...',
  parsing: 'LLM이 요청을 분석 중...',
  needs_clarification: '추가 정보가 필요합니다',
  recommending: '최적 파라미터를 추천 중...',
  awaiting_approval: '입력 파일이 생성되었습니다. 확인 후 실행해주세요.',
  creating: '랩 클러스터에 시뮬레이션 생성 중...',
  queued: '시뮬레이션 대기 중...',
  running: '시뮬레이션 실행 중...',
  completed: '시뮬레이션 완료',
  visualizing: 'ParaView Trame 시각화 생성 중...',
  ready: '시각화 준비 완료!',
  failed: '오류 발생',
  cancelled: '취소됨',
};

function getStageIndex(status: PipelineStatus): number {
  const idx = PIPELINE_STAGES.findIndex(s => s.key === status);
  if (status === 'queued') return PIPELINE_STAGES.findIndex(s => s.key === 'running');
  if (status === 'completed') return PIPELINE_STAGES.findIndex(s => s.key === 'visualizing');
  if (status === 'failed') return PIPELINE_STAGES.findIndex(s => s.key === 'running');
  return idx;
}

function StageIcon({ stage, currentStatus }: { stage: typeof PIPELINE_STAGES[0]; currentStatus: PipelineStatus }) {
  const stageIdx = PIPELINE_STAGES.findIndex(s => s.key === stage.key);
  const currentIdx = getStageIndex(currentStatus);
  const isCompleted = currentIdx > stageIdx;
  const isCurrent = currentIdx === stageIdx;
  const isFailed = currentStatus === 'failed';

  if (isCompleted) return <CheckCircle2 className="h-4 w-4 text-green-500" />;
  if (isCurrent && isFailed) return <AlertCircle className="h-4 w-4 text-red-500" />;
  if (isCurrent) return <Loader2 className="h-4 w-4 text-primary animate-spin" />;
  return <Circle className="h-4 w-4 text-muted-foreground/40" />;
}

export function Simulation2Page() {
  const { t } = useLanguage();
  const [userMessages, setUserMessages] = useState<UserMessage[]>([]);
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
  const abortControllerRef = useRef<AbortController | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [liveFrame, setLiveFrame] = useState(0);
  const [isLiveStreaming, setIsLiveStreaming] = useState(false);
  const [editableParams, setEditableParams] = useState<EditableParams | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [awaitingClarification, setAwaitingClarification] = useState(false);

  const [pipeline, setPipeline] = useState<PipelineState>({
    pipelineId: null,
    status: 'idle',
    progress: 0,
    currentStep: '',
    parsedRequest: null,
    simulationId: null,
    simulationName: null,
    viewerUrl: null,
    sessionId: null,
    events: [],
    error: null,
    report: null,
    fieldsAvailable: [],
    totalTimesteps: 0,
    currentFrame: null,
    currentFrameTimestep: 0,
    inputFileContent: null,
    conversationId: null,
    clarificationQuestions: [],
  });

  const examplePrompts = [
    "Al-Si 7% 합금의 등축정 응고 시뮬레이션",
    "Al-Mg 5% 고용체 응고 시뮬레이션",
    "Al-Cu 4% 석출 경화 합금 시뮬레이션",
    "Fe-Nd-B 자석 합금 시뮬레이션",
  ];

  // Server health check
  useEffect(() => {
    const checkServer = async () => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(`${PFM_LLM_URL}/api/v1/health`, { signal: controller.signal });
        clearTimeout(timeout);
        setServerStatus(res.ok ? 'online' : 'offline');
      } catch {
        setServerStatus('offline');
      }
    };
    checkServer();
    const interval = setInterval(checkServer, 30000);
    return () => clearInterval(interval);
  }, []);

  // Sync editableParams when parsedRequest arrives (only when not actively editing)
  useEffect(() => {
    if (pipeline.parsedRequest && !isEditing) {
      setEditableParams(extractEditableParams(pipeline));
    }
  }, [pipeline.parsedRequest, isEditing]);

  // Fetch input file content from API when simulation is ready but inputFileContent is missing
  useEffect(() => {
    if (!pipeline.simulationId || pipeline.inputFileContent) return;
    if (!["running", "visualizing", "ready", "completed"].includes(pipeline.status)) return;

    let cancelled = false;
    let attempt = 0;
    const MAX_RETRIES = 3;
    const RETRY_DELAY = 3000;

    const fetchInputFile = async () => {
      while (attempt < MAX_RETRIES && !cancelled) {
        try {
          const res = await fetch(
            `${PFM_LLM_URL}/api/v1/simulation/${pipeline.simulationId}/input-file`
          );
          if (res.ok) {
            const data = await res.json();
            if (!cancelled && data && typeof data.content === 'string') {
              setPipeline(prev => ({ ...prev, inputFileContent: data.content }));
            }
            }
            return;
          }
          if (res.status === 404) {
            attempt++;
            if (attempt < MAX_RETRIES) {
              await new Promise(r => setTimeout(r, RETRY_DELAY));
            }
            continue;
          }
          return;
        } catch {
          return;
        }
      }
    };

    fetchInputFile();
    return () => { cancelled = true; };
  }, [pipeline.simulationId, pipeline.status, pipeline.inputFileContent]);

  // Auto-scroll
  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [userMessages, pipeline.status, pipeline.events]);

  const stopPipeline = useCallback(() => {
    if (pipeline.pipelineId) {
      fetch(`${PFM_LLM_URL}/api/v1/pipeline/${pipeline.pipelineId}`, {
        method: 'DELETE',
      }).catch(err => console.error('Failed to delete pipeline:', err));
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, [pipeline.pipelineId]);

  // WebSocket for real-time pipeline updates
  const connectPipelineWebSocket = useCallback((pipelineId: string) => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    const wsProtocol = PFM_LLM_URL.startsWith('https') ? 'wss' : 'ws';
    const wsHost = PFM_LLM_URL.replace(/^https?:\/\//, '');
    const wsUrl = `${wsProtocol}://${wsHost}/api/v1/ws/pipeline/${pipelineId}`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsLiveStreaming(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          // Handle pipeline_update messages from backend
          if (msg.type === 'pipeline_update' && msg.data) {
            const data = msg.data;

            // Handle real-time frame data (base64 PNG)
            if (data.type === 'frame' && data.frame_base64) {
              setPipeline(prev => ({
                ...prev,
                currentFrame: data.frame_base64,
                currentFrameTimestep: data.timestep || 0,
                totalTimesteps: data.total_timesteps || prev.totalTimesteps,
                fieldsAvailable: data.fields_available || prev.fieldsAvailable,
                sessionId: data.session_id || prev.sessionId,
              }));
              setLiveFrame(data.timestep || 0);
            }

            if (data.progress !== undefined) {
              const timestep = typeof data.progress === 'number'
                ? Math.round(data.progress * (data.total_timesteps || pipeline.totalTimesteps || 100))
                : 0;
              setLiveFrame(timestep);
              if (data.total_timesteps) {
                setPipeline(prev => ({ ...prev, totalTimesteps: data.total_timesteps }));
              }
            }
            if (data.viewer_url) {
              setPipeline(prev => ({
                ...prev,
                viewerUrl: data.viewer_url || prev.viewerUrl,
                sessionId: data.session_id || data.visualization_session_id || prev.sessionId,
                fieldsAvailable: data.fields_available || prev.fieldsAvailable,
              }));
            }
            if (data.status === 'completed' || data.status === 'failed') {
              setIsLiveStreaming(false);
            }
          }

          // Also handle direct frame messages for forward compatibility
          if (msg.type === 'frame' && msg.frame_base64) {
            setPipeline(prev => ({
              ...prev,
              currentFrame: msg.frame_base64,
              currentFrameTimestep: msg.timestep || 0,
              totalTimesteps: msg.total_timesteps || prev.totalTimesteps,
            }));
            setLiveFrame(msg.timestep ?? 0);
          } else if (msg.type === 'frame' || msg.timestep !== undefined) {
            setLiveFrame(msg.timestep ?? msg.current_frame ?? 0);
            if (msg.total_timesteps) {
              setPipeline(prev => ({ ...prev, totalTimesteps: msg.total_timesteps }));
            }
          }
          if (msg.type === 'viewer_ready' || msg.viewer_url) {
            setPipeline(prev => ({
              ...prev,
              viewerUrl: msg.viewer_url || prev.viewerUrl,
              sessionId: msg.session_id || msg.visualization_session_id || prev.sessionId,
              fieldsAvailable: msg.fields_available || prev.fieldsAvailable,
            }));
          }
          if (msg.type === 'complete' || msg.type === 'done') {
            setIsLiveStreaming(false);
          }
        } catch {
          // Skip malformed messages
        }
      };

      ws.onclose = () => {
        setIsLiveStreaming(false);
        wsRef.current = null;
      };

      ws.onerror = () => {
        console.warn('[PFM] Pipeline WebSocket failed, relying on SSE-only mode');
        setIsLiveStreaming(false);
      };
    } catch {
      console.warn('[PFM] Failed to create pipeline WebSocket');
    }
  }, [pipeline.totalTimesteps]);

  // Connect WebSocket when pipeline starts running
  useEffect(() => {
    if (pipeline.pipelineId && ['running', 'queued'].includes(pipeline.status)) {
      connectPipelineWebSocket(pipeline.pipelineId);
    }
    if (['ready', 'completed', 'failed', 'cancelled', 'idle'].includes(pipeline.status)) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setIsLiveStreaming(false);
    }
  }, [pipeline.pipelineId, pipeline.status, connectPipelineWebSocket]);

  // Cleanup WebSocket on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Sync vizTimestep with liveFrame during live streaming
  useEffect(() => {
    if (isLiveStreaming && liveFrame > 0) {
      setVizTimestep(liveFrame);
    }
  }, [isLiveStreaming, liveFrame]);

  // Transform viewer_url from backend (localhost:18003) to proxied URL
  const getTrameUrl = useCallback((backendViewerUrl: string) => {
    if (!backendViewerUrl) return null;
    return backendViewerUrl.replace(/https?:\/\/[^/]+/, `${PFM_LLM_URL}/trame`);
  }, []);

  // Control visualization (field, colormap, timestep)
  const controlVisualization = useCallback(async (action: string, value: any) => {
    if (!pipeline.sessionId) return;
    try {
      await fetch(`${PFM_LLM_URL}/api/v1/visualization/${pipeline.sessionId}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, value }),
      });
    } catch (err) {
      console.error('Visualization control error:', err);
    }
  }, [pipeline.sessionId]);

  const startPipeline = async (prompt: string) => {
    setIsLoading(true);
    setError(null);

    // Close existing WebSocket before starting new pipeline
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setLiveFrame(0);
    setIsLiveStreaming(false);
    setVizTimestep(0);

    setPipeline(prev => ({
      ...prev,
      pipelineId: null,
      status: 'pending',
      progress: 0,
      currentStep: STATUS_LABELS.pending,
      parsedRequest: null,
      simulationId: null,
      simulationName: null,
      viewerUrl: null,
      sessionId: null,
      events: [],
      error: null,
      report: null,
      fieldsAvailable: [],
      totalTimesteps: 0,
      currentFrame: null,
      currentFrameTimestep: 0,
      inputFileContent: null,
    }));

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch(`${PFM_LLM_URL}/api/v1/pipeline/start/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          auto_visualize: true,
          wait_for_completion: true,
          timeout: 3600,
          auto_execute: false,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`서버 오류 (${response.status}): ${errText || response.statusText}`);
      }

      setServerStatus('online');

      const reader = response.body?.getReader();
      if (!reader) throw new Error('스트리밍을 시작할 수 없습니다.');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          const data = trimmed.slice(6);
          if (data === '[DONE]') break;

          try {
            const update = JSON.parse(data);

            // Handle clarification request — pause pipeline and ask user
            if (update.status === 'needs_clarification') {
              setPipeline(prev => ({
                ...prev,
                status: 'needs_clarification',
                conversationId: update.conversation_id || null,
                clarificationQuestions: update.clarification_questions || [],
                parsedRequest: update.partial_parsed || prev.parsedRequest,
                currentStep: '추가 정보가 필요합니다',
              }));
              setAwaitingClarification(true);
              setIsLoading(false);
              return; // Stop SSE processing — pipeline is paused
            }

            // Handle awaiting_approval — pause pipeline for user to review input file
            if (update.status === 'awaiting_approval') {
              setPipeline(prev => ({
                ...prev,
                pipelineId: update.pipeline_id || prev.pipelineId,
                status: 'awaiting_approval',
                parsedRequest: update.parsed_request || prev.parsedRequest,
                inputFileContent: update.input_file_content ?? prev.inputFileContent,
                currentStep: STATUS_LABELS['awaiting_approval'],
                events: update.events || prev.events,
              }));
              setShowInputFile(true);
              setIsLoading(false);
              return; // Stop SSE processing — pipeline paused for approval
            }

            setPipeline(prev => {
              // The pipeline-level status is always 'completed' at the end, even when the
              // simulation itself failed. Use multiple detection strategies:
              // 1. events array contains a 'failed' status event
              // 2. update.simulation_status === 'failed' (direct field)
              // 3. update.message indicates simulation failure (message-based)
              const eventsHaveFailure = (update.events || []).some(
                (e: any) => e.status?.toLowerCase().includes('fail') || e.status === 'error'
              );
              const directFailureSignal =
                update.simulation_status === 'failed' ||
                (update.message?.toLowerCase() || '').includes('simulation failed') ||
                (update.message?.toLowerCase() || '').includes('process terminated');
              const isFailure =
                prev.status === 'failed' ||
                directFailureSignal ||
                (eventsHaveFailure && update.status === 'completed');
              const nextStatus: PipelineStatus = isFailure
                ? 'failed'
                : (update.status ? update.status as PipelineStatus : prev.status);
              return {
                ...prev,
                pipelineId: update.pipeline_id || prev.pipelineId,
                status: nextStatus,
                progress: update.progress != null ? update.progress : prev.progress,
                currentStep: isFailure ? STATUS_LABELS['failed'] : (STATUS_LABELS[update.status] || update.message || prev.currentStep),
                parsedRequest: update.parsed_request || prev.parsedRequest,
                simulationId: update.simulation_id || prev.simulationId,
                simulationName: update.simulation_name || prev.simulationName,
                viewerUrl: update.viewer_url || prev.viewerUrl,
                sessionId: update.visualization_session_id || prev.sessionId,
                events: update.events || prev.events,
                error: update.error || prev.error,
                report: update.report || prev.report,
                fieldsAvailable: update.fields_available || prev.fieldsAvailable,
                totalTimesteps: update.total_timesteps || prev.totalTimesteps,
                inputFileContent: update.input_file_content ?? prev.inputFileContent,
              };
            });
          } catch {
            // Skip malformed SSE
          }
        }
      }
    } catch (err: any) {
      // Only update state if this controller is still the active one (prevent race on resubmit)
      if (abortControllerRef.current === controller) {
        if (err.name === 'AbortError') {
          setPipeline(prev => ({ ...prev, status: 'cancelled', currentStep: '사용자에 의해 취소됨' }));
        } else {
          const errorMsg = err.message || '파이프라인 실행 중 오류가 발생했습니다.';
          setError(errorMsg);
          setPipeline(prev => ({ ...prev, status: 'failed', error: errorMsg, currentStep: errorMsg }));
          if (errorMsg.includes('Failed to fetch') || errorMsg.includes('NetworkError')) {
            setServerStatus('offline');
          }
        }
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
        abortControllerRef.current = null;
      }
    }
  };

  // If SSE streaming isn't available, fall back to polling
  const pollPipelineStatus = useCallback(async (pipelineId: string) => {
    try {
      const res = await fetch(`${PFM_LLM_URL}/api/v1/pipeline/${pipelineId}`);
      if (res.ok) {
        const data = await res.json();
        setPipeline(prev => {
          const pollEventsHaveFailure = (data.events || []).some(
            (e: any) => e.status?.toLowerCase().includes('fail') || e.status === 'error'
          );
          const pollDirectFailure =
            data.simulation_status === 'failed' ||
            (data.message?.toLowerCase() || '').includes('simulation failed');
          const pollIsFailure =
            prev.status === 'failed' ||
            pollDirectFailure ||
            (pollEventsHaveFailure && data.status === 'completed');
          const nextStatus: PipelineStatus = pollIsFailure
            ? 'failed'
            : (data.status ? data.status as PipelineStatus : prev.status);
          return {
            ...prev,
            status: nextStatus,
            progress: data.progress != null ? data.progress : prev.progress,
            currentStep: pollIsFailure ? STATUS_LABELS['failed'] : (STATUS_LABELS[data.status] || prev.currentStep),
            parsedRequest: data.parsed_request || prev.parsedRequest,
            simulationId: data.simulation_id || prev.simulationId,
            simulationName: data.simulation_name || prev.simulationName,
            viewerUrl: data.viewer_url || prev.viewerUrl,
            sessionId: data.visualization_session_id || prev.sessionId,
            events: data.events || prev.events,
            error: data.error || prev.error,
            report: data.report || prev.report,
            inputFileContent: data.input_file_content ?? prev.inputFileContent,
          };
        });
        return data.status;
      }
    } catch {}
    return null;
  }, []);

  // Fallback: start pipeline without streaming, then poll
  const startPipelineFallback = useCallback(async (prompt: string) => {
    setIsLoading(true);
    setError(null);
    setPipeline(prev => ({
      ...prev,
      pipelineId: null,
      status: 'pending',
      progress: 0,
      currentStep: STATUS_LABELS.pending,
      parsedRequest: null,
      simulationId: null,
      simulationName: null,
      viewerUrl: null,
      sessionId: null,
      events: [],
      error: null,
      report: null,
      fieldsAvailable: [],
      totalTimesteps: 0,
      currentFrame: null,
      currentFrameTimestep: 0,
      inputFileContent: null,
    }));

    try {
      const response = await fetch(`${PFM_LLM_URL}/api/v1/pipeline/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          auto_visualize: true,
          wait_for_completion: false,
          auto_execute: false,
        }),
      });

      if (!response.ok) throw new Error(`서버 오류: ${response.status}`);
      const result = await response.json();
      const pipelineId = result.pipeline_id;

      setPipeline(prev => ({ ...prev, pipelineId, status: 'parsing' }));

      // Poll every 3 seconds
      const interval = setInterval(async () => {
        const status = await pollPipelineStatus(pipelineId);
        if (status === 'ready' || status === 'completed' || status === 'failed' || status === 'cancelled') {
          clearInterval(interval);
          setIsLoading(false);
        }
      }, 3000);

    } catch (err: any) {
      setError(err.message);
      setPipeline(prev => ({ ...prev, status: 'failed', error: err.message }));
      setIsLoading(false);
    }
  }, [pollPipelineStatus]);

  // Continue pipeline after clarification response
  const continuePipeline = async (conversationId: string, userResponse: string) => {
    setIsLoading(true);
    setError(null);
    setAwaitingClarification(false);
    setPipeline(prev => ({
      ...prev,
      status: 'parsing',
      currentStep: 'AI가 추가 정보를 반영하여 분석 중...',
      clarificationQuestions: [],
    }));

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch(`${PFM_LLM_URL}/api/v1/pipeline/continue/stream?auto_execute=false`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversation_id: conversationId,
          user_response: userResponse,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`서버 오류 (${response.status}): ${errText || response.statusText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('스트리밍을 시작할 수 없습니다.');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          const data = trimmed.slice(6);
          if (data === '[DONE]') break;

          try {
            const update = JSON.parse(data);

            // Handle another clarification request
            if (update.status === 'needs_clarification') {
              setPipeline(prev => ({
                ...prev,
                status: 'needs_clarification',
                conversationId: update.conversation_id || prev.conversationId,
                clarificationQuestions: update.clarification_questions || [],
                parsedRequest: update.partial_parsed || prev.parsedRequest,
                currentStep: '추가 정보가 필요합니다',
              }));
              setAwaitingClarification(true);
              setIsLoading(false);
              return;
            }

            // Handle awaiting_approval after clarification continue
            if (update.status === 'awaiting_approval') {
              setPipeline(prev => ({
                ...prev,
                pipelineId: update.pipeline_id || prev.pipelineId,
                status: 'awaiting_approval',
                parsedRequest: update.parsed_request || prev.parsedRequest,
                inputFileContent: update.input_file_content ?? prev.inputFileContent,
                currentStep: STATUS_LABELS['awaiting_approval'],
                events: update.events || prev.events,
              }));
              setShowInputFile(true);
              setIsLoading(false);
              return;
            }

            // Normal pipeline update (same logic as startPipeline)
            setPipeline(prev => {
              const eventsHaveFailure = (update.events || []).some(
                (e: any) => e.status?.toLowerCase().includes('fail') || e.status === 'error'
              );
              const directFailureSignal =
                update.simulation_status === 'failed' ||
                (update.message?.toLowerCase() || '').includes('simulation failed') ||
                (update.message?.toLowerCase() || '').includes('process terminated');
              const isFailure =
                prev.status === 'failed' ||
                directFailureSignal ||
                (eventsHaveFailure && update.status === 'completed');
              const nextStatus: PipelineStatus = isFailure
                ? 'failed'
                : (update.status ? update.status as PipelineStatus : prev.status);
              return {
                ...prev,
                pipelineId: update.pipeline_id || prev.pipelineId,
                status: nextStatus,
                progress: update.progress != null ? update.progress : prev.progress,
                currentStep: isFailure ? STATUS_LABELS['failed'] : (STATUS_LABELS[update.status] || update.message || prev.currentStep),
                parsedRequest: update.parsed_request || prev.parsedRequest,
                simulationId: update.simulation_id || prev.simulationId,
                simulationName: update.simulation_name || prev.simulationName,
                viewerUrl: update.viewer_url || prev.viewerUrl,
                sessionId: update.visualization_session_id || prev.sessionId,
                events: update.events || prev.events,
                error: update.error || prev.error,
                report: update.report || prev.report,
                fieldsAvailable: update.fields_available || prev.fieldsAvailable,
                totalTimesteps: update.total_timesteps || prev.totalTimesteps,
                inputFileContent: update.input_file_content ?? prev.inputFileContent,
              };
            });
          } catch {
            // Skip malformed SSE
          }
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setPipeline(prev => ({ ...prev, status: 'cancelled', currentStep: '사용자에 의해 취소됨' }));
      } else {
        const errorMsg = err.message || '파이프라인 실행 중 오류가 발생했습니다.';
        setError(errorMsg);
        setPipeline(prev => ({ ...prev, status: 'failed', error: errorMsg, currentStep: errorMsg }));
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  // Execute pipeline after user approval (submit simulation to lab-server)
  const executePipeline = async () => {
    if (!pipeline.pipelineId) return;
    setIsLoading(true);
    setError(null);

    setPipeline(prev => ({
      ...prev,
      status: 'creating',
      currentStep: STATUS_LABELS['creating'],
    }));

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // Determine which input file content to send to the backend.
      // If the user is still editing, send the in-editor content.
      // If the user has saved (editing turned off), send the saved pipeline.inputFileContent.
      let inputFileContentToSend: string | null = null;
      if (pipeline.status === 'awaiting_approval') {
        if (isEditingInputFile) {
          inputFileContentToSend = editedInputFileContent ?? null;
        } else {
          inputFileContentToSend = pipeline.inputFileContent ?? null;
        }
      }
      setIsEditingInputFile(false);

      const response = await fetch(`${PFM_LLM_URL}/api/v1/pipeline/${pipeline.pipelineId}/execute/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input_file_content: inputFileContentToSend,
          auto_visualize: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`서버 오류 (${response.status}): ${errText || response.statusText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('스트리밍을 시작할 수 없습니다.');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          const data = trimmed.slice(6);
          if (data === '[DONE]') break;

          try {
            const update = JSON.parse(data);

            setPipeline(prev => {
              const eventsHaveFailure = (update.events || []).some(
                (e: any) => e.status?.toLowerCase().includes('fail') || e.status === 'error'
              );
              const directFailureSignal =
                update.simulation_status === 'failed' ||
                (update.message?.toLowerCase() || '').includes('simulation failed') ||
                (update.message?.toLowerCase() || '').includes('process terminated');
              const isFailure =
                prev.status === 'failed' ||
                directFailureSignal ||
                (eventsHaveFailure && update.status === 'completed');
              const nextStatus: PipelineStatus = isFailure
                ? 'failed'
                : (update.status ? update.status as PipelineStatus : prev.status);
              return {
                ...prev,
                pipelineId: update.pipeline_id || prev.pipelineId,
                status: nextStatus,
                progress: update.progress != null ? update.progress : prev.progress,
                currentStep: isFailure ? STATUS_LABELS['failed'] : (STATUS_LABELS[update.status] || update.message || prev.currentStep),
                parsedRequest: update.parsed_request || prev.parsedRequest,
                simulationId: update.simulation_id || prev.simulationId,
                simulationName: update.simulation_name || prev.simulationName,
                viewerUrl: update.viewer_url || prev.viewerUrl,
                sessionId: update.visualization_session_id || prev.sessionId,
                events: update.events || prev.events,
                error: update.error || prev.error,
                report: update.report || prev.report,
                fieldsAvailable: update.fields_available || prev.fieldsAvailable,
                totalTimesteps: update.total_timesteps || prev.totalTimesteps,
                inputFileContent: update.input_file_content ?? prev.inputFileContent,
              };
            });
          } catch {
            // Skip malformed SSE
          }
        }
      }
    } catch (err: any) {
      if (abortControllerRef.current === controller) {
        if (err.name === 'AbortError') {
          setPipeline(prev => ({ ...prev, status: 'cancelled', currentStep: '사용자에 의해 취소됨' }));
        } else {
          const errorMsg = err.message || '시뮬레이션 실행 중 오류가 발생했습니다.';
          setError(errorMsg);
          setPipeline(prev => ({ ...prev, status: 'failed', error: errorMsg, currentStep: errorMsg }));
        }
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
        abortControllerRef.current = null;
      }
    }
  };

  const sendMessage = async (messageContent?: string) => {
    const content = messageContent || input.trim();
    if (!content || isLoading) return;

    setUserMessages(prev => [...prev, { content, timestamp: new Date() }]);
    setInput('');

    // If awaiting clarification, continue the conversation
    if (awaitingClarification && pipeline.conversationId) {
      await continuePipeline(pipeline.conversationId, content);
      return;
    }

    // Try streaming first, fall back to polling
    try {
      await startPipeline(content);
    } catch {
      await startPipelineFallback(content);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const trameUrl = pipeline.viewerUrl ? getTrameUrl(pipeline.viewerUrl) : null;
  const isPipelineActive = pipeline.status !== 'idle';
  const isVisualizationReady = pipeline.status === 'ready' && trameUrl;
  const hasLiveVisualization = trameUrl && ['running', 'queued', 'completed', 'visualizing'].includes(pipeline.status);
  const hasRealtimeFrame = pipeline.currentFrame && ['running', 'queued'].includes(pipeline.status);
  const showVisualization = isVisualizationReady || hasLiveVisualization || hasRealtimeFrame;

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

      <div className="flex flex-col lg:grid lg:grid-cols-4 gap-4 md:gap-6">
        {/* Sidebar */}
        <div className="lg:col-span-1 space-y-3 md:space-y-4">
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
              {pipeline.simulationId && (
                <div className="text-xs text-muted-foreground">
                  Simulation: {pipeline.simulationName || pipeline.simulationId}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Editable Parameters Card */}
          {editableParams && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center justify-between">
                  <span>생성된 파라미터</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setIsEditing(!isEditing)}
                    title={isEditing ? '편집 취소' : '파라미터 편집'}
                  >
                    <Pencil className={`h-3 w-3 ${isEditing ? 'text-primary' : ''}`} />
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {isEditing ? (
                  <>
                    {/* Editable form */}
                    <div className="space-y-2">
                      <div>
                        <Label className="text-[10px] text-muted-foreground">합금계</Label>
                        <Input
                          className="h-7 text-xs"
                          value={editableParams.alloy_system}
                          onChange={(e) => setEditableParams({ ...editableParams, alloy_system: e.target.value })}
                        />
                      </div>

                      <div>
                        <Label className="text-[10px] text-muted-foreground">조성 (wt%)</Label>
                        {Object.entries(editableParams.composition).map(([el, wt]) => (
                          <div key={el} className="flex items-center gap-1 mt-1">
                            <Input
                              className="h-7 text-xs w-16"
                              value={el}
                              onChange={(e) => {
                                const newComp = { ...editableParams.composition };
                                const val = newComp[el];
                                delete newComp[el];
                                newComp[e.target.value.toUpperCase()] = val;
                                setEditableParams({ ...editableParams, composition: newComp });
                              }}
                            />
                            <Input
                              className="h-7 text-xs flex-1"
                              type="number"
                              step="0.01"
                              value={wt}
                              onChange={(e) => {
                                const newComp = { ...editableParams.composition };
                                newComp[el] = parseFloat(e.target.value) || 0;
                                setEditableParams({ ...editableParams, composition: newComp });
                              }}
                            />
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 flex-shrink-0"
                              onClick={() => {
                                const newComp = { ...editableParams.composition };
                                delete newComp[el];
                                setEditableParams({ ...editableParams, composition: newComp });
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
                            const newComp = { ...editableParams.composition, NEW: 0 };
                            setEditableParams({ ...editableParams, composition: newComp });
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
                            value={editableParams.cooling_rate}
                            onChange={(e) => setEditableParams({ ...editableParams, cooling_rate: parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] text-muted-foreground">온도구배 (K/m)</Label>
                          <Input
                            className="h-7 text-xs"
                            type="number"
                            value={editableParams.temperature_gradient}
                            onChange={(e) => setEditableParams({ ...editableParams, temperature_gradient: parseFloat(e.target.value) || 0 })}
                          />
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
                              value={editableParams.grid_size[i]}
                              onChange={(e) => {
                                const newGrid = [...editableParams.grid_size] as [number, number, number];
                                newGrid[i] = parseInt(e.target.value) || 0;
                                setEditableParams({ ...editableParams, grid_size: newGrid });
                              }}
                            />
                          ))}
                        </div>
                      </div>

                      <div>
                        <Label className="text-[10px] text-muted-foreground">MPI 프로세스</Label>
                        <Input
                          className="h-7 text-xs"
                          type="number"
                          value={editableParams.mpi_processes}
                          onChange={(e) => setEditableParams({ ...editableParams, mpi_processes: parseInt(e.target.value) || 1 })}
                        />
                      </div>
                    </div>

                    {/* Re-submit button */}
                    <Button
                      size="sm"
                      className="w-full h-8 text-xs mt-2"
                      onClick={async () => {
                        const prompt = paramsToPrompt(editableParams);
                        setIsEditing(false);

                        // Stop current simulation if running
                        if (isLoading) {
                          stopPipeline(); // DELETE pipeline + abort SSE + WebSocket
                          setIsLoading(false);
                          // Brief wait to let previous SSE cleanup finish
                          await new Promise(r => setTimeout(r, 100));
                        }

                        // Add user message and start new pipeline directly
                        setUserMessages(prev => [...prev, { content: prompt, timestamp: new Date() }]);
                        try {
                          await startPipeline(prompt);
                        } catch {
                          await startPipelineFallback(prompt);
                        }
                      }}
                    >
                      <RotateCcw className="h-3 w-3 mr-1.5" />
                      {isLoading ? '중단 후 재실행' : '수정사항으로 재실행'}
                    </Button>
                  </>
                ) : (
                  <>
                    {/* Read-only view */}
                    {editableParams.alloy_system && (
                      <div className="text-xs"><span className="font-medium">합금계:</span> {editableParams.alloy_system}</div>
                    )}
                    {Object.keys(editableParams.composition).length > 0 && (
                      <div className="text-xs">
                        <span className="font-medium">조성:</span>{' '}
                        {Object.entries(editableParams.composition).map(([el, wt]) => (
                          <span key={el} className="inline-block bg-muted rounded px-1.5 py-0.5 mr-1 mt-0.5">
                            {el}: {typeof wt === 'number' && wt < 1 ? (wt * 100).toFixed(1) : wt}%
                          </span>
                        ))}
                      </div>
                    )}
                    {editableParams.cooling_rate !== 0 && (
                      <div className="text-xs"><span className="font-medium">냉각속도:</span> {editableParams.cooling_rate} K/s</div>
                    )}
                    {editableParams.temperature_gradient !== 0 && (
                      <div className="text-xs"><span className="font-medium">온도구배:</span> {editableParams.temperature_gradient} K/m</div>
                    )}
                    <div className="text-xs"><span className="font-medium">격자:</span> {editableParams.grid_size.join(' x ')}</div>
                    <div className="text-xs"><span className="font-medium">MPI:</span> {editableParams.mpi_processes} 프로세스</div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* Generated Input File */}
          {pipeline.inputFileContent && (
            <Card>
              <CardHeader className="cursor-pointer pb-2" onClick={() => setShowInputFile(!showInputFile)}>
                <CardTitle className="text-sm flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    AA_PFM_input.TXT
                    {isEditingInputFile && <span className="text-[10px] text-orange-500 font-normal">(편집 중)</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={(e) => {
                        e.stopPropagation();
                        const content = isEditingInputFile ? editedInputFileContent : (pipeline.inputFileContent || '');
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
                        const content = isEditingInputFile ? editedInputFileContent : (pipeline.inputFileContent || '');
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
                          setEditedInputFileContent(pipeline.inputFileContent || '');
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
                </CardTitle>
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
                            setPipeline(prev => ({ ...prev, inputFileContent: editedInputFileContent }));
                            setIsEditingInputFile(false);
                          }}
                        >
                          저장
                        </Button>
                      </div>
                    </>
                  ) : (
                    <pre className="text-[9px] leading-tight bg-muted/50 rounded p-2 overflow-auto max-h-[400px] whitespace-pre font-mono">
                      {pipeline.inputFileContent}
                    </pre>
                  )}
                </CardContent>
              )}
            </Card>
          )}

          {/* Approval buttons — shown when pipeline is awaiting_approval */}
          {pipeline.status === 'awaiting_approval' && (
            <Card className="border-primary/50 bg-primary/5">
              <CardContent className="py-3 space-y-2">
                <p className="text-xs font-medium text-primary">
                  입력 파일을 확인한 후 시뮬레이션을 실행하세요.
                </p>
                <p className="text-[10px] text-muted-foreground">
                  위의 AA_PFM_input.TXT를 편집하거나 그대로 승인할 수 있습니다.
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1 h-8 text-xs"
                    onClick={executePipeline}
                    disabled={isLoading}
                  >
                    <Play className="h-3 w-3 mr-1.5" />
                    승인 및 실행
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => {
                      setPipeline(prev => ({ ...prev, status: 'idle', pipelineId: null }));
                    }}
                  >
                    취소
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Main area */}
        <div className="lg:col-span-3 space-y-3 md:space-y-4">
          {/* Pipeline progress card */}
          {isPipelineActive && (
            <Card>
              <CardContent className="py-3 md:py-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs md:text-sm font-medium">{pipeline.currentStep}</span>
                  {isLoading && (
                    <Button variant="ghost" size="sm" onClick={stopPipeline} className="h-8">
                      <StopCircle className="h-3 w-3 md:h-4 md:w-4 mr-1" />
                      중단
                    </Button>
                  )}
                </div>

                {/* Stage stepper - horizontal scroll on mobile */}
                <div className="overflow-x-auto -mx-2 px-2 mb-3">
                  <div className="flex items-center gap-1 min-w-max md:min-w-0">
                    {PIPELINE_STAGES.map((stage, idx) => (
                      <React.Fragment key={stage.key}>
                        <div className="flex items-center gap-1.5">
                          <StageIcon stage={stage} currentStatus={pipeline.status} />
                          <span className={`text-[10px] md:text-xs whitespace-nowrap ${
                            getStageIndex(pipeline.status) >= idx
                              ? 'text-foreground font-medium'
                              : 'text-muted-foreground/50'
                          }`}>
                            {stage.label}
                          </span>
                        </div>
                        {idx < PIPELINE_STAGES.length - 1 && (
                          <div className={`flex-1 h-px mx-1 min-w-[20px] md:min-w-0 ${
                            getStageIndex(pipeline.status) > idx ? 'bg-green-500' : 'bg-muted'
                          }`} />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Progress bar for running stage */}
                {(pipeline.status === 'running' || pipeline.status === 'queued') && (
                  <div className="space-y-1">
                    <Progress value={pipeline.progress * 100} className="h-2" />
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>시뮬레이션 진행률</span>
                      <span>{Math.round(pipeline.progress * 100)}%</span>
                    </div>
                  </div>
                )}

                {/* Error display */}
                {(pipeline.status === 'failed' || (pipeline.status === 'completed' && pipeline.error)) && pipeline.error && (
                  <Alert variant="destructive" className="mt-2">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>파이프라인 오류</AlertTitle>
                    <AlertDescription className="text-xs">{pipeline.error}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          )}

          {/* Trame Visualization */}
          {showVisualization && (
            <Card className={trameFullscreen ? 'fixed inset-2 md:inset-4 z-50' : ''}>
              <CardHeader className="py-2 md:py-3 border-b flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <CardTitle className="text-xs md:text-sm flex items-center gap-2">
                  <Eye className="h-3 w-3 md:h-4 md:w-4 text-primary" />
                  <span className="hidden sm:inline">PFM 시뮬레이션 결과 (ParaView Trame)</span>
                  <span className="sm:hidden">시뮬레이션 결과</span>
                  {isLiveStreaming && (
                    <span className="inline-flex items-center gap-1 px-1.5 md:px-2 py-0.5 rounded-full bg-red-500 text-white text-[9px] md:text-[10px] font-semibold">
                      <div className="h-1 w-1 md:h-1.5 md:w-1.5 rounded-full bg-white animate-pulse" />
                      LIVE
                    </span>
                  )}
                </CardTitle>
                <div className="flex items-center gap-1.5 md:gap-2 w-full sm:w-auto">
                  {/* Visualization controls */}
                  {pipeline.fieldsAvailable.length > 0 && (
                    <div className="flex items-center gap-1">
                      <Layers className="h-3 w-3 text-muted-foreground hidden sm:block" />
                      <select
                        value={vizField}
                        onChange={(e) => {
                          setVizField(e.target.value);
                          controlVisualization('field', e.target.value);
                        }}
                        className="text-[10px] md:text-xs border rounded px-2 py-1.5 md:py-1 bg-background flex-1 sm:flex-none min-h-[32px] md:min-h-0"
                      >
                        {pipeline.fieldsAvailable.map(f => (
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
                        controlVisualization('colormap', e.target.value);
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
                {/* Real-time frame during simulation running */}
                {hasRealtimeFrame && !isVisualizationReady ? (
                  <div className={`w-full flex items-center justify-center bg-[#1a1a1a] ${trameFullscreen ? 'h-[calc(100vh-6rem)] md:h-[calc(100vh-8rem)]' : 'h-[300px] sm:h-[400px] md:h-[500px]'}`}>
                    <img
                      src={`data:image/png;base64,${pipeline.currentFrame}`}
                      alt={`Simulation frame - timestep ${pipeline.currentFrameTimestep}`}
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                ) : trameUrl ? (
                  <iframe
                    src={trameUrl}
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
                {pipeline.totalTimesteps > 0 && (
                  <div className="px-3 md:px-4 py-2 border-t space-y-1">
                    <div className="flex items-center gap-2 md:gap-3">
                      <Clock className="h-3 w-3 md:h-4 md:w-4 text-muted-foreground flex-shrink-0" />
                      <input
                        type="range"
                        min={0}
                        max={pipeline.totalTimesteps}
                        value={isLiveStreaming ? liveFrame : vizTimestep}
                        onChange={(e) => {
                          const ts = parseInt(e.target.value);
                          setVizTimestep(ts);
                          controlVisualization('timestep', ts);
                        }}
                        className="flex-1 h-8 md:h-auto"
                        disabled={isLiveStreaming}
                      />
                      <span className="text-[10px] md:text-xs text-muted-foreground w-16 md:w-20 text-right flex-shrink-0">
                        {isLiveStreaming ? liveFrame : vizTimestep} / {pipeline.totalTimesteps}
                      </span>
                    </div>
                    {isLiveStreaming && (
                      <div className="text-[9px] md:text-[10px] text-muted-foreground flex items-center gap-1">
                        <Loader2 className="h-2.5 w-2.5 md:h-3 md:w-3 animate-spin" />
                        실시간 프레임 스트리밍 중... (자동 재생)
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Chat / Input area */}
          <Card className={`flex flex-col ${showVisualization ? 'h-[250px] md:h-[250px]' : 'h-[400px] md:h-[500px]'}`}>
            <CardHeader className="border-b py-2 md:py-3">
              <CardTitle className="text-xs md:text-sm flex items-center gap-2">
                <Bot className="h-3 w-3 md:h-4 md:w-4 text-primary" />
                시뮬레이션 요청
              </CardTitle>
            </CardHeader>

            <CardContent className="flex-1 flex flex-col p-0">
              <ScrollArea className="flex-1 p-3 md:p-4" ref={scrollAreaRef}>
                {userMessages.length === 0 && !isPipelineActive ? (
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
                    {userMessages.map((msg, index) => (
                      <div key={index} className="flex gap-2 md:gap-3 justify-end">
                        <div className="max-w-[85%] rounded-lg px-3 md:px-4 py-2 bg-primary text-primary-foreground">
                          <p className="text-xs md:text-sm">{msg.content}</p>
                          <span className="text-[9px] md:text-[10px] opacity-60 mt-1 block">
                            {msg.timestamp.toLocaleTimeString()}
                          </span>
                        </div>
                        <div className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                          <User className="h-3 w-3 md:h-3.5 md:w-3.5 text-primary-foreground" />
                        </div>
                      </div>
                    ))}

                    {/* Pipeline event log */}
                    {pipeline.events.length > 0 && (
                      <div className="flex gap-2 md:gap-3 justify-start">
                        <div className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <Bot className="h-3 w-3 md:h-3.5 md:w-3.5 text-primary" />
                        </div>
                        <div className="max-w-[85%] rounded-lg px-3 md:px-4 py-2 bg-muted">
                          <div className="space-y-1">
                            {pipeline.events.slice(-5).map((evt, i) => {
                              const isFailed = evt.status?.toLowerCase().includes('fail') || evt.status === 'error';
                              return (
                                <div key={i} className="text-[10px] md:text-xs text-muted-foreground flex items-center gap-1.5 md:gap-2">
                                  {isFailed
                                    ? <AlertCircle className="h-2.5 w-2.5 md:h-3 md:w-3 text-red-500 flex-shrink-0" />
                                    : <CheckCircle2 className="h-2.5 w-2.5 md:h-3 md:w-3 text-green-500 flex-shrink-0" />
                                  }
                                  <span className={`break-words ${isFailed ? 'text-red-500' : ''}`}>{evt.message}</span>
                                </div>
                              );
                            })}
                            {isLoading && (
                              <div className="text-[10px] md:text-xs text-primary flex items-center gap-1.5 md:gap-2">
                                <Loader2 className="h-2.5 w-2.5 md:h-3 md:w-3 animate-spin flex-shrink-0" />
                                <span className="break-words">{pipeline.currentStep}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Clarification questions bubble */}
                    {awaitingClarification && pipeline.clarificationQuestions.length > 0 && (
                      <div className="flex gap-2 md:gap-3 justify-start">
                        <div className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-amber-500/10 flex items-center justify-center flex-shrink-0">
                          <HelpCircle className="h-3 w-3 md:h-3.5 md:w-3.5 text-amber-500" />
                        </div>
                        <div className="max-w-[85%] rounded-lg px-3 md:px-4 py-2.5 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
                          <p className="text-[10px] md:text-xs font-medium text-amber-700 dark:text-amber-400 mb-2">
                            추가 정보가 필요합니다
                          </p>
                          <ol className="list-decimal list-inside space-y-1">
                            {pipeline.clarificationQuestions.map((q, i) => (
                              <li key={i} className="text-[10px] md:text-xs text-amber-800 dark:text-amber-300">
                                {q}
                              </li>
                            ))}
                          </ol>

                          {/* Partial parsed info */}
                          {pipeline.parsedRequest && Object.keys(pipeline.parsedRequest).some(
                            k => pipeline.parsedRequest![k] && pipeline.parsedRequest![k] !== ''
                          ) && (
                            <div className="mt-2 pt-2 border-t border-amber-200 dark:border-amber-700">
                              <p className="text-[9px] md:text-[10px] text-amber-600 dark:text-amber-500 mb-1">현재까지 파악된 정보:</p>
                              <div className="flex flex-wrap gap-1">
                                {Object.entries(pipeline.parsedRequest!).map(([key, val]) => {
                                  if (!val || val === '' || (typeof val === 'object' && Object.keys(val).length === 0)) return null;
                                  const display = typeof val === 'object' ? JSON.stringify(val) : String(val);
                                  return (
                                    <span key={key} className="inline-flex text-[9px] md:text-[10px] bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 rounded">
                                      {key}: {display}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <p className="mt-2 text-[9px] md:text-[10px] text-amber-500 dark:text-amber-600">
                            아래 입력창에 답변을 입력해주세요.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Report summary */}
                    {pipeline.report && pipeline.status === 'ready' && (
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
              {error && !pipeline.error && (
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
                      onClick={stopPipeline}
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
                  Llama 3.1 70B + Lab Cluster PFM + ParaView Trame
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
