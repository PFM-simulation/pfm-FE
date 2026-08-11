import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AdminAccountRequestsPanel } from './adminAccountRequestsPanel';
import { AdminOverviewPanel } from './adminOverviewPanel';
import { AdminSimulationDetailPanel } from './adminSimulationDetailPanel';
import { AdminSimulationJobsPanel } from './adminSimulationJobsPanel';
import {
  AdminSimulationResultsPanel,
  VisualizationCreateRetryDialog,
} from './adminSimulationResultsPanel';
import { AdminSimulationsPanel } from './adminSimulationsPanel';
import { AdminUsersPanel } from './adminUsersPanel';
import type {
  AdminAccountRequest,
  AdminSimulationSummary,
  AdminUser,
  InputPreview,
  JobDetail,
  JobEvent,
  JobSummary,
  PaginatedResponse,
  ResultDetail,
  ResultFieldFilesResponse,
  ResultFieldsResponse,
  ResultSummary,
  SimulationDetail,
  VisualizationDetail,
} from '@/lib/api/admin';
import { ApiError } from '@/lib/apiClient';

describe('admin tab presenters', () => {
  it('renders node monitoring without owning query logic', () => {
    const onRefresh = vi.fn();
    const { rerender } = render(
      <AdminOverviewPanel
        count={{
          data: {
            totalNodes: 27,
            checkedAt: '2026-07-06T00:00:00.000Z',
          },
          error: null,
          isError: false,
          isLoading: false,
          isFetching: false,
        }}
        cpuUsage={{
          data: {
            totalNodes: 1,
            checkedAt: '2026-07-06T00:00:00.000Z',
            reservedCpusPerNode: 2,
            nodes: [
              {
                node: 'i001',
                totalCpus: 50,
                reservedCpus: 2,
                usableCpus: 48,
                availableCpuSlots: 35,
                loadAverage1m: 12.5,
                loadAverage5m: 10,
                loadAverage15m: 8,
                cpuUsagePercent: 80,
              },
            ],
          },
          error: null,
          isError: false,
          isLoading: false,
          isFetching: false,
        }}
        isRefreshing={false}
        onRefresh={onRefresh}
        healthStatus="needs-attention"
      />,
    );

    expect(screen.getByText('System Node Monitoring')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Health Check: 확인 필요' })).toBeInTheDocument();
    expect(screen.getByText('Node CPU Usage')).toBeInTheDocument();
    expect(screen.getByText('i001')).toBeInTheDocument();
    expect(screen.getByText('80.0%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    rerender(
      <AdminOverviewPanel
        count={{
          data: { totalNodes: 27, checkedAt: '2026-07-06T00:00:00.000Z' },
          error: null,
          isError: false,
          isLoading: false,
          isFetching: false,
        }}
        cpuUsage={{
          data: {
            totalNodes: 1,
            checkedAt: '2026-07-06T00:00:00.000Z',
            reservedCpusPerNode: 2,
            nodes: [],
          },
          error: null,
          isError: false,
          isLoading: false,
          isFetching: false,
        }}
        isRefreshing={false}
        onRefresh={onRefresh}
        healthStatus="healthy"
      />,
    );

    expect(screen.getByRole('status', { name: 'Health Check: 정상' })).toBeInTheDocument();
    expect(screen.queryByText('확인 필요')).not.toBeInTheDocument();

    rerender(
      <AdminOverviewPanel
        count={{
          data: { totalNodes: 27, checkedAt: '2026-07-06T00:00:00.000Z' },
          error: null,
          isError: false,
          isLoading: false,
          isFetching: false,
        }}
        cpuUsage={{
          data: {
            totalNodes: 1,
            checkedAt: '2026-07-06T00:00:00.000Z',
            reservedCpusPerNode: 2,
            nodes: [],
          },
          error: null,
          isError: false,
          isLoading: false,
          isFetching: false,
        }}
        isRefreshing={false}
        onRefresh={onRefresh}
        healthStatus="unchecked"
      />,
    );

    expect(screen.getByRole('status', { name: 'Health Check: Refresh 필요' })).toHaveTextContent(
      'Refresh 필요',
    );
  });

  it('emits account request review and pagination intents', () => {
    const request: AdminAccountRequest = {
      requestId: 'request-1',
      name: 'Ada Lovelace',
      userId: 'ada',
      organization: 'PFM Lab',
      purpose: 'Research',
      status: 'pending',
      requestedAt: '2026-06-12T00:00:00.000Z',
    };
    const data: PaginatedResponse<AdminAccountRequest> = {
      items: [request],
      page: 1,
      size: 20,
      total: 30,
    };
    const onPageChange = vi.fn();
    const onReview = vi.fn();

    render(
      <AdminAccountRequestsPanel
        accountRequests={{
          data,
          error: null,
          isError: false,
          isLoading: false,
          isFetching: false,
        }}
        requestStatus="pending"
        requestPage={1}
        requestSize={20}
        onPageChange={onPageChange}
        onReview={onReview}
        onStatusChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(onReview).toHaveBeenNthCalledWith(1, request, 'approve');
    expect(onReview).toHaveBeenNthCalledWith(2, request, 'reject');
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('renders users and emits an edit intent without mutating user state itself', () => {
    const user: AdminUser = {
      userId: 'user-1',
      loginId: 'lovelace',
      name: 'Ada Lovelace',
      organization: 'PFM Lab',
      email: 'ada@pfm.test',
      emailVerified: true,
      emailVerifiedAt: '2026-06-12T00:00:00.000Z',
      role: 'admin',
      status: 'active',
      createdAt: '2026-06-12T00:00:00.000Z',
    };
    const onEditUser = vi.fn();

    render(
      <AdminUsersPanel
        users={{
          data: { items: [user] },
          error: null,
          isError: false,
          isLoading: false,
        }}
        onEditUser={onEditUser}
      />,
    );

    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('admin')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(onEditUser).toHaveBeenCalledWith(user);
  });

  it('keeps email verification badges right-aligned within the email column', () => {
    const users: AdminUser[] = [
      {
        userId: 'user-short-email',
        loginId: 'short',
        name: 'Short Email',
        organization: 'PFM Lab',
        email: 'a@b.io',
        emailVerified: true,
        emailVerifiedAt: '2026-06-12T00:00:00.000Z',
        role: 'user',
        status: 'active',
        createdAt: '2026-06-12T00:00:00.000Z',
      },
      {
        userId: 'user-long-email',
        loginId: 'long',
        name: 'Long Email',
        organization: 'PFM Lab',
        email: 'researcher-with-a-long-address@example.com',
        emailVerified: false,
        emailVerifiedAt: null,
        role: 'user',
        status: 'active',
        createdAt: '2026-06-12T00:00:00.000Z',
      },
    ];

    render(
      <AdminUsersPanel
        users={{
          data: { items: users },
          error: null,
          isError: false,
          isLoading: false,
        }}
        onEditUser={vi.fn()}
      />,
    );

    for (const status of ['verified', 'unverified']) {
      const badge = screen.getByText(status);

      expect(badge).toHaveClass('shrink-0');
      expect(badge.parentElement).toHaveClass('flex', 'w-full', 'justify-between');
      expect(badge.closest('td')).toHaveClass('min-w-[280px]');
    }
  });

  it('renders simulations and emits filter, pagination, and selection intents', () => {
    const simulation: AdminSimulationSummary = {
      simulationId: 'simulation-1',
      title: 'Thermal Run',
      owner: {
        userId: 'owner-1',
        name: 'Grace Hopper',
      },
      status: 'completed',
      createdAt: '2026-06-12T00:00:00.000Z',
      lastExecutedAt: '2026-06-12T01:00:00.000Z',
    };
    const data: { items: AdminSimulationSummary[] } = {
      items: Array.from({ length: 20 }, (_, index) => ({
        ...simulation,
        simulationId: index === 0 ? simulation.simulationId : `simulation-${index + 1}`,
        title: index === 0 ? simulation.title : `Thermal Run ${index + 1}`,
      })),
    };
    const onOwnerUserIdChange = vi.fn();
    const onPageChange = vi.fn();
    const onSelectSimulation = vi.fn();
    const onSizeChange = vi.fn();
    const onStatusChange = vi.fn();

    render(
      <AdminSimulationsPanel
        simulations={{
          data,
          error: null,
          isError: false,
          isFetching: false,
          isLoading: false,
        }}
        simulationStatus="all"
        ownerUserId=""
        requestPage={1}
        requestSize={20}
        selectedSimulationId=""
        onStatusChange={onStatusChange}
        onOwnerUserIdChange={onOwnerUserIdChange}
        onSizeChange={onSizeChange}
        onPageChange={onPageChange}
        onSelectSimulation={onSelectSimulation}
      />,
    );

    expect(screen.getByText('Thermal Run')).toBeInTheDocument();
    // 리스트는 소유자 이름만 노출하고, 긴 소유자 UUID는 상세 패널로 옮긴다.
    expect(screen.getAllByText('Grace Hopper').length).toBeGreaterThan(0);
    expect(screen.queryByText('owner-1')).not.toBeInTheDocument();
    expect(screen.queryByText('Owner ID')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Owner userId'), {
      target: { value: 'owner-1' },
    });
    fireEvent.click(screen.getByText('Thermal Run'));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(onOwnerUserIdChange).toHaveBeenCalledWith('owner-1');
    expect(onSelectSimulation).toHaveBeenCalledWith('simulation-1');
    expect(onPageChange).toHaveBeenCalledWith(2);
    expect(onStatusChange).not.toHaveBeenCalled();
    expect(onSizeChange).not.toHaveBeenCalled();
  });

  it('renders simulation detail and emits input preview intent without fetching itself', () => {
    const simulation: SimulationDetail = {
      simulationId: 'simulation-1',
      title: 'Thermal Run',
      status: 'ready',
      chatSessionId: 'chat-1',
      simulationType: 'PFM',
      alloySystem: 'Al-Cu',
      composition: { Al: 90, Cu: 10 },
      parameters: { nx: 64, ny: 64 },
      isExecutable: true,
      missingFields: [],
      createdAt: '2026-06-12T00:00:00.000Z',
      updatedAt: '2026-06-12T01:00:00.000Z',
    };
    const inputPreview: InputPreview = {
      simulationId: 'simulation-1',
      filename: 'input.dat',
      content: 'preview-content',
      summary: 'ready input file',
      generatedAt: '2026-06-12T01:30:00.000Z',
    };
    const onLoadInputPreview = vi.fn();

    render(
      <AdminSimulationDetailPanel
        selectedSimulationId="simulation-1"
        simulation={simulation}
        simulationError={null}
        isSimulationError={false}
        isSimulationLoading={false}
        ownerName="Grace Hopper"
        ownerUserId="owner-1"
        lastExecutedAt="2026-06-12T01:00:00.000Z"
        inputPreview={inputPreview}
        inputPreviewError={null}
        isInputPreviewError={false}
        isInputPreviewPending={false}
        onLoadInputPreview={onLoadInputPreview}
      >
        <div>Nested job controls stay in the container</div>
      </AdminSimulationDetailPanel>,
    );

    expect(screen.getByText('Thermal Run')).toBeInTheDocument();
    expect(screen.getByText('ready input file')).toBeInTheDocument();
    expect(screen.getByText('Lab submission request preview')).toBeInTheDocument();
    expect(screen.getByText('lab-simulation-request.json')).toBeInTheDocument();
    expect(screen.queryByText('input.dat')).not.toBeInTheDocument();
    expect(screen.getByText(/This is a read-only JSON request snapshot, not the actual runtime input\./)).toBeInTheDocument();
    expect(screen.getByText(/The Lab Server owns AA_PFM_input\.TXT, TDB selection, and runtime package materialization\./)).toBeInTheDocument();
    expect(screen.getByText('Nested job controls stay in the container')).toBeInTheDocument();
    // 소유자 상세(이름/UUID)는 상세 패널에서 노출한다.
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByText('owner-1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load Preview' }));

    expect(onLoadInputPreview).toHaveBeenCalledWith('simulation-1');
  });

  it('renders jobs and emits refresh, sync, cancel, and selection intents', () => {
    const job: JobSummary = {
      jobId: 'job-1',
      status: 'running',
      title: 'Running job',
      description: null,
      mpiNodes: ['node-a'],
      mpiProcesses: 16,
      submittedAt: '2026-06-12T00:00:00.000Z',
      startedAt: '2026-06-12T00:05:00.000Z',
      finishedAt: null,
    };
    const jobDetail: JobDetail = {
      ...job,
      simulationId: 'simulation-1',
      resultId: 'result-1',
      labJobId: 'lab-1',
      progress: 50,
      currentStep: 'solving',
      errorMessage: null,
      parameterSnapshot: null,
      finalParameterSnapshot: null,
      inputFile: null,
    };
    const event: JobEvent = {
      eventId: 'event-1',
      type: 'progress',
      message: 'Halfway',
      createdAt: '2026-06-12T00:10:00.000Z',
    };
    const onCacheRefresh = vi.fn();
    const onCancelJob = vi.fn();
    const onSelectJob = vi.fn();
    const onSyncJob = vi.fn();

    render(
      <AdminSimulationJobsPanel
        jobs={{
          data: { items: [job] },
          error: null,
          isError: false,
          isFetching: false,
          isLoading: false,
        }}
        selectedJob={{
          data: jobDetail,
          error: null,
          isError: false,
          isLoading: false,
        }}
        jobEvents={{
          data: { items: [event] },
          error: null,
          isError: false,
          isFetching: false,
          isLoading: false,
        }}
        selectedJobId="job-1"
        selectedJobStatus="running"
        selectedJobIsActive
        canCancelSelectedJob
        isSyncPending={false}
        syncJob={{ error: null, isError: false }}
        cancelJob={{ error: null, isError: false }}
        onCacheRefresh={onCacheRefresh}
        onCancelJob={onCancelJob}
        onSelectJob={onSelectJob}
        onSyncJob={onSyncJob}
      />,
    );

    expect(screen.getByText('Jobs')).toBeInTheDocument();
    expect(screen.getByText('Halfway')).toBeInTheDocument();
    fireEvent.click(screen.getAllByText('job-1')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Cache Refresh' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lab' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Job' }));

    expect(onSelectJob).toHaveBeenCalledWith('job-1');
    expect(onCacheRefresh).toHaveBeenCalled();
    expect(onSyncJob).toHaveBeenCalledWith('job-1');
    expect(onCancelJob).toHaveBeenCalledWith('job-1');
  });

  it('renders results and visualization controls as presenter intents', () => {
    const result: ResultSummary = {
      resultId: 'result-1',
      jobId: 'job-1',
      status: 'completed',
      createdAt: '2026-06-12T00:00:00.000Z',
    };
    const resultDetail: ResultDetail = {
      ...result,
      simulationId: 'simulation-1',
      completedAt: '2026-06-12T01:00:00.000Z',
      files: [{
        fileId: 'basic-1',
        name: 'BASIC.DAT',
        type: 'output',
      }],
      summary: {
        fields: ['TEMP'],
        jobStatus: 'completed',
        simulationStatus: 'completed',
        totalFiles: 1,
      },
    };
    const resultFields: ResultFieldsResponse = {
      resultId: 'result-1',
      fields: ['TEMP'],
      items: [{
        fieldName: 'TEMP',
        cachedFileCount: 1,
        firstTimestep: 0,
        lastTimestep: 1,
        totalSizeBytes: 128,
        catalogStatus: 'ready',
      }],
      totalFiles: 1,
      totalSizeBytes: 128,
      catalogStatus: 'ready',
    };
    const fieldFiles: ResultFieldFilesResponse = {
      resultId: 'result-1',
      fieldName: 'TEMP',
      items: [{
        fileId: 'field-file-1',
        name: 'TEMP_0001.vtk',
        type: 'output',
        fieldName: 'TEMP',
        timestep: 1,
        sizeBytes: 128,
      }],
      page: 1,
      size: 100,
      total: 2,
      hasNext: true,
      catalogStatus: 'ready',
    };
    const visualization: VisualizationDetail = {
      visualizationId: 'viz-1',
      resultId: 'result-1',
      status: 'active',
      viewerUrl: 'https://viewer.example/viz-1',
      websocketUrl: 'wss://viewer.example/viz-1',
      errorMessage: null,
      fieldsAvailable: ['TEMP'],
      currentTimestep: 1,
      totalTimesteps: 2,
    };
    const onApplyVisualizationControls = vi.fn();
    const onCloseVisualization = vi.fn();
    const onCreateVisualization = vi.fn();
    const onDownloadResultFile = vi.fn();
    const onDownloadScreenshot = vi.fn();
    const onLoadFieldFiles = vi.fn();
    const onLoadFields = vi.fn();
    const onRefreshResults = vi.fn();
    const onRefreshVisualization = vi.fn();
    const onSelectResult = vi.fn();

    const renderResultsPanel = (
      currentVisualization: VisualizationDetail,
      visualizationCreateIsUncertain = false,
      mutationStates: {
        create?: { error: unknown; isError: boolean; isPending: boolean };
        screenshot?: { error: unknown; isError: boolean; isPending: boolean };
        update?: { error: unknown; isError: boolean; isPending: boolean };
      } = {},
    ) => (
      <AdminSimulationResultsPanel
        results={{
          data: { items: [result] },
          error: null,
          isError: false,
          isFetching: false,
          isLoading: false,
        }}
        selectedResult={{
          data: resultDetail,
          error: null,
          isError: false,
          isLoading: false,
        }}
        resultFields={{
          data: resultFields,
          error: null,
          isError: false,
          isFetching: false,
        }}
        fieldFiles={{
          data: fieldFiles,
          error: null,
          isError: false,
          isFetching: false,
        }}
        resultFieldItems={resultFields.items}
        fallbackFieldNames={['TEMP']}
        selectedResultId="result-1"
        selectedResultStatus="completed"
        selectedResultSummary={resultDetail.summary}
        selectedFieldName="TEMP"
        fieldFileFilters={{
          page: '1',
          size: '100',
          timestep: '',
          fromTimestep: '',
          toTimestep: '',
        }}
        selectedVisualization={{
          data: currentVisualization,
          error: null,
          isError: false,
          isLoading: false,
        }}
        selectedVisualizationId="viz-1"
        visualizationIsActive={
          currentVisualization.status === 'created'
          || currentVisualization.status === 'active'
        }
        visualizationCreateForm={{
          field: 'TEMP',
          colormap: 'viridis',
          viewAngle: 'xz',
        }}
        visualizationCreateIsUncertain={visualizationCreateIsUncertain}
        visualizationControlForm={{
          field: '',
          colormap: '',
          viewAngle: '',
          timestep: '',
          deltaAzimuth: '',
          deltaElevation: '',
          zoom: '',
          panX: '',
          panY: '',
          reset: false,
        }}
        screenshotForm={{
          width: '',
          height: '',
          transparent: false,
        }}
        downloadResultFile={{ error: null, isError: false, isPending: false }}
        createVisualization={
          mutationStates.create ?? { error: null, isError: false, isPending: false }
        }
        updateVisualization={
          mutationStates.update ?? { error: null, isError: false, isPending: false }
        }
        closeVisualization={{ error: null, isError: false, isPending: false }}
        screenshot={
          mutationStates.screenshot ?? { error: null, isError: false, isPending: false }
        }
        onApplyVisualizationControls={onApplyVisualizationControls}
        onCloseVisualization={onCloseVisualization}
        onCreateVisualization={onCreateVisualization}
        onDownloadResultFile={onDownloadResultFile}
        onDownloadScreenshot={onDownloadScreenshot}
        onFieldFileFiltersChange={vi.fn()}
        onLoadFieldFiles={onLoadFieldFiles}
        onLoadFields={onLoadFields}
        onRefreshResults={onRefreshResults}
        onRefreshVisualization={onRefreshVisualization}
        onScreenshotFormChange={vi.fn()}
        onSelectResult={onSelectResult}
        onVisualizationControlFormChange={vi.fn()}
        onVisualizationCreateFormChange={vi.fn()}
      />
    );
    const { rerender } = render(renderResultsPanel(visualization));

    expect(screen.getByText('Results')).toBeInTheDocument();
    expect(screen.getByText('Visualization')).toBeInTheDocument();
    expect(screen.queryByText('App Directory')).not.toBeInTheDocument();
    expect(screen.queryByText('https://viewer.example/viz-1')).not.toBeInTheDocument();
    expect(screen.queryByText('wss://viewer.example/viz-1')).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByText('result-1')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Results' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Download' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Load Fields' }));
    fireEvent.click(screen.getByRole('button', { name: 'Load Files' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next Files' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply Controls' }));
    fireEvent.click(screen.getByRole('button', { name: 'Screenshot PNG' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onSelectResult).toHaveBeenCalledWith('result-1');
    expect(onRefreshResults).toHaveBeenCalled();
    expect(onDownloadResultFile).toHaveBeenCalledWith('result-1', 'basic-1', 'BASIC.DAT');
    expect(onLoadFields).toHaveBeenCalled();
    expect(onLoadFieldFiles).toHaveBeenNthCalledWith(1, 'TEMP', { page: '1' });
    expect(onLoadFieldFiles).toHaveBeenNthCalledWith(2, 'TEMP', { page: '2' });
    expect(onCreateVisualization).toHaveBeenCalled();
    expect(onRefreshVisualization).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Open viewer' })).not.toBeInTheDocument();
    expect(onApplyVisualizationControls).toHaveBeenCalled();
    expect(onDownloadScreenshot).toHaveBeenCalled();
    expect(onCloseVisualization).toHaveBeenCalledWith('viz-1');

    rerender(renderResultsPanel({
      ...visualization,
      status: 'failed',
      websocketUrl: null,
      errorMessage: 'VTK render process exited.',
    }));

    expect(screen.getByText('Visualization session failed')).toBeInTheDocument();
    expect(screen.getByText('VTK render process exited.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply Controls' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Screenshot PNG' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();

    rerender(renderResultsPanel(visualization, true));

    expect(screen.getByText('Result uncertain')).toBeInTheDocument();
    expect(screen.getByText(/may duplicate the upstream resource/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review retry' }));
    expect(onCreateVisualization).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Visualization operation failed')).not.toBeInTheDocument();

    const createValidationError = new ApiError(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid visualization create request.',
        details: {
          invalidFields: ['field', 'viewAngle'],
          validationErrors: [
            { field: 'field', message: 'Choose an available result field.' },
            { field: 'viewAngle', message: 'Choose a supported view angle.' },
          ],
        },
      },
    });
    rerender(renderResultsPanel(visualization, false, {
      create: {
        error: createValidationError,
        isError: true,
        isPending: false,
      },
    }));

    const createFieldInput = screen.getAllByLabelText('Field')[0];
    expect(createFieldInput).toHaveAttribute('aria-invalid', 'true');
    expect(createFieldInput).toHaveAccessibleDescription('Choose an available result field.');
    expect(screen.getByLabelText('View Angle')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('View Angle')).toHaveAccessibleDescription(
      'Choose a supported view angle.',
    );
    expect(screen.getAllByLabelText('Colormap')[0]).not.toHaveAttribute('aria-invalid');

    const controlValidationError = new ApiError(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid visualization controls.',
        details: {
          invalidFields: ['timestep'],
          validationErrors: [
            { field: 'timestep', message: 'Timestep must be available.' },
          ],
        },
      },
    });
    rerender(renderResultsPanel(visualization, false, {
      update: {
        error: controlValidationError,
        isError: true,
        isPending: false,
      },
    }));

    expect(screen.getByLabelText('Timestep')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Timestep')).toHaveAccessibleDescription(
      'Timestep must be available.',
    );
    expect(screen.getAllByLabelText('Field')[1]).not.toHaveAttribute('aria-invalid');

    const screenshotValidationError = new ApiError(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid screenshot dimensions.',
        details: {
          invalidFields: ['width'],
          validationErrors: [
            { field: 'width', message: 'Width must be a positive integer.' },
          ],
        },
      },
    });
    rerender(renderResultsPanel(visualization, false, {
      screenshot: {
        error: screenshotValidationError,
        isError: true,
        isPending: false,
      },
    }));

    expect(screen.getByLabelText('Screenshot Width')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Screenshot Width')).toHaveAccessibleDescription(
      'Width must be a positive integer.',
    );
    expect(screen.getByLabelText('Screenshot Height')).not.toHaveAttribute('aria-invalid');

    const upstreamError = new ApiError(502, {
      error: {
        code: 'UPSTREAM_LAB_ERROR',
        message: 'Visualization runtime unavailable.',
        details: {
          invalidFields: ['field', 'colormap', 'viewAngle'],
        },
      },
    });
    rerender(renderResultsPanel(visualization, false, {
      create: {
        error: upstreamError,
        isError: true,
        isPending: false,
      },
    }));

    expect(screen.getAllByLabelText('Field')[0]).not.toHaveAttribute('aria-invalid');
    expect(screen.getAllByLabelText('Colormap')[0]).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('View Angle')).not.toHaveAttribute('aria-invalid');
  });

  it('presents an accessible confirmation before retrying an uncertain visualization create', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <VisualizationCreateRetryDialog
        isPending={false}
        open
        resultId="result-uncertain"
        onConfirm={onConfirm}
        onOpenChange={onOpenChange}
      />,
    );

    expect(screen.getByRole('alertdialog')).toHaveAccessibleName(
      'Retry visualization creation?',
    );
    expect(screen.getByText(/may already have created an upstream session/)).toBeInTheDocument();
    expect(screen.getByText(/result-uncertain/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry create' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
