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
import type { SimulationDetail } from '@/lib/api/simulations';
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
  getSimulationParameterDictionary: vi.fn(),
  getThermodynamicDatabaseCapabilities: vi.fn(),
  getThermodynamicDatabasePreview: vi.fn(),
  getThermodynamicDatabases: vi.fn(),
  listSimulationInputTemplates: vi.fn(),
  getSimulationInputTemplate: vi.fn(),
  replaceManualSimulationParameters: vi.fn(),
  submitSimulationJob: vi.fn(),
  updateSimulation: vi.fn(),
  cancelJob: vi.fn(),
  getJob: vi.fn(),
  listJobEvents: vi.fn(),
  listSimulationJobs: vi.fn(),
  listHistoricalJobInputs: vi.fn(),
  getHistoricalJobInputFile: vi.fn(),
  getHistoricalJobInputPayload: vi.fn(),
  listSimulationResults: vi.fn(),
  getResult: vi.fn(),
  listResultFields: vi.fn(),
  listResultFieldFiles: vi.fn(),
  listResultFieldTimesteps: vi.fn(),
  listResultFieldTimestepLabels: vi.fn(),
  getResultFieldTimestepContent: vi.fn(),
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
  didChatMessageUpdateSimulationDraft: (simulationDraft: { draftUpdateAllowed?: boolean } | null) =>
    simulationDraft?.draftUpdateAllowed === true,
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
  getSimulationParameterDictionary: mocks.getSimulationParameterDictionary,
  getThermodynamicDatabaseCapabilities: mocks.getThermodynamicDatabaseCapabilities,
  getThermodynamicDatabasePreview: mocks.getThermodynamicDatabasePreview,
  getThermodynamicDatabases: mocks.getThermodynamicDatabases,
  listSimulationInputTemplates: mocks.listSimulationInputTemplates,
  getSimulationInputTemplate: mocks.getSimulationInputTemplate,
  replaceManualSimulationParameters: mocks.replaceManualSimulationParameters,
  LAB_SIMULATION_PREVIEW_FILENAME: 'lab-simulation-request.json',
  updateSimulation: mocks.updateSimulation,
}));

vi.mock('@/lib/api/jobs', () => ({
  cancelJob: mocks.cancelJob,
  getJob: mocks.getJob,
  isActiveJobStatus: (status: string | null | undefined) =>
    status === 'submitted' || status === 'pending' || status === 'running',
  isCancellableJobStatus: (status: string | null | undefined) =>
    status === 'submitted' || status === 'pending' || status === 'running',
  isTerminalJobStatus: (status: string | null | undefined) =>
    status === 'completed' || status === 'failed' || status === 'cancelled',
  listJobEvents: mocks.listJobEvents,
  listHistoricalJobInputs: mocks.listHistoricalJobInputs,
  getHistoricalJobInputFile: mocks.getHistoricalJobInputFile,
  getHistoricalJobInputPayload: mocks.getHistoricalJobInputPayload,
  listSimulationJobs: mocks.listSimulationJobs,
  submitSimulationJob: mocks.submitSimulationJob,
}));

vi.mock('@/lib/api/results', () => ({
  downloadResultFile: mocks.downloadResultFile,
  getResult: mocks.getResult,
  getResultFieldTimestepContent: mocks.getResultFieldTimestepContent,
  listResultFieldFiles: mocks.listResultFieldFiles,
  listResultFields: mocks.listResultFields,
  listResultFieldTimesteps: mocks.listResultFieldTimesteps,
  listResultFieldTimestepLabels: mocks.listResultFieldTimestepLabels,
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
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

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

function createLabRequestPreviewContent(
  phaseOne = 'LIQUID:L',
  matrixPhase = 'PH1',
): string {
  return JSON.stringify({
    simulation_name: 'Manual PFM simulation',
    alloy_type: 'aluminum',
    input_template: 'alsi_eutectic',
    parameter_dictionary_version: 'dictionary-v1',
    parameters: [
      { parameter_name: 'Initial matrix phase', occurrence: 1, value: matrixPhase },
      { parameter_name: 'Number of phases', occurrence: 1, value: '2' },
      { parameter_name: 'Phase', occurrence: 1, value: phaseOne },
      { parameter_name: 'Phase', occurrence: 2, value: 'FCC_A1' },
    ],
  });
}

function mockRestoredSession(overrides: Partial<SimulationDetail> = {}) {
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
    filename: 'lab-simulation-request.json',
    content: createLabRequestPreviewContent(),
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

const manualParameterDictionary = {
  dictionaryVersion: 'dictionary-v1',
  sourceDocument: 'lab-parameter-dictionary.md',
  parameterCount: 3,
  mappings: [
    {
      inputName: 'AB1',
      parameterName: 'Alloy element',
      occurrence: 1,
      mappingSource: 'document',
    },
    {
      inputName: 'AB2',
      parameterName: 'Alloy element',
      occurrence: 2,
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
      { parameterName: 'Alloy element', occurrence: 1, value: null },
      { parameterName: 'Alloy element', occurrence: 2, value: null },
      { parameterName: 'Cooling rate', occurrence: 1, value: null },
    ],
  },
  unmappedInputNames: [],
};

const manualInputTemplates = {
  templateCount: 1,
  templates: [
    { inputTemplate: 'al-si-baseline', alloyType: 'aluminum' },
  ],
};

const manualInputTemplateDetail = {
  inputTemplate: 'al-si-baseline',
  alloyType: 'aluminum',
  dictionaryVersion: 'dictionary-v1',
  inputTemplateVersion: 'template-v1',
  tdbFile: 'Al2022_GIGA_pycalphad.TXT',
  parameterCount: 3,
  requestPayload: {
    simulationName: null,
    alloyType: 'aluminum',
    inputTemplate: 'al-si-baseline',
    inputTemplateVersion: 'template-v1',
    tdbFile: 'Al2022_GIGA_pycalphad.TXT',
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: [
      { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
      { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
      { parameterName: 'Cooling rate', occurrence: 1, value: '6' },
    ],
    mpiNodes: [],
  },
  unmappedInputNames: [],
};

const manualParameterSnapshot = {
  contract: 'lab_parameter_dictionary_v1',
  alloyType: 'aluminum',
  inputTemplate: 'al-si-baseline',
  inputTemplateVersion: 'template-v1',
  parameterDictionaryVersion: 'dictionary-v1',
  parameters: manualInputTemplateDetail.requestPayload.parameters,
};

function createManualReadySimulation(overrides: Partial<SimulationDetail> = {}): SimulationDetail {
  return {
    simulationId: 'sim-1',
    title: 'Old Simulation',
    status: 'ready',
    chatSessionId: 'session-1',
    simulationType: null,
    alloySystem: null,
    composition: null,
    parameters: manualParameterSnapshot,
    isExecutable: true,
    missingFields: [],
    createdAt: '2026-05-15T00:00:00.000Z',
    updatedAt: '2026-05-15T00:00:00.000Z',
    ...overrides,
  };
}

function mockRunningParameterSession() {
  mockRestoredSession(createManualReadySimulation({ status: 'running' }));
}

function createEditedManualParameterDraft() {
  return {
    alloyType: 'aluminum' as const,
    inputTemplate: 'al-si-baseline',
    inputTemplateVersion: 'template-v1',
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: manualInputTemplateDetail.requestPayload.parameters.map((parameter) => (
      parameter.parameterName === 'Cooling rate'
        ? { ...parameter, value: '7' }
        : { ...parameter }
    )),
  };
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
    mocks.listHistoricalJobInputs.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 100,
      total: 0,
    });
    mocks.getHistoricalJobInputFile.mockResolvedValue({
      jobId: 'job-1',
      title: 'Historical job',
      description: null,
      filename: 'AA_PFM_input.TXT',
      content: 'IMORI=100',
      contentEncoding: 'utf-8',
      mediaType: 'text/plain',
      sizeBytes: 10,
    });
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
    mocks.listResultFieldTimesteps.mockResolvedValue({
      total_timesteps: 2,
      timesteps: [0, 10],
    });
    mocks.listResultFieldTimestepLabels.mockResolvedValue([0, 10]);
    mocks.getResultFieldTimestepContent.mockResolvedValue({
      field: 'phase',
      timestep: 0,
      physical_time: 0,
      filename: 'phase_0.vtu',
      content: '<VTKFile />',
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: 12,
      piece_files: [],
      total_piece_files: 0,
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
    mocks.getSimulationParameterDictionary.mockResolvedValue(manualParameterDictionary);
    mocks.getThermodynamicDatabases.mockResolvedValue({
      databaseCount: 1,
      tdbFiles: ['Al2022_GIGA_pycalphad.TXT'],
    });
    mocks.getThermodynamicDatabaseCapabilities.mockImplementation(async (tdbFile: string) => ({
      tdbFile,
      elementCount: 9,
      elements: ['AL', 'CU', 'FE', 'MG', 'MN', 'NI', 'SI', 'VA', 'ZN'],
      phaseCount: 3,
      phases: ['FCC_A1', 'DIAMOND_A4', 'LIQUID:L'],
      phaseCapabilities: [],
    }));
    mocks.getThermodynamicDatabasePreview.mockImplementation(async (tdbFile: string) => ({
      tdbFile,
      content: 'DYNAMIC BACKEND TDB CONTENT',
      contentEncoding: 'utf-8',
      mediaType: 'text/plain',
      sizeBytes: 27,
    }));
    mocks.listSimulationInputTemplates.mockResolvedValue(manualInputTemplates);
    mocks.getSimulationInputTemplate.mockResolvedValue(manualInputTemplateDetail);
    mocks.replaceManualSimulationParameters.mockResolvedValue(createManualReadySimulation());
    mocks.updateSimulation.mockImplementation(async (simulationId, body) => {
      const currentDetail = await mocks.getSimulation(simulationId);

      return {
        ...currentDetail,
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.parameters !== undefined ? { parameters: body.parameters } : {}),
      };
    });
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
      mocks.getJob.mockResolvedValue({
        ...runningJob,
        status: terminalStatus,
        finishedAt: '2026-05-15T00:30:00.000Z',
        resultId: terminalStatus === 'completed' ? 'result-1' : null,
        errorMessage: terminalStatus === 'failed' ? 'Simulation failed' : null,
      });

      render(<Simulation2Page initialSessionId="session-1" userRole="kmu_cmsl" />);

      await waitFor(() => expect(mocks.getJob).toHaveBeenCalled());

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

  it('hydrates a validated LLM canonical snapshot without sending a manual parameter PUT', async () => {
    const user = userEvent.setup();
    mocks.sendChatSessionMessage.mockResolvedValue({
      userMessage: {
        messageId: 'user-message-1',
        role: 'user',
        content: 'Generate a runnable Al-Si simulation',
        createdAt: '2026-05-15T00:00:00.000Z',
      },
      assistantMessage: {
        messageId: 'assistant-message-1',
        role: 'assistant',
        content: 'Canonical parameters are ready',
        createdAt: '2026-05-15T00:00:01.000Z',
      },
      simulationDraft: {
        simulationId: 'sim-1',
        status: 'ready',
        requiresUserConfirmation: null,
        backendAction: null,
        duplicateDecision: null,
        duplicateSignature: null,
        draftUpdateAllowed: true,
        draftUpdateFailureReason: null,
      },
    });
    mocks.getSimulation.mockResolvedValue(createManualReadySimulation());
    const textarea = renderPage();

    await user.type(textarea, 'Generate a runnable Al-Si simulation{enter}');

    expect(await screen.findByText('Canonical parameters are ready')).toBeInTheDocument();
    await waitFor(() => {
      expect(mocks.getSimulation).toHaveBeenCalledWith('sim-1');
      expect(screen.getAllByRole('button', { name: 'Run' }).some(button => !button.hasAttribute('disabled')))
        .toBe(true);
    });
    expect(mocks.replaceManualSimulationParameters).not.toHaveBeenCalled();
    expect(mocks.updateSimulation).not.toHaveBeenCalled();
  });

  it('preserves an unsaved parameter draft when the LLM canonical update is rejected', async () => {
    const user = userEvent.setup();
    mockRestoredSession(createManualReadySimulation());
    mocks.sendChatSessionMessage.mockResolvedValue({
      userMessage: {
        messageId: 'user-message-1',
        role: 'user',
        content: 'Return a legacy parameter shape',
        createdAt: '2026-05-15T00:00:00.000Z',
      },
      assistantMessage: {
        messageId: 'assistant-message-1',
        role: 'assistant',
        content: 'The canonical snapshot was preserved',
        createdAt: '2026-05-15T00:00:01.000Z',
      },
      simulationDraft: {
        simulationId: 'sim-1',
        status: 'ready',
        requiresUserConfirmation: null,
        backendAction: null,
        duplicateDecision: null,
        duplicateSignature: null,
        draftUpdateAllowed: false,
        draftUpdateFailureReason: 'canonical_contract_downgrade',
      },
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const coolingRateInput = await screen.findByRole('textbox', {
      name: 'Cooling rate',
    });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');
    await waitFor(() => {
      expect(
        usePfmParameterDraftStore
          .getState()
          .getParameterDraft('sim-1')
          ?.params.parameters.find(parameter => parameter.parameterName === 'Cooling rate')
          ?.value,
      ).toBe('7');
    });
    await user.click(screen.getByRole('tab', { name: /Chat/ }));
    const textarea = screen.getByRole('textbox', {
      name: 'Simulation request message',
    });
    expect(textarea).toBeEnabled();
    await user.type(textarea, 'Return a legacy parameter shape{enter}');

    expect(await screen.findByText('The canonical snapshot was preserved')).toBeInTheDocument();
    await waitFor(() => {
      expect(
        usePfmParameterDraftStore
          .getState()
          .getParameterDraft('sim-1')
          ?.params.parameters.find(parameter => parameter.parameterName === 'Cooling rate')
          ?.value,
      ).toBe('7');
    });
    await user.click(screen.getByRole('tab', { name: /Parameters/ }));
    expect(screen.getByRole('textbox', { name: 'Cooling rate' }))
      .toHaveValue('7');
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

  it('does not request an input preview for a non-executable draft', async () => {
    const user = userEvent.setup();
    mockRestoredSession({
      status: 'draft',
      isExecutable: false,
      parameters: manualParameterSnapshot,
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(mocks.getSimulation).toHaveBeenCalledWith('sim-1');
    });
    expect(mocks.getSimulationInputPreview).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    expect(screen.queryByRole('button', {
      name: /Download Lab submission request preview/,
    })).not.toBeInTheDocument();
  });

  it('loads a blank source and then a Lab template before saving and running without PATCH', async () => {
    const user = userEvent.setup();
    const createdSimulation = createManualReadySimulation({
      simulationId: 'manual-sim-1',
      title: 'Manual PFM simulation',
      status: 'draft',
      chatSessionId: 'generated-session-1',
      parameters: {},
      isExecutable: false,
    });
    const savedSimulation = createManualReadySimulation({
      simulationId: 'manual-sim-1',
      title: 'Manual PFM simulation',
      chatSessionId: 'generated-session-1',
    });
    mocks.createSimulation.mockResolvedValue(createdSimulation);
    mocks.replaceManualSimulationParameters.mockResolvedValue(savedSimulation);
    mocks.getSimulation.mockResolvedValue(savedSimulation);
    mocks.getSimulationInputPreview.mockResolvedValue({
      simulationId: 'manual-sim-1',
      filename: 'lab-simulation-request.json',
      content: createLabRequestPreviewContent(),
      summary: 'Al-Si baseline',
      generatedAt: '2026-07-25T00:00:00.000Z',
    });
    mocks.getThermodynamicDatabases.mockResolvedValue({
      databaseCount: 2,
      tdbFiles: ['Al2022_GIGA_pycalphad.TXT', 'NDFEB_minimal.TDB'],
    });

    render(<Simulation2Page />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await user.click(screen.getByRole('button', { name: 'Enter parameters manually' }));

    await waitFor(() => {
      expect(mocks.getSimulationParameterDictionary).toHaveBeenCalledTimes(1);
      expect(mocks.listSimulationInputTemplates).toHaveBeenCalledTimes(1);
    });

    const inputTemplate = await screen.findByRole('combobox', { name: 'Input template' });
    await user.selectOptions(inputTemplate, '__create-blank-template__');

    await waitFor(() => {
      expect(mocks.getSimulationParameterDictionary).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByRole('button', { name: 'Select Al (Aluminum)' }))
      .toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('textbox', { name: 'Cooling rate' }))
      .toHaveValue('');

    await user.selectOptions(inputTemplate, 'al-si-baseline');
    await waitFor(() => {
      expect(mocks.getSimulationInputTemplate).toHaveBeenCalledWith('al-si-baseline');
    });
    // Selecting a case starts every value at the dictionary-skeleton null
    // baseline, not the case's template defaults, so untouched rows don't
    // get sent as a non-null PUT value that would overwrite legacy data.
    expect(await screen.findByRole('button', { name: 'Remove Al (Aluminum)' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Remove Si (Silicon)' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('');

    // 공식 case 를 고르면 수동 파라미터 창에서 바로 TDB catalog 를 불러오고,
    // template/family 로 좁혀지지 않은 exact 파일명을 그 자리에서 선택할 수 있다.
    await waitFor(() => expect(mocks.getThermodynamicDatabases).toHaveBeenCalled());
    const panelTdbSelect = await screen.findByRole('combobox', { name: 'Thermodynamic database' });
    await waitFor(() => expect(panelTdbSelect).toBeEnabled());
    expect(screen.getByRole('option', {
      name: 'Use case default (Al2022_GIGA_pycalphad.TXT)',
    })).toBeInTheDocument();
    await user.selectOptions(panelTdbSelect, 'NDFEB_minimal.TDB');
    expect(panelTdbSelect).toHaveValue('NDFEB_minimal.TDB');

    await waitFor(() => {
      expect(mocks.getThermodynamicDatabaseCapabilities)
        .toHaveBeenCalledWith('NDFEB_minimal.TDB');
    });

    await user.click(screen.getByRole('button', { name: 'Select Fe (Iron)' }));

    await waitFor(() => {
      expect(usePfmParameterDraftStore.getState().getParameterDraft(null)?.params.parameters)
        .toEqual(expect.arrayContaining([
          expect.objectContaining({
            parameterName: 'Alloy element',
            occurrence: 3,
            value: 'Fe',
          }),
        ]));
    });
    const persistedStore = JSON.parse(
      localStorage.getItem(PFM_PARAMETER_DRAFT_STORAGE_KEY) ?? '{}',
    );
    expect(Object.values(persistedStore.state.parameterDrafts)).toEqual(expect.arrayContaining([
      expect.objectContaining({
        params: expect.objectContaining({
          parameters: expect.arrayContaining([
            expect.objectContaining({
              parameterName: 'Alloy element',
              occurrence: 3,
              value: 'Fe',
            }),
          ]),
        }),
      }),
    ]));

    await user.click(screen.getByRole('button', { name: 'Save parameters' }));

    await waitFor(() => {
      expect(mocks.createSimulation).toHaveBeenCalledWith({
        title: 'Manual PFM simulation',
      });
      expect(mocks.replaceManualSimulationParameters).toHaveBeenCalledWith('manual-sim-1', {
        alloyType: 'aluminum',
        inputTemplate: 'al-si-baseline',
        inputTemplateVersion: null,
        parameterDictionaryVersion: 'dictionary-v1',
        parameters: [
          { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
          { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
          { parameterName: 'Alloy element', occurrence: 3, value: 'Fe' },
          { parameterName: 'Cooling rate', occurrence: 1, value: null },
        ],
      });
    });
    const savePayload = mocks.replaceManualSimulationParameters.mock.calls.at(-1)?.[1] as Record<string, unknown>;
    expect(savePayload).not.toHaveProperty('inputName');
    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.sendChatSessionMessage).not.toHaveBeenCalled();

    const runButton = await screen.findByTitle('Start a job with this simulation');
    await user.click(runButton);
    const tdbSelect = await screen.findByRole('combobox', { name: /Thermodynamic database/ });
    await waitFor(() => expect(tdbSelect).toBeEnabled());
    // 두 control 은 같은 job-control 상태를 공유하므로 파라미터 창의 선택이 그대로 이어진다.
    expect(tdbSelect).toHaveValue('NDFEB_minimal.TDB');
    await user.selectOptions(tdbSelect, 'Al2022_GIGA_pycalphad.TXT');
    fireEvent.change(await screen.findByRole('textbox', { name: /Job title/ }), {
      target: { value: 'Cooling-rate baseline' },
    });
    fireEvent.change(
      screen.getByRole('textbox', { name: /Description/ }),
      { target: { value: 'Baseline for future comparison' } },
    );
    await user.click(await screen.findByRole('button', { name: 'Verify and run' }));

    await waitFor(() => {
      expect(mocks.submitSimulationJob).toHaveBeenCalledWith('manual-sim-1', {
        title: 'Cooling-rate baseline',
        description: 'Baseline for future comparison',
        autoVisualization: false,
        tdbFile: 'Al2022_GIGA_pycalphad.TXT',
      });
    });
    expect(mocks.updateSimulation).not.toHaveBeenCalled();
  });

  it('waits for the first manual parameter save before requesting its input preview', async () => {
    const user = userEvent.setup();
    const createdSimulation = createManualReadySimulation({
      simulationId: 'manual-sim-1',
      title: 'Manual PFM simulation',
      status: 'draft',
      chatSessionId: 'generated-session-1',
      parameters: {},
      isExecutable: false,
    });
    const savedSimulation = createManualReadySimulation({
      simulationId: 'manual-sim-1',
      title: 'Manual PFM simulation',
      chatSessionId: 'generated-session-1',
    });
    // 콜백 안에서의 대입은 TS 제어 흐름 분석이 추적하지 못해 `let` 변수가 `null`로 좁혀진다.
    // ref 형태 홀더를 쓰면 좁혀짐 없이 나중에 호출할 수 있다.
    const saveResolver: { current: ((simulation: SimulationDetail) => void) | null } = { current: null };
    mocks.createSimulation.mockResolvedValue(createdSimulation);
    mocks.replaceManualSimulationParameters.mockImplementation(() => (
      new Promise<SimulationDetail>((resolve) => {
        saveResolver.current = resolve;
      })
    ));

    render(<Simulation2Page />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await user.click(screen.getByRole('button', { name: 'Enter parameters manually' }));
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Input template' }),
      'al-si-baseline',
    );
    await user.click(screen.getByRole('button', { name: 'Save parameters' }));

    await waitFor(() => {
      expect(mocks.replaceManualSimulationParameters).toHaveBeenCalledWith(
        'manual-sim-1',
        expect.any(Object),
      );
    });
    expect(mocks.getSimulationInputPreview).not.toHaveBeenCalledWith('manual-sim-1');

    saveResolver.current?.(savedSimulation);

    await waitFor(() => {
      expect(mocks.getSimulationInputPreview).toHaveBeenCalledWith('manual-sim-1');
    });
    expect(await screen.findByTitle('Start a job with this simulation')).toBeEnabled();
  });

  it('retries one transient manual parameter conflict after authoritative reconciliation', async () => {
    const user = userEvent.setup();
    const conflict = {
      status: 409,
      code: 'CONFLICT',
      message: '입력 미리보기 갱신과 파라미터 저장이 겹쳤습니다.',
      details: { retryable: true },
    };
    mockRestoredSession(createManualReadySimulation());
    mocks.replaceManualSimulationParameters
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce(createManualReadySimulation({
        parameters: {
          ...manualParameterSnapshot,
          parameters: createEditedManualParameterDraft().parameters,
        },
      }));

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const coolingRateInput = await screen.findByRole('textbox', { name: 'Cooling rate' });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');
    await user.click(await screen.findByRole('button', { name: 'Save parameters' }));

    await waitFor(() => {
      expect(mocks.replaceManualSimulationParameters).toHaveBeenCalledTimes(2);
    });
    expect(mocks.listSimulationJobs).toHaveBeenCalledWith('sim-1', { sync: false });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await screen.findByTitle('Start a job with this simulation')).toBeEnabled();
  });

  it('alerts the backend reason without retrying a non-retryable manual parameter conflict', async () => {
    const user = userEvent.setup();
    const conflict = {
      status: 409,
      code: 'CONFLICT',
      message: '다른 요청이 시뮬레이션 상태를 먼저 변경했습니다.',
      details: { retryable: false },
    };
    mockRestoredSession(createManualReadySimulation());
    mocks.replaceManualSimulationParameters.mockRejectedValue(conflict);

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const coolingRateInput = await screen.findByRole('textbox', { name: 'Cooling rate' });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');
    const saveButton = await screen.findByRole('button', { name: 'Save parameters' });
    await user.click(saveButton);

    const conflictDialog = await screen.findByRole('alertdialog');
    expect(within(conflictDialog).getByText('파라미터 저장 충돌')).toBeInTheDocument();
    expect(within(conflictDialog).getByText(conflict.message)).toBeInTheDocument();
    expect(within(conflictDialog).getByText('CONFLICT · HTTP 409')).toBeInTheDocument();
    expect(mocks.replaceManualSimulationParameters).toHaveBeenCalledTimes(1);

    await user.click(within(conflictDialog).getByRole('button', { name: '확인' }));
    await waitFor(() => expect(saveButton).toHaveFocus());
  });

  it('imports a matching historical experiment into a new session parameter draft', async () => {
    const user = userEvent.setup();
    const historicalPayload = {
      jobId: 'past-job-1',
      title: 'Cooling comparison',
      description: 'Baseline',
      inputTemplate: 'al-si-baseline',
      alloyType: 'aluminum' as const,
      dictionaryVersion: 'dictionary-v1',
      inputTemplateVersion: 'template-v1',
      parameterCount: manualInputTemplateDetail.requestPayload.parameters.length,
      requestPayload: {
        ...manualInputTemplateDetail.requestPayload,
        simulationName: null,
        mpiNodes: [] as [],
      },
      unmappedInputNames: [],
    };
    mocks.listHistoricalJobInputs.mockResolvedValue({
      items: [{ jobId: 'past-job-1', title: 'Cooling comparison' }],
      page: 1,
      pageSize: 100,
      total: 1,
    });
    mocks.getHistoricalJobInputPayload.mockResolvedValue(historicalPayload);
    mocks.getHistoricalJobInputFile.mockResolvedValue({
      jobId: 'past-job-1',
      title: 'Cooling comparison',
      description: 'Baseline',
      filename: 'AA_PFM_input.TXT',
      content: 'IMORI=100\nJMORI=1\nKMORI=100',
      contentEncoding: 'utf-8',
      mediaType: 'text/plain',
      sizeBytes: 31,
    });
    mocks.createSimulation.mockResolvedValue(createManualReadySimulation({
      simulationId: 'imported-sim-1',
      title: 'Cooling comparison',
      chatSessionId: 'generated-session-1',
    }));

    render(<Simulation2Page />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await user.click(screen.getByRole('button', { name: 'Enter parameters manually' }));
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Input template' }),
      '__import-historical-template__',
    );
    await user.click(await screen.findByRole('button', { name: /Cooling comparison/ }));
    expect((await screen.findAllByText('AA_PFM_input.TXT')).length).toBeGreaterThan(0);
    expect(screen.getByText(/IMORI=100/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Load$|^불러오기$/ }));

    await waitFor(() => {
      expect(mocks.createSimulation).toHaveBeenCalledWith({
        title: 'Cooling comparison',
        sourceJobId: 'past-job-1',
      });
    });
    expect(await screen.findByRole('button', { name: 'Remove Al (Aluminum)' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Remove Si (Silicon)' }))
      .toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the active chat session when a template is selected and the first manual snapshot is saved', async () => {
    const user = userEvent.setup();
    const createdSimulation = createManualReadySimulation({
      simulationId: 'manual-sim-1',
      title: 'Manual PFM simulation',
      status: 'draft',
      chatSessionId: 'session-1',
      parameters: {},
      isExecutable: false,
    });
    const savedSimulation = createManualReadySimulation({
      simulationId: 'manual-sim-1',
      title: 'Manual PFM simulation',
      chatSessionId: 'session-1',
    });
    mocks.getChatSession.mockResolvedValue({
      sessionId: 'session-1',
      title: 'Current Session',
      status: 'active',
      linkedSimulationId: null,
      createdAt: '2026-05-15T00:00:00.000Z',
      updatedAt: '2026-05-15T00:00:00.000Z',
    });
    mocks.getChatSessionMessages.mockResolvedValue({ items: [] });
    mocks.createSimulation.mockResolvedValue(createdSimulation);
    mocks.replaceManualSimulationParameters.mockResolvedValue(savedSimulation);

    const { container } = render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await user.click(screen.getByRole('button', { name: 'Enter parameters manually' }));
    const inputTemplate = await screen.findByRole('combobox', { name: 'Input template' });
    await user.selectOptions(inputTemplate, 'al-si-baseline');

    await waitFor(() => {
      expect(mocks.getSimulationInputTemplate).toHaveBeenCalledWith('al-si-baseline');
    });
    const sidebar = container.querySelector<HTMLElement>('[data-session-refresh-key]');
    expect(sidebar).not.toBeNull();
    const sessionRefreshKeyBeforeSave = Number(sidebar?.dataset.sessionRefreshKey ?? 0);
    expect(mocks.createSimulation).not.toHaveBeenCalled();
    expect(mocks.createChatSession).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save parameters' }));

    await waitFor(() => {
      expect(mocks.createSimulation).toHaveBeenCalledWith({
        title: 'Manual PFM simulation',
        chatSessionId: 'session-1',
      });
      expect(mocks.replaceManualSimulationParameters).toHaveBeenCalledWith(
        'manual-sim-1',
        expect.objectContaining({
          inputTemplate: 'al-si-baseline',
          inputTemplateVersion: null,
          parameters: manualInputTemplateDetail.requestPayload.parameters.map(
            parameter => ({ ...parameter, value: null }),
          ),
        }),
      );
    });
    await waitFor(() => {
      expect(Number(sidebar?.dataset.sessionRefreshKey ?? 0))
        .toBeGreaterThan(sessionRefreshKeyBeforeSave);
    });
    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.routerReplace).not.toHaveBeenCalled();
  });

  it('keeps Run disabled and never submits a legacy typed parameter snapshot', async () => {
    const user = userEvent.setup();
    mockRestoredSession(createManualReadySimulation({
      parameters: {
        contract: 'typed_parameter_contract_v1',
        values: {
          AB1: 'Al',
          COOLRATE: 6,
        },
      },
      isExecutable: true,
    }));

    render(<Simulation2Page initialSessionId="session-1" />);

    const runButtons = await screen.findAllByRole('button', { name: 'Run' });
    await waitFor(() => {
      expect(mocks.getSimulation).toHaveBeenCalledWith('sim-1');
    });

    expect(runButtons).not.toHaveLength(0);
    runButtons.forEach(runButton => expect(runButton).toBeDisabled());
    await user.click(runButtons[0]);

    expect(screen.queryByRole('button', { name: 'Verify and run' })).not.toBeInTheDocument();
    expect(mocks.submitSimulationJob).not.toHaveBeenCalled();
  });

  it('refreshes a stale selected-template parameter draft before it can be saved', async () => {
    const user = userEvent.setup();
    const createdSimulation = createManualReadySimulation({
      simulationId: 'manual-sim-1',
      title: 'Manual PFM simulation',
      status: 'draft',
      chatSessionId: 'generated-session-1',
      parameters: {},
      isExecutable: false,
    });
    const savedSimulation = createManualReadySimulation({
      simulationId: 'manual-sim-1',
      title: 'Manual PFM simulation',
      chatSessionId: 'generated-session-1',
    });
    usePfmParameterDraftStore.getState().setParameterDraft(null, {
      alloyType: 'aluminum',
      inputTemplate: 'al-si-baseline',
      inputTemplateVersion: 'template-v0',
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        { parameterName: 'Alloy element', occurrence: 1, value: 'Legacy Al' },
        { parameterName: 'Alloy element', occurrence: 2, value: 'Legacy Si' },
        { parameterName: 'Cooling rate', occurrence: 1, value: '99' },
      ],
    });
    mocks.createSimulation.mockResolvedValue(createdSimulation);
    mocks.replaceManualSimulationParameters.mockResolvedValue(savedSimulation);

    render(<Simulation2Page />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    await user.click(screen.getByRole('button', { name: 'Enter parameters manually' }));

    await waitFor(() => {
      expect(mocks.getSimulationInputTemplate).toHaveBeenCalledWith('al-si-baseline');
    });
    // The stale draft's identity no longer matches the freshly-fetched template
    // (template-v0 vs template-v1), so it's discarded in favor of a fresh
    // null-baseline draft for the current template rather than being restored.
    expect(await screen.findByRole('button', { name: 'Remove Al (Aluminum)' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Using case defaults')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Cooling rate' }))
      .toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Save parameters' }));

    await waitFor(() => {
      expect(mocks.replaceManualSimulationParameters).toHaveBeenCalledWith('manual-sim-1', {
        alloyType: 'aluminum',
        inputTemplate: 'al-si-baseline',
        inputTemplateVersion: null,
        parameterDictionaryVersion: 'dictionary-v1',
        parameters: manualInputTemplateDetail.requestPayload.parameters.map(
          parameter => ({ ...parameter, value: null }),
        ),
      });
    });
    expect(mocks.replaceManualSimulationParameters).not.toHaveBeenCalledWith(
      'manual-sim-1',
      expect.objectContaining({ inputTemplateVersion: 'template-v0' }),
    );
    expect(mocks.replaceManualSimulationParameters).not.toHaveBeenCalledWith(
      'manual-sim-1',
      expect.objectContaining({ inputTemplateVersion: 'template-v1' }),
    );
  });

  it('keeps parameter inputs and save locked while a job is active', async () => {
    const user = userEvent.setup();
    mockRunningParameterSession();
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });
    usePfmParameterDraftStore.getState().setParameterDraft(
      'sim-1',
      createEditedManualParameterDraft(),
    );

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const saveButton = await screen.findByRole('button', { name: /Save parameters/ });
    await screen.findByTitle('Stop simulation');
    // 실행 중 row는 취소 요청 뒤에도 즉시 draft/ready가 된다는 보장이 없으므로
    // 입력과 Save를 함께 잠가 local draft mutation과 PUT을 시작하지 않는다.
    const coolingRateInput = await screen.findByRole('textbox', { name: 'Cooling rate' });
    await waitFor(() => {
      expect(coolingRateInput).toBeDisabled();
      expect(saveButton).toBeDisabled();
    });

    await user.click(saveButton);

    expect(mocks.cancelJob).not.toHaveBeenCalled();
    expect(mocks.replaceManualSimulationParameters).not.toHaveBeenCalled();
    expect(screen.getByTitle('Stop simulation')).toBeInTheDocument();
  });

  it('restores active jobs with cache-only list query and starts synchronous job polling', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(mocks.listSimulationJobs).toHaveBeenCalledWith('sim-1', { sync: false });
    });
    await waitFor(() => {
      expect(mocks.listJobEvents).toHaveBeenCalledWith('job-1', { sync: true }, jobPollRequestOptions);
      expect(mocks.getJob).toHaveBeenCalledWith('job-1', { sync: false }, jobPollRequestOptions);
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

  it('uses sync=true event polling immediately for the active job monitor', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    render(<Simulation2Page initialSessionId="session-1" />);

    await waitFor(() => {
      expect(mocks.getJob).toHaveBeenCalledWith('job-1', { sync: false }, jobPollRequestOptions);
      expect(mocks.listJobEvents).toHaveBeenCalledWith('job-1', { sync: true }, jobPollRequestOptions);
    });
  });

  it('stops synchronous polling when the active monitor unmounts', async () => {
    mockRestoredSession({ status: 'running' });
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });

    const { unmount } = render(<Simulation2Page initialSessionId="session-1" />);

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
    await user.click(screen.getByRole('tab', { name: 'Chat' }));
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

  it('gates Open visualization on the availability check until a completed result is found', async () => {
    // Viz-open gating is driven by the visualizationAvailability state machine
    // (checkVisualizationAvailability -> listSimulationResults), not a first-timestep prefetch.
    const availabilityCheck = createDeferred<{ items: Array<Record<string, unknown>> }>();
    mockRestoredSession({ status: 'completed' });
    mocks.listSimulationResults.mockReturnValue(availabilityCheck.promise);

    render(<Simulation2Page initialSessionId="session-1" />);

    // While the availability check is in flight the open button stays disabled.
    expect(await screen.findByTitle('Checking visualization availability')).toBeDisabled();

    availabilityCheck.resolve({
      items: [{
        resultId: 'result-1',
        jobId: 'job-1',
        status: 'completed',
        createdAt: '2026-05-15T00:30:00.000Z',
      }],
    });

    expect(await screen.findByTitle('Open visualization')).toBeEnabled();
  });

  it('keeps Open visualization disabled when the availability check fails', async () => {
    mockRestoredSession({ status: 'completed' });
    mocks.listSimulationResults.mockRejectedValue(new Error('results unavailable'));

    render(<Simulation2Page initialSessionId="session-1" />);

    expect(await screen.findByTitle('Could not check visualization availability')).toBeDisabled();
    expect(screen.queryByTitle('Open visualization')).not.toBeInTheDocument();
  });

  it('keeps parameter save open for a restored manual ready simulation without any edit', async () => {
    const user = userEvent.setup();
    mockRestoredSession(createManualReadySimulation());

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const saveButton = await screen.findByRole('button', { name: /Save parameters/ });

    expect(saveButton).toBeEnabled();
    expect(screen.getByText('Applied parameters')).toBeVisible();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it.each(['completed', 'failed'] as const)(
    'keeps parameter editing open after a %s simulation',
    async (status) => {
      const user = userEvent.setup();
      mockRestoredSession(createManualReadySimulation({ status }));

      render(<Simulation2Page initialSessionId="session-1" />);

      await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
      const saveButton = await screen.findByRole('button', { name: /Save parameters/ });
      const coolingRateInput = await screen.findByRole('textbox', { name: 'Cooling rate' });

      expect(saveButton).toBeEnabled();
      expect(coolingRateInput).toBeEnabled();
      expect(screen.queryByText(/Parameters are read-only/)).not.toBeInTheDocument();
    },
  );

  it('saves edited parameters from a failed simulation into a new runnable draft', async () => {
    const user = userEvent.setup();
    const failedSimulation = createManualReadySimulation({ status: 'failed' });
    const createdSimulation = createManualReadySimulation({
      simulationId: 'sim-2',
      chatSessionId: 'session-2',
      status: 'draft',
      parameters: {},
      isExecutable: false,
    });
    const savedSimulation = createManualReadySimulation({
      simulationId: 'sim-2',
      chatSessionId: 'session-2',
    });
    mockRestoredSession(failedSimulation);
    mocks.getChatSession.mockImplementation(async (sessionId: string) => ({
      sessionId,
      title: sessionId === 'session-2' ? 'Old Simulation' : 'Old Session',
      status: 'active',
      linkedSimulationId: sessionId === 'session-2' ? 'sim-2' : 'sim-1',
      createdAt: '2026-05-15T00:00:00.000Z',
      updatedAt: '2026-05-15T00:00:00.000Z',
    }));
    mocks.createSimulation.mockResolvedValue(createdSimulation);
    mocks.replaceManualSimulationParameters.mockResolvedValue(savedSimulation);

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const coolingRateInput = await screen.findByRole('textbox', { name: 'Cooling rate' });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');
    await user.click(await screen.findByRole('button', { name: /Save parameters/ }));

    await waitFor(() => {
      expect(mocks.createSimulation).toHaveBeenCalledWith({ title: 'Old Simulation' });
    });
    expect(mocks.replaceManualSimulationParameters).toHaveBeenCalledWith(
      'sim-2',
      expect.objectContaining({
        parameters: expect.arrayContaining([
          { parameterName: 'Cooling rate', occurrence: 1, value: '7' },
        ]),
      }),
    );
    expect(mocks.routerReplace).toHaveBeenCalledWith('/simulation2?session=session-2');
    expect(mocks.submitSimulationJob).not.toHaveBeenCalled();
    expect(await screen.findByTitle('Start a job with this simulation')).toBeEnabled();
  });

  it('rechecks active jobs before copying edits from a failed simulation', async () => {
    const user = userEvent.setup();
    mockRestoredSession(createManualReadySimulation({ status: 'failed' }));
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });
    mocks.getJob.mockResolvedValue(runningJob);

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByRole('tab', { name: /Parameters/ }));
    const coolingRateInput = await screen.findByRole('textbox', { name: 'Cooling rate' });
    await user.clear(coolingRateInput);
    await user.type(coolingRateInput, '7');
    await user.click(await screen.findByRole('button', { name: /Save parameters/ }));

    await waitFor(() => {
      expect(mocks.listSimulationJobs).toHaveBeenCalledWith('sim-1', { sync: false });
    });
    expect(mocks.createSimulation).not.toHaveBeenCalled();
    expect(mocks.replaceManualSimulationParameters).not.toHaveBeenCalled();
    expect(await screen.findByTitle(
      'Parameter review required',
    )).toBeDisabled();
  });

  it('blocks job submission when the Lab request does not use LIQUID:L as PH1', async () => {
    const user = userEvent.setup();
    mockRestoredSession(createManualReadySimulation({ status: 'completed' }));
    mocks.listSimulationJobs.mockResolvedValue({ items: [] });
    mocks.getSimulationInputPreview.mockResolvedValue({
      simulationId: 'sim-1',
      filename: 'lab-simulation-request.json',
      content: createLabRequestPreviewContent('FCC_A1', 'PH1'),
      summary: 'Invalid matrix phase ordering',
      generatedAt: '2026-08-11T00:00:00.000Z',
    });

    render(<Simulation2Page initialSessionId="session-1" />);
    await user.click(await screen.findByTitle('Start a job with this simulation'));
    await user.click(await screen.findByRole('button', { name: 'Verify and run' }));

    expect(await screen.findByText(/Lab 요청.*PH1.*LIQUID:L/i)).toBeInTheDocument();
    expect(mocks.submitSimulationJob).not.toHaveBeenCalled();
  });

  it.each([
    ['completed', 'completed'],
    ['failed', 'failed'],
    ['failed', 'cancelled'],
  ] as const)(
    'submits a new job to the existing %s simulation after a %s job',
    async (status, previousJobStatus) => {
      const user = userEvent.setup();
      const terminalSimulation = createManualReadySimulation({ status });
      const previousJob = {
        ...runningJob,
        status: previousJobStatus,
        finishedAt: '2026-05-15T00:30:00.000Z',
      };
      mockRestoredSession(terminalSimulation);
      mocks.listSimulationJobs.mockResolvedValue({ items: [previousJob] });
      mocks.submitSimulationJob.mockResolvedValue({
        jobId: 'job-2',
        simulationId: 'sim-1',
        status: 'submitted',
        submittedAt: '2026-05-15T01:00:00.000Z',
        labJobId: null,
        warnings: [],
        expectedProcessCount: null,
      });
      mocks.getJob.mockResolvedValue({
        ...runningJob,
        jobId: 'job-2',
        simulationId: 'sim-1',
        status: 'pending',
      });

      render(<Simulation2Page initialSessionId="session-1" />);

      await user.click(await screen.findByTitle(
        'Start a job with this simulation',
        undefined,
        { timeout: 4000 },
      ));

      fireEvent.change(await screen.findByRole('textbox', { name: /Job title/ }), {
        target: { value: 'Repeat baseline' },
      });
      await user.click(await screen.findByRole('button', { name: 'Verify and run' }));

      await waitFor(() => {
        expect(mocks.submitSimulationJob).toHaveBeenCalledWith('sim-1', {
          title: 'Repeat baseline',
          autoVisualization: false,
        });
      });
      expect(mocks.createSimulation).not.toHaveBeenCalled();
      expect(mocks.replaceManualSimulationParameters).not.toHaveBeenCalled();
      expect(mocks.routerReplace).not.toHaveBeenCalled();
      expect(await screen.findByTitle(
        'Start another job with this simulation',
      )).toBeEnabled();
    },
  );

  it('keeps the active job when replacement is dismissed and restores Run focus', async () => {
    const user = userEvent.setup();
    mockRunningParameterSession();
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });
    mocks.getJob.mockImplementation(async (jobId: string) => ({
      ...runningJob,
      jobId,
    }));

    render(<Simulation2Page initialSessionId="session-1" />);

    const runButton = await screen.findByTitle(
      'Start another job with this simulation',
      undefined,
      { timeout: 4000 },
    );
    expect(runButton).toBeEnabled();
    await user.click(runButton);
    const replacementDialog = await screen.findByRole('alertdialog', {
      name: 'Stop the previous job and run a new job?',
    });
    await user.click(within(replacementDialog).getByRole('button', { name: 'Keep previous job' }));

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog', {
        name: 'Stop the previous job and run a new job?',
      })).not.toBeInTheDocument();
    });
    expect(mocks.cancelJob).not.toHaveBeenCalled();
    expect(mocks.submitSimulationJob).not.toHaveBeenCalled();
    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.createSimulation).not.toHaveBeenCalled();
    expect(runButton).toHaveFocus();

    await waitFor(() => {
      expect(mocks.listJobEvents).toHaveBeenCalledWith(
        'job-1',
        { sync: true },
        jobPollRequestOptions,
      );
      expect(mocks.getJob).toHaveBeenCalledWith(
        'job-1',
        { sync: false },
        jobPollRequestOptions,
      );
    });
  });

  it('cancels the active job and submits the next job under the same simulation', async () => {
    const user = userEvent.setup();
    let activeJobVisible = true;
    mockRunningParameterSession();
    mocks.listSimulationJobs.mockImplementation(async () => ({
      items: activeJobVisible ? [runningJob] : [{
        ...runningJob,
        status: 'cancelled',
        finishedAt: '2026-05-15T00:21:00.000Z',
      }],
    }));
    mocks.cancelJob.mockImplementation(async () => {
      activeJobVisible = false;
      return {
        jobId: 'job-1',
        status: 'cancelled',
        cancelledAt: '2026-05-15T00:21:00.000Z',
      };
    });
    mocks.submitSimulationJob.mockResolvedValue({
      jobId: 'job-2',
      simulationId: 'sim-1',
      status: 'submitted',
      submittedAt: '2026-05-15T01:00:00.000Z',
      labJobId: null,
      warnings: [],
      expectedProcessCount: null,
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    const runButton = await screen.findByTitle(
      'Start another job with this simulation',
      undefined,
      { timeout: 4000 },
    );
    await user.click(runButton);
    const replacementDialog = await screen.findByRole('alertdialog', {
      name: 'Stop the previous job and run a new job?',
    });
    await user.click(within(replacementDialog).getByRole('button', { name: 'Stop and continue' }));

    const reviewDialog = await screen.findByRole('dialog', { name: 'Review simulation run' });
    fireEvent.change(within(reviewDialog).getByRole('textbox', { name: /Job title/ }), {
      target: { value: 'Replacement job' },
    });
    await user.click(within(reviewDialog).getByRole('button', { name: 'Verify and run' }));

    await waitFor(() => {
      expect(mocks.submitSimulationJob).toHaveBeenCalledWith('sim-1', {
        title: 'Replacement job',
        autoVisualization: false,
      });
    });
    expect(mocks.cancelJob).toHaveBeenCalledWith('job-1');
    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.createSimulation).not.toHaveBeenCalled();
    expect(mocks.routerReplace).not.toHaveBeenCalled();
  });

  it('does not submit a replacement job while cancellation is stop_pending', async () => {
    const user = userEvent.setup();
    mockRunningParameterSession();
    mocks.listSimulationJobs.mockResolvedValue({ items: [runningJob] });
    mocks.cancelJob.mockResolvedValue({
      jobId: 'job-1',
      status: 'stop_pending',
      cancelledAt: null,
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByTitle(
      'Start another job with this simulation',
      undefined,
      { timeout: 4000 },
    ));
    const replacementDialog = await screen.findByRole('alertdialog', {
      name: 'Stop the previous job and run a new job?',
    });
    await user.click(within(replacementDialog).getByRole('button', { name: 'Stop and continue' }));

    await waitFor(() => expect(mocks.cancelJob).toHaveBeenCalledWith('job-1'));
    expect(mocks.submitSimulationJob).not.toHaveBeenCalled();
    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.createSimulation).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Cancellation is still pending',
    }));
  });

  it('rechecks active jobs before POST, confirms cancellation, and keeps the same simulation', async () => {
    const user = userEvent.setup();
    let activeJobVisible = false;
    mockRestoredSession(createManualReadySimulation({ status: 'completed' }));
    mocks.listSimulationJobs.mockImplementation(async () => ({
      items: activeJobVisible ? [runningJob] : [],
    }));
    mocks.getJob.mockResolvedValue(runningJob);
    mocks.cancelJob.mockImplementation(async () => {
      activeJobVisible = false;
      return {
        jobId: 'job-1',
        status: 'cancelled',
        cancelledAt: '2026-05-15T00:21:00.000Z',
      };
    });

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByTitle('Start a job with this simulation'));
    expect(await screen.findByRole('dialog')).toBeVisible();

    activeJobVisible = true;
    await user.click(await screen.findByRole('button', { name: 'Verify and run' }));

    const replacementDialog = await screen.findByRole('alertdialog', {
      name: 'Stop the previous job and run a new job?',
    });
    await user.click(within(replacementDialog).getByRole('button', { name: 'Stop and continue' }));

    await waitFor(() => {
      expect(mocks.submitSimulationJob).toHaveBeenCalledWith('sim-1', {
        title: 'Old Simulation',
        autoVisualization: false,
      });
    });
    expect(mocks.cancelJob).toHaveBeenCalledWith('job-1');
    expect(mocks.createChatSession).not.toHaveBeenCalled();
    expect(mocks.createSimulation).not.toHaveBeenCalled();
    expect(mocks.routerReplace).not.toHaveBeenCalled();
  });

  it('does not mistake a previous terminal job for a new attempt after an ambiguous submission', async () => {
    const user = userEvent.setup();
    const completedJob = {
      ...runningJob,
      status: 'completed' as const,
      progress: 1,
      currentStep: 'Completed',
      finishedAt: '2026-05-15T00:30:00.000Z',
      resultId: 'result-1',
    };
    mockRestoredSession(createManualReadySimulation({ status: 'completed' }));
    mocks.listSimulationJobs.mockImplementation(async (simulationId: string) => ({
      items: simulationId === 'sim-1' ? [completedJob] : [],
    }));
    mocks.submitSimulationJob.mockRejectedValue(new TypeError('network unavailable'));

    render(<Simulation2Page initialSessionId="session-1" />);

    await user.click(await screen.findByTitle(
      'Start a job with this simulation',
      undefined,
      { timeout: 4000 },
    ));
    await user.click(await screen.findByRole('button', { name: 'Verify and run' }));

    await waitFor(() => {
      expect(usePfmDraftStore.getState().uncertainJobSubmissions['sim-1']).toMatchObject({
        knownJobIds: ['job-1'],
      });
    });
    expect(mocks.submitSimulationJob).toHaveBeenCalledTimes(1);
    expect(mocks.submitSimulationJob).toHaveBeenCalledWith('sim-1', {
      title: 'Old Simulation',
      autoVisualization: false,
    });
    expect(await screen.findAllByText(
      'The submission response is uncertain. Checking the existing job attempt; do not submit again.',
    )).not.toHaveLength(0);
  });

  it('does not offer a historical-input rerun that can produce a mapping 409', async () => {
    // 계약을 만족하지 않는 legacy/LLM 파라미터만 있는 완료 시뮬레이션.
    const legacyFinishedSimulation = {
      ...createManualReadySimulation({ status: 'completed' }),
      parameters: { simulationType: 'solidification' },
    };
    mockRestoredSession(legacyFinishedSimulation);

    render(<Simulation2Page initialSessionId="session-1" />);

    const runButton = (await screen.findAllByRole('button', { name: 'Run' }))[0];
    expect(runButton).toBeDisabled();
    expect(runButton).toHaveAttribute('title', 'Parameter review required');
    expect(mocks.createSimulation).not.toHaveBeenCalled();
    expect(mocks.replaceManualSimulationParameters).not.toHaveBeenCalled();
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
