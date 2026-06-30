import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Simulation2Page } from './Simulation2Page';
import {
  getPfmChatDraftKey,
  PFM_RECENT_FILE_CONTENT_STORE_SAFE_MAX_LENGTH,
  usePfmDraftStore,
} from '@/components/simulation/sessions/usePfmDraftStore';
import { refreshAccessToken } from '@/lib/auth';
import { JOB_POLL_REQUEST_TIMEOUT_MS } from './simulation2/workflowHelpers';

const mocks = vi.hoisted(() => ({
  createChatSession: vi.fn(),
  updateChatSession: vi.fn(),
  deleteChatSession: vi.fn(),
  sendChatSessionMessage: vi.fn(),
  getChatSession: vi.fn(),
  getChatSessionMessages: vi.fn(),
  createSimulation: vi.fn(),
  getSimulation: vi.fn(),
  getSimulationInputPreview: vi.fn(),
  submitSimulationJob: vi.fn(),
  updateSimulation: vi.fn(),
  cancelJob: vi.fn(),
  getJob: vi.fn(),
  listJobEvents: vi.fn(),
  listSimulationJobs: vi.fn(),
  createJobMonitorWebSocketUrl: vi.fn(() => 'ws://pfm.test/api/v1/jobs/job-1/monitor/ws'),
  listSimulationResults: vi.fn(),
  getResult: vi.fn(),
  listResultFields: vi.fn(),
  listResultFieldFiles: vi.fn(),
  downloadResultFile: vi.fn(),
  createVisualization: vi.fn(),
  createVisualizationWebSocketUrl: vi.fn(() => 'ws://pfm.test/api/v1/visualizations/viz-1/ws'),
  deleteVisualization: vi.fn(),
  deleteVisualizationKeepalive: vi.fn(),
  downloadVisualizationScreenshot: vi.fn(),
  getVisualization: vi.fn(),
  updateVisualization: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/components/simulation/workbench/BugReportButton', () => ({
  BugReportButton: () => <button type="button">Bug report</button>,
}));

<<<<<<< HEAD:components/pages/Simulation2Page.test.tsx
vi.mock('@/components/LanguageProvider', () => {
  const translations: Record<string, string> = {
    'pfm.workspace.default_title': 'PFM 시뮬레이션 워크벤치',
    'pfm.status.idle': '대기 중',
    'pfm.status.chatting': 'AI가 요청을 분석 중...',
    'pfm.status.draft': '시뮬레이션 파라미터 설정 중',
    'pfm.status.submitting': '실행 작업 제출 중...',
    'pfm.status.queued': '시뮬레이션 대기 중...',
    'pfm.status.running': '시뮬레이션 실행 중...',
    'pfm.status.completed': '시뮬레이션 완료',
    'pfm.status.visualizing': '시각화 세션 생성 중...',
    'pfm.status.ready': '시각화 준비 완료!',
    'pfm.status.failed': '오류 발생',
    'pfm.status.cancelled': '취소됨',
    'pfm.action.refresh': '새로고침',
    'pfm.action.run': '실행',
    'pfm.action.start_simulation': '시뮬레이션 시작',
    'pfm.action.review_parameters': '파라미터 검토 필요',
    'pfm.action.processing_request': '요청 처리 중',
    'pfm.action.stop_running_simulation': '시뮬레이션 중단',
    'pfm.action.cancel_job': '작업 취소',
    'pfm.action.cancel_submitted_job': '제출된 작업 취소',
    'pfm.action.cancel_queued_job': '대기 중 작업 취소',
    'pfm.action.job_not_cancellable': '취소할 수 없는 작업입니다',
    'pfm.action.open_visualization': '시각화 열기',
    'pfm.action.close_visualization': '시각화 종료',
    'pfm.action.checking_visualization': '시각화 가능 여부 확인 중',
    'pfm.action.visualization_check_failed': '시각화 가능 여부를 확인하지 못했습니다',
    'pfm.action.no_completed_result': '완료된 결과가 없어 시각화를 열 수 없습니다',
    'pfm.action.parameters': '파라미터',
    'pfm.action.visualization': '시각화',
    'pfm.action.result': 'Result',
    'pfm.action.copy': '복사',
    'pfm.action.input': 'Input',
    'pfm.action.open': '열기',
    'pfm.action.close': '닫기',
    'pfm.tab.chat': '채팅창',
    'pfm.tab.visualization': '시각화',
    'pfm.tab.result_explorer': 'Result Explorer',
    'pfm.layout.collapse_left': '좌측 패널 접기',
    'pfm.layout.open_left': '좌측 패널 열기',
    'pfm.layout.collapse_right': '우측 패널 접기',
    'pfm.layout.open_right': '우측 패널 열기',
    'pfm.layout.resize_left': '좌측 패널 너비 조절',
    'pfm.layout.resize_right': '우측 패널 너비 조절',
    'pfm.layout.resize_height': '전체 워크벤치 높이 조절',
    'pfm.context.run': 'Run Context',
    'pfm.context.status': 'status',
    'pfm.context.simulation': 'simulation',
    'pfm.context.job': 'job',
    'pfm.context.result': 'result',
    'pfm.context.created': 'created',
    'pfm.context.none': 'none',
    'pfm.visualization.empty_title': '시각화할 결과가 선택되지 않았습니다.',
    'pfm.visualization.empty_desc': '완료된 result를 열면 VTK.js viewer가 표시됩니다.',
    'pfm.visualization.field': 'Field',
    'pfm.visualization.split_screen': '화면 분할',
    'pfm.visualization.controlling': '제어 중',
    'pfm.visualization.viewer_tools': 'Viewer tools',
    'pfm.visualization.tools_placeholder': '완료된 result를 열면 컬러맵, range, probe, profile, stats, export 도구가 여기에 표시됩니다.',
    'pfm.message.creating_session': '대화 세션 생성 중...',
    'pfm.message.parameters_ready': '파라미터가 준비되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.',
    'pfm.message.parameters_saved': '파라미터가 저장되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.',
    'pfm.message.manual_draft_created': '수동 시뮬레이션 초안을 생성했습니다.',
    'pfm.message.no_visualizable_fields': '시각화 가능한 결과 필드가 없습니다.',
    'pfm.message.visualization_prepare_failed': '시각화 준비 실패',
    'pfm.chat.new_chat': '새 채팅',
    'pfm.chat.title_required': '제목을 입력하세요.',
    'pfm.chat.title_too_long': '제목은 200자 이하로 입력하세요.',
    'pfm.chat.session_title_label': '채팅 세션 제목',
    'pfm.chat.save_title': '제목 저장',
    'pfm.chat.cancel_title_edit': '제목 편집 취소',
    'pfm.chat.edit_session_title': '세션 제목 편집',
    'pfm.chat.edit_title_after_session': '세션 생성 후 제목을 편집할 수 있습니다',
    'pfm.chat.delete_session': '세션 삭제',
    'pfm.chat.no_session_to_delete': '삭제할 세션이 없습니다',
    'pfm.chat.greeting_prefix': '안녕하세요,',
    'pfm.chat.greeting_suffix': '님! 오늘은 어떤 시뮬레이션을 실험하시고 싶으신가요?',
    'pfm.chat.default_nickname': '연구원',
    'pfm.chat.assistant_pending': '챗봇이 답변을 생성중입니다.',
    'pfm.chat.parameter_value_review_needed': '파라미터 값 검토가 필요합니다',
    'pfm.chat.parameter_review_needed': '파라미터 검토가 필요합니다',
    'pfm.chat.missing_parameters': '누락된 파라미터',
    'pfm.chat.llm_review_hint': '필수 항목은 채워졌습니다. 숫자 범위와 파라미터 조합이 물리적으로 타당한지 확인해주세요.',
    'pfm.chat.parameter_panel_hint': '파라미터 패널에서 값을 직접 입력하거나 기본값을 적용해주세요.',
    'pfm.chat.start_waiting': '시뮬레이션 시작 대기 중',
    'pfm.chat.start_hint': '파라미터 검토가 끝나면 아래 버튼으로 실행을 시작하세요.',
    'pfm.chat.completed_title': '시뮬레이션 완료!',
    'pfm.chat.completed_hint': '위의 3D 뷰어에서 결과를 확인하세요. 필드, 컬러맵, 타임스텝을 변경할 수 있습니다.',
    'pfm.chat.send_placeholder': '시뮬레이션할 합금과 조건을 입력하세요 (예: Al-Si 7% 합금 등축정 응고)',
    'pfm.chat.send_message': '메시지 전송',
    'pfm.example.1': 'Al-Si 7% 합금의 등축정 응고 시뮬레이션',
    'pfm.example.2': 'Al-Mg 5% 고용체 응고 시뮬레이션',
    'pfm.example.3': 'Al-Cu 4% 석출 경화 합금 시뮬레이션',
    'pfm.example.4': 'Fe-Nd-B 자석 합금 시뮬레이션',
  };

  return {
    useLanguage: () => ({
      language: 'ko',
      setLanguage: vi.fn(),
      toggleLanguage: vi.fn(),
      t: (key: string) => translations[key] ?? key,
    }),
  };
});

vi.mock('@/components/simulation/WorkspaceTabsCard', () => ({
=======
vi.mock('@/components/simulation/results/WorkspaceTabsCard', () => ({
>>>>>>> origin/dev:components/pages/simulation/Simulation2Page.test.tsx
  WorkspaceTabsCard: ({
    simulations,
    jobResults,
  }: {
    simulations: { simulationRefreshKey?: number };
    jobResults: { currentSimulationTitle?: string | null };
  }) => (
    <div data-testid="workspace-tabs" data-refresh-key={simulations.simulationRefreshKey ?? 0}>
      {jobResults.currentSimulationTitle}
    </div>
  ),
}));

vi.mock('@/components/simulation/viewer/VtkResultViewer', () => ({
  VtkResultViewer: ({
    resultId,
    fieldName,
  }: {
    resultId: string;
    fieldName: string;
  }) => (
    <div data-testid="vtk-result-viewer" data-result-id={resultId} data-field-name={fieldName}>
      VTK viewer
      <button type="button" title="카메라 초기화">reset camera</button>
      <button type="button" title="PNG 저장">download png</button>
    </div>
  ),
}));

vi.mock('@/components/ui/scroll-area', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  const MockScrollArea = React.forwardRef<HTMLDivElement, { children: ReactNode }>(
    ({ children }, ref) => <div ref={ref}>{children}</div>,
  );
  MockScrollArea.displayName = 'MockScrollArea';

  return {
    ScrollArea: MockScrollArea,
    scrollScrollAreaToBottom: vi.fn(),
  };
});

vi.mock('@/lib/apiClient', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    details: Record<string, unknown>;

    constructor(
      status = 500,
      body: { error?: { message?: string; code?: string; details?: Record<string, unknown> } } = {},
    ) {
      super(body?.error?.message || 'API error');
      this.status = status;
      this.code = body?.error?.code || 'API_ERROR';
      this.details = body?.error?.details || {};
    }
  },
}));

vi.mock('@/lib/api/chatSessions', () => ({
  createChatSession: mocks.createChatSession,
  updateChatSession: mocks.updateChatSession,
  deleteChatSession: mocks.deleteChatSession,
  getChatSession: mocks.getChatSession,
  getChatSessionMessages: mocks.getChatSessionMessages,
  sendChatSessionMessage: mocks.sendChatSessionMessage,
}));

vi.mock('@/lib/api/simulations', () => ({
  createSimulation: mocks.createSimulation,
  getSimulation: mocks.getSimulation,
  getSimulationInputPreview: mocks.getSimulationInputPreview,
  normalizeSimulationCompositionDto: (composition: unknown) => {
    if (!composition || typeof composition !== 'object' || Array.isArray(composition)) return null;
    const record = composition as Record<string, unknown>;
    if (record.solutes && typeof record.solutes === 'object') return record;

    const solutes = Object.fromEntries(
      Object.entries(record).filter(([element, value]) => (
        element !== 'Al' && typeof value === 'number'
      )),
    );

    return {
      solvent: 'Al',
      solutes,
    };
  },
  updateSimulation: mocks.updateSimulation,
}));

vi.mock('@/lib/api/jobs', () => ({
  cancelJob: mocks.cancelJob,
  createJobMonitorWebSocketUrl: mocks.createJobMonitorWebSocketUrl,
  getJob: mocks.getJob,
  isActiveJobStatus: (status: string | null | undefined) =>
    status === 'submitted' || status === 'pending' || status === 'running',
  isCancellableJobStatus: (status: string | null | undefined) =>
    status === 'submitted' || status === 'pending' || status === 'running',
  isTerminalJobStatus: (status: string | null | undefined) =>
    status === 'completed' || status === 'failed' || status === 'cancelled',
  listJobEvents: mocks.listJobEvents,
  listSimulationJobs: mocks.listSimulationJobs,
  submitSimulationJob: mocks.submitSimulationJob,
}));

vi.mock('@/lib/api/results', () => ({
  downloadResultFile: mocks.downloadResultFile,
  getResult: mocks.getResult,
  listResultFieldFiles: mocks.listResultFieldFiles,
  listResultFields: mocks.listResultFields,
  listSimulationResults: mocks.listSimulationResults,
}));

vi.mock('@/lib/api/visualizations', () => ({
  createVisualization: mocks.createVisualization,
  createVisualizationWebSocketUrl: mocks.createVisualizationWebSocketUrl,
  deleteVisualization: mocks.deleteVisualization,
  deleteVisualizationKeepalive: mocks.deleteVisualizationKeepalive,
  downloadVisualizationScreenshot: mocks.downloadVisualizationScreenshot,
  getVisualization: mocks.getVisualization,
  updateVisualization: mocks.updateVisualization,
}));

vi.mock('@/lib/auth', () => ({
  getAccessToken: vi.fn(() => 'token-1'),
  refreshAccessToken: vi.fn(),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

const websocketInstances: MockWebSocket[] = [];

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;

  readonly url: string;
  readyState = MockWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(url: string) {
    this.url = url;
    websocketInstances.push(this);
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.({ code: 1000 });
  }

  open() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  closeWith(code: number) {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.({ code });
  }
}

function mockSuccessfulChatSend() {
  mocks.createChatSession.mockResolvedValue({ sessionId: 'session-1' });
  mocks.sendChatSessionMessage.mockResolvedValue({
    userMessage: {
      messageId: 'user-message-1',
      role: 'user',
      content: 'Al-Si alloy',
      createdAt: '2026-05-15T00:00:00.000Z',
    },
    assistantMessage: { content: 'Assistant response' },
    simulationDraft: null,
  });
}

const runningJob = {
  jobId: 'job-1',
  simulationId: 'sim-1',
  status: 'running',
  mpiNodes: ['i003:5'],
  mpiProcesses: 5,
  submittedAt: '2026-05-15T00:20:00.000Z',
  startedAt: '2026-05-15T00:20:01.000Z',
  finishedAt: null,
  resultId: null,
  labJobId: 'lab-job-1',
  progress: 0.25,
  currentStep: 'Running',
  errorMessage: null,
} as const;

const jobPollRequestOptions = { timeoutMs: JOB_POLL_REQUEST_TIMEOUT_MS };

function mockRestoredSession(overrides: Record<string, unknown> = {}) {
  mocks.getChatSession.mockResolvedValue({
    sessionId: 'session-1',
    title: 'Old Session',
    status: 'active',
    linkedSimulationId: 'sim-1',
    createdAt: '2026-05-15T00:00:00.000Z',
    updatedAt: '2026-05-15T00:00:00.000Z',
  });
  mocks.getChatSessionMessages.mockResolvedValue({ items: [] });
  mocks.getSimulation.mockResolvedValue({
    simulationId: 'sim-1',
    title: 'Old Simulation',
    status: 'ready',
    chatSessionId: 'session-1',
    simulationType: null,
    alloySystem: null,
    composition: null,
    parameters: {},
    isExecutable: false,
    missingFields: [],
    createdAt: '2026-05-15T00:00:00.000Z',
    updatedAt: '2026-05-15T00:00:00.000Z',
    ...overrides,
  });
  mocks.getSimulationInputPreview.mockResolvedValue({
    simulationId: 'sim-1',
    filename: 'input.txt',
    content: '',
    summary: '',
    generatedAt: '2026-05-15T00:00:00.000Z',
  });
}

function renderPage() {
  render(<Simulation2Page />);
  return screen.getByRole('textbox') as HTMLTextAreaElement;
}

function getStoredChatDraftValue(chatSessionId: string | null) {
  return usePfmDraftStore.getState().chatInputs[getPfmChatDraftKey(chatSessionId)]?.value;
}

function createEditableParameterDraft() {
  return {
    alloySystem: 'Al-Si',
    composition: {
      solvent: 'Al',
      solutes: {
        Si: 7,
      },
    },
    gridSize: [64, 32, 1] as [number, number, number],
    coolingRate: 8,
    dimension: '2D',
    simulationType: 'solidification',
    extraParameters: {
      customNumber: 99,
    },
  };
}

function mockReadyParameterSession() {
  mockRestoredSession({
    status: 'ready',
    simulationType: 'solidification',
    alloySystem: 'Al-Si',
    composition: {
      solvent: 'Al',
      solutes: {
        Si: 7,
      },
    },
    parameters: {
      gridSize: [32, 16, 1],
      coolingRate: 6,
      dimension: '2D',
      customNumber: 12,
    },
    isExecutable: true,
  });
}

function mockUpdatedParameterSession() {
  mocks.updateSimulation.mockResolvedValue({
    simulationId: 'sim-1',
    title: 'Old Simulation',
    status: 'ready',
    chatSessionId: 'session-1',
    simulationType: 'solidification',
    alloySystem: 'Al-Si',
    composition: {
      solvent: 'Al',
      solutes: {
        Si: 7,
      },
    },
    parameters: {
      gridSize: [64, 32, 1],
      coolingRate: 8,
      dimension: '2D',
      customNumber: 99,
    },
    isExecutable: true,
    missingFields: [],
    createdAt: '2026-05-15T00:00:00.000Z',
    updatedAt: '2026-05-15T00:10:00.000Z',
  });
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('Simulation2Page chat input', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    usePfmDraftStore.getState().resetPfmDraftStore();
    websocketInstances.length = 0;
    vi.stubGlobal('WebSocket', MockWebSocket);
    mocks.updateChatSession.mockResolvedValue({
      sessionId: 'session-1',
      title: 'Renamed Session',
      status: 'active',
      linkedSimulationId: 'sim-1',
      createdAt: '2026-05-15T00:00:00.000Z',
      updatedAt: '2026-05-15T00:10:00.000Z',
    });
    mocks.deleteChatSession.mockResolvedValue({
      sessionId: 'session-1',
      status: 'deleted',
      deletedSessionCount: 1,
      deletedMessageCount: 0,
      deletedSimulationCount: 0,
      deletedJobCount: 0,
      deletedJobEventCount: 0,
      deletedResultCount: 0,
      deletedVisualizationCount: 0,
      labResultDeletions: [],
    });
    mocks.listSimulationResults.mockResolvedValue({ items: [] });
    mocks.getResult.mockResolvedValue({
      resultId: 'result-1',
      simulationId: 'sim-1',
      jobId: 'job-1',
      status: 'completed',
      completedAt: '2026-05-15T00:30:00.000Z',
      files: [],
      summary: {
        fields: ['temperature', 'phase'],
      },
    });
    mocks.listResultFields.mockResolvedValue({
      resultId: 'result-1',
      fields: ['temperature', 'phase'],
      items: [],
      totalFiles: null,
      totalSizeBytes: null,
      catalogStatus: 'ready',
    });
    mocks.listResultFieldFiles.mockResolvedValue({
      resultId: 'result-1',
      fieldName: 'phase',
      items: [],
      page: 1,
      size: 100,
      total: 0,
      hasNext: false,
      catalogStatus: 'ready',
    });
    mocks.downloadResultFile.mockResolvedValue({
      blob: new Blob(['result'], { type: 'application/octet-stream' }),
      filename: 'result.bin',
      contentType: 'application/octet-stream',
    });
    mocks.createVisualization.mockResolvedValue({
      visualizationId: 'viz-1',
      resultId: 'result-1',
      status: 'created',
      viewerUrl: 'https://viewer.test/viz-1',
      websocketUrl: 'wss://upstream.test/viz-1',
      createdAt: '2026-05-15T00:31:00.000Z',
    });
    mocks.getVisualization.mockResolvedValue({
      visualizationId: 'viz-1',
      resultId: 'result-1',
      status: 'active',
      viewerUrl: 'https://viewer.test/viz-1',
      websocketUrl: 'wss://upstream.test/viz-1',
      fieldsAvailable: ['temperature', 'phase'],
      currentTimestep: 0,
      totalTimesteps: 10,
    });
    mocks.updateVisualization.mockResolvedValue({
      visualizationId: 'viz-1',
      status: 'active',
      updated: { reset: true },
    });
    mocks.downloadVisualizationScreenshot.mockResolvedValue({
      blob: new Blob(['png'], { type: 'image/png' }),
      filename: 'viz-1.png',
      contentType: 'image/png',
    });
    mocks.listSimulationJobs.mockResolvedValue({ items: [] });
    mocks.listJobEvents.mockResolvedValue({ items: [] });
    mocks.getJob.mockResolvedValue(runningJob);
    mocks.cancelJob.mockResolvedValue({
      jobId: 'job-1',
      status: 'cancelled',
      cancelledAt: '2026-05-15T00:21:00.000Z',
    });
    mocks.submitSimulationJob.mockResolvedValue({
      jobId: 'job-1',
      simulationId: 'sim-1',
      status: 'submitted',
      submittedAt: '2026-05-15T00:20:00.000Z',
      labJobId: null,
      warnings: [],
      expectedProcessCount: null,
    });
    mocks.createJobMonitorWebSocketUrl.mockReturnValue('ws://pfm.test/api/v1/jobs/job-1/monitor/ws');
    mockSuccessfulChatSend();
  });

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
    usePfmDraftStore.getState().resetPfmDraftStore();
  });

  it('sends the chat message when Enter is pressed without Shift', async () => {
    const user = userEvent.setup();
    const textarea = renderPage();

    await user.type(textarea, 'Al-Si alloy{enter}');

    await waitFor(() => {
      expect(mocks.createChatSession).toHaveBeenCalledWith({ title: 'Al-Si alloy' });
    });
    expect(mocks.sendChatSessionMessage).toHaveBeenCalledWith('session-1', { content: 'Al-Si alloy' });
    expect(textarea).toHaveValue('');
  });

  it('restores the new-session chat draft when session creation fails before message send', async () => {
    const user = userEvent.setup();
    const sessionRequest = createDeferred<{ sessionId: string }>();
    mocks.createChatSession.mockReturnValue(sessionRequest.promise);
    const textarea = renderPage();

    await user.type(textarea, 'Draft before session{enter}');

    await act(async () => {
      sessionRequest.reject(new Error('session create failed'));
      await sessionRequest.promise.catch(() => undefined);
      await Promise.resolve();
    });

    expect(await screen.findByText('UNKNOWN_ERROR')).toBeInTheDocument();
    expect(mocks.sendChatSessionMessage).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(getStoredChatDraftValue(null)).toBe('Draft before session');
    });
    expect(textarea).toHaveValue('Draft before session');

    mockSuccessfulChatSend();
    await user.type(textarea, '{enter}');
    expect(await screen.findByText('Assistant response')).toBeInTheDocument();
  });

  it('moves the chat draft to the created session key when message send fails after session creation', async () => {
    const user = userEvent.setup();
    const sendRequest = createDeferred<never>();
    mocks.sendChatSessionMessage.mockReturnValue(sendRequest.promise);
    const textarea = renderPage();

    await user.type(textarea, 'Draft after session{enter}');
    await waitFor(() => {
      expect(mocks.sendChatSessionMessage).toHaveBeenCalledWith('session-1', {
        content: 'Draft after session',
      });
    });

    await act(async () => {
      sendRequest.reject(new TypeError('Failed to fetch'));
      await sendRequest.promise.catch(() => undefined);
      await Promise.resolve();
    });

    expect(await screen.findByText('UNKNOWN_ERROR')).toBeInTheDocument();
    await waitFor(() => {
      expect(getStoredChatDraftValue('session-1')).toBe('Draft after session');
    });
    expect(getStoredChatDraftValue(null)).toBeUndefined();
    expect(textarea).toHaveValue('Draft after session');

    mockSuccessfulChatSend();
    await user.type(textarea, '{enter}');
    expect(await screen.findByText('Assistant response')).toBeInTheDocument();
  });

  it('does not restore a chat draft when the message reached backend but simulation detail loading fails', async () => {
    const user = userEvent.setup();
    mocks.sendChatSessionMessage.mockResolvedValue({
      userMessage: {
        messageId: 'user-message-1',
        role: 'user',
        content: 'Backend accepted request',
        createdAt: '2026-05-15T00:00:00.000Z',
      },
      assistantMessage: { content: 'Assistant accepted the request' },
      simulationDraft: {
        simulationId: 'sim-1',
        status: 'draft',
      },
    });
    mocks.getSimulation.mockRejectedValue(new Error('simulation detail failed'));
    const textarea = renderPage();

    await user.type(textarea, 'Backend accepted request{enter}');

    await waitFor(() => {
      expect(mocks.sendChatSessionMessage).toHaveBeenCalledWith('session-1', {
        content: 'Backend accepted request',
      });
    });
    await waitFor(() => {
      expect(mocks.getSimulation).toHaveBeenCalledWith('sim-1');
    });
    await waitFor(() => {
      expect(usePfmDraftStore.getState().chatInputs).toEqual({});
    });
    expect(textarea).toHaveValue('');
  });

  it('does not persist oversized recent simulation file content in the draft store', () => {
    const oversizedContent = 'x'.repeat(PFM_RECENT_FILE_CONTENT_STORE_SAFE_MAX_LENGTH + 1);

    usePfmDraftStore.getState().setRecentSimulationFile({
      simulationId: 'sim-1',
      fileId: 'AA_PFM_input.TXT',
      name: 'AA_PFM_input.TXT',
      source: 'generated-input',
      content: oversizedContent,
      metadata: {
        simulationStatus: 'ready',
      },
    });

    const recentSimulationFile = usePfmDraftStore.getState().recentSimulationFile;
    expect(recentSimulationFile?.content).toBeNull();
    expect(recentSimulationFile?.contentPersisted).toBe(false);
    expect(recentSimulationFile?.contentLength).toBe(oversizedContent.length);

    const persistedStore = JSON.parse(sessionStorage.getItem('pfm-draft-store-v1') ?? '{}');
    expect(persistedStore.state.recentSimulationFile.content).toBeNull();
    expect(JSON.stringify(persistedStore)).not.toContain(oversizedContent.slice(0, 100));
  });

  it('clears a failed request notice when the next chat request succeeds', async () => {
    const user = userEvent.setup();
    mocks.sendChatSessionMessage
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({
        userMessage: {
          messageId: 'user-message-2',
          role: 'user',
          content: 'Recovered request',
          createdAt: '2026-05-15T00:01:00.000Z',
        },
        assistantMessage: { content: 'Recovered response' },
        simulationDraft: null,
      });

    const textarea = renderPage();

    await user.type(textarea, 'Broken request{enter}');

    expect(await screen.findByText('UNKNOWN_ERROR')).toBeInTheDocument();

    await user.type(textarea, 'Recovered request{enter}');

    expect(await screen.findByText('Recovered response')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('UNKNOWN_ERROR')).not.toBeInTheDocument();
    });
  });

  it('keeps Shift+Enter as a newline without sending', async () => {
    const user = userEvent.setup();
    const textarea = renderPage();

    await user.type(textarea, 'line one');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    await user.type(textarea, 'line two');

    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.sendChatSessionMessage).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('line one\nline two');
  });

  it('does not send while an IME composition Enter keydown is active', async () => {
    const user = userEvent.setup();
    const textarea = renderPage();
    await user.type(textarea, 'compose');

    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'isComposing', { value: true });

    fireEvent(textarea, event);

    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.sendChatSessionMessage).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('compose');
  });

  it('renames the active chat session from the chat header', async () => {
    const user = userEvent.setup();
    mockRestoredSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    expect(await screen.findByText('Old Simulation')).toBeInTheDocument();
    const workspace = screen.getByTestId('workspace-tabs');
    const refreshKeyBeforeRename = Number(workspace.getAttribute('data-refresh-key') ?? 0);

    await user.click(await screen.findByTitle('세션 제목 편집'));
    const titleInput = screen.getByLabelText('채팅 세션 제목');
    await user.clear(titleInput);
    await user.type(titleInput, 'Renamed Session');
    await user.click(screen.getByTitle('제목 저장'));

    await waitFor(() => {
      expect(mocks.updateChatSession).toHaveBeenCalledWith('session-1', {
        title: 'Renamed Session',
      });
    });
    await waitFor(() => {
      expect(screen.getAllByText('Renamed Session').length).toBeGreaterThanOrEqual(2);
    });
    expect(Number(screen.getByTestId('workspace-tabs').getAttribute('data-refresh-key') ?? 0))
      .toBeGreaterThan(refreshKeyBeforeRename);
  });

  it('starts URL restore session metadata and message requests in parallel', async () => {
    const sessionRequest = createDeferred<{
      sessionId: string;
      title: string;
      status: string;
      linkedSimulationId: string;
      createdAt: string;
      updatedAt: string;
    }>();
    const messagesRequest = createDeferred<{ items: [] }>();

    mocks.getChatSession.mockReturnValue(sessionRequest.promise);
    mocks.getChatSessionMessages.mockReturnValue(messagesRequest.promise);
    mocks.getSimulation.mockResolvedValue({
      simulationId: 'sim-1',
      title: 'Old Simulation',
      status: 'ready',
      chatSessionId: 'session-1',
      simulationType: null,
      alloySystem: null,
      composition: null,
      parameters: {},
      isExecutable: false,
      missingFields: [],
      createdAt: '2026-05-15T00:00:00.000Z',
      updatedAt: '2026-05-15T00:00:00.000Z',
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(mocks.getChatSession).toHaveBeenCalledWith('session-1');
      expect(mocks.getChatSessionMessages).toHaveBeenCalledWith('session-1');
    });
    expect(mocks.getSimulation).not.toHaveBeenCalled();

    await act(async () => {
      sessionRequest.resolve({
        sessionId: 'session-1',
        title: 'Old Session',
        status: 'active',
        linkedSimulationId: 'sim-1',
        createdAt: '2026-05-15T00:00:00.000Z',
        updatedAt: '2026-05-15T00:00:00.000Z',
      });
      messagesRequest.resolve({ items: [] });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(mocks.getSimulation).toHaveBeenCalledWith('sim-1');
    });
  });

  it('restores a persisted parameter draft into edit mode and clears it after save succeeds', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession();
    mockUpdatedParameterSession();
    usePfmDraftStore.getState().setParameterDraft(
      'sim-1',
      createEditableParameterDraft(),
      { customNumber: '99' },
    );

    render(<Simulation2Page initialSessionId="session-1" />);

    const saveButton = await screen.findByRole('button', { name: /파라미터 저장/ });
    await waitFor(() => {
      expect(saveButton).toBeEnabled();
    });
    expect(screen.getByTitle('편집 취소')).toBeInTheDocument();
    expect(screen.getByDisplayValue('99')).toBeInTheDocument();

    await user.click(saveButton);

    await waitFor(() => {
      expect(mocks.updateSimulation).toHaveBeenCalledWith('sim-1', expect.any(Object));
    });
    expect(usePfmDraftStore.getState().getParameterDraft('sim-1')).toBeNull();
  });

  it('clears a restored parameter draft when parameter editing is cancelled', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession();
    usePfmDraftStore.getState().setParameterDraft(
      'sim-1',
      createEditableParameterDraft(),
      { customNumber: '99' },
    );

    render(<Simulation2Page initialSessionId="session-1" />);

    const cancelEditButton = await screen.findByTitle('편집 취소');
    await user.click(cancelEditButton);

    await waitFor(() => {
      expect(usePfmDraftStore.getState().getParameterDraft('sim-1')).toBeNull();
    });
    expect(screen.getByTitle('파라미터 편집')).toBeInTheDocument();
  });

  it('restores active jobs with cache-only list query and opens job monitor websocket', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(mocks.listSimulationJobs).toHaveBeenCalledWith('sim-1', { sync: false });
    });
    await waitFor(() => {
      expect(mocks.createJobMonitorWebSocketUrl).toHaveBeenCalledWith('job-1', {
        accessToken: 'token-1',
        sync: false,
      });
    });
  });

  it('uses sync=true event polling fallback after job monitor websocket closes', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(websocketInstances).toHaveLength(1);
    });
    websocketInstances[0].open();

    vi.useFakeTimers();
    websocketInstances[0].closeWith(1013);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(mocks.getJob).toHaveBeenCalledWith('job-1', { sync: false }, jobPollRequestOptions);
    expect(mocks.listJobEvents).toHaveBeenCalledWith('job-1', { sync: true }, jobPollRequestOptions);

    vi.useRealTimers();
  });

  it('refreshes the access token and reconnects when the job monitor websocket closes with auth failure', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(websocketInstances).toHaveLength(1);
    });
    websocketInstances[0].open();

    vi.useFakeTimers();
    websocketInstances[0].closeWith(1008);

    try {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
        await Promise.resolve();
      });

      expect(refreshAccessToken).toHaveBeenCalled();
      expect(websocketInstances).toHaveLength(2);
      expect(mocks.createJobMonitorWebSocketUrl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps polling fallback single-flight while the previous tick is pending', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(websocketInstances).toHaveLength(1);
    });
    websocketInstances[0].open();

    await waitFor(() => {
      expect(mocks.getJob).toHaveBeenCalledWith('job-1', { sync: false }, jobPollRequestOptions);
    });
    mocks.getJob.mockClear();

    const pendingJob = createDeferred<typeof runningJob>();
    mocks.getJob.mockReturnValue(pendingJob.promise);

    vi.useFakeTimers();
    websocketInstances[0].closeWith(1013);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(mocks.getJob).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(mocks.getJob).toHaveBeenCalledTimes(1);

    await act(async () => {
      pendingJob.resolve(runningJob);
      await Promise.resolve();
    });

    vi.useRealTimers();
  });

  it('shows an inline retry notice after repeated polling fallback getJob failures and clears it after recovery', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(websocketInstances).toHaveLength(1);
    });
    websocketInstances[0].open();

    await waitFor(() => {
      expect(mocks.getJob).toHaveBeenCalledWith('job-1', { sync: false }, jobPollRequestOptions);
    });
    mocks.getJob.mockClear();
    mocks.listJobEvents.mockClear();
    mocks.getJob
      .mockRejectedValueOnce(new Error('network down'))
      .mockRejectedValueOnce(new Error('network down'))
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue(runningJob);

    vi.useFakeTimers();
    websocketInstances[0].closeWith(1013);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000);
    });

    expect(mocks.getJob).toHaveBeenCalledTimes(3);
    expect(mocks.listJobEvents).toHaveBeenCalledWith('job-1', { sync: true }, jobPollRequestOptions);
    expect(screen.getAllByText('작업 상태 확인에 실패했습니다. 네트워크가 복구되면 자동으로 다시 시도합니다.').length)
      .toBeGreaterThan(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
      await Promise.resolve();
    });

    expect(screen.queryAllByText('작업 상태 확인에 실패했습니다. 네트워크가 복구되면 자동으로 다시 시도합니다.')).toHaveLength(0);
    expect(mocks.listJobEvents).toHaveBeenCalledWith('job-1', { sync: true }, jobPollRequestOptions);

    vi.useRealTimers();
  });

  it('does not start polling when unmount manually closes the active job monitor websocket', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    const { unmount } = render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(websocketInstances).toHaveLength(1);
    });
    websocketInstances[0].open();
    await waitFor(() => {
      expect(mocks.getJob).toHaveBeenCalledWith('job-1', { sync: false }, jobPollRequestOptions);
      expect(mocks.listJobEvents).toHaveBeenCalledWith('job-1', { sync: true }, jobPollRequestOptions);
    });
    mocks.getJob.mockClear();
    mocks.listJobEvents.mockClear();

    vi.useFakeTimers();
    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(mocks.getJob).not.toHaveBeenCalled();
    expect(mocks.listJobEvents).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it('allows pending jobs to be cancelled from the main action toolbar', async () => {
    const user = userEvent.setup();
    mockRestoredSession({ status: 'queued' });
    mocks.listSimulationJobs.mockResolvedValue({
      items: [{ ...runningJob, status: 'pending' }],
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    const cancelButton = await screen.findByTitle('대기 중 작업 취소');
    expect(cancelButton).toBeEnabled();

    await user.click(cancelButton);

    await waitFor(() => {
      expect(mocks.cancelJob).toHaveBeenCalledWith('job-1');
    });
  });

  it('opens the direct VTK viewer with an actual result field when the user explicitly opens visualization', async () => {
    const user = userEvent.setup();
    mockRestoredSession({ status: 'completed' });
    mocks.listSimulationResults.mockResolvedValue({
      items: [{
        resultId: 'result-1',
        jobId: 'job-1',
        status: 'completed',
        createdAt: '2026-05-15T00:30:00.000Z',
      }],
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    const openButton = await screen.findByTitle('시각화 열기');
    await user.click(openButton);

    await waitFor(() => {
      expect(mocks.getResult).toHaveBeenCalledWith('result-1');
    });
    const viewer = await screen.findByTestId('vtk-result-viewer');
    expect(viewer).toHaveAttribute('data-result-id', 'result-1');
    expect(viewer).toHaveAttribute('data-field-name', 'phase');
    expect(mocks.createVisualization).not.toHaveBeenCalled();
    expect(mocks.getVisualization).not.toHaveBeenCalled();
    expect(mocks.createVisualizationWebSocketUrl).not.toHaveBeenCalled();
    expect(document.querySelector('iframe')).not.toBeInTheDocument();
  });

  it('closes the direct VTK viewer without deleting a backend visualization session', async () => {
    const user = userEvent.setup();
    mockRestoredSession({ status: 'completed' });
    mocks.listSimulationResults.mockResolvedValue({
      items: [{
        resultId: 'result-1',
        jobId: 'job-1',
        status: 'completed',
        createdAt: '2026-05-15T00:30:00.000Z',
      }],
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByTitle('시각화 열기'));
    await waitFor(() => {
      expect(screen.getByTestId('vtk-result-viewer')).toBeInTheDocument();
    });

    await user.click(screen.getByTitle('시각화 종료'));
    await waitFor(() => {
      expect(screen.queryByTestId('vtk-result-viewer')).not.toBeInTheDocument();
    });
    expect(mocks.deleteVisualization).not.toHaveBeenCalled();
    expect(mocks.downloadVisualizationScreenshot).not.toHaveBeenCalled();
  });

  it('shows a toast and keeps monitoring state when cancel fails from the main toolbar', async () => {
    const user = userEvent.setup();
    mockRestoredSession({ status: 'queued' });
    mocks.listSimulationJobs.mockResolvedValue({
      items: [{ ...runningJob, status: 'pending' }],
    });
    mocks.cancelJob.mockRejectedValue(new Error('cancel failed'));

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByTitle('대기 중 작업 취소'));

    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({
        title: '잡 취소 실패',
        variant: 'destructive',
      }));
    });
  });
});
