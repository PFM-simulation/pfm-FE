import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { withCsvSlot } from '@/lib/api/integratedDataQueue';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { useQualityBadge } from '@/components/simulation/run-quality/useQualityBadge';
import { getInterfaceThicknessState } from '@/lib/api/interfaceThickness';
import { IntegratedDataDownloadButton } from '@/components/simulation/viewer/downloads/IntegratedDataDownloadButton';
import { IntegratedChartsButton } from '@/components/simulation/viewer/integrated/IntegratedChartsButton';
import { IntegratedJobsContext, useIntegratedDataNotice } from '@/components/simulation/viewer/downloads/IntegratedDataAvailability';
import type { JobSummary } from '@/lib/api/sharedTypes';

vi.mock('@/lib/api/interfaceThickness', () => ({getInterfaceThicknessState: vi.fn()}));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

it('bounds eight concurrent downloads and releases slots on error', async () => {
  let peak = 0;
  let active = 0;
  const jobs = Array.from({length: 8}, (_, i) => withCsvSlot(new AbortController().signal, async () => {
    peak = Math.max(++active, peak);
    await Promise.resolve();
    active--;
    if (i === 1) throw new Error('interrupted');
  }));
  const results = await Promise.allSettled(jobs);
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(7);
  expect(peak).toBe(2);
});

it('never starts queued work after cancellation or account change', async () => {
  const controller = new AbortController();
  const started = vi.fn(async () => undefined);
  const pending = Array.from({length: 4}, (_, i) =>
    withCsvSlot(i === 2 ? controller.signal : new AbortController().signal, started));
  controller.abort();
  notifyAuthSessionChanged();
  expect((await Promise.allSettled(pending)).map(r => r.status)).toEqual(['fulfilled', 'fulfilled', 'rejected', 'rejected']);
  expect(started).toHaveBeenCalledTimes(2);
});

it.each(['failed', 'completed', null] as const)('stops idle polling for %s and resumes on explicit refresh', async status => {
  vi.useFakeTimers();
  const get = vi.mocked(getInterfaceThicknessState);
  type State = NonNullable<Awaited<ReturnType<typeof getInterfaceThicknessState>>>;
  get.mockResolvedValue(status ? {status} as State : null);
  renderHook(() => useQualityBadge('result'));
  await act(async () => { await vi.advanceTimersByTimeAsync(65000); });
  expect(get).toHaveBeenCalledTimes(1);
  get.mockResolvedValueOnce({status: 'running'} as State);
  await act(async () => { window.dispatchEvent(new Event('pfm-quality-updated')); });
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(get).toHaveBeenCalledTimes(3);
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(get).toHaveBeenCalledTimes(4);
});

it('uses the exact selected job for desktop and mobile CSV availability', () => {
  const jobs = [
    {jobId: 'failed', status: 'failed', startedAt: null},
    {jobId: 'partial', status: 'failed', startedAt: '2026-12-25T00:00:00Z'},
    {jobId: 'waiting', status: 'pending', startedAt: null},
  ] as JobSummary[];
  const {result} = renderHook(() => [
    useIntegratedDataNotice('failed'), useIntegratedDataNotice('partial'),
    useIntegratedDataNotice('waiting'), useIntegratedDataNotice('unknown'),
  ], {wrapper: ({children}: {children: ReactNode}) =>
    <IntegratedJobsContext.Provider value={jobs}>{children}</IntegratedJobsContext.Provider>});
  expect(result.current).toEqual([expect.stringContaining('실패'), null, expect.stringContaining('대기'), null]);
});

it('disables CSV actions before start and enables them for partial results', () => {
  const actions = (startedAt: string | null) => (
    <IntegratedJobsContext.Provider value={[{jobId: 'job', status: 'failed', startedAt} as JobSummary]}>
      <IntegratedDataDownloadButton jobId="job" jobLabel="Job" />
      <IntegratedChartsButton jobId="job" jobLabel="Job" />
    </IntegratedJobsContext.Provider>
  );
  const view = render(actions(null));
  const disabled = () => view.getAllByRole('button', {name: /Integrated CSV/})
    .map(button => button.hasAttribute('disabled'));
  expect(disabled()).toEqual([true, true]);
  view.rerender(actions('2026-12-29T14:36:00Z'));
  expect(disabled()).toEqual([false, false]);
});
