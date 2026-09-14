import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JobVisualizationPreview } from '@/components/simulation/workbench/JobVisualizationPreview';
import { listResultFields, listResultFieldTimestepLabels, listSimulationResults } from '@/lib/api/results';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

vi.mock('next/dynamic', () => ({ default: () => (props: { resultId: string; initialTimestep: number }) => <div data-testid="preview-frame">{props.resultId}:{props.initialTimestep}</div> }));
vi.mock('@/lib/api/results', () => ({ listSimulationResults: vi.fn(), listResultFields: vi.fn(), listResultFieldTimestepLabels: vi.fn() }));
vi.mock('@/hooks/useAnchoredPanelPosition', () => ({ useAnchoredPanelPosition: () => ({ left: 320, top: 100 }) }));

const job = { id: 'job-1', title: 'Al-1Mn', status: 'completed' as const };
const latest = { resultId: 'latest', jobId: job.id, status: 'completed' as const, createdAt: '2026-09-15T10:00:00+09:00' };

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: query.includes('hover: hover'), addEventListener() {}, removeEventListener() {} })));
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [
    { ...latest, resultId: 'other-job', jobId: 'other', createdAt: '2026-09-16T10:00:00+09:00' },
    { ...latest, resultId: 'old', createdAt: '2026-09-14T10:00:00+09:00' }, latest,
  ] });
  vi.mocked(listResultFields).mockResolvedValue({ resultId: 'latest', fields: ['MN', 'phase'], items: [], totalFiles: null, totalSizeBytes: null, catalogStatus: 'ready' });
  vi.mocked(listResultFieldTimestepLabels).mockResolvedValue([0, 900, 100]);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

function mountPreview() {
  const select = vi.fn();
  const view = render(<JobVisualizationPreview job={job} simulationId="simulation"><button onClick={select}>Job</button></JobVisualizationPreview>);
  return { ...view, select, trigger: screen.getByRole('button', { name: 'Job' }) };
}

describe('PC Job hover visualization', () => {
  it('portals the latest actual label for this Job without selecting it, then disposes on leave', async () => {
    const { container, select, trigger } = mountPreview();
    expect(listSimulationResults).not.toHaveBeenCalled();
    fireEvent.mouseEnter(trigger);
    await waitFor(() => expect(screen.getByTestId('preview-frame').textContent).toBe('latest:900'));
    expect(container.contains(screen.getByRole('tooltip'))).toBe(false);
    expect(listResultFieldTimestepLabels).toHaveBeenCalledWith('latest', 'phase');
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
    expect(listSimulationResults).not.toHaveBeenCalled();
    unmount();
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: !query.includes('hover: hover'), addEventListener() {}, removeEventListener() {} })));
    const mobile = mountPreview();
    fireEvent.mouseEnter(mobile.trigger);
    await act(async () => { vi.advanceTimersByTime(500); });
    expect(listSimulationResults).not.toHaveBeenCalled();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('ignores results completed after leaving and closes on authentication change', async () => {
    let resolve!: (value: { items: typeof latest[] }) => void;
    vi.mocked(listSimulationResults).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const { trigger } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByRole('tooltip');
    fireEvent.mouseLeave(trigger);
    await act(async () => { resolve({ items: [latest] }); });
    expect(listResultFields).not.toHaveBeenCalled();
    fireEvent.mouseEnter(trigger);
    await screen.findByTestId('preview-frame');
    act(() => notifyAuthSessionChanged());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows an empty result state and preserves click selection', async () => {
    vi.mocked(listSimulationResults).mockResolvedValue({ items: [] });
    const { trigger, select } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByText('아직 시각화 결과가 없습니다.');
    fireEvent.click(trigger);
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
