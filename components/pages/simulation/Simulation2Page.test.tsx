import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Simulation2Page } from './Simulation2Page';
import {
  getPfmChatDraftKey,
  PFM_RECENT_FILE_CONTENT_STORE_SAFE_MAX_LENGTH,
  usePfmDraftStore,
} from '@/components/simulation/sessions/usePfmDraftStore';
import {
  PFM_PARAMETER_DRAFT_STORAGE_KEY,
  usePfmParameterDraftStore,
} from '@/components/simulation/sessions/usePfmParameterDraftStore';
import { refreshAccessToken } from '@/lib/auth';
import { JOB_POLL_REQUEST_TIMEOUT_MS } from './simulation2/workflowHelpers';

const mocks = vi.hoisted(() => ({
  createChatSession: vi.fn(),
  updateChatSession: vi.fn(),
  deleteChatSession: vi.fn(),
  saveChatMessageFeedback: vi.fn(),
  sendChatSessionMessage: vi.fn(),
  getChatSession: vi.fn(),
  getChatSessionMessages: vi.fn(),
  createSimulation: vi.fn(),
  getSimulation: vi.fn(),
  getSimulationInputPreview: vi.fn(),
  getSimulationInputTemplate: vi.fn(),
  getSimulationParameterDictionary: vi.fn(),
  listSimulationInputTemplates: vi.fn(),
  replaceManualSimulationParameters: vi.fn(),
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
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.routerPush,
    replace: mocks.routerReplace,
  }),
}));

vi.mock('@/components/simulation/workbench/BugReportButton', () => ({
  BugReportButton: () => <button type="button">Bug report</button>,
}));

vi.mock('@/components/simulation/results/WorkspaceTabsCard', () => ({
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
  saveChatMessageFeedback: mocks.saveChatMessageFeedback,
  getChatSession: mocks.getChatSession,
  getChatSessionMessages: mocks.getChatSessionMessages,
  sendChatSessionMessage: mocks.sendChatSessionMessage,
}));

vi.mock('@/lib/api/feedbackForms', () => ({
  canUseFeedbackFeature: (role: string | null | undefined) => role === 'admin' || role === 'kmu_cmsl',
}));

vi.mock('@/lib/api/simulations', () => ({
  createSimulation: mocks.createSimulation,
  getSimulation: mocks.getSimulation,
  getSimulationInputPreview: mocks.getSimulationInputPreview,
  getSimulationInputTemplate: mocks.getSimulationInputTemplate,
  getSimulationParameterDictionary: mocks.getSimulationParameterDictionary,
  listSimulationInputTemplates: mocks.listSimulationInputTemplates,
  replaceManualSimulationParameters: mocks.replaceManualSimulationParameters,
  LAB_INPUT_TEMPLATE_GROUPS: {
    aluminum: [
      'alfemnsi_recycle',
      'alsi_dendritic',
      'alsi_eutectic',
      'benchmark_5comp',
    ],
    ndfeb: [
      '3d_surface_nucleation',
      'spot_nucleation',
      'surface_nucleation',
    ],
  },
  isLabInputTemplate: (value: unknown) => [
    'alfemnsi_recycle',
    'alsi_dendritic',
    'alsi_eutectic',
    'benchmark_5comp',
    '3d_surface_nucleation',
    'spot_nucleation',
    'surface_nucleation',
  ].includes(String(value)),
  LAB_SIMULATION_PREVIEW_FILENAME: 'lab-simulation-request.json',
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
  send = vi.fn();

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
    assistantMessage: {
      messageId: 'assistant-message-1',
      role: 'assistant',
      content: 'Assistant response',
      createdAt: '2026-05-15T00:00:01.000Z',
    },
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
    content: 'server-input',
    summary: 'Server generated input',
    generatedAt: '2026-05-15T00:00:00.000Z',
  });
}

function renderPage(props: Partial<ComponentProps<typeof Simulation2Page>> = {}) {
  render(<Simulation2Page {...props} />);
  return screen.getByRole('textbox') as HTMLTextAreaElement;
}

function getStoredChatDraftValue(chatSessionId: string | null) {
  return usePfmDraftStore.getState().chatInputs[getPfmChatDraftKey(chatSessionId)]?.value;
}

async function expandParameterCategory(categoryName: string) {
  const trigger = screen.getByRole('button', {
    name: new RegExp(`^${categoryName},`),
  });
  if (trigger.getAttribute('aria-expanded') !== 'true') {
    fireEvent.click(trigger);
  }
  await waitFor(() => {
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });
}

function createEditableParameterDraft() {
  return {
    alloySystem: 'Al-Si',
    inputTemplate: 'alsi_dendritic' as const,
    composition: {
      solvent: 'Al',
      solutes: {
        Si: 0.07,
      },
    },
    gridSize: [64, 32, 1] as [number, number, number],
    coolingRate: 8,
    dimension: '2D',
    simulationType: 'solidification',
    extraParameters: {
      WIDTHINT: 99,
    },
  };
}

const manualParameterDictionary = {
  dictionaryVersion: 'dictionary-v1',
  sourceDocument: 'lab-parameter-dictionary.json',
  parameterCount: 2,
  mappings: [
    {
      inputName: 'nABT',
      parameterName: 'Number of alloy elements',
      occurrence: 1,
      mappingSource: 'document',
    },
    {
      inputName: 'COOLRATE',
      parameterName: 'Cooling rate',
      occurrence: 1,
      mappingSource: 'document',
    },
  ],
  requestPayload: {
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: [
      { parameterName: 'Number of alloy elements', occurrence: 1, value: null },
      { parameterName: 'Cooling rate', occurrence: 1, value: null },
    ],
  },
  unmappedInputNames: [],
};

const manualInputTemplateDetail = {
  inputTemplate: 'alsi_dendritic',
  alloyType: 'aluminum',
  dictionaryVersion: 'dictionary-v1',
  inputTemplateVersion: 'template-v1',
  parameterCount: 2,
  requestPayload: {
    simulationName: null,
    alloyType: 'aluminum',
    inputTemplate: 'alsi_dendritic',
    inputTemplateVersion: 'template-v1',
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: [
      { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
      { parameterName: 'Cooling rate', occurrence: 1, value: '-5.0D0' },
    ],
    mpiNodes: [],
  },
  unmappedInputNames: [],
};

const manualParameterSnapshot = {
  contract: 'lab_parameter_dictionary_v1',
  alloyType: 'aluminum',
  inputTemplate: 'alsi_dendritic',
  inputTemplateVersion: 'template-v1',
  parameterDictionaryVersion: 'dictionary-v1',
  parameters: manualInputTemplateDetail.requestPayload.parameters,
};

function mockReadyParameterSession(overrides: Record<string, unknown> = {}) {
  mockRestoredSession({
    status: 'ready',
    simulationType: 'solidification',
    alloySystem: 'Al-Si',
    composition: {
      solvent: 'Al',
      solutes: {
        Si: 0.07,
      },
    },
    parameters: {
      inputTemplate: 'alsi_dendritic',
      IMORI: 32,
      JMORI: 16,
      KMORI: 1,
      COOLRATE: 6,
      dimension: '2D',
      WIDTHINT: 12,
    },
    isExecutable: true,
    ...overrides,
  });
}

function mockRunningParameterSession() {
  mockRestoredSession({
    status: 'running',
    simulationType: 'solidification',
    alloySystem: 'Al-Si',
    composition: {
      solvent: 'Al',
      solutes: {
        Si: 0.07,
      },
    },
    parameters: {
      inputTemplate: 'alsi_dendritic',
      IMORI: 32,
      JMORI: 16,
      KMORI: 1,
      COOLRATE: 6,
      dimension: '2D',
      WIDTHINT: 12,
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
        Si: 0.07,
      },
    },
    parameters: {
      inputTemplate: 'alsi_dendritic',
      IMORI: 64,
      JMORI: 32,
      KMORI: 1,
      COOLRATE: 8,
      dimension: '2D',
      WIDTHINT: 99,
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
    localStorage.clear();
    usePfmDraftStore.getState().resetPfmDraftStore();
    usePfmParameterDraftStore.getState().resetPfmParameterDraftStore();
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
    mocks.saveChatMessageFeedback.mockResolvedValue({
      feedbackId: 'feedback-1',
      messageId: 'assistant-message-1',
      raterAccountId: 'account-1',
      feedbackType: 'LIKE',
      createdAt: '2026-05-15T00:00:02.000Z',
      updatedAt: '2026-05-15T00:00:02.000Z',
    });
    mocks.listSimulationResults.mockResolvedValue({ items: [] });
    mocks.listSimulationInputTemplates.mockResolvedValue({
      templateCount: 7,
      templates: [
        { inputTemplate: 'alfemnsi_recycle', alloyType: 'aluminum' },
        { inputTemplate: 'alsi_dendritic', alloyType: 'aluminum' },
        { inputTemplate: 'alsi_eutectic', alloyType: 'aluminum' },
        { inputTemplate: 'benchmark_5comp', alloyType: 'aluminum' },
        { inputTemplate: '3d_surface_nucleation', alloyType: 'ndfeb' },
        { inputTemplate: 'spot_nucleation', alloyType: 'ndfeb' },
        { inputTemplate: 'surface_nucleation', alloyType: 'ndfeb' },
      ],
    });
    mocks.getSimulationParameterDictionary.mockResolvedValue(manualParameterDictionary);
    mocks.getSimulationInputTemplate.mockResolvedValue(manualInputTemplateDetail);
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
    localStorage.clear();
    usePfmDraftStore.getState().resetPfmDraftStore();
    usePfmParameterDraftStore.getState().resetPfmParameterDraftStore();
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

  it('reflects every documented LLM response parameter in its individual parameter input', async () => {
    const user = userEvent.setup();
    mocks.sendChatSessionMessage.mockResolvedValue({
      userMessage: {
        messageId: 'user-message-1',
        role: 'user',
        content: 'Build an Al-Si case',
        createdAt: '2026-07-26T00:00:00.000Z',
      },
      assistantMessage: {
        messageId: 'assistant-message-1',
        role: 'assistant',
        content: 'The draft parameters are ready.',
        createdAt: '2026-07-26T00:00:01.000Z',
      },
      simulationDraft: {
        simulationId: 'llm-sim-1',
        status: 'draft',
      },
    });
    mocks.getSimulation.mockResolvedValue({
      simulationId: 'llm-sim-1',
      title: 'LLM simulation',
      status: 'draft',
      chatSessionId: 'session-1',
      simulationType: 'equiaxed_solidification',
      alloySystem: null,
      composition: null,
      parameters: {
        alloy: 'Al-Si',
        dimension: '3D',
        gridSize: [64, 32, 16],
        mpiPartition: [4, 2, 1],
        coolingRate: 8,
        temperatureRange: {
          initial: 933,
          final: 700,
        },
        interfaceWidth: 4,
        nucleationInterval: 20,
        phases: ['LIQUID', 'FCC_A1'],
        output: {
          graphic_output_period_steps: 25,
        },
      },
      isExecutable: false,
      missingFields: [],
      createdAt: '2026-07-26T00:00:00.000Z',
      updatedAt: '2026-07-26T00:00:01.000Z',
    });

    const textarea = renderPage();
    await user.type(textarea, 'Build an Al-Si case{enter}');
    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));

    expect(await screen.findByRole('textbox', { name: 'Alloy system' })).toHaveValue('Al-Si');
    expect(screen.getByRole('textbox', { name: 'Dimension' })).toHaveValue('3D');

    await expandParameterCategory('Process Conditions');
    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('8');

    await expandParameterCategory('Domain & Grid');
    expect(screen.getByRole('textbox', {
      name: 'Number of MPI partitions in X direction',
    })).toHaveValue('4');
    expect(screen.getByRole('textbox', {
      name: 'Number of MPI partitions in Y direction',
    })).toHaveValue('2');
    expect(screen.getByRole('textbox', {
      name: 'Number of MPI partitions in Z direction',
    })).toHaveValue('1');

    await expandParameterCategory('Thermodynamics');
    expect(screen.getByRole('textbox', {
      name: 'Maximum temperature for thermodynamic calculation',
    })).toHaveValue('933');
    expect(screen.getByRole('textbox', {
      name: 'Minimum temperature for thermodynamic calculation',
    })).toHaveValue('700');

    await expandParameterCategory('Phase-Field Parameters');
    expect(screen.getByRole('textbox', {
      name: 'Phase-field interface width',
    })).toHaveValue('4');

    await expandParameterCategory('Nucleation');
    expect(screen.getByRole('textbox', {
      name: 'Nucleation check interval',
    })).toHaveValue('20');

    await expandParameterCategory('Output Configuration');
    expect(screen.getByRole('textbox', {
      name: 'Field data output interval',
    })).toHaveValue('25');
  }, 15_000);

  it('allows ADMIN users to rate assistant chat responses', async () => {
    const user = userEvent.setup();
    const textarea = renderPage({ userRole: 'admin' });

    await user.type(textarea, 'Al-Si alloy{enter}');

    expect(await screen.findByText('Assistant response')).toBeInTheDocument();
    await user.click(await screen.findByTitle('AI 응답 좋아요'));

    await waitFor(() => {
      expect(mocks.saveChatMessageFeedback).toHaveBeenCalledWith(
        'session-1',
        'assistant-message-1',
        { feedbackType: 'LIKE' },
      );
    });
  });

  it('shows a direct feedback sheet entry for KMU_CMSL users', () => {
    renderPage({ userRole: 'kmu_cmsl' });

    expect(screen.getByRole('button', { name: /Sheet/ })).toBeInTheDocument();
  });

  it('opens the experiment dashboard from the workbench for ADMIN users', async () => {
    const user = userEvent.setup();
    renderPage({ userRole: 'admin' });

    await user.click(screen.getByRole('button', { name: '실험 대시보드 열기' }));

    expect(mocks.routerPush).toHaveBeenCalledWith('/simulation2/experiments');
  });

  it.each<[string | null]>([['user'], ['kmu_cmsl'], [null]])(
    'does not expose the experiment dashboard action to the %s role',
    (userRole) => {
      renderPage({ userRole });

      expect(screen.queryByRole('button', { name: '실험 대시보드 열기' })).not.toBeInTheDocument();
    },
  );

  it.each(['completed', 'failed'] as const)(
    'opens the feedback prompt when the monitored job becomes %s',
    async (terminalStatus) => {
      mockRunningParameterSession();
      mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

      render(<Simulation2Page initialSessionId="session-1" userRole="kmu_cmsl" />);

      await waitFor(() => expect(websocketInstances).toHaveLength(1));
      websocketInstances[0].open();
      await waitFor(() => expect(mocks.getJob).toHaveBeenCalled());

      mocks.getJob.mockResolvedValue({
        ...runningJob,
        status: terminalStatus,
        finishedAt: '2026-05-15T00:30:00.000Z',
        resultId: terminalStatus === 'completed' ? 'result-1' : null,
        errorMessage: terminalStatus === 'failed' ? 'Simulation failed' : null,
      });

      await act(async () => {
        websocketInstances[0].onmessage?.({
          data: JSON.stringify({
            type: 'status',
            jobId: 'job-1',
            simulationId: 'sim-1',
            state: terminalStatus,
          }),
        });
        await Promise.resolve();
      });

      const feedbackDialog = await screen.findByRole('alertdialog', {
        name: '피드백을 남기겠습니까?',
      });
      expect(within(feedbackDialog).getByText(/job-1/)).toBeInTheDocument();
    },
  );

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
      fileId: 'lab-simulation-request.json',
      name: 'lab-simulation-request.json',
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

    await user.click(await screen.findByTitle('Edit session title'));
    const titleInput = screen.getByLabelText('Chat session title');
    await user.clear(titleInput);
    await user.type(titleInput, 'Renamed Session');
    await user.click(screen.getByTitle('Save title'));

    await waitFor(() => {
      expect(mocks.updateChatSession).toHaveBeenCalledWith('session-1', {
        title: 'Renamed Session',
      });
    });
    await waitFor(() => {
      expect(screen.getAllByText('Renamed Session').length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByTitle('Edit session title')).toHaveFocus();
    expect(Number(screen.getByTestId('workspace-tabs').getAttribute('data-refresh-key') ?? 0))
      .toBeGreaterThan(refreshKeyBeforeRename);
  });

  it('creates and opens a named session from the sidebar dialog', async () => {
    const user = userEvent.setup();
    mockRestoredSession();
    mocks.createChatSession.mockResolvedValue({
      sessionId: 'session-new',
      title: 'New parameter study',
      status: 'active',
      linkedSimulationId: null,
      createdAt: '2026-07-24T01:00:00.000+09:00',
      updatedAt: '2026-07-24T01:00:00.000+09:00',
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await screen.findByText('Old Simulation');
    await user.click(screen.getByTitle('New chat'));

    const dialog = screen.getByRole('dialog', { name: 'Create a new session' });
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Session title' }),
      'New parameter study',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Create and open' }));

    await waitFor(() => {
      expect(mocks.createChatSession).toHaveBeenCalledWith({
        title: 'New parameter study',
      });
      expect(mocks.routerReplace).toHaveBeenCalledWith(
        '/simulation2?session=session-new',
      );
    });
    expect(mocks.sendChatSessionMessage).not.toHaveBeenCalled();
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

  it('restores a persisted parameter draft into the parameter editor and clears it after save succeeds', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession();
    mockUpdatedParameterSession();
    usePfmParameterDraftStore.getState().setParameterDraft(
      'sim-1',
      createEditableParameterDraft(),
      { WIDTHINT: '99' },
    );

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const saveButton = await screen.findByRole('button', { name: /Save parameters/ });
    expect(screen.getByText('Parameter Editor')).toBeInTheDocument();
    await waitFor(() => {
      expect(saveButton).toBeEnabled();
    });
    await expandParameterCategory('Phase-Field Parameters');
    expect(screen.getByRole('textbox', { name: 'Phase-field interface width' }))
      .toHaveValue('99');

    await user.click(saveButton);

    await waitFor(() => {
      expect(mocks.updateSimulation).toHaveBeenCalledWith('sim-1', expect.any(Object));
    });
    expect(usePfmParameterDraftStore.getState().getParameterDraft('sim-1')).toBeNull();
  });

  it('creates, saves, and submits manual parameters under the active chat session', async () => {
    const user = userEvent.setup();
    const createdSimulation = {
      simulationId: 'manual-sim-1',
      title: 'Manual PFM manual simulation',
      status: 'draft',
      chatSessionId: 'session-1',
      simulationType: null,
      alloySystem: null,
      composition: null,
      parameters: {},
      isExecutable: false,
      missingFields: [
        'simulationType',
        'alloySystem',
        'composition',
        'coolingRate',
        'dimension',
        'gridSize',
      ],
      createdAt: '2026-07-23T00:00:00.000Z',
      updatedAt: '2026-07-23T00:00:00.000Z',
    };
    const readySimulation = {
      ...createdSimulation,
      status: 'ready',
      parameters: {
        ...manualParameterSnapshot,
        parameters: [
          { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
          { parameterName: 'Cooling rate', occurrence: 1, value: '-7.5D0' },
        ],
      },
      isExecutable: true,
      missingFields: [],
      updatedAt: '2026-07-23T00:01:00.000Z',
    };
    mocks.createSimulation.mockResolvedValue(createdSimulation);
    mocks.replaceManualSimulationParameters.mockResolvedValue(readySimulation);
    mocks.getSimulation.mockResolvedValue(readySimulation);
    mocks.getSimulationInputPreview.mockResolvedValue({
      simulationId: 'manual-sim-1',
      filename: 'lab-simulation-request.json',
      content: 'manual simulation input',
      summary: 'Al-Si, 2D',
      generatedAt: '2026-07-23T00:01:30.000Z',
    });
    mocks.getChatSession.mockResolvedValue({
      sessionId: 'session-1',
      title: 'Manual parameter session',
      status: 'active',
      linkedSimulationId: null,
      createdAt: '2026-07-23T00:00:00.000Z',
      updatedAt: '2026-07-23T00:00:00.000Z',
    });
    mocks.getChatSessionMessages.mockResolvedValue({ items: [] });

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await user.click(screen.getByRole('button', { name: 'Enter parameters manually' }));

    const templateSelect = await screen.findByRole('combobox', { name: 'Input template' });
    await user.selectOptions(templateSelect, 'alsi_dendritic');
    expect(mocks.getSimulationInputTemplate).toHaveBeenCalledWith('alsi_dendritic');

    const coolingRateInput = await screen.findByRole('textbox', {
      name: 'Cooling rate (occurrence 1)',
    });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '-7.5D0');
    await user.click(screen.getByRole('button', { name: 'Save parameters' }));

    await waitFor(() => {
      expect(mocks.createSimulation).toHaveBeenCalledWith({
        title: 'Manual PFM manual simulation',
      });
      expect(mocks.replaceManualSimulationParameters).toHaveBeenCalledWith('manual-sim-1', {
        alloyType: 'aluminum',
        inputTemplate: 'alsi_dendritic',
        inputTemplateVersion: 'template-v1',
        parameterDictionaryVersion: 'dictionary-v1',
        parameters: [
          { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
          { parameterName: 'Cooling rate', occurrence: 1, value: '-7.5D0' },
        ],
      });
    });
    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.sendChatSessionMessage).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(screen.getByTitle('Start simulation')).toBeEnabled();
    });
    await user.click(screen.getByTitle('Start simulation'));
    await user.click(await screen.findByRole('button', { name: 'Verify and run' }));

    await waitFor(() => {
      expect(mocks.submitSimulationJob).toHaveBeenCalledWith('manual-sim-1', {
        autoVisualization: false,
      });
    });
  }, 10_000);

  it('persists runtime literal edits and blocks save and run until a template is selected', async () => {
    const user = userEvent.setup();

    render(<Simulation2Page />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await user.click(screen.getByRole('button', { name: 'Enter parameters manually' }));
    const emptyRuntimeInput = await screen.findByRole('textbox', {
      name: 'Number of alloy elements (occurrence 1)',
    });
    expect(emptyRuntimeInput).toHaveFocus();
    await user.type(emptyRuntimeInput, '1.0D-3');

    await waitFor(() => expect(
      usePfmParameterDraftStore.getState()
        .getParameterDraft(null)
        ?.params.runtimeParameters?.[0].value,
    ).toBe('1.0D-3'));
    const persistedStore = JSON.parse(
      localStorage.getItem(PFM_PARAMETER_DRAFT_STORAGE_KEY) ?? '{}',
    );
    expect(
      Object.values(persistedStore.state.parameterDrafts)[0],
    ).toMatchObject({
      params: {
        inputTemplate: '',
        parameterDictionaryVersion: 'dictionary-v1',
        runtimeParameters: [
          { parameterName: 'Number of alloy elements', occurrence: 1, value: '1.0D-3' },
          { parameterName: 'Cooling rate', occurrence: 1, value: null },
        ],
      },
    });

    const saveButton = screen.getByRole('button', { name: 'Save parameters' });
    expect(saveButton).toBeDisabled();
    screen.getAllByRole('button', { name: 'Run' })
      .forEach(button => expect(button).toBeDisabled());
    expect(mocks.createSimulation).not.toHaveBeenCalled();
    expect(mocks.replaceManualSimulationParameters).not.toHaveBeenCalled();
  });

  it('clears stale simulation warnings when an authoritative parameter update returns none', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession({
      warnings: [{
        field: 'parameters.COOLRATE',
        message: 'Legacy normalization warning',
        from: 5,
        to: 6,
      }],
    });
    mockUpdatedParameterSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    expect(await screen.findByText('Legacy normalization warning')).toBeInTheDocument();

    await expandParameterCategory('Process Conditions');
    const coolingRateInput = screen.getByRole('textbox', { name: 'Cooling rate' });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');
    await user.click(screen.getByRole('button', { name: /Save parameters/ }));

    await waitFor(() => {
      expect(mocks.updateSimulation).toHaveBeenCalledWith('sim-1', expect.any(Object));
      expect(screen.queryByText('Legacy normalization warning')).not.toBeInTheDocument();
    });
  });

  it('clears stale simulation warnings when a job submission returns none', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession({
      warnings: [{
        field: 'parameters.COOLRATE',
        message: 'Warning from the previous validation pass',
        from: 5,
        to: 6,
      }],
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    expect(await screen.findByText('Warning from the previous validation pass')).toBeInTheDocument();

    await user.click(screen.getByTitle('Start simulation'));

    expect(await screen.findByRole('dialog', { name: 'Review simulation run' })).toBeInTheDocument();
    expect(mocks.submitSimulationJob).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Verify and run' }));

    await waitFor(() => {
      expect(mocks.submitSimulationJob).toHaveBeenCalledWith('sim-1', {
        autoVisualization: false,
      });
      expect(screen.queryByText('Warning from the previous validation pass')).not.toBeInTheDocument();
    });
  });

  it.each([408, 502, 504])(
    'reconciles an ambiguous HTTP %s submission from the jobs list without posting again',
    async (status) => {
      const user = userEvent.setup();
      mockReadyParameterSession();
      mocks.listSimulationJobs
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({
          items: [{
            jobId: 'job-reconciled',
            status: 'submitted',
            mpiNodes: [],
            mpiProcesses: null,
            submittedAt: '2026-07-24T00:00:00.000Z',
            startedAt: null,
            finishedAt: null,
          }],
        });
      mocks.submitSimulationJob.mockRejectedValue({
        status,
        code: status === 502 ? 'UPSTREAM_LAB_ERROR' : 'UNKNOWN_ERROR',
        message: 'Submission response was not received.',
        details: { retryable: false },
      });

      render(<Simulation2Page initialSessionId="session-1" />);

      await user.click(await screen.findByTitle('Start simulation'));
      await user.click(await screen.findByRole('button', { name: 'Verify and run' }));

      await waitFor(() => {
        expect(mocks.listSimulationJobs).toHaveBeenLastCalledWith('sim-1', { sync: false });
        expect(mocks.createJobMonitorWebSocketUrl).toHaveBeenCalledWith(
          'job-reconciled',
          expect.objectContaining({ accessToken: 'token-1' }),
        );
      });
      expect(mocks.submitSimulationJob).toHaveBeenCalledTimes(1);
      expect(screen.getAllByText(/submission response is uncertain/i).length).toBeGreaterThan(0);
      expect(screen.getByTitle('Parameter review required')).toBeDisabled();
    },
  );

  it('enables parameter save only after applied parameters are modified', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const saveButton = await screen.findByRole('button', { name: /Save parameters/ });
    await waitFor(() => {
      expect(saveButton).toBeDisabled();
    });

    await expandParameterCategory('Process Conditions');
    const coolingRateInput = screen.getByRole('textbox', { name: 'Cooling rate' });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');

    await waitFor(() => {
      expect(saveButton).toBeEnabled();
      expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    });

    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '6');

    await waitFor(() => {
      expect(saveButton).toBeDisabled();
      expect(screen.getByText('Applied parameters')).toBeInTheDocument();
    });
  });

  it('cancels the common run review without submitting and restores the opener focus', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    const runButton = await screen.findByTitle('Start simulation');
    await user.click(runButton);
    expect(await screen.findByRole('dialog', { name: 'Review simulation run' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Review simulation run' })).not.toBeInTheDocument();
    });
    expect(mocks.submitSimulationJob).not.toHaveBeenCalled();
    expect(runButton).toHaveFocus();
  });

  it('reports executable parameters as blocked while an unsaved edit exists', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    expect(screen.getAllByText('Parameters are ready to run.').length).toBeGreaterThan(0);

    await expandParameterCategory('Process Conditions');
    const coolingRateInput = screen.getByRole('textbox', { name: 'Cooling rate' });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');

    await waitFor(() => {
      expect(screen.queryAllByText('Parameters are ready to run.')).toHaveLength(0);
      expect(screen.getAllByText('Simulation cannot run yet.').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Save your parameter changes before running the simulation.').length)
        .toBeGreaterThan(0);
    });

    const startButton = screen.getAllByRole('button', { name: /^Run$/ })
      .find(button => button.hasAttribute('aria-describedby'));
    expect(startButton).toBeDefined();
    expect(startButton!).toBeDisabled();
    const reasonId = startButton!.getAttribute('aria-describedby');
    expect(reasonId).toBeTruthy();
    expect(document.getElementById(reasonId!))
      .toHaveTextContent('Save your parameter changes before running the simulation.');
  });

  it('keeps an incomplete numeric extra parameter finite and blocks save and run until it is complete', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession({
      parameters: {
        inputTemplate: 'alsi_dendritic',
        IMORI: 32,
        JMORI: 16,
        KMORI: 1,
        COOLRATE: 6,
        dimension: '2D',
        WIDTHINT: 3,
      },
    });
    mockUpdatedParameterSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await expandParameterCategory('Phase-Field Parameters');
    const interfaceWidthInput = screen.getByRole('textbox', {
      name: 'Phase-field interface width',
    });
    const saveButton = screen.getByRole('button', { name: /Save parameters/ });

    await user.clear(interfaceWidthInput);
    await user.type(interfaceWidthInput, '1e');

    const startButton = screen.getAllByRole('button', { name: /^Run$/ })
      .find(button => button.hasAttribute('aria-describedby'));
    expect(startButton).toBeDefined();
    expect(interfaceWidthInput).toHaveValue('1e');
    expect(interfaceWidthInput).toHaveAttribute('aria-invalid', 'true');
    expect(saveButton).toBeDisabled();
    expect(startButton!).toBeDisabled();
    expect(screen.getByText(/Finish entering each value/)).toBeInTheDocument();
    expect(screen.queryAllByText('Parameters are ready to run.')).toHaveLength(0);

    await waitFor(() => {
      expect(usePfmParameterDraftStore.getState().getParameterDraft('sim-1')?.manualParameterInputs.WIDTHINT)
        .toBe('1e');
    });
    const persistedStore = JSON.parse(
      localStorage.getItem(PFM_PARAMETER_DRAFT_STORAGE_KEY) ?? '{}',
    );
    const persistedValue = persistedStore.state.parameterDrafts['sim-1'].params.extraParameters.WIDTHINT;
    expect(persistedValue).not.toBeNull();
    expect(Number.isFinite(persistedValue)).toBe(true);
    expect(mocks.updateSimulation).not.toHaveBeenCalled();

    await user.type(interfaceWidthInput, '-3');

    expect(interfaceWidthInput).toHaveValue('1e-3');
    expect(interfaceWidthInput).not.toHaveAttribute('aria-invalid');
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);

    await waitFor(() => {
      expect(mocks.updateSimulation).toHaveBeenCalledWith('sim-1', {
        parameters: expect.objectContaining({ WIDTHINT: 0.001 }),
      });
    });
  });

  it('preserves object and mixed-array catalog parameters when a managed parameter is saved', async () => {
    const user = userEvent.setup();
    const solverConfig = {
      tolerance: 1e-6,
      enabled: true,
      nested: { scheme: 'implicit' },
    };
    const boundarySchedule = ['periodic', 5, true, null, { phase: 'hold' }];
    mockReadyParameterSession({
      parameters: {
        inputTemplate: 'alsi_dendritic',
        IMORI: 32,
        JMORI: 16,
        KMORI: 1,
        COOLRATE: 6,
        dimension: '2D',
        VTK_DATA_LIST: solverConfig,
        RAW_DATA_LIST: boundarySchedule,
      },
    });
    mockUpdatedParameterSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await expandParameterCategory('Process Conditions');
    const coolingRateInput = screen.getByRole('textbox', { name: 'Cooling rate' });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');
    await user.click(screen.getByRole('button', { name: /Save parameters/ }));

    await waitFor(() => {
      expect(mocks.updateSimulation).toHaveBeenCalledWith('sim-1', {
        parameters: expect.objectContaining({
          COOLRATE: 7,
          VTK_DATA_LIST: solverConfig,
          RAW_DATA_LIST: boundarySchedule,
        }),
      });
    });
  });

  it('restores and saves a partial exact catalog grid without inventing missing axes', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession({
      parameters: {
        inputTemplate: 'alsi_dendritic',
        IMORI: 128,
      },
      isExecutable: false,
      missingFields: ['parameters.JMORI', 'parameters.KMORI'],
    });
    mocks.updateSimulation.mockResolvedValue({
      simulationId: 'sim-1',
      title: 'Old Simulation',
      status: 'ready',
      chatSessionId: 'session-1',
      simulationType: 'growth',
      alloySystem: 'Al-Si',
      composition: {
        solvent: 'Al',
        solutes: {
          Si: 0.07,
        },
      },
      parameters: {
        inputTemplate: 'alsi_dendritic',
        simulationType: 'growth',
        IMORI: 128,
      },
      isExecutable: false,
      missingFields: ['parameters.JMORI', 'parameters.KMORI'],
      createdAt: '2026-05-15T00:00:00.000Z',
      updatedAt: '2026-05-15T00:10:00.000Z',
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await expandParameterCategory('Domain & Grid');
    expect(screen.getByRole('textbox', { name: 'Number of grid points in X direction' }))
      .toHaveValue('128');
    expect(screen.getByRole('textbox', { name: 'Number of grid points in Y direction' }))
      .toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Number of grid points in Z direction' }))
      .toHaveValue('');

    await user.click(screen.getByRole('combobox', { name: 'Simulation type' }));
    await user.click(await screen.findByRole('option', { name: 'Growth' }));
    await user.click(screen.getByRole('button', { name: /Save parameters/ }));

    await waitFor(() => {
      expect(mocks.updateSimulation).toHaveBeenCalledWith('sim-1', expect.any(Object));
    });
    const updateBody = mocks.updateSimulation.mock.calls.at(-1)?.[1] as {
      parameters: Record<string, unknown>;
    };
    expect(updateBody.parameters).toMatchObject({
      inputTemplate: 'alsi_dendritic',
      simulationType: 'growth',
      IMORI: 128,
    });
    expect(updateBody.parameters).not.toHaveProperty('JMORI');
    expect(updateBody.parameters).not.toHaveProperty('KMORI');
  });

  it.each(['123', 'true'])(
    'keeps an edited string-valued catalog parameter as a string for input %s',
    async (editedValue) => {
      const user = userEvent.setup();
      mockReadyParameterSession({
        parameters: {
          inputTemplate: 'alsi_dendritic',
          IMORI: 32,
          JMORI: 16,
          KMORI: 1,
          COOLRATE: 6,
          dimension: '2D',
          TEMP_PROFILE_FILE: 'profile-a',
        },
      });
      mockUpdatedParameterSession();

      render(<Simulation2Page initialSessionId="session-1" />);

      await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
      await expandParameterCategory('Process Conditions');
      const temperatureProfileFileInput = screen.getByRole('textbox', {
        name: 'Temperature profile file',
      });
      expect(temperatureProfileFileInput).toHaveValue('profile-a');

      await user.clear(temperatureProfileFileInput);
      await user.type(temperatureProfileFileInput, editedValue);
      await user.click(screen.getByRole('button', { name: /Save parameters/ }));

      await waitFor(() => {
        expect(mocks.updateSimulation).toHaveBeenCalledWith('sim-1', expect.any(Object));
      });
      const updateBody = mocks.updateSimulation.mock.calls.at(-1)?.[1] as {
        parameters: Record<string, unknown>;
      };
      expect(updateBody.parameters.TEMP_PROFILE_FILE).toBe(editedValue);
      expect(typeof updateBody.parameters.TEMP_PROFILE_FILE).toBe('string');
    },
  );

  it('replaces populated editor values when restored simulation details are partial or empty', async () => {
    const user = userEvent.setup();
    const sessions = {
      'session-1': { linkedSimulationId: 'sim-1', title: 'Populated session' },
      'session-2': { linkedSimulationId: 'sim-2', title: 'Partial session' },
      'session-3': { linkedSimulationId: 'sim-3', title: 'Empty session' },
    } as const;
    const simulations = {
      'sim-1': {
        simulationId: 'sim-1',
        title: 'Populated simulation',
        status: 'ready',
        chatSessionId: 'session-1',
        simulationType: 'solidification',
        alloySystem: 'Fe-Cr-Ni',
        composition: { solvent: 'Fe', solutes: { Cr: 0.18, Ni: 0.08 } },
        parameters: {
          inputTemplate: 'benchmark_5comp',
          IMORI: 64,
          JMORI: 64,
          KMORI: 1,
          COOLRATE: 9,
          dimension: '2D',
        },
        isExecutable: true,
        missingFields: [],
      },
      'sim-2': {
        simulationId: 'sim-2',
        title: 'Partial simulation',
        status: 'ready',
        chatSessionId: 'session-2',
        simulationType: 'solidification',
        alloySystem: null,
        composition: null,
        parameters: {
          inputTemplate: 'benchmark_5comp',
          IMORI: 8,
          JMORI: 4,
          KMORI: 1,
          COOLRATE: 2,
          dimension: '2D',
          TUNDER: 42,
        },
        isExecutable: false,
        missingFields: ['alloySystem', 'composition'],
      },
      'sim-3': {
        simulationId: 'sim-3',
        title: 'Empty simulation',
        status: 'ready',
        chatSessionId: 'session-3',
        simulationType: null,
        alloySystem: null,
        composition: null,
        parameters: {},
        isExecutable: false,
        missingFields: ['alloySystem', 'composition'],
      },
    } as const;
    mocks.getChatSession.mockImplementation(async (sessionId: keyof typeof sessions) => ({
      sessionId,
      title: sessions[sessionId].title,
      status: 'active',
      linkedSimulationId: sessions[sessionId].linkedSimulationId,
      createdAt: '2026-05-15T00:00:00.000Z',
      updatedAt: '2026-05-15T00:00:00.000Z',
    }));
    mocks.getChatSessionMessages.mockResolvedValue({ items: [] });
    mocks.getSimulation.mockImplementation(async (simulationId: keyof typeof simulations) => (
      simulations[simulationId]
    ));

    const { rerender } = render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await expandParameterCategory('Process Conditions');
    expect(await screen.findByRole('textbox', { name: 'Alloy system' })).toHaveValue('Fe-Cr-Ni');
    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('9');

    rerender(<Simulation2Page initialSessionId="session-2" />);

    await waitFor(() => {
      expect(mocks.getSimulation).toHaveBeenCalledWith('sim-2');
      expect(screen.getByRole('textbox', { name: 'Alloy system' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('2');
      expect(screen.queryByDisplayValue('Fe-Cr-Ni')).not.toBeInTheDocument();
    });
    await expandParameterCategory('Nucleation');
    expect(screen.getByRole('textbox', { name: 'Nucleation undercooling' })).toHaveValue('42');

    rerender(<Simulation2Page initialSessionId="session-3" />);

    await waitFor(() => {
      expect(mocks.getSimulation).toHaveBeenCalledWith('sim-3');
      expect(screen.getByRole('textbox', { name: 'Alloy system' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: 'Nucleation undercooling' })).toHaveValue('');
    });
  }, 10_000);

  it('preserves an intermediate numeric draft and submits completed scientific notation', async () => {
    const user = userEvent.setup();
    mockReadyParameterSession();
    mockUpdatedParameterSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await expandParameterCategory('Process Conditions');
    const coolingRateInput = screen.getByRole('textbox', { name: 'Cooling rate' });
    const saveButton = screen.getByRole('button', { name: /Save parameters/ });

    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '1e');

    expect(coolingRateInput).toHaveValue('1e');
    expect(coolingRateInput).toHaveAttribute('aria-invalid', 'true');
    expect(saveButton).toBeDisabled();
    expect(screen.getByText(/Finish entering each value/)).toBeInTheDocument();

    await user.type(coolingRateInput, '-3');

    expect(coolingRateInput).toHaveValue('1e-3');
    expect(coolingRateInput).not.toHaveAttribute('aria-invalid');
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);

    await waitFor(() => {
      expect(mocks.updateSimulation).toHaveBeenCalledWith('sim-1', {
        parameters: expect.objectContaining({ COOLRATE: 0.001 }),
      });
    });
  });

  it('preserves the edited solute row position and duplicate or empty key semantics', async () => {
    const user = userEvent.setup();
    mockRestoredSession({
      status: 'ready',
      simulationType: 'solidification',
      alloySystem: 'Al-Si-Mg',
      composition: {
        solvent: 'Al',
        solutes: {
          Si: 0.07,
          Mg: 0.02,
        },
      },
      parameters: {
        inputTemplate: 'benchmark_5comp',
        IMORI: 32,
        JMORI: 16,
        KMORI: 1,
        COOLRATE: 6,
        dimension: '2D',
      },
      isExecutable: true,
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const elementInputLabel = /Composition \d+ Parameter name/;
    const firstElementInput = await screen.findByLabelText('Composition 1 Parameter name');
    expect(screen.getAllByLabelText(elementInputLabel).map(input => (input as HTMLInputElement).value))
      .toEqual(['Si', 'Mg']);

    fireEvent.change(firstElementInput, { target: { value: 'Cu' } });

    await waitFor(() => {
      expect(screen.getAllByLabelText(elementInputLabel).map(input => (input as HTMLInputElement).value))
        .toEqual(['Cu', 'Mg']);
    });

    fireEvent.change(screen.getByLabelText('Composition 1 Parameter name'), { target: { value: 'Mg' } });

    await waitFor(() => {
      expect(screen.getAllByLabelText(elementInputLabel).map(input => (input as HTMLInputElement).value))
        .toEqual(['Mg']);
      expect(document.querySelector<HTMLInputElement>('input[name="composition.solutes.0.ratio"]'))
        .toHaveValue('0.07');
    });

    fireEvent.change(screen.getByLabelText('Composition 1 Parameter name'), { target: { value: '' } });

    await waitFor(() => {
      expect(screen.getAllByLabelText(elementInputLabel).map(input => (input as HTMLInputElement).value))
        .toEqual(['']);
      expect(document.querySelector<HTMLInputElement>('input[name="composition.solutes.0.ratio"]'))
        .toHaveValue('0.07');
    });
  });

  it('blocks parameter mutation and keeps the job monitor when cancellation is stop_pending', async () => {
    const user = userEvent.setup();
    mockRunningParameterSession();
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });
    mocks.cancelJob.mockResolvedValue({
      jobId: 'job-1',
      status: 'stop_pending',
      cancelledAt: null,
    });
    usePfmParameterDraftStore.getState().setParameterDraft(
      'sim-1',
      createEditableParameterDraft(),
      { WIDTHINT: '99' },
    );

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const saveButton = await screen.findByRole('button', { name: /Save parameters/ });
    await screen.findByTitle('Stop simulation');
    await waitFor(() => {
      expect(websocketInstances).toHaveLength(1);
      expect(saveButton).toBeEnabled();
    });
    websocketInstances[0].open();

    await user.click(saveButton);

    const cancellationDialog = await screen.findByRole('alertdialog', {
      name: 'Cancel this simulation job?',
    });
    expect(mocks.cancelJob).not.toHaveBeenCalled();
    await user.click(within(cancellationDialog).getByRole('button', { name: 'Cancel job' }));

    await waitFor(() => {
      expect(mocks.cancelJob).toHaveBeenCalledWith('job-1');
    });
    expect(mocks.updateSimulation).not.toHaveBeenCalled();
    expect(websocketInstances[0].readyState).toBe(MockWebSocket.OPEN);
    expect(screen.getByTitle('Stop simulation')).toBeInTheDocument();
    expect(mocks.toast).toHaveBeenCalledWith({
      title: 'Cancellation is still pending',
      description: 'The backend has not confirmed cancellation yet. Monitoring will continue until the job reaches a terminal status.',
    });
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

  it('owns one shared job and result list request for workbench consumers', async () => {
    mockRestoredSession();

    render(<Simulation2Page initialSessionId="session-1" />);

    await screen.findByText('Old Simulation');
    await waitFor(() => {
      expect(mocks.listSimulationJobs).toHaveBeenCalledTimes(1);
      expect(mocks.listSimulationResults).toHaveBeenCalledTimes(2);
    });

    expect(mocks.listSimulationJobs).toHaveBeenLastCalledWith('sim-1', { sync: false });
    expect(mocks.listSimulationResults.mock.calls).toEqual([
      ['sim-1'],
      ['sim-1'],
    ]);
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

  it('opens the feedback sheet with the cancelled job UUID from the main action toolbar', async () => {
    const user = userEvent.setup();
    mockRestoredSession({ status: 'queued' });
    mocks.listSimulationJobs.mockResolvedValue({
      items: [{ ...runningJob, status: 'pending' }],
    });

    render(<Simulation2Page initialSessionId="session-1" userRole="admin" />);

    const cancelButton = await screen.findByTitle('Cancel pending job');
    expect(cancelButton).toBeEnabled();
    await waitFor(() => {
      expect(websocketInstances).toHaveLength(1);
    });
    websocketInstances[0].open();

    await user.click(cancelButton);

    const cancellationDialog = await screen.findByRole('alertdialog', {
      name: 'Cancel this simulation job?',
    });
    expect(mocks.cancelJob).not.toHaveBeenCalled();
    await user.click(within(cancellationDialog).getByRole('button', { name: 'Cancel job' }));

    await waitFor(() => {
      expect(mocks.cancelJob).toHaveBeenCalledWith('job-1');
    });
    await waitFor(() => {
      expect(websocketInstances[0].readyState).toBe(MockWebSocket.CLOSED);
      expect(screen.queryByTitle('Cancel pending job')).not.toBeInTheDocument();
    });
    const feedbackDialog = await screen.findByRole('alertdialog', {
      name: '피드백을 남기겠습니까?',
    });
    expect(within(feedbackDialog).getByText(/job-1/)).toBeInTheDocument();

    await user.click(within(feedbackDialog).getByRole('button', { name: 'Sheet 열기' }));
    expect(mocks.routerPush).toHaveBeenCalledWith('/simulation2/feedback-sheet?jobId=job-1');
  });

  it('keeps the active monitor when a list cancellation is stop_pending', async () => {
    const user = userEvent.setup();
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });
    mocks.cancelJob.mockResolvedValue({
      jobId: 'job-1',
      status: 'stop_pending',
      cancelledAt: null,
    });

    render(<Simulation2Page initialSessionId="session-1" userRole="admin" />);

    await waitFor(() => {
      expect(websocketInstances).toHaveLength(1);
    });
    websocketInstances[0].open();
    await user.click(screen.getByRole('tab', { name: 'Results' }));
    const listCancelButton = await screen.findByTitle('작업 취소');
    await user.click(listCancelButton);
    const cancellationDialog = await screen.findByRole('alertdialog', {
      name: 'Cancel this simulation job?',
    });
    expect(mocks.cancelJob).not.toHaveBeenCalled();
    await user.click(within(cancellationDialog).getByRole('button', { name: 'Cancel job' }));

    await waitFor(() => {
      expect(mocks.cancelJob).toHaveBeenCalledWith('job-1');
    });
    expect(websocketInstances[0].readyState).toBe(MockWebSocket.OPEN);
    await user.click(screen.getByRole('tab', { name: 'Chat' }));
    expect(screen.getByTitle('Stop simulation')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(mocks.toast).toHaveBeenCalledWith({
      title: 'Cancellation is still pending',
      description: 'The backend has not confirmed cancellation yet. Monitoring will continue until the job reaches a terminal status.',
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

    const openButton = await screen.findByTitle('Open visualization');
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

  it('restores the requested visualization split after the viewer regains enough space', async () => {
    const user = userEvent.setup();
    const resizeCallbacks: ResizeObserverCallback[] = [];
    const originalResizeObserver = globalThis.ResizeObserver;

    class ResizeObserverMock {
      constructor(callback: ResizeObserverCallback) {
        resizeCallbacks.push(callback);
      }

      observe() {}
      disconnect() {}
      unobserve() {}
    }

    vi.stubGlobal('ResizeObserver', ResizeObserverMock);
    mockRestoredSession({ status: 'completed' });
    mocks.listSimulationResults.mockResolvedValue({
      items: [{
        resultId: 'result-1',
        jobId: 'job-1',
        status: 'completed',
        createdAt: '2026-05-15T00:30:00.000Z',
      }],
    });

    try {
      render(<Simulation2Page initialSessionId="session-1" />);
      await user.click(await screen.findByTitle('Open visualization'));
      expect(await screen.findByTestId('vtk-result-viewer')).toBeInTheDocument();

      act(() => {
        resizeCallbacks.forEach(callback => callback([
          { contentRect: { width: 1000, height: 810 } } as ResizeObserverEntry,
        ], {} as ResizeObserver));
      });

      const splitFourButton = await screen.findByRole('button', { name: '2 x 2 split view' });
      const singleButton = screen.getByRole('button', { name: 'Single visualization view' });
      await user.click(splitFourButton);
      await waitFor(() => expect(screen.getAllByTestId('vtk-result-viewer')).toHaveLength(4));
      expect(splitFourButton).toHaveAttribute('aria-pressed', 'true');

      act(() => {
        resizeCallbacks.forEach(callback => callback([
          { contentRect: { width: 346, height: 408 } } as ResizeObserverEntry,
        ], {} as ResizeObserver));
      });

      await waitFor(() => expect(screen.getAllByTestId('vtk-result-viewer')).toHaveLength(1));
      expect(singleButton).toHaveAttribute('aria-pressed', 'true');
      expect(splitFourButton).toBeDisabled();

      act(() => {
        resizeCallbacks.forEach(callback => callback([
          { contentRect: { width: 1000, height: 810 } } as ResizeObserverEntry,
        ], {} as ResizeObserver));
      });

      await waitFor(() => expect(screen.getAllByTestId('vtk-result-viewer')).toHaveLength(4));
      expect(splitFourButton).toHaveAttribute('aria-pressed', 'true');
    } finally {
      if (originalResizeObserver) {
        vi.stubGlobal('ResizeObserver', originalResizeObserver);
      } else {
        Reflect.deleteProperty(globalThis, 'ResizeObserver');
      }
    }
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

    await user.click(await screen.findByTitle('Open visualization'));
    await waitFor(() => {
      expect(screen.getByTestId('vtk-result-viewer')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^Close visualization$/ }));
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

    const cancelButton = await screen.findByTitle('Cancel pending job');
    await user.click(cancelButton);
    const cancellationDialog = await screen.findByRole('alertdialog', {
      name: 'Cancel this simulation job?',
    });
    expect(mocks.cancelJob).not.toHaveBeenCalled();
    await user.click(within(cancellationDialog).getByRole('button', { name: 'Cancel job' }));

    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({
        title: '잡 취소 실패',
        variant: 'destructive',
      }));
    });
  });

  it('keeps the job running and restores focus when cancellation review is dismissed', async () => {
    const user = userEvent.setup();
    mockRestoredSession({ status: 'queued' });
    mocks.listSimulationJobs.mockResolvedValue({
      items: [{ ...runningJob, status: 'pending' }],
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    const cancelButton = await screen.findByTitle('Cancel pending job');
    await user.click(cancelButton);
    const cancellationDialog = await screen.findByRole('alertdialog', {
      name: 'Cancel this simulation job?',
    });
    await user.click(within(cancellationDialog).getByRole('button', { name: 'Keep running' }));

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog', { name: 'Cancel this simulation job?' })).not.toBeInTheDocument();
    });
    expect(mocks.cancelJob).not.toHaveBeenCalled();
    expect(cancelButton).toHaveFocus();
  });
});
