import { render, screen } from '@testing-library/react';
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
  it('keeps one table scroller and exposes the mobile horizontal-scroll guidance', () => {
    renderPanel();

    const hint = screen.getByRole('note');
    const table = screen.getByRole('table');
    const nodeHeader = screen.getByRole('columnheader', { name: 'Node' });
    const nodeCell = screen.getByText('worker-node-with-a-long-name');

    expect(hint).toHaveTextContent('Swipe horizontally or use the arrow keys');
    expect(hint).toHaveClass('sm:hidden');
    expect(table).toHaveAttribute('aria-describedby', hint.id);
    expect(table).toHaveAttribute('tabindex', '0');
    expect(table.parentElement).toHaveClass('overflow-auto');
    expect(table.parentElement?.parentElement).not.toHaveClass('overflow-auto');
    expect(nodeHeader).toHaveClass('w-28', 'max-w-28', 'sm:w-48', 'sm:max-w-48');
    expect(nodeCell).toHaveClass('w-28', 'max-w-28', 'sm:w-48', 'sm:max-w-48');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '80');
    expect(screen.getByText('80.0%')).toBeInTheDocument();
  });

  it('retains loading and empty table states without offering unavailable scrolling', () => {
    const { rerender } = renderPanel(readState(undefined, { isLoading: true }));

    expect(screen.getByText('Loading node metrics...')).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.getByRole('table')).not.toHaveAttribute('aria-describedby');

    rerender(
      <NodeMonitoringPanel
        count={readState(countData)}
        cpuUsage={readState({ ...cpuUsageData, nodes: [] })}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );

    expect(screen.getByText('No node metrics returned.')).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('retains the CPU request error alert', () => {
    renderPanel(readState(undefined, {
      error: new Error('gateway unavailable'),
      isError: true,
    }));

    expect(screen.getByRole('alert')).toHaveTextContent('Node CPU usage request failed');
    expect(screen.getByRole('alert')).toHaveTextContent('gateway unavailable');
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});
