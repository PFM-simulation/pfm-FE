import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JobVisualizationPreview } from '@/components/simulation/workbench/JobVisualizationPreview';
import { getHistoricalJobInputPayload, type HistoricalJobInputPayload } from '@/lib/api/jobs';
import { getJobVisualizationPreview, type JobVisualizationPreview as JobVisualizationPreviewDto } from '@/lib/api/visualizationPreview';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

vi.mock('@/lib/api/jobs', () => ({ getHistoricalJobInputPayload: vi.fn() }));
vi.mock('@/lib/api/visualizationPreview', () => ({ getJobVisualizationPreview: vi.fn() }));
vi.mock('@/hooks/useAnchoredPanelPosition', () => ({ useAnchoredPanelPosition: () => ({ left: 320, top: 100 }) }));

const job = { id: 'job-1', title: 'Al-1Mn', status: 'completed' as const };
const latest = {
  resultId: 'result',
  fieldName: 'phase',
  timestep: 100,
  viewedAt: '2026-09-15T01:00:00Z',
  imageDataUrl: 'data:image/png;base64,cG5n',
  inputParameters: {
    templateId: 'simulation-conditions-v1',
    valueSource: 'temporary_static',
    content: '# SIMULATION CONDITIONS\n\n## Alloy System\n\nElements (5): NI, CR, FE, NB, MO',
  },
} satisfies JobVisualizationPreviewDto;
const inputPayload = {
  jobId: job.id,
  title: job.title,
  description: null,
  inputTemplate: 'alsi_dendritic',
  alloyType: 'aluminum',
  dictionaryVersion: 'a'.repeat(64),
  inputTemplateVersion: null,
  tdbFile: 'Al2022_GIGA_pycalphad.TXT',
  parameterCount: 2,
  requestPayload: {
    simulationName: null,
    alloyType: 'aluminum',
    inputTemplate: 'alsi_dendritic',
    inputTemplateVersion: null,
    tdbFile: 'Al2022_GIGA_pycalphad.TXT',
    parameterDictionaryVersion: 'a'.repeat(64),
    parameters: [
      { inputName: 'COOLRATE', actualInputName: 'COOLRATE', parameterLabel: 'Cooling rate', value: '-20.0D0' },
      { inputName: 'AB2', actualInputName: 'AB2', parameterLabel: 'Alloy element', value: null },
    ],
    mpiNodes: [],
  },
  unmappedInputNames: [],
} satisfies HistoricalJobInputPayload;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: query.includes('hover: hover'), addEventListener() {}, removeEventListener() {} })));
  vi.mocked(getJobVisualizationPreview).mockResolvedValue(latest);
  vi.mocked(getHistoricalJobInputPayload).mockResolvedValue(inputPayload);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

function mountPreview() {
  const select = vi.fn();
  const view = render(<JobVisualizationPreview job={job} simulationId="simulation"><button onClick={select}>Job</button></JobVisualizationPreview>);
  return { ...view, select, trigger: screen.getByRole('button', { name: 'Job' }) };
}

describe('PC Job hover visualization and actual input parameters', () => {
  it('portals the DB image and the selected Job input payload without selecting the job, then disposes on leave', async () => {
    const { container, select, trigger } = mountPreview();
    expect(getJobVisualizationPreview).not.toHaveBeenCalled();
    expect(getHistoricalJobInputPayload).not.toHaveBeenCalled();
    fireEvent.mouseEnter(trigger);
    await waitFor(() => expect(screen.getByRole('img').getAttribute('src')).toBe(latest.imageDataUrl));
    await waitFor(() => expect(screen.getByLabelText('Job 입력 파라미터 값').textContent).toContain('-20.0D0'));
    expect(screen.getByRole('img').getAttribute('alt')).toContain('100');
    expect(screen.getByRole('region', { name: 'Job 입력 파라미터' })).not.toBeNull();
    expect(screen.getByText('alsi_dendritic')).not.toBeNull();
    expect(screen.getByText(/저장된 solver input에서 변환한 실제 값/)).not.toBeNull();
    expect(screen.getByText('Cooling rate').textContent).toContain('COOLRATE');
    expect(screen.getByLabelText('Job 입력 파라미터 값').textContent).not.toContain('AB2');
    expect(container.contains(screen.getByRole('dialog'))).toBe(false);
    expect(getJobVisualizationPreview).toHaveBeenCalledExactlyOnceWith(job.id, { signal: expect.any(AbortSignal) });
    expect(getHistoricalJobInputPayload).toHaveBeenCalledExactlyOnceWith(job.id, {
      cache: 'no-store', signal: expect.any(AbortSignal),
    });
    expect(screen.queryByText(/Elements \(5\)/)).toBeNull();
    expect(select).not.toHaveBeenCalled();
    const imageSignal = vi.mocked(getJobVisualizationPreview).mock.calls[0][1]?.signal;
    const parameterSignal = vi.mocked(getHistoricalJobInputPayload).mock.calls[0][1]?.signal;
    fireEvent.mouseLeave(trigger);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(imageSignal?.aborted).toBe(true);
    expect(parameterSignal?.aborted).toBe(true);
  });

  it('keeps the popup open across the hover gap and copies actual parameter values', async () => {
    const { trigger, select } = mountPreview();
    fireEvent.mouseEnter(trigger);
    const popup = await screen.findByRole('dialog');
    await screen.findByText('-20.0D0');
    const copyButton = screen.getByRole('button', { name: '입력 파라미터 복사' });
    expect(screen.getByRole('heading', { name: job.title }).parentElement?.contains(copyButton)).toBe(true);
    expect(screen.getByRole('region', { name: 'Job 입력 파라미터' }).contains(copyButton)).toBe(false);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    vi.useFakeTimers();
    fireEvent.mouseLeave(trigger);
    fireEvent.mouseEnter(popup);
    act(() => { vi.advanceTimersByTime(300); });
    expect(screen.getByRole('dialog')).toBe(popup);
    vi.useRealTimers();

    fireEvent.click(copyButton);
    await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith('COOLRATE = -20.0D0'));
    expect(select).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBe(popup);

    fireEvent.mouseLeave(popup);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('does not load a fleeting hover or touch/mobile hover', async () => {
    vi.useFakeTimers();
    const { trigger, unmount } = mountPreview();
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseLeave(trigger);
    await act(async () => { vi.advanceTimersByTime(500); });
    expect(getJobVisualizationPreview).not.toHaveBeenCalled();
    expect(getHistoricalJobInputPayload).not.toHaveBeenCalled();
    unmount();
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: !query.includes('hover: hover'), addEventListener() {}, removeEventListener() {} })));
    const mobile = mountPreview();
    fireEvent.mouseEnter(mobile.trigger);
    await act(async () => { vi.advanceTimersByTime(500); });
    expect(getJobVisualizationPreview).not.toHaveBeenCalled();
    expect(getHistoricalJobInputPayload).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignores results completed after leaving and closes on authentication change', async () => {
    let resolve!: (value: typeof latest) => void;
    vi.mocked(getJobVisualizationPreview).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const { trigger } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByRole('dialog');
    fireEvent.mouseLeave(trigger);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { resolve(latest); });
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.mouseEnter(trigger);
    await screen.findByRole('img');
    act(() => notifyAuthSessionChanged());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows actual parameters independently when no visualization image exists and preserves click selection', async () => {
    vi.mocked(getJobVisualizationPreview).mockResolvedValue(null);
    const { trigger, select } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByText('아직 직접 확인한 시각화 이미지가 없습니다.');
    await screen.findByText('-20.0D0');
    expect(screen.getByRole('region', { name: 'Job 입력 파라미터' })).not.toBeNull();
    fireEvent.click(trigger);
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps actual parameters visible when the independent visualization request fails', async () => {
    vi.mocked(getJobVisualizationPreview).mockRejectedValue(new Error('Preview unavailable'));
    const { trigger } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByText('Preview unavailable');
    await screen.findByText('-20.0D0');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('keeps the visualization visible when the independent input-payload request fails', async () => {
    vi.mocked(getHistoricalJobInputPayload).mockRejectedValue(new Error('Input payload unavailable'));
    const { trigger } = mountPreview();
    fireEvent.mouseEnter(trigger);
    await screen.findByRole('img');
    await screen.findByText('Input payload unavailable');
    expect(screen.getByRole('img').getAttribute('src')).toBe(latest.imageDataUrl);
  });
});
