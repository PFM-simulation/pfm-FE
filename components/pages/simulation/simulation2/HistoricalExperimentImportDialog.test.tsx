import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getHistoricalJobInputFile,
  getHistoricalJobInputPayload,
  listHistoricalJobInputs,
} from '@/lib/api/jobs';

import { HistoricalExperimentImportDialog } from './HistoricalExperimentImportDialog';

vi.mock('@/lib/api/jobs', () => ({
  listHistoricalJobInputs: vi.fn(),
  getHistoricalJobInputFile: vi.fn(),
  getHistoricalJobInputPayload: vi.fn(),
}));

describe('HistoricalExperimentImportDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listHistoricalJobInputs).mockResolvedValue({
      items: [{ jobId: 'job-1', title: 'Cooling comparison' }],
      page: 1,
      pageSize: 100,
      total: 1,
    });
    vi.mocked(getHistoricalJobInputFile).mockResolvedValue({
      jobId: 'job-1',
      title: 'Cooling comparison',
      description: 'Baseline',
      filename: 'AA_PFM_input.TXT',
      content: 'IMORI=100\nJMORI=1\nKMORI=100',
      contentEncoding: 'utf-8',
      mediaType: 'text/plain',
      sizeBytes: 31,
    });
    vi.mocked(getHistoricalJobInputPayload).mockResolvedValue({
      jobId: 'job-1',
      title: 'Cooling comparison',
      description: 'Baseline',
      inputTemplate: 'al-si-baseline',
      alloyType: 'aluminum',
      dictionaryVersion: 'dictionary-v1',
      inputTemplateVersion: 'template-v1',
      parameterCount: 1,
      requestPayload: {
        simulationName: null,
        alloyType: 'aluminum',
        inputTemplate: 'al-si-baseline',
        inputTemplateVersion: 'template-v1',
        parameterDictionaryVersion: 'dictionary-v1',
        parameters: [
          { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
        ],
        mpiNodes: [],
      },
      unmappedInputNames: [],
    });
  });

  it('shows a job list, previews the selected input file, and imports its payload', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn();
    render(
      <HistoricalExperimentImportDialog
        open
        onOpenChange={vi.fn()}
        onImport={onImport}
        onSelectFallbackTemplate={vi.fn()}
      />,
    );

    expect(await screen.findByRole('region', { name: /Past job list|과거 Job 목록/ }))
      .toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /Cooling comparison/ }));
    expect((await screen.findAllByText('AA_PFM_input.TXT')).length).toBeGreaterThan(0);
    expect(screen.getByText(/IMORI=100/)).toBeInTheDocument();
    expect(screen.queryByText(/File size|파일 크기/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Format$|^형식$/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Job input file content|Job 입력 파일 내용/))
      .toHaveClass('min-h-0', 'flex-1');
    expect(getHistoricalJobInputFile).toHaveBeenCalledWith('job-1');
    expect(getHistoricalJobInputPayload).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Load|불러오기/ }));
    await waitFor(() => expect(onImport).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: 'job-1' }),
    ));
    expect(getHistoricalJobInputPayload).toHaveBeenCalledWith('job-1');
  });

  it('delegates importing to the backend even when the payload reports unmapped inputs', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn();
    vi.mocked(getHistoricalJobInputPayload).mockResolvedValueOnce({
      jobId: 'job-1',
      title: 'Cooling comparison',
      description: 'Baseline',
      inputTemplate: 'al-si-baseline',
      alloyType: 'aluminum',
      dictionaryVersion: 'dictionary-v1',
      inputTemplateVersion: 'template-v1',
      parameterCount: 1,
      requestPayload: {
        simulationName: null,
        alloyType: 'aluminum',
        inputTemplate: 'al-si-baseline',
        inputTemplateVersion: 'template-v1',
        parameterDictionaryVersion: 'dictionary-v1',
        parameters: [
          { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
        ],
        mpiNodes: [],
      },
      unmappedInputNames: ['LEGACY_ONLY_INPUT'],
    });
    render(
      <HistoricalExperimentImportDialog
        open
        onOpenChange={vi.fn()}
        onImport={onImport}
        onSelectFallbackTemplate={vi.fn()}
      />,
    );

    await user.click(await screen.findByRole('button', { name: /Cooling comparison/ }));
    await user.click(screen.getByRole('button', { name: /Load|불러오기/ }));

    await waitFor(() => expect(onImport).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: 'job-1',
        unmappedInputNames: ['LEGACY_ONLY_INPUT'],
      }),
    ));
    expect(screen.queryByText(/cannot be mapped|변환할 수 없는 입력/)).not.toBeInTheDocument();
  });

  it('keeps import available when the optional input-file preview fails', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn();
    vi.mocked(getHistoricalJobInputFile).mockRejectedValueOnce(new Error('Preview unavailable'));
    render(
      <HistoricalExperimentImportDialog
        open
        onOpenChange={vi.fn()}
        onImport={onImport}
        onSelectFallbackTemplate={vi.fn()}
      />,
    );

    await user.click(await screen.findByRole('button', { name: /Cooling comparison/ }));
    expect(screen.getByRole('button', { name: /Load|불러오기/ })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: /Load|불러오기/ }));

    await waitFor(() => expect(onImport).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: 'job-1' }),
    ));
  });

  it('offers a supported-case reselection when the source job case is no longer approved', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn();
    const onSelectFallbackTemplate = vi.fn();
    const onOpenChange = vi.fn();
    vi.mocked(getHistoricalJobInputPayload).mockRejectedValueOnce({
      code: 'HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED',
      message: '지원하지 않는 계산 case입니다',
      status: 409,
      details: {
        inputTemplate: 'retired_case_v0',
        alloyType: 'aluminum',
        supportedInputTemplates: ['alsi_dendritic', 'alsi_eutectic'],
      },
    });
    render(
      <HistoricalExperimentImportDialog
        open
        onOpenChange={onOpenChange}
        onImport={onImport}
        onSelectFallbackTemplate={onSelectFallbackTemplate}
      />,
    );

    await user.click(await screen.findByRole('button', { name: /Cooling comparison/ }));
    await user.click(screen.getByRole('button', { name: /Load|불러오기/ }));

    const alsiDendriticOption = await screen.findByRole('button', { name: 'alsi_dendritic' });
    expect(screen.getByRole('button', { name: 'alsi_eutectic' })).toBeInTheDocument();
    expect(onImport).not.toHaveBeenCalled();

    await user.click(alsiDendriticOption);

    expect(onSelectFallbackTemplate).toHaveBeenCalledWith('alsi_dendritic');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
