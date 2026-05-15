import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { JobResultListCard } from './JobResultListCard';
import {
  listSimulationJobs,
  listSimulationResults,
  type JobSummary,
  type ResultSummary,
} from '@/lib/api/simulations';

vi.mock('@/lib/api/simulations', () => ({
  listSimulationJobs: vi.fn(),
  listSimulationResults: vi.fn(),
}));

const activeJob: JobSummary = {
  jobId: 'job-active-1234',
  status: 'running',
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

function mockListResponses() {
  vi.mocked(listSimulationJobs).mockResolvedValue({ items: [activeJob] });
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [completedResult] });
}

describe('JobResultListCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListResponses();
  });

  it('allows job cancel and result visualization when actions are enabled', async () => {
    const user = userEvent.setup();
    const onCancelJob = vi.fn();
    const onSelectResult = vi.fn();

    render(
      <JobResultListCard
        simulationId="sim-123"
        onCancelJob={onCancelJob}
        onSelectResult={onSelectResult}
      />,
    );

    const cancelButton = await screen.findByTitle('작업 취소');
    const resultButton = await screen.findByTitle('결과 시각화 열기');

    expect(cancelButton).toBeEnabled();
    expect(resultButton).toBeEnabled();

    await user.click(cancelButton);
    await user.click(resultButton);

    expect(onCancelJob).toHaveBeenCalledWith(activeJob.jobId);
    expect(onSelectResult).toHaveBeenCalledWith(completedResult);
  });

  it('blocks job cancel and result visualization while a backend action is pending', async () => {
    const user = userEvent.setup();
    const onCancelJob = vi.fn();
    const onSelectResult = vi.fn();

    render(
      <JobResultListCard
        simulationId="sim-123"
        actionsDisabled
        onCancelJob={onCancelJob}
        onSelectResult={onSelectResult}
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
    expect(onSelectResult).not.toHaveBeenCalled();
  });

  it('does not expose job cancel while a backend job is pending', async () => {
    vi.mocked(listSimulationJobs).mockResolvedValue({
      items: [{ ...activeJob, status: 'pending' }],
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
  });
});
