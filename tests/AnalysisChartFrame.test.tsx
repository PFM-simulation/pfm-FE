import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AnalysisChartFrame } from '@/components/simulation/viewer/AnalysisChartFrame';
import { downloadAnalysisChartPng } from '@/components/simulation/viewer/analysisChartPng';

vi.mock('@/components/simulation/viewer/analysisChartPng', () => ({
  downloadAnalysisChartPng: vi.fn(),
}));

afterEach(cleanup);

const series = [{ label: 'FCC_A1', color: '#2563eb' }];

function Chart({ value = '0.5' }: { value?: string }) {
  return (
    <AnalysisChartFrame xAxisLabel="시간 (s)" yAxisLabel="상 분율" series={series}>
      <svg role="img" aria-label="분석 그래프" viewBox="0 0 320 156">
        <text>{value}</text>
      </svg>
    </AnalysisChartFrame>
  );
}

describe('AnalysisChartFrame', () => {
  it('keeps the inline chart, updates the expanded chart, exports its metadata and closes with Escape', async () => {
    vi.mocked(downloadAnalysisChartPng).mockResolvedValue(undefined);
    const { rerender } = render(<Chart />);
    const inlineChart = screen.getByRole('img');
    const trigger = screen.getByRole('button', { name: '그래프 전체 화면으로 보기' });
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(document.body.contains(inlineChart)).toBe(true);
    rerender(<Chart value="0.75" />);
    const expandedChart = within(dialog).getByRole('img');
    expect(expandedChart.textContent).toBe('0.75');
    fireEvent.click(within(dialog).getByRole('button', { name: '그래프 PNG 다운로드' }));
    await waitFor(() => expect(downloadAnalysisChartPng).toHaveBeenCalledWith(expandedChart, {
      title: '상 분율 / 시간 (s)',
      xAxisLabel: '시간 (s)',
      yAxisLabel: '상 분율',
      series,
    }));

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('img')).toBe(inlineChart);
    expect(document.activeElement).toBe(trigger);
  });

  it('blocks duplicate downloads and allows retry after a visible export failure', async () => {
    let rejectDownload!: (reason: Error) => void;
    vi.mocked(downloadAnalysisChartPng).mockImplementationOnce(() => new Promise((_, reject) => {
      rejectDownload = reject;
    }));
    render(<Chart />);
    const download = screen.getByRole('button', { name: '그래프 PNG 다운로드' });
    fireEvent.click(download);
    fireEvent.click(download);
    expect(downloadAnalysisChartPng).toHaveBeenCalledTimes(1);
    expect(download.hasAttribute('disabled')).toBe(true);
    rejectDownload(new Error('Canvas unavailable'));
    await screen.findByRole('alert');
    expect(download.hasAttribute('disabled')).toBe(false);

    vi.mocked(downloadAnalysisChartPng).mockResolvedValueOnce(undefined);
    fireEvent.click(download);
    await waitFor(() => expect(download.hasAttribute('disabled')).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(downloadAnalysisChartPng).toHaveBeenCalledTimes(2);
  });
});
