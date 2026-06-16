import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ResultExplorerPanel } from './ResultExplorerPanel';
import {
  DEFAULT_FIELD_FILE_FILTERS,
  useResultFieldFiles,
} from './useResultExplorerData';
import {
  downloadResultFile,
  getResult,
  listResultFieldFiles,
  listResultFields,
  type ResultDetail,
  type ResultFieldFilesResponse,
  type ResultSummary,
} from '@/lib/api/results';

vi.mock('@/lib/api/results', () => ({
  downloadResultFile: vi.fn(),
  getResult: vi.fn(),
  listResultFieldFiles: vi.fn(),
  listResultFields: vi.fn(),
}));

const initialResult: ResultSummary = {
  resultId: 'result-1',
  jobId: 'job-1',
  status: 'completed',
  createdAt: '2026-05-15T00:30:00.000Z',
};

const detail: ResultDetail = {
  resultId: 'result-1',
  simulationId: 'sim-1',
  jobId: 'job-1',
  status: 'completed',
  completedAt: '2026-05-15T00:31:00.000Z',
  files: [
    { fileId: 'input-1', name: 'AA_PFM_input.TXT', type: 'input' },
    { fileId: 'log-1', name: 'run.log', type: 'log' },
  ],
  summary: {
    fields: ['phase', 'temperature'],
    fieldSummaries: [
      {
        fieldName: 'phase',
        cachedFileCount: 2,
        firstTimestep: 0,
        lastTimestep: 100,
        totalSizeBytes: 2048,
        catalogStatus: 'ready',
      },
    ],
    jobStatus: 'completed',
    simulationStatus: 'completed',
    currentTimestep: 100,
    currentTemperature: 900,
    solidFraction: 0.72,
    walltime: '00:02:00',
    logExcerpt: 'PFM finished',
    logTotalLines: 12,
    basicExcerpt: 'BASIC parameters',
    basicTotalLines: 5,
  },
};

function mockHappyPath() {
  vi.mocked(getResult).mockResolvedValue(detail);
  vi.mocked(listResultFields).mockResolvedValue({
    resultId: 'result-1',
    fields: ['phase', 'temperature'],
    items: [
      {
        fieldName: 'phase',
        cachedFileCount: 2,
        firstTimestep: 0,
        lastTimestep: 100,
        totalSizeBytes: 2048,
        catalogStatus: 'ready',
      },
      {
        fieldName: 'temperature',
        cachedFileCount: 1,
        firstTimestep: 0,
        lastTimestep: 50,
        totalSizeBytes: 1024,
        catalogStatus: 'ready',
      },
    ],
    totalFiles: 3,
    totalSizeBytes: 3072,
    catalogStatus: 'ready',
  });
  vi.mocked(listResultFieldFiles).mockResolvedValue({
    resultId: 'result-1',
    fieldName: 'temperature',
    items: [
      {
        fileId: 'field-file-1',
        name: 'temperature_0005.vti',
        type: 'output',
        fieldName: 'temperature',
        timestep: 5,
        sizeBytes: 512,
      },
    ],
    page: 1,
    size: 100,
    total: 1,
    hasNext: false,
    catalogStatus: 'ready',
  });
  vi.mocked(downloadResultFile).mockResolvedValue({
    blob: new Blob(['file'], { type: 'text/plain' }),
    filename: 'AA_PFM_input.TXT',
    contentType: 'text/plain',
  });
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

function makeFieldFiles(fieldName: string, fileId: string, name: string): ResultFieldFilesResponse {
  return {
    resultId: 'result-1',
    fieldName,
    items: [
      {
        fileId,
        name,
        type: 'output',
        fieldName,
        timestep: 5,
        sizeBytes: 512,
      },
    ],
    page: 1,
    size: 100,
    total: 1,
    hasNext: false,
    catalogStatus: 'ready',
  };
}

function getHookErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message ?? '');
  }
  return '';
}

function FieldFilesHookHarness() {
  const {
    fieldFiles,
    fieldFilesLoading,
    fieldFilesError,
    loadFieldFiles,
  } = useResultFieldFiles({
    resultId: 'result-1',
    selectedField: 'temperature',
  });

  return (
    <div>
      <div data-testid="field-files-loading">{String(fieldFilesLoading)}</div>
      <div data-testid="field-files-error">{getHookErrorMessage(fieldFilesError)}</div>
      <button
        type="button"
        onClick={() => void loadFieldFiles('temperature', DEFAULT_FIELD_FILE_FILTERS)}
      >
        load valid
      </button>
      <button
        type="button"
        onClick={() => void loadFieldFiles('temperature', {
          ...DEFAULT_FIELD_FILE_FILTERS,
          fromTimestep: '10',
          toTimestep: '5',
        })}
      >
        load invalid
      </button>
      {fieldFiles?.items.map(file => (
        <span key={file.fileId}>{file.name}</span>
      ))}
    </div>
  );
}

describe('ResultExplorerPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHappyPath();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:result-file'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  it('shows an empty state without loading result APIs when no result is selected', () => {
    render(<ResultExplorerPanel resultId={null} />);

    expect(screen.getByText('Result 탭에서 결과를 선택하면 상세와 파일을 확인할 수 있습니다.')).toBeInTheDocument();
    expect(getResult).not.toHaveBeenCalled();
    expect(listResultFields).not.toHaveBeenCalled();
  });

  it('loads result detail, shows summary/files/excerpts, and downloads base files', async () => {
    const user = userEvent.setup();

    render(<ResultExplorerPanel resultId="result-1" initialResult={initialResult} />);

    expect(await screen.findByText('PFM finished')).toBeInTheDocument();
    expect(screen.getByText('BASIC parameters')).toBeInTheDocument();
    expect(screen.getByText('AA_PFM_input.TXT')).toBeInTheDocument();
    expect(screen.getByText('run.log')).toBeInTheDocument();
    expect(listResultFields).not.toHaveBeenCalled();

    await user.click(screen.getAllByTitle('파일 다운로드')[0]);

    expect(downloadResultFile).toHaveBeenCalledWith('result-1', 'input-1', 'AA_PFM_input.TXT');
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });

  it('loads field catalog only after user action and queries selected field files', async () => {
    const user = userEvent.setup();
    const onSelectedFieldChange = vi.fn();

    render(
      <ResultExplorerPanel
        resultId="result-1"
        initialResult={initialResult}
        selectedField="phase"
        onSelectedFieldChange={onSelectedFieldChange}
      />,
    );

    await screen.findByText('PFM finished');
    expect(listResultFields).not.toHaveBeenCalled();

    await user.click(screen.getByTitle('필드 카탈로그 불러오기'));
    await user.click(await screen.findByRole('button', { name: /temperature/ }));

    expect(listResultFields).toHaveBeenCalledWith('result-1');
    expect(onSelectedFieldChange).toHaveBeenCalledWith('temperature');
    expect(listResultFieldFiles).toHaveBeenCalledWith(
      'result-1',
      'temperature',
      expect.objectContaining({
        page: 1,
        size: 100,
        refresh: false,
      }),
    );
    expect(await screen.findByText('temperature_0005.vti')).toBeInTheDocument();
  });

  it('validates field file ranges and omits range filters when timestep is provided', async () => {
    const user = userEvent.setup();

    render(
      <ResultExplorerPanel
        resultId="result-1"
        initialResult={initialResult}
        selectedField="temperature"
      />,
    );

    await screen.findByText('PFM finished');
    await user.clear(screen.getByLabelText('field file from timestep'));
    await user.type(screen.getByLabelText('field file from timestep'), '10');
    await user.clear(screen.getByLabelText('field file to timestep'));
    await user.type(screen.getByLabelText('field file to timestep'), '5');
    await user.click(screen.getByRole('button', { name: '파일 조회' }));

    expect(await screen.findByText('fromTimestep은 toTimestep보다 클 수 없습니다.')).toBeInTheDocument();
    expect(listResultFieldFiles).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('field file timestep'));
    await user.type(screen.getByLabelText('field file timestep'), '5');
    await user.click(screen.getByRole('button', { name: '파일 조회' }));

    await waitFor(() => {
      expect(listResultFieldFiles).toHaveBeenCalledWith(
        'result-1',
        'temperature',
        expect.not.objectContaining({
          fromTimestep: expect.anything(),
          toTimestep: expect.anything(),
        }),
      );
    });
    expect(listResultFieldFiles).toHaveBeenLastCalledWith(
      'result-1',
      'temperature',
      expect.objectContaining({
        timestep: 5,
        refresh: false,
      }),
    );
  });

  it('clears field file loading when validation supersedes an in-flight request', async () => {
    const user = userEvent.setup();
    const pendingFiles = createDeferred<ResultFieldFilesResponse>();

    vi.mocked(listResultFieldFiles).mockReturnValueOnce(pendingFiles.promise);

    render(<FieldFilesHookHarness />);

    await user.click(screen.getByRole('button', { name: 'load valid' }));
    await waitFor(() => {
      expect(screen.getByTestId('field-files-loading')).toHaveTextContent('true');
    });

    await user.click(screen.getByRole('button', { name: 'load invalid' }));

    expect(screen.getByTestId('field-files-loading')).toHaveTextContent('false');
    expect(screen.getByTestId('field-files-error')).toHaveTextContent('fromTimestep');

    await act(async () => {
      pendingFiles.resolve(makeFieldFiles('temperature', 'temperature-file-1', 'temperature_0005.vti'));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.queryByText('temperature_0005.vti')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('field-files-error')).toHaveTextContent('fromTimestep');
  });

  it('keeps field file results visible when a download fails', async () => {
    const user = userEvent.setup();
    vi.mocked(downloadResultFile).mockRejectedValue(new Error('download failed'));

    render(
      <ResultExplorerPanel
        resultId="result-1"
        initialResult={initialResult}
        selectedField="temperature"
      />,
    );

    await screen.findByText('PFM finished');
    await user.click(screen.getByRole('button', { name: '파일 조회' }));
    await screen.findByText('temperature_0005.vti');
    await user.click(screen.getAllByTitle('파일 다운로드').at(-1)!);

    await waitFor(() => {
      expect(downloadResultFile).toHaveBeenCalledWith('result-1', 'field-file-1', 'temperature_0005.vti');
    });
    expect(screen.getByText('필드 파일 다운로드 실패')).toBeInTheDocument();
    expect(screen.queryByText('기본 파일 다운로드 실패')).not.toBeInTheDocument();
    expect(screen.getByText('temperature_0005.vti')).toBeInTheDocument();
    expect(screen.getByText('Result Explorer')).toBeInTheDocument();
  });

  it('ignores stale field file responses when the selected field changes quickly', async () => {
    const user = userEvent.setup();
    const phaseFiles = createDeferred<ResultFieldFilesResponse>();
    const temperatureFiles = createDeferred<ResultFieldFilesResponse>();

    vi.mocked(listResultFieldFiles)
      .mockReturnValueOnce(phaseFiles.promise)
      .mockReturnValueOnce(temperatureFiles.promise);

    render(
      <ResultExplorerPanel
        resultId="result-1"
        initialResult={initialResult}
        selectedField="phase"
        onSelectedFieldChange={vi.fn()}
      />,
    );

    await screen.findByText('PFM finished');
    await user.click(screen.getByRole('button', { name: '필드 카탈로그' }));
    await screen.findByRole('button', { name: /temperature/ });
    await user.click(screen.getByRole('button', { name: '파일 조회' }));
    await user.click(screen.getByRole('button', { name: /temperature/ }));

    temperatureFiles.resolve(makeFieldFiles('temperature', 'temperature-file-1', 'temperature_0005.vti'));
    expect(await screen.findByText('temperature_0005.vti')).toBeInTheDocument();

    phaseFiles.resolve(makeFieldFiles('phase', 'phase-file-1', 'phase_0005.vti'));

    await waitFor(() => {
      expect(screen.queryByText('phase_0005.vti')).not.toBeInTheDocument();
    });
    expect(screen.getByText('temperature_0005.vti')).toBeInTheDocument();
  });
});
