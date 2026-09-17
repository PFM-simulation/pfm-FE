import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, within } from '@testing-library/react';

import { NodeMonitoringSummaryPanel } from '@/components/node-monitoring/NodeMonitoringPanel';

afterEach(cleanup);

describe('NodeMonitoringSummaryPanel', () => {
  it('groups the mobile node metrics and can defer refresh control to its parent', () => {
    const onRefresh = vi.fn();
    const nodeMonitoringProps = {
      count: {
        data: { totalNodes: 12, checkedAt: '2026-09-17T00:00:00Z' },
        error: null,
        isError: false,
        isLoading: false,
        isFetching: false,
      },
      cpuUsage: {
        data: {
          totalNodes: 11,
          checkedAt: '2026-09-17T00:00:00Z',
          reservedCpusPerNode: 2,
          nodes: [],
        },
        error: null,
        isError: false,
        isLoading: false,
        isFetching: false,
      },
      isRefreshing: false,
      onRefresh,
    };
    const { container, rerender } = render(<NodeMonitoringSummaryPanel {...nodeMonitoringProps} />);

    const mobileSummary = container.querySelector<HTMLElement>('[data-mobile-node-summary="true"]');

    expect(mobileSummary).toBeTruthy();
    expect(mobileSummary?.querySelectorAll('[data-mobile-node-stat]')).toHaveLength(3);
    expect(within(mobileSummary as HTMLElement).getByText('12')).toBeTruthy();
    expect(within(mobileSummary as HTMLElement).getByText('11')).toBeTruthy();
    expect(within(mobileSummary as HTMLElement).getByText('2')).toBeTruthy();

    fireEvent.click(within(container).getByRole('button', { name: '새로고침' }));

    expect(onRefresh).toHaveBeenCalledOnce();

    rerender(<NodeMonitoringSummaryPanel {...nodeMonitoringProps} showRefresh={false} />);

    expect(within(container).queryByRole('button', { name: '새로고침' })).toBeNull();
  });
});
