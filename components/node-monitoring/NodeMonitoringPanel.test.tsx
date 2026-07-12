import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { NodeMonitoringPanel } from './NodeMonitoringPanel';
import type {
  NodeCountResponse,
  NodeCpuUsageResponse,
} from '@/lib/api/nodeMonitoring';
import type { NodeMonitoringReadState } from '@/hooks/useNodeMonitoringQueries';

const countData: NodeCountResponse = {
  totalNodes: 1,
  checkedAt: '2026-07-06T00:00:00.000Z',
};

const cpuUsageData: NodeCpuUsageResponse = {
  totalNodes: 1,
  checkedAt: '2026-07-06T00:00:00.000Z',
  reservedCpusPerNode: 2,
  nodes: [
    {
      node: 'worker-node-with-a-long-name',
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
};

function readState<TData>(
  data: TData | undefined,
  overrides: Partial<NodeMonitoringReadState<TData>> = {},
): NodeMonitoringReadState<TData> {
  return {
    data,
    error: null,
    isError: false,
    isLoading: false,
    isFetching: false,
    ...overrides,
  };
}

function renderPanel(
  cpuUsage: NodeMonitoringReadState<NodeCpuUsageResponse> = readState(cpuUsageData),
) {
  return render(
    <NodeMonitoringPanel
      count={readState(countData)}
      cpuUsage={cpuUsage}
      isRefreshing={false}
      onRefresh={vi.fn()}
    />,
  );
}

describe('NodeMonitoringPanel responsive node table', () => {
  it('exposes every node metric through a compact phone disclosure and a semantic tablet table', async () => {
    const user = userEvent.setup();
    renderPanel();

    const mobileSummary = screen.getByRole('region', { name: 'Node CPU Usage' });
    const table = screen.getByRole('table', { name: 'Node CPU Usage' });
    const details = mobileSummary.querySelector('details');
    const summary = mobileSummary.querySelector('summary');

    expect(within(mobileSummary).getByRole('article')).toHaveTextContent('worker-node-with-a-long-name');
    expect(details).not.toHaveAttribute('open');
    expect(summary).toHaveTextContent('CPU usage');

    await user.click(summary as HTMLElement);

    expect(details).toHaveAttribute('open');
    ['50', '2', '48', '35', '80.0%', '12.5', '10.0', '8.0'].forEach(value => {
      expect(details).toHaveTextContent(value);
    });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(9);
    expect(within(table).getByRole('columnheader', { name: 'Node' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: 'worker-node-with-a-long-name' })).toBeInTheDocument();
    screen.getAllByRole('progressbar').forEach(progress => {
      expect(progress).toHaveAttribute('aria-valuenow', '80');
    });
  });

  it('retains loading and empty states in both adaptive presentations', () => {
    const { rerender } = renderPanel(readState(undefined, { isLoading: true }));

    expect(screen.getAllByText('Loading node metrics...')).toHaveLength(2);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();

    rerender(
      <NodeMonitoringPanel
        count={readState(countData)}
        cpuUsage={readState({ ...cpuUsageData, nodes: [] })}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );

    expect(screen.getAllByText('No node metrics returned.')).toHaveLength(2);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('retains the CPU request error alert', () => {
    renderPanel(readState(undefined, {
      error: new Error('gateway unavailable'),
      isError: true,
    }));

    expect(screen.getByRole('alert')).toHaveTextContent('Node CPU usage request failed');
    expect(screen.getByRole('alert')).toHaveTextContent('gateway unavailable');
  });
});
