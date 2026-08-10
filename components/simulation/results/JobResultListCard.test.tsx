import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { JobResultListCard } from '@/components/simulation/results/JobResultListCard';
import {
  listSimulationJobs,
  type JobSummary,
} from '@/lib/api/jobs';
import {
  listSimulationResults,
  type ResultSummary,
} from '@/lib/api/results';

vi.mock('@/lib/api/jobs', () => ({
  isCancellableJobStatus: (status: string | null | undefined) =>
    status === 'submitted' || status === 'pending' || status === 'running',
  isTerminalJobStatus: (status: string | null | undefined) =>
    status === 'completed' || status === 'failed' || status === 'cancelled',
  listSimulationJobs: vi.fn(),
}));

vi.mock('@/lib/api/results', () => ({
  listSimulationResults: vi.fn(),
}));

const activeJob: JobSummary = {
  jobId: 'job-active-1234',
  status: 'running',
  // 컴포넌트는 title이 비면 jobId를 tooltip으로 노출한다. 그 폴백 경로를 검증한다.
  title: '',
  description: null,
  mpiNodes: ['i003:5'],
  mpiProcesses: 5,
  submittedAt: '2026-05-15T00:00:00.000Z',
  startedAt: '2026-05-15T00:00:01.000Z',
  finishedAt: null,
};

const completedResult: ResultSummary = {
  resultId: 'result-completed-1234',
  jobId: activeJob.jobId,
  status: 'completed',
  createdAt: '2026-05-15T00:01:00.000Z',
};

const failedResult: ResultSummary = {
  ...completedResult,
  resultId: 'result-failed-1234',
  status: 'failed',
};

function mockListResponses() {
  vi.mocked(listSimulationJobs).mockResolvedValue({ items: [activeJob] });
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [completedResult] });
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

describe('JobResultListCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListResponses();
  });

  it('separates result selection from visualization action when actions are enabled', async () => {
    const user = userEvent.setup();
    const onCancelJob = vi.fn();
    const onSelectResult = vi.fn();
    const onOpenResultVisualization = vi.fn();

    render(
      <JobResultListCard
        simulationId="sim-123"
        onCancelJob={onCancelJob}
        onSelectResult={onSelectResult}
        onOpenResultVisualization={onOpenResultVisualization}
      />,
    );

    const cancelButton = await screen.findByTitle('작업 취소');
    const resultButton = await screen.findByTitle('결과 상세 선택');
    const visualizationButton = await screen.findByTitle('결과 시각화 열기');

    expect((await screen.findAllByText('Task')).length).toBeGreaterThan(0);
    expect(cancelButton).toBeEnabled();
    expect(resultButton).toBeEnabled();
    expect(visualizationButton).toBeEnabled();
    expect((await screen.findAllByText('MPI 5 · i003:5')).length).toBeGreaterThan(0);
    expect(listSimulationJobs).toHaveBeenCalledWith('sim-123', { sync: false });

    await user.click(cancelButton);
    await user.click(resultButton);
    await user.click(visualizationButton);

    expect(onCancelJob).toHaveBeenCalledWith(activeJob.jobId);
    expect(onSelectResult).toHaveBeenCalledWith(completedResult);
    expect(onOpenResultVisualization).toHaveBeenCalledWith(completedResult);
  });

  it('uses caller-owned job results without starting another request', async () => {
    const user = userEvent.setup();
    const refresh = vi.fn().mockResolvedValue(undefined);

    render(
      <JobResultListCard
        simulationId="sim-123"
        jobResults={{
          jobs: [activeJob],
          results: [completedResult],
          error: null,
          loading: false,
          refresh,
        }}
      />,
    );

    expect(await screen.findByTitle(activeJob.jobId)).toBeInTheDocument();
    expect(screen.getByTitle(completedResult.resultId)).toBeInTheDocument();
    expect(listSimulationJobs).not.toHaveBeenCalled();
    expect(listSimulationResults).not.toHaveBeenCalled();

    await user.click(screen.getByTitle('새로고침'));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('keeps one semantic task row and exposes technical details progressively on phones', async () => {
    const user = userEvent.setup();

    render(
      <JobResultListCard
        simulationId="sim-123"
        onCancelJob={vi.fn()}
        onSelectResult={vi.fn()}
        onOpenResultVisualization={vi.fn()}
      />,
    );

    await screen.findByRole('table');
    const rows = screen.getAllByRole('row');
    const taskCells = Array.from(rows[1].querySelectorAll<HTMLTableCellElement>('td'));

    expect(rows).toHaveLength(2);
    expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toEqual([
      'Task', 'Job status', 'Result', 'Submitted', 'MPI', 'Action', 'Details',
    ]);
    expect(taskCells).toHaveLength(7);

    const resultButton = taskCells[2].querySelector('button');
    const actionButtons = Array.from(taskCells[5].querySelectorAll('button'));
    const details = taskCells[6].querySelector('details');
    const detailsSummary = taskCells[6].querySelector('summary');

    expect(resultButton).toBeEnabled();
    expect(actionButtons).toHaveLength(2);
    expect(details).not.toHaveAttribute('open');
    expect(detailsSummary).toHaveTextContent('Technical details');

    await user.click(detailsSummary as HTMLElement);

    expect(details).toHaveAttribute('open');
    expect(taskCells[6]).toHaveTextContent(activeJob.jobId);
    expect(taskCells[6]).toHaveTextContent(completedResult.resultId);
    expect(taskCells[6]).toHaveTextContent('MPI 5 · i003:5');
  });

  it('exposes the selected result as a pressed toggle button', async () => {
    const props = {
      simulationId: 'sim-123',
      onSelectResult: vi.fn(),
    };
    const { rerender } = render(<JobResultListCard {...props} />);
    const resultButton = await screen.findByTitle('결과 상세 선택');

    expect(resultButton).toHaveAttribute('aria-pressed', 'false');

    rerender(
      <JobResultListCard
        {...props}
        selectedResultId={completedResult.resultId}
      />,
    );

    expect(screen.getByTitle('결과 상세 선택')).toHaveAttribute('aria-pressed', 'true');
  });

  it('blocks job cancel and visualization action while a backend action is pending', async () => {
    const user = userEvent.setup();
    const onCancelJob = vi.fn();
    const onSelectResult = vi.fn();
    const onOpenResultVisualization = vi.fn();

    render(
      <JobResultListCard
        simulationId="sim-123"
        actionsDisabled
        onCancelJob={onCancelJob}
        onSelectResult={onSelectResult}
        onOpenResultVisualization={onOpenResultVisualization}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByTitle('요청 처리 중')).toHaveLength(2);
    });

    const lockedButtons = screen.getAllByTitle('요청 처리 중');
    expect(lockedButtons[0]).toBeDisabled();
    expect(lockedButtons[1]).toBeDisabled();

    await user.click(lockedButtons[0]);
    await user.click(lockedButtons[1]);

    expect(onCancelJob).not.toHaveBeenCalled();
    expect(onOpenResultVisualization).not.toHaveBeenCalled();
  });

  it.each(['submitted', 'pending'] as const)(
    'exposes job cancel while a backend job is %s',
    async (status) => {
      const user = userEvent.setup();
      vi.mocked(listSimulationJobs).mockResolvedValue({
        items: [{ ...activeJob, status }],
      });
      const onCancelJob = vi.fn();

      render(
        <JobResultListCard
          simulationId="sim-123"
          onCancelJob={onCancelJob}
          onSelectResult={vi.fn()}
        />,
      );

      const cancelButton = await screen.findByTitle('작업 취소');

      expect(cancelButton).toBeEnabled();
      await user.click(cancelButton);
      expect(onCancelJob).toHaveBeenCalledWith(activeJob.jobId);
    },
  );

  it.each(['completed', 'failed', 'cancelled'] as const)(
    'does not expose job cancel for %s jobs',
    async (status) => {
      vi.mocked(listSimulationJobs).mockResolvedValue({
        items: [{ ...activeJob, status }],
      });
      const onCancelJob = vi.fn();

      render(
        <JobResultListCard
          simulationId="sim-123"
          onCancelJob={onCancelJob}
          onSelectResult={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(listSimulationJobs).toHaveBeenCalled();
      });

      expect(screen.queryByTitle('작업 취소')).not.toBeInTheDocument();
      expect(onCancelJob).not.toHaveBeenCalled();
    },
  );

  it.each(['completed', 'failed', 'cancelled'] as const)(
    'opens feedback sheet from a terminal %s job row',
    async (status) => {
      const user = userEvent.setup();
      const onOpenFeedbackSheet = vi.fn();
      vi.mocked(listSimulationJobs).mockResolvedValue({
        items: [{ ...activeJob, status }],
      });

      render(
        <JobResultListCard
          simulationId="sim-123"
          canOpenFeedbackSheet
          onOpenFeedbackSheet={onOpenFeedbackSheet}
        />,
      );

      const feedbackButton = await screen.findByTitle('피드백 Sheet 열기');

      expect(feedbackButton).toBeEnabled();
      await user.click(feedbackButton);
      expect(onOpenFeedbackSheet).toHaveBeenCalledWith(activeJob.jobId);
    },
  );

  it('hides feedback sheet entry for active jobs', async () => {
    render(
      <JobResultListCard
        simulationId="sim-123"
        canOpenFeedbackSheet
        onOpenFeedbackSheet={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(listSimulationJobs).toHaveBeenCalled();
    });

    expect(screen.queryByTitle('피드백 Sheet 열기')).not.toBeInTheDocument();
  });

  it('keeps failed results selectable but disables visualization action', async () => {
    const user = userEvent.setup();
    vi.mocked(listSimulationResults).mockResolvedValue({ items: [failedResult] });
    const onSelectResult = vi.fn();
    const onOpenResultVisualization = vi.fn();

    render(
      <JobResultListCard
        simulationId="sim-123"
        onSelectResult={onSelectResult}
        onOpenResultVisualization={onOpenResultVisualization}
      />,
    );

    const resultButton = await screen.findByTitle('결과 상세 선택');
    const visualizationButton = await screen.findByTitle('완료된 결과만 시각화할 수 있습니다');

    expect(resultButton).toBeEnabled();
    expect(visualizationButton).toBeDisabled();

    await user.click(resultButton);
    await user.click(visualizationButton);

    expect(onSelectResult).toHaveBeenCalledWith(failedResult);
    expect(onOpenResultVisualization).not.toHaveBeenCalled();
  });

  it('marks a failed job without a result as no result instead of copying the job status', async () => {
    vi.mocked(listSimulationJobs).mockResolvedValue({
      items: [{ ...activeJob, status: 'failed' }],
    });
    vi.mocked(listSimulationResults).mockResolvedValue({ items: [] });

    render(
      <JobResultListCard
        simulationId="sim-123"
        onSelectResult={vi.fn()}
        onOpenResultVisualization={vi.fn()}
      />,
    );

    expect(await screen.findByText('결과 없음')).toBeInTheDocument();
    expect(screen.getByText('시뮬레이션 실패로 산출물이 없습니다.')).toBeInTheDocument();
    expect(screen.queryByTitle('결과 상세 선택')).not.toBeInTheDocument();
    expect(screen.getByTitle('연결된 결과가 없습니다')).toBeDisabled();
  });

  it('ignores stale job/result responses after simulation selection changes', async () => {
    const oldJobs = createDeferred<{ items: JobSummary[] }>();
    const oldResults = createDeferred<{ items: ResultSummary[] }>();
    const newJobs = createDeferred<{ items: JobSummary[] }>();
    const newResults = createDeferred<{ items: ResultSummary[] }>();
    const oldJob = { ...activeJob, jobId: 'job-old-1234' };
    const newJob = { ...activeJob, jobId: 'job-new-5678' };
    const oldResult = { ...completedResult, jobId: oldJob.jobId, resultId: 'result-old-1234' };
    const newResult = { ...completedResult, jobId: newJob.jobId, resultId: 'result-new-5678' };

    vi.mocked(listSimulationJobs)
      .mockReturnValueOnce(oldJobs.promise)
      .mockReturnValueOnce(newJobs.promise);
    vi.mocked(listSimulationResults)
      .mockReturnValueOnce(oldResults.promise)
      .mockReturnValueOnce(newResults.promise);

    const { rerender } = render(
      <JobResultListCard
        simulationId="sim-old"
        onSelectResult={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(listSimulationJobs).toHaveBeenCalledWith('sim-old', { sync: false });
    });

    rerender(
      <JobResultListCard
        simulationId="sim-new"
        onSelectResult={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(listSimulationJobs).toHaveBeenCalledWith('sim-new', { sync: false });
    });

    newJobs.resolve({ items: [newJob] });
    newResults.resolve({ items: [newResult] });

    expect(await screen.findByTitle(newJob.jobId)).toBeInTheDocument();
    expect(await screen.findByTitle(newResult.resultId)).toBeInTheDocument();

    oldJobs.resolve({ items: [oldJob] });
    oldResults.resolve({ items: [oldResult] });

    await waitFor(() => {
      expect(screen.queryByTitle(oldJob.jobId)).not.toBeInTheDocument();
      expect(screen.queryByTitle(oldResult.resultId)).not.toBeInTheDocument();
    });
    expect(screen.getByTitle(newJob.jobId)).toBeInTheDocument();
    expect(screen.getByTitle(newResult.resultId)).toBeInTheDocument();
  });
});
