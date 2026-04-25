'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ScrollArea, scrollScrollAreaToBottom } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import {
  Send,
  Bot,
  User,
  Loader2,
  Sparkles,
  Cpu,
  Settings as SettingsIcon,
  Play,
  Square,
  RefreshCw,
  Check,
  AlertCircle,
  Download,
  Upload,
  Zap,
  Activity,
  Terminal,
  CircleDot,
} from 'lucide-react';
import { ApiError } from '@/lib/apiClient';

// ============================================
// TYPES & INTERFACES
// ============================================

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface ElementConfig {
  name: string;
  weight: number;
}

interface SimulationParams {
  alloyBase: string;
  nComponents: number;
  elements: ElementConfig[];
  coolRate: number;
  undercooling: number;
  tempGrad: number;
  dimension: string;
  gridX: number;
  gridY: number;
  gridZ: number;
  dx: number;
  interfaceWidth: number;
  sigmaSL: number;
  sigmaSS: number;
  nGrains: number;
  nperiod: number;
  critdf: number;
}

interface AutoFilledParam {
  name: string;
  value: string;
  reason: string;
}

interface ParsedResponse {
  autofilled: AutoFilledParam[];
  config: any;
}

type JobStatus = 'submitted' | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

// ============================================
// CONSTANTS
// ============================================

const API_URL = process.env.NEXT_PUBLIC_PFM_LLM_URL!;
function getAuthHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? sessionStorage.getItem('access_token') : null;
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

const DEFAULT_PARAMS: SimulationParams = {
  alloyBase: 'AL',
  nComponents: 2,
  elements: [{ name: 'SI', weight: 5.0 }],
  coolRate: -10.0,
  undercooling: 5.0,
  tempGrad: 5000.0,
  dimension: '2D',
  gridX: 500,
  gridY: 1,
  gridZ: 500,
  dx: 3e-8,
  interfaceWidth: 3.0,
  sigmaSL: 0.17,
  sigmaSS: 0.30,
  nGrains: 10,
  nperiod: 20000,
  critdf: 6.5e6,
};

const EXAMPLE_PROMPTS = [
  'Al-Si 7% 합금 응고 시뮬레이션',
  'Al-5%Mg 합금 등축정 응고',
  '3D Al-Si-Cu 삼원계 시뮬레이션',
  'What parameters do I need for dendritic growth?',
];

const PRESETS: Record<string, Partial<SimulationParams>> = {
  '선택 안함': {},
  'Al-Si 유텍틱 (7% Si)': {
    alloyBase: 'AL',
    elements: [{ name: 'SI', weight: 7.0 }],
    coolRate: -10.0,
    undercooling: 5.0,
  },
  'Al-Mg 고용체 (5% Mg)': {
    alloyBase: 'AL',
    elements: [{ name: 'MG', weight: 5.0 }],
    coolRate: -20.0,
    undercooling: 3.0,
  },
  'Al-Cu 석출 (4% Cu)': {
    alloyBase: 'AL',
    elements: [{ name: 'CU', weight: 4.0 }],
    coolRate: -50.0,
    undercooling: 8.0,
  },
  'Al-Si-Mg (7% Si, 0.5% Mg)': {
    alloyBase: 'AL',
    nComponents: 3,
    elements: [
      { name: 'SI', weight: 7.0 },
      { name: 'MG', weight: 0.5 },
    ],
    coolRate: -15.0,
    dimension: '3D',
  },
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

function validateParams(params: SimulationParams): string[] {
  const errors: string[] = [];

  if (params.coolRate >= 0) {
    errors.push('냉각 속도는 음수여야 합니다 (냉각 방향 표시)');
  }

  const totalWeight = params.elements.reduce((sum, e) => sum + e.weight, 0);
  if (totalWeight <= 0) {
    errors.push('최소 하나의 용질 원소가 필요합니다');
  }
  if (totalWeight > 100) {
    errors.push('전체 용질 농도는 100%를 초과할 수 없습니다');
  }

  if (params.gridX <= 0 || params.gridZ <= 0) {
    errors.push('그리드 크기는 양수여야 합니다');
  }

  if (params.dimension === '3D' && params.gridY <= 0) {
    errors.push('3D 시뮬레이션에서 gridY는 양수여야 합니다');
  }

  if (params.dx <= 0) {
    errors.push('격자 간격(dx)은 양수여야 합니다');
  }

  if (params.interfaceWidth <= 0) {
    errors.push('계면 두께는 양수여야 합니다');
  }

  if (params.nGrains <= 0) {
    errors.push('결정립 수는 양수여야 합니다');
  }

  return errors;
}

function parseLLMResponse(text: string): ParsedResponse {
  const autofilled: AutoFilledParam[] = [];

  if (text.includes('[AUTO-FILLED PARAMETERS]')) {
    const section = text.split('[CONFIGURATION]')[0].split('[AUTO-FILLED PARAMETERS]')[1] || '';
    const lines = section.split('\n');
    for (const line of lines) {
      const match = line.match(/-\s*(\w+):\s*(.+?)\s*\((.+?)\)/);
      if (match) {
        autofilled.push({
          name: match[1],
          value: match[2].trim(),
          reason: match[3].trim(),
        });
      }
    }
  }

  let config = null;
  if (text.includes('[CONFIGURATION]')) {
    const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      try {
        config = JSON.parse(jsonMatch[1]);
      } catch (e) {
        console.error('Failed to parse config JSON:', e);
      }
    }
  }

  return { autofilled, config };
}

function formatScientific(value: number) {
  if (value === 0) return '0';
  if (Math.abs(value) >= 10000 || Math.abs(value) < 0.001) {
    return value.toExponential(2);
  }
  return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

// ============================================
// API FUNCTIONS (new spec)
// ============================================

async function apiRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...getAuthHeaders(), ...(options.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    const body = parsed && typeof parsed === 'object' && parsed.error
      ? parsed
      : {
          error: {
            code: 'UNKNOWN_ERROR',
            message: text || `API failed: ${res.status}`,
            details: parsed && typeof parsed === 'object' ? parsed : undefined,
          },
        };
    throw new ApiError(res.status, body);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) return res.json();
  return undefined as unknown as T;
}

// POST /api/v1/chat-sessions — create chat session
async function createChatSession(title: string) {
  return apiRequest('/api/v1/chat-sessions', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

// POST /api/v1/chat-sessions/{sessionId}/messages — send message + get LLM response
async function sendChatMessage(sessionId: string, content: string) {
  return apiRequest(`/api/v1/chat-sessions/${sessionId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}

// POST /api/v1/simulations/{simulationId}/jobs — submit job
async function submitSimulationJob(simulationId: string) {
  return apiRequest(`/api/v1/simulations/${simulationId}/jobs`, {
    method: 'POST',
    body: JSON.stringify({ autoVisualization: false }),
  });
}

// GET /api/v1/jobs/{jobId} — poll job status
async function getJobStatus(jobId: string): Promise<{
  jobId: string;
  simulationId: string;
  status: JobStatus;
  progress: number | null;
  currentStep: string | null;
  errorMessage: string | null;
}> {
  return apiRequest(`/api/v1/jobs/${jobId}`);
}

// POST /api/v1/jobs/{jobId}/cancel — cancel job
async function cancelJob(jobId: string) {
  return apiRequest(`/api/v1/jobs/${jobId}/cancel`, { method: 'POST' });
}

// GET /api/v1/auth/me — health/connectivity check
async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/me`, { headers: getAuthHeaders() });
    // 401 means server reachable (just not authenticated), 200 means fully online
    return res.ok || res.status === 401;
  } catch {
    return false;
  }
}

// ============================================
// MAIN COMPONENT
// ============================================

export default function PFMSimulationPage() {
  const chatTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Chat state
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [chatSessionId, setChatSessionId] = useState<string | null>(null);

  // Parameter state
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<string>('선택 안함');

  // Simulation state
  const [simulationStatus, setSimulationStatus] = useState<'idle' | 'running' | 'completed' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [currentSimulationId, setCurrentSimulationId] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState<string>('Initializing...');
  const [eta, setEta] = useState<string>('--:--');

  // Confirmation dialog state
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [pendingConfig, setPendingConfig] = useState<any>(null);
  const [autofilledParams, setAutofilledParams] = useState<AutoFilledParam[]>([]);

  // Settings state
  const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  // Refs
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resultCompletionMarkedRef = useRef<boolean>(false);
  const isSendingMessageRef = useRef(false);

  // Effects
  useEffect(() => {
    scrollScrollAreaToBottom(chatScrollRef.current);
  }, [messages]);

  useEffect(() => {
    const errors = validateParams(params);
    setValidationErrors(errors);
  }, [params]);

  useEffect(() => {
    checkServerHealth();
  }, []);

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const textarea = chatTextareaRef.current;
    if (!textarea) return;
    textarea.style.height = '0px';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 132)}px`;
  }, [chatInput]);

  // Handlers
  const checkServerHealth = async () => {
    setServerStatus('checking');
    const online = await checkHealth();
    setServerStatus(online ? 'online' : 'offline');
  };

  const handleSendMessage = async (message?: string) => {
    const messageToSend = message || chatInput.trim();
    if (!messageToSend || isSendingMessageRef.current) return;

    isSendingMessageRef.current = true;
    const userMessage: Message = {
      role: 'user',
      content: messageToSend,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setChatInput('');
    setIsLoading(true);

    try {
      // Create chat session if needed
      let sessionId = chatSessionId;
      if (!sessionId) {
        const session = await createChatSession(messageToSend.slice(0, 200));
        sessionId = session.sessionId;
        setChatSessionId(sessionId);
      }

      // Send message and get LLM response
      const msgData = await sendChatMessage(sessionId!, messageToSend);

      const responseText = msgData.assistantMessage?.content || 'No response';
      const assistantMessage: Message = {
        role: 'assistant',
        content: responseText,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // Track simulation draft if created
      if (msgData.simulationDraft) {
        setCurrentSimulationId(msgData.simulationDraft.simulationId);
      }

      // Parse response for auto-filled parameters
      const parsed = parseLLMResponse(responseText);

      if (parsed.autofilled.length > 0 && parsed.config) {
        setAutofilledParams(parsed.autofilled);
        setPendingConfig(parsed.config);
        setShowConfirmation(true);
      }
    } catch (error) {
      const errorMessage: Message = {
        role: 'assistant',
        content: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      isSendingMessageRef.current = false;
      setIsLoading(false);
    }
  };

  const handleConfirmAutoFill = () => {
    if (pendingConfig) {
      setParams((prev) => ({ ...prev, ...pendingConfig }));
    }
    setShowConfirmation(false);
    setPendingConfig(null);
    setAutofilledParams([]);
  };

  const handlePresetChange = (presetName: string) => {
    setSelectedPreset(presetName);
    const preset = PRESETS[presetName];
    if (preset && Object.keys(preset).length > 0) {
      setParams((prev) => ({ ...prev, ...preset }));
    }
  };

  const handleExportJSON = () => {
    const json = JSON.stringify(params, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pfm-simulation-params.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendToChat = () => {
    const summary = `Configure simulation: ${params.alloyBase} base, ${params.elements.map(e => `${e.weight}% ${e.name}`).join(', ')}, ${params.dimension}, cooling rate ${params.coolRate} K/s`;
    handleSendMessage(summary);
  };

  const handleRunSimulation = async () => {
    setSimulationStatus('running');
    setProgress(0);
    setLogs(['Starting simulation...']);
    setCurrentStep('Initializing...');

    try {
      // Ensure we have a simulation to submit
      let simId = currentSimulationId;

      if (!simId) {
        // Create a chat session and send message to get simulation draft
        const prompt = chatInput.trim() || `Run simulation with ${params.alloyBase}-${params.elements.map(e => `${e.weight}%${e.name}`).join('-')} ${params.dimension}`;

        let sessionId = chatSessionId;
        if (!sessionId) {
          const session = await createChatSession(prompt.slice(0, 200));
          sessionId = session.sessionId;
          setChatSessionId(sessionId);
        }

        setLogs((prev) => [...prev, 'Creating simulation via chat session...']);
        const msgData = await sendChatMessage(sessionId!, prompt);

        if (msgData.simulationDraft) {
          simId = msgData.simulationDraft.simulationId;
          setCurrentSimulationId(simId);
        } else {
          throw new Error('시뮬레이션 초안이 생성되지 않았습니다. 채팅에서 먼저 시뮬레이션 요청을 보내세요.');
        }
      }

      // Submit job
      setLogs((prev) => [...prev, `Submitting job for simulation: ${simId}`]);
      const jobData = await submitSimulationJob(simId!);
      const jobId = jobData.jobId;
      setCurrentJobId(jobId);
      setLogs((prev) => [...prev, `Job submitted: ${jobId}`]);

      // Start polling job status
      resultCompletionMarkedRef.current = false;
      pollIntervalRef.current = setInterval(async () => {
        try {
          const status = await getJobStatus(jobId);

          if (status.progress !== undefined && status.progress !== null) {
            setProgress(status.progress);
          }

          if (status.currentStep) {
            setCurrentStep(status.currentStep);
          }

          // 잡이 still running이어도 결과(simulation_results)가 completed이면 즉시 완료로 마킹.
          if (!resultCompletionMarkedRef.current && simId) {
            try {
              const resultsData = await apiRequest<{ items: { resultId: string; status: string }[] }>(
                `/api/v1/simulations/${simId}/results`,
              );
              if (resultsData.items?.some(r => r.status === 'completed')) {
                resultCompletionMarkedRef.current = true;
                setSimulationStatus('completed');
                setProgress(100);
                setCurrentStep('Result completed (job still running)');
                setLogs((prev) => [...prev, 'Result completed (job still running)']);
              }
            } catch {
              // 결과 미존재(404 등)는 폴링 중 정상 케이스
            }
          }

          // 잡 폴링은 잡이 terminal에 도달할 때까지 유지 (UI/log 표시용)
          if (status.status === 'completed') {
            if (!resultCompletionMarkedRef.current) {
              setSimulationStatus('completed');
              setProgress(100);
              setCurrentStep('Completed');
              setLogs((prev) => [...prev, 'Simulation completed successfully']);
            } else {
              setLogs((prev) => [...prev, 'Job completed']);
            }
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
          } else if (status.status === 'failed' || status.status === 'cancelled') {
            setSimulationStatus('error');
            setLogs((prev) => [...prev, `Simulation ${status.status}: ${status.errorMessage || 'Unknown error'}`]);
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
          }
        } catch (error) {
          console.error('Polling error:', error);
        }
      }, 3000);
    } catch (error) {
      setSimulationStatus('error');
      setLogs((prev) => [...prev, `Error: ${error instanceof Error ? error.message : 'Unknown error'}`]);
    }
  };

  const handleStopSimulation = async () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    // Cancel job on server
    if (currentJobId) {
      try {
        await cancelJob(currentJobId);
        setLogs((prev) => [...prev, 'Job cancelled on server']);
      } catch {
        setLogs((prev) => [...prev, 'Failed to cancel job on server']);
      }
    }

    setSimulationStatus('idle');
    setProgress(0);
    setCurrentStep('Stopped');
    setLogs((prev) => [...prev, 'Simulation stopped by user']);
  };

  const updateElement = (index: number, field: 'name' | 'weight', value: string | number) => {
    const newElements = [...params.elements];
    newElements[index] = { ...newElements[index], [field]: value };
    setParams({ ...params, elements: newElements });
  };

  const addElement = () => {
    setParams({
      ...params,
      nComponents: params.nComponents + 1,
      elements: [...params.elements, { name: '', weight: 0 }],
    });
  };

  const removeElement = (index: number) => {
    const newElements = params.elements.filter((_, i) => i !== index);
    setParams({
      ...params,
      nComponents: Math.max(2, params.nComponents - 1),
      elements: newElements,
    });
  };

  const totalSolute = params.elements.reduce((sum, element) => sum + (Number(element.weight) || 0), 0);
  const parameterCards = [
    { label: '기본 합금', value: params.alloyBase || '-', detail: `${params.nComponents} components` },
    { label: '전체 용질 농도', value: `${totalSolute.toFixed(2)} wt%`, detail: `${params.elements.length} solutes` },
    { label: '냉각 조건', value: `${params.coolRate} K/s`, detail: `ΔT ${params.undercooling} K` },
    { label: '온도 구배', value: `${params.tempGrad} K/m`, detail: params.dimension },
    { label: '격자 크기', value: `${params.gridX} × ${params.gridY} × ${params.gridZ}`, detail: `dx ${formatScientific(params.dx)} m` },
    { label: '핵생성', value: `${params.nGrains} grains`, detail: `period ${params.nperiod}` },
  ];

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f8fafc_0%,#f3f6fb_45%,#eef3f9_100%)] text-foreground">
      {/* Header */}
      <div className="border-b border-border/80 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[1800px] px-4 py-6 md:px-8 md:py-8">
          <div className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Review Mode
              </div>
              <h1 className="bg-gradient-to-r from-primary via-primary to-primary/70 bg-clip-text text-3xl font-black tracking-tighter text-transparent md:text-5xl">
                PFM SIMULATION
              </h1>
              <p className="mt-2 text-sm text-muted-foreground md:text-base">
                연구원 검토를 위해 모든 파라미터와 실행 상태를 한 화면에서 바로 확인할 수 있도록 재구성한 대시보드입니다.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:min-w-[760px]">
              {parameterCards.map((item) => (
                <div key={item.label} className="rounded-2xl border border-border/80 bg-white p-4 shadow-[0_18px_40px_-28px_rgba(30,64,175,0.18)]">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{item.label}</p>
                  <p className="mt-2 text-lg font-semibold text-foreground">{item.value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto grid w-full max-w-[1800px] gap-6 px-4 py-6 md:px-8 md:py-8 xl:grid-cols-[minmax(0,1.6fr)_minmax(360px,0.95fr)]">
        <div className="space-y-6">
          <Card className="overflow-hidden border-border/80 bg-white/95 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.18)]">
            <CardHeader className="border-b border-border/80 bg-slate-50/80">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-2xl">
                    <Sparkles className="h-5 w-5 text-primary" />
                    자연어 요청과 파라미터 생성
                  </CardTitle>
                  <CardDescription className="mt-2 text-muted-foreground">
                    연구원이 시뮬레이션 의도를 입력하면 LLM 응답과 자동 생성 파라미터를 바로 아래에서 함께 검토할 수 있습니다.
                  </CardDescription>
                </div>
                <div className="rounded-2xl border border-border bg-white px-4 py-3 shadow-sm">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Server</p>
                  <div className="mt-2 flex items-center gap-2">
                    <div className={`h-2.5 w-2.5 rounded-full ${serverStatus === 'online' ? 'bg-green-500 animate-pulse' : serverStatus === 'offline' ? 'bg-red-500' : 'bg-yellow-500 animate-pulse'}`} />
                    <span className="text-sm font-semibold text-foreground">
                      {serverStatus === 'online' ? 'DGX Spark Online' : serverStatus === 'offline' ? 'Server Offline' : 'Checking'}
                    </span>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="grid gap-0 xl:grid-cols-[340px_minmax(0,1fr)]">
                <div className="border-b border-border/80 bg-slate-50/70 p-6 xl:border-b-0 xl:border-r">
                  <Label className="mb-3 block text-xs font-mono text-muted-foreground">EXAMPLE PROMPTS</Label>
                  <div className="grid gap-2">
                    {EXAMPLE_PROMPTS.map((prompt, idx) => (
                      <Button
                        key={idx}
                        variant="outline"
                        size="sm"
                        onClick={() => handleSendMessage(prompt)}
                        disabled={isLoading}
                        className="justify-start whitespace-normal rounded-xl border-border bg-white px-4 py-3 text-left text-xs font-mono text-foreground transition-all duration-200 hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                      >
                        <Zap className="mr-2 h-3.5 w-3.5 flex-shrink-0" />
                        <span>{prompt}</span>
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="bg-[linear-gradient(180deg,rgba(255,255,255,0.96)_0%,rgba(248,250,252,0.98)_100%)]">
                  <div className="border-b border-border/80 px-6 py-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-foreground">대화 기록</p>
                        <p className="text-xs text-muted-foreground">AI 응답을 중심으로 읽을 수 있게 메시지 대비를 높였습니다.</p>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                        <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/5 px-1.5 py-[1px] text-primary">
                          <Bot className="h-4 w-4" />
                          AI Reply
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-slate-100 px-1.5 py-[1px] text-slate-600">
                          <User className="h-4 w-4" />
                          User Prompt
                        </span>
                      </div>
                    </div>
                  </div>

                  <ScrollArea className="h-[500px] min-h-0 p-6" ref={chatScrollRef}>
                    <div className="space-y-5">
                      {messages.length === 0 && (
                        <div className="flex h-[430px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-slate-50 px-6 text-center md:h-[446px]">
                          <Bot className="mb-3 h-12 w-12 text-slate-300" />
                          <p className="max-w-[420px] font-mono text-sm leading-7 text-muted-foreground">시뮬레이션 요청을 입력하면 대화와 응답 기록이 여기에 쌓입니다.</p>
                        </div>
                      )}

                      {messages.map((msg, idx) => (
                        <div key={idx} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                          {msg.role === 'assistant' && (
                            <div className="mt-8 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-primary shadow-[0_12px_30px_-18px_rgba(29,78,216,0.45)]">
                              <Bot className="h-4 w-4 text-white" />
                            </div>
                          )}

                          <div className={`${
                            msg.role === 'user'
                              ? 'max-w-[72%]'
                              : 'max-w-[92%] flex-1'
                          }`}>
                            <div className={`rounded-2xl border p-4 ${
                              msg.role === 'user'
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-primary/10 bg-slate-50 shadow-[0_18px_40px_-32px_rgba(29,78,216,0.28)]'
                            }`}>
                              <div className="mb-3 flex items-center justify-between gap-3">
                                <div className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${
                                  msg.role === 'user'
                                    ? 'bg-white/15 text-white'
                                    : 'bg-primary/5 text-primary'
                                }`}>
                                  {msg.role === 'user' ? <User className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
                                  {msg.role === 'user' ? 'User' : 'AI Response'}
                                </div>
                                <p className={`text-xs font-mono ${msg.role === 'user' ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>{msg.timestamp.toLocaleTimeString()}</p>
                              </div>

                              <p className={`whitespace-pre-wrap break-words font-mono ${
                                msg.role === 'user'
                                  ? 'text-sm leading-relaxed text-primary-foreground'
                                  : 'text-[15px] leading-7 text-foreground'
                              }`}>
                                {msg.content}
                              </p>
                            </div>
                          </div>

                          {msg.role === 'user' && (
                            <div className="mt-8 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-slate-200">
                              <User className="h-4 w-4 text-slate-600" />
                            </div>
                          )}
                        </div>
                      ))}

                      {isLoading && (
                        <div className="flex gap-3 justify-start">
                          <div className="mt-8 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-primary">
                            <Bot className="h-4 w-4 text-white" />
                          </div>
                          <div className="max-w-[92%] flex-1 rounded-2xl border border-primary/10 bg-slate-50 p-4 shadow-[0_18px_40px_-32px_rgba(29,78,216,0.28)]">
                            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary/5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                              <Bot className="h-3 w-3" />
                              AI Response
                            </div>
                            <Loader2 className="h-5 w-5 animate-spin text-primary" />
                          </div>
                        </div>
                      )}
                    </div>
                  </ScrollArea>

                  <div className="border-t border-border/80 bg-slate-50/70 p-4 md:p-5">
                    <div className="rounded-2xl border border-border bg-white p-2 shadow-sm">
                      <div className="flex flex-col gap-2 md:flex-row md:items-start">
                        <Textarea
                          ref={chatTextareaRef}
                          placeholder="예: Al-Si 7% 합금의 등축정 응고 시뮬레이션을 하고 싶어요..."
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSendMessage();
                            }
                          }}
                          disabled={isLoading}
                          className="h-[42px] min-h-[42px] flex-1 resize-none overflow-y-auto rounded-xl border-0 bg-transparent px-3 pt-0.5 pb-1 font-mono text-[13px] leading-5 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                        />
                        <Button
                          onClick={() => handleSendMessage()}
                          disabled={isLoading || !chatInput.trim()}
                          size="sm"
                          className="h-9 rounded-xl bg-primary px-5 text-white hover:bg-primary/90 md:mt-0.5 md:w-[44px] md:self-start md:px-0"
                        >
                          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {showConfirmation && (
            <Card className="border-primary/15 bg-primary/5 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.12)]">
              <CardHeader className="border-b border-primary/10">
                <CardTitle className="flex items-center gap-2 text-primary">
                  <AlertCircle className="h-5 w-5" />
                  자동 생성된 파라미터 확인
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  LLM이 추천한 값입니다. 적용 전에 생성 이유까지 같이 검토할 수 있습니다.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 lg:grid-cols-2">
                  {autofilledParams.map((param, idx) => (
                    <div key={idx} className="rounded-2xl border border-primary/10 bg-white p-4">
                      <div className="mb-2 flex items-start justify-between gap-3">
                        <span className="font-mono font-bold text-foreground">{param.name}</span>
                        <span className="font-mono text-sm text-primary">{param.value}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{param.reason}</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button
                    onClick={handleConfirmAutoFill}
                    className="flex-1 bg-primary text-white hover:bg-primary/90"
                  >
                    <Check className="mr-2 h-4 w-4" />
                    현재 파라미터에 적용
                  </Button>
                  <Button
                    onClick={() => setShowConfirmation(false)}
                    variant="outline"
                    className="border-primary/20 text-primary hover:bg-primary/5"
                  >
                    취소
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-border/80 bg-white/95 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.18)]">
            <CardHeader className="border-b border-border/80 bg-slate-50/80">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-2xl">
                    <Cpu className="h-5 w-5 text-primary" />
                    전체 파라미터 검토 및 편집
                  </CardTitle>
                  <CardDescription className="mt-2 text-muted-foreground">
                    아코디언 없이 모든 파라미터를 노출해 연구원 피드백 시 한 화면에서 바로 비교하고 수정할 수 있습니다.
                  </CardDescription>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button
                    onClick={handleSendToChat}
                    variant="outline"
                    size="sm"
                    className="border-border bg-white hover:border-primary/40 hover:text-primary"
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    현재 설정을 채팅으로 전송
                  </Button>
                  <Button
                    onClick={handleExportJSON}
                    variant="default"
                    size="sm"
                    className="bg-primary text-white hover:bg-primary/90"
                  >
                    <Download className="mr-2 h-4 w-4" />
                    전체 파라미터 다운받기
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
                <div className="rounded-2xl border border-border bg-slate-50/80 p-5">
                  <p className="mb-3 text-xs uppercase tracking-[0.18em] text-muted-foreground">Parameter Snapshot</p>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {parameterCards.map((item) => (
                      <div key={item.label} className="rounded-xl border border-border bg-white p-4">
                        <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{item.label}</p>
                        <p className="mt-2 text-base font-semibold text-foreground">{item.value}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-slate-50/80 p-5">
                  <Label className="mb-3 block text-xs font-mono text-muted-foreground">PRESET CONFIGURATIONS</Label>
                  <Select value={selectedPreset} onValueChange={handlePresetChange}>
                    <SelectTrigger className="border-border bg-white font-mono focus:border-primary focus:ring-primary/20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-white">
                      {Object.keys(PRESETS).map((presetName) => (
                        <SelectItem key={presetName} value={presetName} className="font-mono">
                          {presetName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="mt-4 space-y-2 rounded-xl border border-border bg-white p-4">
                    <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Composition</p>
                    {params.elements.map((element, idx) => (
                      <div key={`${element.name}-${idx}`} className="flex items-center justify-between text-sm text-foreground">
                        <span>{element.name || `Element ${idx + 1}`}</span>
                        <span className="font-mono text-muted-foreground">{element.weight} wt%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {validationErrors.length > 0 && (
                <Alert variant="destructive" className="border-red-900 bg-red-950/50">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle className="font-mono">검증 오류</AlertTitle>
                  <AlertDescription>
                    <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-xs">
                      {validationErrors.map((error, idx) => (
                        <li key={idx}>{error}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}

              <div className="grid gap-4 2xl:grid-cols-2">
                <section className="rounded-2xl border border-border bg-white p-5">
                  <div className="mb-5 flex items-center gap-2">
                    <CircleDot className="h-4 w-4 text-primary" />
                    <h3 className="text-lg font-semibold">합금 시스템</h3>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Base Element</Label>
                      <Input
                        value={params.alloyBase}
                        onChange={(e) => setParams({ ...params, alloyBase: e.target.value.toUpperCase() })}
                        placeholder="AL"
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Number of Components</Label>
                      <Input
                        type="number"
                        value={params.nComponents}
                        onChange={(e) => setParams({ ...params, nComponents: parseInt(e.target.value) || 2 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                  </div>

                  <div className="mt-5">
                    <div className="mb-3 flex items-center justify-between">
                      <Label className="text-xs font-mono text-muted-foreground">Solute Elements (wt%)</Label>
                      <Button
                        onClick={addElement}
                        size="sm"
                        variant="outline"
                        className="h-8 border-border hover:border-primary/40 hover:text-primary"
                      >
                        + 원소 추가
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {params.elements.map((element, idx) => (
                        <div key={idx} className="grid gap-3 rounded-xl border border-border bg-slate-50/70 p-4 md:grid-cols-[minmax(0,1fr)_140px_auto]">
                          <Input
                            value={element.name}
                            onChange={(e) => updateElement(idx, 'name', e.target.value.toUpperCase())}
                            placeholder="SI"
                            className="border-border bg-white font-mono text-sm focus:border-primary focus:ring-primary/20"
                          />
                          <Input
                            type="number"
                            step="0.1"
                            value={element.weight}
                            onChange={(e) => updateElement(idx, 'weight', parseFloat(e.target.value) || 0)}
                            placeholder="5.0"
                            className="border-border bg-white font-mono text-sm focus:border-primary focus:ring-primary/20"
                          />
                          <div className="flex items-center justify-between gap-2 md:justify-end">
                            <span className="text-xs font-mono text-muted-foreground">wt%</span>
                            {params.elements.length > 1 && (
                              <Button
                                onClick={() => removeElement(idx)}
                                size="sm"
                                variant="ghost"
                                className="text-red-400 hover:bg-red-950/30 hover:text-red-300"
                              >
                                x
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-border bg-white p-5">
                  <div className="mb-5 flex items-center gap-2">
                    <Activity className="h-4 w-4 text-primary" />
                    <h3 className="text-lg font-semibold">공정 조건</h3>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Cooling Rate (K/s)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={params.coolRate}
                        onChange={(e) => setParams({ ...params, coolRate: parseFloat(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Undercooling (K)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={params.undercooling}
                        onChange={(e) => setParams({ ...params, undercooling: parseFloat(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Temp. Gradient (K/m)</Label>
                      <Input
                        type="number"
                        step="100"
                        value={params.tempGrad}
                        onChange={(e) => setParams({ ...params, tempGrad: parseFloat(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-border bg-white p-5">
                  <div className="mb-5 flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-primary" />
                    <h3 className="text-lg font-semibold">도메인 설정</h3>
                  </div>
                  <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <Label className="text-xs font-mono text-muted-foreground">Dimension</Label>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant={params.dimension === '2D' ? 'default' : 'outline'}
                        onClick={() => setParams({ ...params, dimension: '2D', gridY: 1 })}
                        className={params.dimension === '2D' ? 'bg-primary text-white hover:bg-primary/90' : 'border-border bg-white hover:border-primary/40 hover:text-primary'}
                      >
                        2D
                      </Button>
                      <Button
                        size="sm"
                        variant={params.dimension === '3D' ? 'default' : 'outline'}
                        onClick={() => setParams({ ...params, dimension: '3D', gridY: 500 })}
                        className={params.dimension === '3D' ? 'bg-primary text-white hover:bg-primary/90' : 'border-border bg-white hover:border-primary/40 hover:text-primary'}
                      >
                        3D
                      </Button>
                    </div>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Grid X</Label>
                      <Input
                        type="number"
                        value={params.gridX}
                        onChange={(e) => setParams({ ...params, gridX: parseInt(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Grid Y</Label>
                      <Input
                        type="number"
                        value={params.gridY}
                        onChange={(e) => setParams({ ...params, gridY: parseInt(e.target.value) || 0 })}
                        disabled={params.dimension === '2D'}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Grid Z</Label>
                      <Input
                        type="number"
                        value={params.gridZ}
                        onChange={(e) => setParams({ ...params, gridZ: parseInt(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">dx (m)</Label>
                      <Input
                        type="number"
                        step="1e-9"
                        value={params.dx}
                        onChange={(e) => setParams({ ...params, dx: parseFloat(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-border bg-white p-5">
                  <div className="mb-5 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <h3 className="text-lg font-semibold">위상장 파라미터</h3>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Interface Width</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={params.interfaceWidth}
                        onChange={(e) => setParams({ ...params, interfaceWidth: parseFloat(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">sigma_SL (J/m2)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={params.sigmaSL}
                        onChange={(e) => setParams({ ...params, sigmaSL: parseFloat(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">sigma_SS (J/m2)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={params.sigmaSS}
                        onChange={(e) => setParams({ ...params, sigmaSS: parseFloat(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-border bg-white p-5 2xl:col-span-2">
                  <div className="mb-5 flex items-center gap-2">
                    <CircleDot className="h-4 w-4 text-primary" />
                    <h3 className="text-lg font-semibold">핵생성 설정</h3>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Grain Count</Label>
                      <Input
                        type="number"
                        value={params.nGrains}
                        onChange={(e) => setParams({ ...params, nGrains: parseInt(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Period (steps)</Label>
                      <Input
                        type="number"
                        value={params.nperiod}
                        onChange={(e) => setParams({ ...params, nperiod: parseInt(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block text-xs font-mono text-muted-foreground">Critical dF</Label>
                      <Input
                        type="number"
                        step="1e5"
                        value={params.critdf}
                        onChange={(e) => setParams({ ...params, critdf: parseFloat(e.target.value) || 0 })}
                        className="border-border bg-background font-mono focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </section>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="border-border/80 bg-white/95 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.18)]">
            <CardHeader className="border-b border-border/80 bg-slate-50/80">
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Play className="h-5 w-5 text-primary" />
                실행 패널
              </CardTitle>
              <CardDescription className="mt-2 text-muted-foreground">
                현재 파라미터 상태를 확인한 뒤 바로 실행하거나 중지할 수 있습니다.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-6">
              <div>
                <Label className="mb-3 block text-xs font-mono text-muted-foreground">SIMULATION PROMPT</Label>
                <Textarea
                  placeholder="예: Al-7%Si 합금의 등축정 응고를 냉각속도 10 K/s로 시뮬레이션"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={simulationStatus === 'running'}
                  className="min-h-[140px] rounded-2xl border-border bg-background font-mono text-sm focus:border-primary focus:ring-primary/20"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                {simulationStatus === 'idle' || simulationStatus === 'completed' || simulationStatus === 'error' ? (
                  <Button
                    onClick={handleRunSimulation}
                    disabled={validationErrors.length > 0}
                    className="h-12 rounded-2xl bg-primary font-bold text-white hover:bg-primary/90"
                  >
                    <Play className="mr-2 h-5 w-5" />
                    시뮬레이션 시작
                  </Button>
                ) : (
                  <Button
                    onClick={handleStopSimulation}
                    variant="destructive"
                    className="h-12 rounded-2xl font-bold"
                  >
                    <Square className="mr-2 h-5 w-5" />
                    중지
                  </Button>
                )}

                <Button
                  onClick={() => {
                    setSimulationStatus('idle');
                    setProgress(0);
                    setLogs([]);
                  }}
                  variant="outline"
                  className="h-12 rounded-2xl border-border bg-white hover:border-primary/40 hover:text-primary"
                >
                  <RefreshCw className="h-5 w-5" />
                </Button>
              </div>

              <div className="rounded-2xl border border-border bg-slate-50/80 p-4">
                <div className="flex items-center gap-3">
                  <div className={`h-3 w-3 rounded-full ${
                    simulationStatus === 'running' ? 'bg-primary animate-pulse' :
                    simulationStatus === 'completed' ? 'bg-green-500' :
                    simulationStatus === 'error' ? 'bg-red-500' : 'bg-slate-400'
                  }`} />
                  <div className="flex-1">
                    <p className="font-mono text-sm font-bold text-foreground">
                      {simulationStatus === 'running' ? 'RUNNING' :
                       simulationStatus === 'completed' ? 'COMPLETED' :
                       simulationStatus === 'error' ? 'ERROR' : 'IDLE'}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{currentStep}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">ETA</p>
                    <p className="font-mono text-sm font-bold text-primary">{eta}</p>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <Label className="text-xs font-mono text-muted-foreground">PROGRESS</Label>
                    <span className="text-xs font-mono font-bold text-primary">{progress.toFixed(1)}%</span>
                  </div>
                  <Progress value={progress} className="h-3 border border-border bg-slate-200" />
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-slate-50/80 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <Label className="text-xs font-mono text-muted-foreground">SYSTEM LOG</Label>
                  {currentJobId && <span className="text-[11px] text-muted-foreground">{currentJobId}</span>}
                </div>
                <div className="h-[220px] overflow-y-auto rounded-xl border border-border bg-white p-4 font-mono text-xs">
                  {logs.length > 0 ? logs.map((log, idx) => (
                    <div key={idx} className="mb-1 text-primary">
                      <span className="text-slate-400">[{new Date().toLocaleTimeString()}]</span> {log}
                    </div>
                  )) : (
                    <div className="flex h-full items-center justify-center text-muted-foreground">실행 로그가 여기에 표시됩니다.</div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/80 bg-white/95 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.18)]">
            <CardHeader className="border-b border-border/80 bg-slate-50/80">
              <CardTitle className="flex items-center gap-2 text-xl">
                <SettingsIcon className="h-5 w-5 text-primary" />
                시스템 정보
              </CardTitle>
              <CardDescription className="text-muted-foreground">서버 연결과 주요 API 경로를 함께 확인합니다.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-3 rounded-2xl border border-border bg-slate-50/80 p-4 sm:flex-row sm:items-center">
                <div className={`h-4 w-4 rounded-full ${
                  serverStatus === 'online' ? 'bg-green-500 animate-pulse' :
                  serverStatus === 'offline' ? 'bg-red-500' :
                  'bg-yellow-500 animate-pulse'
                }`} />
                <div className="flex-1">
                  <p className="font-mono text-sm font-bold text-foreground">
                    {serverStatus === 'online' ? 'ONLINE' :
                     serverStatus === 'offline' ? 'OFFLINE' :
                     'CHECKING...'}
                  </p>
                  <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{API_URL}</p>
                </div>
                <Button
                  onClick={checkServerHealth}
                  size="sm"
                  variant="outline"
                  className="w-full border-border bg-white hover:border-primary/40 hover:text-primary sm:w-auto"
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  재확인
                </Button>
              </div>

              <div>
                <Label className="mb-3 block text-xs font-mono text-muted-foreground">API ENDPOINTS</Label>
                <div className="space-y-2">
                  {[
                    { method: 'POST', path: '/api/v1/chat-sessions', desc: 'Create chat session' },
                    { method: 'POST', path: '/api/v1/chat-sessions/{id}/messages', desc: 'Send message + LLM' },
                    { method: 'POST', path: '/api/v1/simulations/{id}/jobs', desc: 'Submit job' },
                    { method: 'GET', path: '/api/v1/jobs/{id}', desc: 'Job status' },
                    { method: 'POST', path: '/api/v1/jobs/{id}/cancel', desc: 'Cancel job' },
                    { method: 'GET', path: '/api/v1/auth/me', desc: 'Auth check' },
                  ].map((endpoint, idx) => (
                    <div key={idx} className="flex flex-col gap-2 rounded-xl border border-border bg-slate-50/70 p-3 sm:flex-row sm:items-center">
                      <span className={`rounded px-2 py-1 text-xs font-bold ${
                        endpoint.method === 'POST' ? 'bg-primary/10 text-primary' : 'bg-sky-100 text-sky-700'
                      }`}>
                        {endpoint.method}
                      </span>
                      <span className="flex-1 break-all font-mono text-sm text-foreground">{endpoint.path}</span>
                      <span className="text-xs text-muted-foreground sm:text-right">{endpoint.desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-12 border-t border-border bg-white/70 backdrop-blur-sm">
        <div className="mx-auto w-full max-w-[1800px] px-4 py-6 md:px-8">
          <p className="text-center text-xs font-mono text-muted-foreground">
            COMPUTATIONAL MATERIALS SCIENCE LAB · KOOKMIN UNIVERSITY · PFM SIMULATION ENGINE v2.0
          </p>
        </div>
      </div>
    </div>
  );
}
