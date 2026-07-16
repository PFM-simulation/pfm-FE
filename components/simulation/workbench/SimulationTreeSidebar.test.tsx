import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deleteChatSession,
  listChatSessions,
  updateChatSession,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type ListChatSessionsResponse,
} from '@/lib/api/chatSessions';
import { listSimulationJobs, type JobSummary } from '@/lib/api/jobs';
import { listSimulationResults } from '@/lib/api/results';
import { listSimulations, type SimulationSummary } from '@/lib/api/simulations';
import { SimulationTreeSidebar } from './SimulationTreeSidebar';

vi.mock('@/lib/api/chatSessions', () => ({
  deleteChatSession: vi.fn(),
  listChatSessions: vi.fn(),
  updateChatSession: vi.fn(),
}));

vi.mock('@/lib/api/simulations', () => ({
  listSimulations: vi.fn(),
}));

vi.mock('@/lib/api/jobs', () => ({
  listSimulationJobs: vi.fn(),
}));

vi.mock('@/lib/api/results', () => ({
  listSimulationResults: vi.fn(),
}));

const sessions: ChatSessionSummary[] = [
  {
    sessionId: 'session-a',
    title: 'Session A',
    status: 'active',
    linkedSimulationId: 'sim-a',
    createdAt: '2026-05-15T00:00:00.000Z',
    updatedAt: '2026-05-15T00:01:00.000Z',
  },
  {
    sessionId: 'session-b',
    title: 'Session B',
    status: 'active',
    linkedSimulationId: null,
    createdAt: '2026-05-15T00:02:00.000Z',
    updatedAt: '2026-05-15T00:03:00.000Z',
  },
];

const simulations: SimulationSummary[] = [
  {
    simulationId: 'sim-a',
    title: 'Session A',
    status: 'completed',
    createdAt: '2026-05-15T00:00:00.000Z',
    updatedAt: '2026-05-15T00:02:00.000Z',
    lastExecutedAt: '2026-05-15T00:02:00.000Z',
  },
];

const sharedJob: JobSummary = {
  jobId: 'job-shared-1234',
  status: 'completed',
  mpiNodes: ['i003:5'],
  mpiProcesses: 5,
  submittedAt: '2026-05-15T00:00:00.000Z',
  startedAt: '2026-05-15T00:00:01.000Z',
  finishedAt: '2026-05-15T00:02:00.000Z',
};

const renamedSession: ChatSessionSummary = {
  ...sessions[0],
  title: 'Renamed Session',
  updatedAt: '2026-05-15T00:10:00.000Z',
};

const deleteResponse: DeleteChatSessionResponse = {
  sessionId: 'session-a',
  status: 'deleted',
  deletedSessionCount: 1,
  deletedMessageCount: 2,
  deletedSimulationCount: 1,
  deletedJobCount: 1,
  deletedJobEventCount: 0,
  deletedResultCount: 1,
  deletedVisualizationCount: 0,
  labResultDeletions: [],
};

function makeSessionListResponse(
  items = sessions,
  overrides: Partial<Omit<ListChatSessionsResponse, 'items'>> = {},
): ListChatSessionsResponse {
  return {
    items,
    page: overrides.page ?? 1,
    size: overrides.size ?? 10,
    total: overrides.total ?? items.length,
  };
}

function renderSidebar(
  overrides: Partial<ComponentProps<typeof SimulationTreeSidebar>> = {},
) {
  const props: ComponentProps<typeof SimulationTreeSidebar> = {
    currentSessionId: null,
    currentSimulationId: null,
    currentSimulationTitle: null,
    currentSimulationStatus: null,
    currentJobId: null,
    onSelectSession: vi.fn(),
    onNewSession: vi.fn(),
    onSelectSimulation: vi.fn(),
    onCancelJob: vi.fn(),
    ...overrides,
  };

  render(<SimulationTreeSidebar {...props} />);
  return props;
}

describe('SimulationTreeSidebar session actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listChatSessions).mockResolvedValue(makeSessionListResponse());
    vi.mocked(listSimulations).mockResolvedValue({
      items: simulations,
      page: 1,
      size: 100,
      total: simulations.length,
    });
    vi.mocked(listSimulationJobs).mockResolvedValue({ items: [] });
    vi.mocked(listSimulationResults).mockResolvedValue({ items: [] });
    vi.mocked(updateChatSession).mockResolvedValue(renamedSession);
    vi.mocked(deleteChatSession).mockResolvedValue(deleteResponse);
  });

  it('loads ten sessions per page without redundant row icons', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <SimulationTreeSidebar
        currentSessionId={null}
        currentSimulationId={null}
        currentSimulationTitle={null}
        currentSimulationStatus={null}
        currentJobId={null}
        onSelectSession={vi.fn()}
        onNewSession={vi.fn()}
        onSelectSimulation={vi.fn()}
        onCancelJob={vi.fn()}
      />,
    );

    await screen.findByText('Session A');

    expect(listChatSessions).toHaveBeenCalledWith({ page: 1, size: 10 });
    expect(container.querySelector('.lucide-message-square')).not.toBeInTheDocument();

    await user.click(screen.getAllByTitle('Rename session')[0]);

    expect(screen.getByLabelText('Session A session title')).toBeInTheDocument();
    expect(container.querySelector('.lucide-message-square')).not.toBeInTheDocument();
  });

  it('uses caller-owned job results without starting another request', async () => {
    renderSidebar({
      currentSessionId: 'session-a',
      currentSimulationId: 'sim-a',
      currentSimulationTitle: 'Session A',
      currentSimulationStatus: 'completed',
      currentJobId: sharedJob.jobId,
      jobResults: {
        jobs: [sharedJob],
        results: [],
        error: null,
        loading: false,
        refresh: vi.fn().mockResolvedValue(undefined),
      },
    });

    expect(await screen.findByTitle(sharedJob.jobId)).toBeInTheDocument();
    expect(listSimulationJobs).not.toHaveBeenCalled();
    expect(listSimulationResults).not.toHaveBeenCalled();
  });

  it('keeps active tree rows visually distinct without relying on motion', async () => {
    const { container } = render(
      <SimulationTreeSidebar
        currentSessionId="session-a"
        currentSimulationId="sim-a"
        currentSimulationTitle="Session A"
        currentSimulationStatus="completed"
        currentJobId={sharedJob.jobId}
        jobResults={{
          jobs: [sharedJob],
          results: [],
          error: null,
          loading: false,
          refresh: vi.fn().mockResolvedValue(undefined),
        }}
        onSelectSession={vi.fn()}
        onNewSession={vi.fn()}
        onSelectSimulation={vi.fn()}
        onCancelJob={vi.fn()}
      />,
    );

    await screen.findByTitle(sharedJob.jobId);

    const activeRows = [
      ...container.querySelectorAll<HTMLElement>('[aria-current="true"]'),
    ];
    expect(activeRows).toHaveLength(3);
    activeRows.forEach((row) => {
      expect(row).toHaveClass(
        'before:scale-y-100',
        'motion-reduce:before:transition-none',
      );
    });
    container
      .querySelectorAll<HTMLElement>('button[aria-current="true"]')
      .forEach((row) => {
        expect(row).toHaveClass('focus-visible:ring-2');
      });

    const inactiveSessionRow = screen.getByText('Session B').closest('button');
    expect(inactiveSessionRow).not.toHaveAttribute('aria-current');
    expect(inactiveSessionRow).toHaveClass('before:scale-y-0');
  });

  it('ties decorative chevron motion to the expanded state', async () => {
    const user = userEvent.setup();
    const onSelectSimulation = vi.fn();
    vi.mocked(listSimulations).mockResolvedValue({
      items: [{ ...simulations[0], title: 'Simulation A' }],
      page: 1,
      size: 100,
      total: 1,
    });
    renderSidebar({
      currentSessionId: 'session-a',
      currentSimulationId: 'sim-a',
      currentSimulationTitle: 'Simulation A',
      currentSimulationStatus: 'completed',
      jobResults: {
        jobs: [],
        results: [],
        error: null,
        loading: false,
        refresh: vi.fn().mockResolvedValue(undefined),
      },
      onSelectSimulation,
    });

    const sessionToggle = await screen.findByRole('button', {
      name: 'Session A: Collapse',
    });
    const simulationToggle = await screen.findByRole('button', {
      name: 'Simulation A: Collapse',
    });

    for (const toggle of [sessionToggle, simulationToggle]) {
      const chevron = toggle.querySelector('svg.lucide-chevron-right');
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(chevron).toHaveAttribute('aria-hidden', 'true');
      expect(chevron).toHaveClass(
        'rotate-90',
        'transition-transform',
        'motion-reduce:transition-none',
      );
    }

    const simulationChevron = simulationToggle.querySelector(
      'svg.lucide-chevron-right',
    );
    await user.click(simulationToggle);
    expect(simulationToggle).toHaveAttribute('aria-expanded', 'false');
    expect(simulationChevron).not.toHaveClass('rotate-90');
    expect(onSelectSimulation).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Simulation A/, current: true }));
    expect(onSelectSimulation).toHaveBeenCalledTimes(1);
  });

  it('renames a chat session through the chat session helper', async () => {
    const user = userEvent.setup();
    const onRenamedSession = vi.fn();

    renderSidebar({ onRenamedSession });

    await screen.findByText('Session A');
    const renameButton = screen.getAllByTitle('Rename session')[0];
    await user.click(renameButton);
    await user.clear(screen.getByLabelText('Session A session title'));
    await user.type(screen.getByLabelText('Session A session title'), 'Renamed Session');
    await user.click(screen.getByTitle('Save title'));

    await waitFor(() => {
      expect(updateChatSession).toHaveBeenCalledWith('session-a', {
        title: 'Renamed Session',
      });
    });
    await waitFor(() => {
      expect(onRenamedSession).toHaveBeenCalledWith(sessions[0], renamedSession);
    });
    expect(screen.getAllByTitle('Rename session')[0]).toHaveFocus();
  });

  it('associates rename validation with the editor and restores focus on cancel', async () => {
    const user = userEvent.setup();
    renderSidebar();

    await screen.findByText('Session A');
    const renameButton = screen.getAllByTitle('Rename session')[0];
    await user.click(renameButton);
    const input = screen.getByLabelText('Session A session title');
    await user.clear(input);
    await user.click(screen.getByTitle('Save title'));

    const error = screen.getByRole('alert');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', error.id);

    await user.click(screen.getByTitle('Cancel title edit'));
    expect(screen.getAllByTitle('Rename session')[0]).toHaveFocus();
  });

  it('deletes a chat session through the chat session helper', async () => {
    const user = userEvent.setup();
    const onDeletedSession = vi.fn();

    renderSidebar({ onDeletedSession });

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('Delete session')[0]);
    await user.click(screen.getByRole('button', { name: '삭제' }));

    await waitFor(() => {
      expect(deleteChatSession).toHaveBeenCalledWith('session-a');
    });
    await waitFor(() => {
      expect(onDeletedSession).toHaveBeenCalledWith(sessions[0], deleteResponse);
    });
  });

  it('restores focus to the delete opener when the controlled dialog is cancelled', async () => {
    const user = userEvent.setup();
    renderSidebar();

    await screen.findByText('Session A');
    const deleteButton = screen.getAllByTitle('Delete session')[0];
    await user.click(deleteButton);
    await user.click(screen.getByRole('button', { name: '취소' }));

    expect(deleteButton).toHaveFocus();
  });
});
