import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JobVisualizationPreview } from '@/components/simulation/workbench/JobVisualizationPreview';
import { getHistoricalJobInputFile } from '@/lib/api/jobs';
import { getJobVisualizationPreview } from '@/lib/api/visualizationPreview';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

vi.mock('next/dynamic', () => ({ default: () => (props: { resultId: string; initialTimestep: number }) => <div data-testid="preview-frame">{props.resultId}:{props.initialTimestep}</div> }));
vi.mock('@/lib/api/jobs', () => ({ getHistoricalJobInputFile: vi.fn() }));
vi.mock('@/lib/api/visualizationPreview', () => ({ getJobVisualizationPreview: vi.fn() }));
vi.mock('@/hooks/useAnchoredPanelPosition', () => ({ useAnchoredPanelPosition: () => ({ left: 320, top: 100 }) }));

const job = { id: 'job-1', title: 'Al-1Mn', status: 'completed' as const };
const latest = { resultId: 'result', fieldName: 'phase', timestep: 100, viewedAt: '2026-09-15T01:00:00Z', imageDataUrl: 'data:image/png;base64,cG5n' };
const input = { jobId: job.id, title: job.title, description: null, filename: 'AA_PFM_input.TXT',
  content: '! immutable solver input\nCOOLRATE=-20.0D0', contentEncoding: 'utf-8' as const,
  mediaType: 'text/plain' as const, sizeBytes: 44 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: query.includes('hover: hover'), addEventListener() {}, removeEventListener() {} })));
  vi.mocked(getJobVisualizationPreview).mockResolvedValue(latest);
  vi.mocked(getHistoricalJobInputFile).mockResolvedValue(input);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

function mountPreview() {
  const select = vi.fn();
  const view = render(<JobVisualizationPreview job={job} simulationId="simulation"><button onClick={select}>Job</button></JobVisualizationPreview>);
  return { ...view, select, trigger: screen.getByRole('button', { name: 'Job' }) };
}

describe('PC Job hover visualization and solver input', () => {
  it('portals the DB image and immutable solver input without mounting VTK or selecting the job, then disposes on leave', async () => {
    const { container, select, trigger } = mountPreview();
    expect(getJobVisualizationPreview).not.toHaveBeenCalled();
    expect(getHistoricalJobInputFile).not.toHaveBeenCalled();
    fireEvent.mouseEnter(trigger);
    await waitFor(() => expect(screen.getByRole('img').getAttribute('src')).toBe(latest.imageDataUrl));
    await waitFor(() => expect(screen.getByLabelText('AA_PFM_input.TXT 내용').textContent).toContain('COOLRATE=-20.0D0'));
    expect(screen.queryByTestId('preview-frame')).toBeNull();
    expect(screen.getByRole('img').getAttribute('alt')).toContain('100');
    expect(screen.getByRole('region', { name: 'AA_PFM_Input Preview' })).not.toBeNull();
    expect(screen.getByLabelText('AA_PFM_input.TXT 내용').getAttribute('tabindex')).toBeNull();
    expect(container.contains(screen.getByRole('tooltip'))).toBe(false);
    expect(getJobVisualizationPreview).toHaveBeenCalledExactlyOnceWith(job.id, { signal: expect.any(AbortSignal) });
    expect(getHistoricalJobInputFile).toHaveBeenCalledExactlyOnceWith(job.id, {
      signal: expect.any(AbortSignal), timeoutMs: 45_000,
    });
    expect(select).not.toHaveBeenCalled();
    fireEvent.mouseLeave(trigger);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('does not load a fleeting hover or touch/mobile hover', async () => {
    vi.useFakeTimers();
    const { trigger, unmount } = mountPreview();
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseLeave(trigger);
    await act(async () => { vi.advanceTimersByTime(500); });
    expect(getJobVisualizationPreview).not.toHaveBeenCalled();
    expect(getHistoricalJobInputFile).not.toHaveBeenCalled();
    unmount();
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: !query.includes('hover: hover'), addEventListener() {}, removeEventListener() {} })));
    const mobile = mountPreview();
    fireEvent.mouseEnter(mobile.trigger);
    await act(async () => { vi.advanceTimersByTime(500); });
    expect(getJobVisualizationPreview).not.toHaveBeenCalled();
    expect(getHistoricalJobInputFile).not.toHaveBeenCalled();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('ignores results completed after leaving and closes on authentication change', async () => {
    let resolve!: (value: typeof latest) => void;
    vi.mocked(getJobVisualizationPreview).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const { trigger } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByRole('tooltip');
    fireEvent.mouseLeave(trigger);
    await act(async () => { resolve(latest); });
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.mouseEnter(trigger);
    await screen.findByRole('img');
    act(() => notifyAuthSessionChanged());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows the Job input when no visualization has been saved and preserves click selection', async () => {
    vi.mocked(getJobVisualizationPreview).mockResolvedValue(null);
    const { trigger, select } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByText('아직 직접 확인한 시각화 이미지가 없습니다.');
    await waitFor(() => expect(screen.getByLabelText('AA_PFM_input.TXT 내용').textContent).toContain('COOLRATE=-20.0D0'));
    fireEvent.click(trigger);
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('keeps the saved visualization visible when the independent Job input request fails', async () => {
    vi.mocked(getHistoricalJobInputFile).mockRejectedValue(new Error('Stored input unavailable'));
    const { trigger } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByRole('img');
    expect(await screen.findByRole('alert')).not.toBeNull();
    expect(screen.getByRole('img').getAttribute('src')).toBe(latest.imageDataUrl);
  });
});
