import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SimulationListCard } from '@/components/simulation/sessions/SimulationListCard';
import {
  listSimulations,
  type SimulationSummary,
} from '@/lib/api/simulations';

vi.mock('@/lib/api/simulations', () => ({
  listSimulations: vi.fn(),
}));

const baseSimulation: SimulationSummary = {
  simulationId: 'sim-1',
  title: 'Simulation 1',
  status: 'ready',
  createdAt: '2026-05-15T00:00:00.000Z',
  updatedAt: '2026-05-15T00:00:00.000Z',
  lastExecutedAt: null,
};

function makeSimulation(index: number): SimulationSummary {
  return {
    ...baseSimulation,
    simulationId: `sim-${index}`,
    title: `Simulation ${index}`,
  };
}

function mockList(items: SimulationSummary[]) {
  vi.mocked(listSimulations).mockResolvedValue({
    items,
    page: 1,
    size: 100,
    total: items.length,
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

describe('SimulationListCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockList([baseSimulation]);
  });

  it('traverses server pages until total so simulations past the first page are not dropped', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => makeSimulation(index + 1));
    const secondPage = [makeSimulation(101), makeSimulation(102)];
    vi.mocked(listSimulations).mockImplementation(async ({ page } = {}) => ({
      items: page === 2 ? secondPage : firstPage,
      page: page ?? 1,
      size: 100,
      total: 102,
    }));

    render(<SimulationListCard currentSimulationId="sim-1" onSelect={vi.fn()} />);

    await screen.findByText('Simulation 1');
    await waitFor(() => expect(listSimulations).toHaveBeenCalledTimes(2));
    expect(listSimulations).toHaveBeenNthCalledWith(1, { page: 1, size: 100 });
    expect(listSimulations).toHaveBeenNthCalledWith(2, { page: 2, size: 100 });
  });

  it('loads simulations, paginates locally, and emits selection intents', async () => {
    const user = userEvent.setup();
    const simulations = Array.from({ length: 11 }, (_, index) => makeSimulation(index + 1));
    const onSelect = vi.fn();
    mockList(simulations);

    render(
      <SimulationListCard
        currentSimulationId="sim-1"
        onSelect={onSelect}
      />,
    );

    expect(await screen.findByText('Simulation 1')).toBeInTheDocument();
    expect(screen.queryByText('Simulation 11')).not.toBeInTheDocument();
    expect(listSimulations).toHaveBeenCalledWith({ page: 1, size: 100 });
    // total 을 모두 받은 경우 추가 페이지를 조회하지 않는다.
    expect(listSimulations).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTitle('다음'));
    expect(await screen.findByText('Simulation 11')).toBeInTheDocument();

    await user.click(screen.getByText('Simulation 11'));
    expect(onSelect).toHaveBeenCalledWith(simulations[10]);
  });

  it('ignores stale list responses after refreshKey changes', async () => {
    const first = createDeferred<Awaited<ReturnType<typeof listSimulations>>>();
    const second = createDeferred<Awaited<ReturnType<typeof listSimulations>>>();
    vi.mocked(listSimulations)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const { rerender } = render(
      <SimulationListCard
        currentSimulationId={null}
        onSelect={vi.fn()}
        refreshKey={0}
      />,
    );

    await waitFor(() => {
      expect(listSimulations).toHaveBeenCalledTimes(1);
    });

    rerender(
      <SimulationListCard
        currentSimulationId={null}
        onSelect={vi.fn()}
        refreshKey={1}
      />,
    );

    await waitFor(() => {
      expect(listSimulations).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      second.resolve({
        items: [{ ...baseSimulation, simulationId: 'sim-new', title: 'New Simulation' }],
        page: 1,
        size: 100,
        total: 1,
      });
      await Promise.resolve();
    });

    expect(await screen.findByText('New Simulation')).toBeInTheDocument();

    await act(async () => {
      first.resolve({
        items: [{ ...baseSimulation, simulationId: 'sim-old', title: 'Old Simulation' }],
        page: 1,
        size: 100,
        total: 1,
      });
      await Promise.resolve();
    });

    expect(screen.queryByText('Old Simulation')).not.toBeInTheDocument();
    expect(screen.getByText('New Simulation')).toBeInTheDocument();
  });
});
