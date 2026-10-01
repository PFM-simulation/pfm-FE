import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JobInputPreview } from '@/components/simulation/workbench/JobInputPreview';
import { useJobInputPreview } from '@/components/simulation/workbench/useJobInputPreview';
import { getHistoricalJobInputFile, getHistoricalJobInputPayload } from '@/lib/api/jobs';
import { ApiError, apiRequest } from '@/lib/apiClient';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { observeJobInputReadiness } from '@/components/simulation/workbench/jobInputPreviewRequest';
import { saveBlobDownload } from '@/components/pages/simulation/simulation2/workflowHelpers';

vi.mock('@/components/pages/simulation/simulation2/workflowHelpers', () => ({ saveBlobDownload: vi.fn() }));

vi.mock('@/lib/apiClient', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn(),
}));

function file(jobId = 'job-one', content = '! 원본 주석\r\n  COOLRATE=-20.0D0\r\n\r\n') {
  return { jobId, title: `Job ${jobId}`, description: null, filename: 'AA_PFM_input.TXT', content,
    contentEncoding: 'utf-8', mediaType: 'text/plain', sizeBytes: new TextEncoder().encode(content).length };
}

function inputPayload(jobId = 'job-one') {
  return {
    jobId,
    title: `Job ${jobId}`,
    description: null,
    inputTemplate: 'alsi_dendritic',
    alloyType: 'aluminum',
    dictionaryVersion: 'a'.repeat(64),
    inputTemplateVersion: null,
    tdbFile: 'Al2022_GIGA_pycalphad.TXT',
    parameterCount: 1,
    requestPayload: {
      simulationName: null,
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: null,
      tdbFile: 'Al2022_GIGA_pycalphad.TXT',
      parameterDictionaryVersion: 'a'.repeat(64),
      parameters: [
        { inputName: 'COOLRATE', actualInputName: 'COOLRATE', parameterLabel: 'Cooling rate', value: '-20.0D0' },
      ],
      mpiNodes: [],
    },
    unmappedInputNames: [],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  notifyAuthSessionChanged();
  observeJobInputReadiness(['job-one', 'job-two'].map(jobId => ({ jobId, simulationId: 'simulation', labJobId: 'lab-' + jobId, status: 'submitted' })));
  localStorage.clear();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })));
  vi.mocked(apiRequest).mockResolvedValue(file());
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('selected Job solver input preview', () => {
  it('downloads an empty stored TXT and disables download when the Job is cleared or loading', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(file('job-one', ''));
    const view = render(<JobInputPreview jobId="job-one" />);
    const download = screen.getByRole('button', { name: 'AA_PFM_input.TXT 다운로드' }) as HTMLButtonElement;
    expect(download.disabled).toBe(true);
    await waitFor(() => expect(download.disabled).toBe(false));
    fireEvent.click(download);
    expect(saveBlobDownload).toHaveBeenCalledExactlyOnceWith(expect.any(Blob), 'AA_PFM_input.TXT');
    const blob = vi.mocked(saveBlobDownload).mock.calls[0][0];
    expect(blob.size).toBe(0);
    expect(blob.type).toBe('text/plain;charset=utf-8');
    expect(apiRequest).toHaveBeenCalledTimes(1);
    view.rerender(<JobInputPreview jobId={null} />);
    expect(download.disabled).toBe(true);
    fireEvent.click(download);
    expect(saveBlobDownload).toHaveBeenCalledTimes(1);
  });

  it('does not request a file without a selected Job, then preserves the exact stored text', async () => {
    const { result, rerender } = renderHook(({ jobId }: { jobId: string | null }) => useJobInputPreview(jobId), { initialProps: { jobId: null } });
    expect(apiRequest).not.toHaveBeenCalled();
    rerender({ jobId: 'job-one' });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.file?.content).toBe(file().content);
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith('/api/v1/jobs/job-one/input', {
      cache: 'no-store', signal: expect.any(AbortSignal), timeoutMs: expect.any(Number),
    });
  });

  it('aborts a previous Job and ignores late responses after switching or clearing selection', async () => {
    let resolveOld!: (response: ReturnType<typeof file>) => void;
    vi.mocked(apiRequest).mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
    const { result, rerender, unmount } = renderHook(({ jobId }: { jobId: string | null }) => useJobInputPreview(jobId), { initialProps: { jobId: 'job-one' } });
    const firstSignal = vi.mocked(apiRequest).mock.calls[0][1]?.signal;
    vi.mocked(apiRequest).mockResolvedValueOnce(file('job-two', 'IMORI=200'));
    rerender({ jobId: 'job-two' });
    expect(firstSignal?.aborted).toBe(true);
    expect(result.current.file).toBeNull();
    await waitFor(() => expect(result.current.file?.content).toBe('IMORI=200'));
    await act(async () => { resolveOld(file()); });
    expect(result.current.file?.content).toBe('IMORI=200');
    rerender({ jobId: null });
    expect(result.current.file).toBeNull();
    unmount();
    expect(vi.mocked(apiRequest).mock.calls[1][1]?.signal?.aborted).toBe(true);
  });

  it.each([404, 409, 503])('shows HTTP %s failure without substituting JSON, and retries the same Job', async status => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError(status, { error: { code: 'HISTORICAL_INPUT_NOT_FOUND', message: 'Input unavailable' } }));
    const view = render(<JobInputPreview jobId="job-one" />);
    await screen.findByRole('alert');
    expect(view.container.querySelector('pre')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Job 입력 파일 다시 불러오기' }));
    await waitFor(() => expect(view.container.querySelector('pre')?.textContent).toContain('COOLRATE=-20.0D0'));
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(vi.mocked(apiRequest).mock.calls.every(([path]) => path === '/api/v1/jobs/job-one/input')).toBe(true);
  });

  it('rejects a different Job and JSON snapshot responses at the adapter boundary', async () => {
    for (const invalid of [file('job-other'), { inputFile: '{"parameters":[]}' }, { ...file(), mediaType: 'application/json' }]) {
      vi.mocked(apiRequest).mockResolvedValueOnce(invalid);
      await expect(getHistoricalJobInputFile('job-one')).rejects.toMatchObject({ code: 'INVALID_HISTORICAL_INPUT_RESPONSE' });
    }
  });

  it('validates the selected Job input-payload and forwards cancellation options', async () => {
    const controller = new AbortController();
    vi.mocked(apiRequest).mockResolvedValueOnce(inputPayload());

    const payload = await getHistoricalJobInputPayload('job-one', { signal: controller.signal });

    expect(payload.requestPayload.parameters[0].value).toBe('-20.0D0');
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith('/api/v1/jobs/job-one/input-payload', {
      cache: 'no-store', signal: controller.signal,
    });
  });

  it('rejects mismatched or malformed historical input-payload responses', async () => {
    const invalidResponses = [
      inputPayload('job-other'),
      { ...inputPayload(), dictionaryVersion: 'not-a-sha' },
      {
        ...inputPayload(),
        requestPayload: {
          ...inputPayload().requestPayload,
          parameters: [
            { inputName: 'COOLRATE', actualInputName: 'OTHER', parameterLabel: null, value: '-20.0D0' },
          ],
        },
      },
    ];

    for (const invalidResponse of invalidResponses) {
      vi.mocked(apiRequest).mockResolvedValueOnce(invalidResponse);
      await expect(getHistoricalJobInputPayload('job-one')).rejects.toMatchObject({
        code: 'INVALID_HISTORICAL_INPUT_RESPONSE',
      });
    }
  });

  it('clears private text on authentication change and ignores in-flight responses', async () => {
    const { result } = renderHook(() => useJobInputPreview('job-one'));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => notifyAuthSessionChanged());
    expect(result.current.file).toBeNull();
    expect(vi.mocked(apiRequest).mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  it('closes the expanded old file on Job change and renders compact mobile content', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })));
    const view = render(<JobInputPreview jobId="job-one" />);
    await waitFor(() => expect(view.container.querySelector('pre')).not.toBeNull());
    expect(view.container.querySelector('[data-job-input-preview="mobile"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '입력 파일 전체 화면 미리보기' }));
    expect(screen.getByRole('dialog').textContent).toContain('COOLRATE=-20.0D0');
    vi.mocked(apiRequest).mockResolvedValueOnce(file('job-two', 'IMORI=300'));
    view.rerender(<JobInputPreview jobId="job-two" />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(view.container.querySelector('pre')?.textContent).toContain('IMORI=300'));
    expect(view.container.textContent).not.toContain('COOLRATE');
  });
});
