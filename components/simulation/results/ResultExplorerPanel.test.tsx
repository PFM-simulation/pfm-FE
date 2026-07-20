import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ResultExplorerPanel } from './ResultExplorerPanel';
import {
  downloadResultFile,
  getResult,
  listResultFieldFiles,
  listResultFields,
  type ResultDetail,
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
    totalSizeBytes: 3072,
    logExcerpt: 'PFM finished',
    logTotalLines: 12,
    basicExcerpt: 'BASIC parameters',
    basicTotalLines: 5,
  },
};

function mockHappyPath() {
  vi.mocked(getResult).mockResolvedValue(detail);
  vi.mocked(downloadResultFile).mockResolvedValue({
    blob: new Blob(['file'], { type: 'text/plain' }),
    filename: 'AA_PFM_input.TXT',
    contentType: 'text/plain',
  });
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

  it('shows a non-error empty state without loading result APIs when no result is selected', () => {
    render(<ResultExplorerPanel resultId={null} />);

    expect(screen.getByText('선택 가능한 결과가 없습니다.')).toBeInTheDocument();
    expect(screen.getByText(/시뮬레이션이 실패한 Task/)).toBeInTheDocument();
    expect(getResult).not.toHaveBeenCalled();
    expect(listResultFields).not.toHaveBeenCalled();
    expect(listResultFieldFiles).not.toHaveBeenCalled();
  });

  it('loads result detail, shows summary/files/excerpts, and downloads base files', async () => {
    const user = userEvent.setup();

    render(<ResultExplorerPanel resultId="result-1" initialResult={initialResult} />);

    expect(await screen.findByText('PFM finished')).toBeInTheDocument();
    expect(screen.getByText('BASIC parameters')).toBeInTheDocument();
    expect(screen.getByText('AA_PFM_input.TXT')).toBeInTheDocument();
    expect(screen.getByText('run.log')).toBeInTheDocument();
    expect(screen.queryByText('Field catalog')).not.toBeInTheDocument();
    expect(screen.queryByText('필드 카탈로그')).not.toBeInTheDocument();
    expect(listResultFields).not.toHaveBeenCalled();
    expect(listResultFieldFiles).not.toHaveBeenCalled();

    await user.click(screen.getAllByTitle('파일 다운로드')[0]);

    expect(downloadResultFile).toHaveBeenCalledWith('result-1', 'input-1', 'AA_PFM_input.TXT');
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });

  it('selects visualization fields from result detail without field catalog or field file calls', async () => {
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
    const phaseButton = screen.getByTitle('phase 필드 선택');
    const temperatureButton = screen.getByTitle('temperature 필드 선택');

    expect(phaseButton).toHaveAttribute('aria-pressed', 'true');
    expect(temperatureButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(temperatureButton);

    expect(onSelectedFieldChange).toHaveBeenCalledWith('temperature');
    expect(listResultFields).not.toHaveBeenCalled();
    expect(listResultFieldFiles).not.toHaveBeenCalled();
  });

  it('keeps the panel usable when a base file download fails', async () => {
    const user = userEvent.setup();
    vi.mocked(downloadResultFile).mockRejectedValue(new Error('download failed'));

    render(<ResultExplorerPanel resultId="result-1" initialResult={initialResult} />);

    await screen.findByText('PFM finished');
    await user.click(screen.getAllByTitle('파일 다운로드')[0]);

    await waitFor(() => {
      expect(downloadResultFile).toHaveBeenCalledWith('result-1', 'input-1', 'AA_PFM_input.TXT');
    });
    expect(screen.getByText('기본 파일 다운로드 실패')).toBeInTheDocument();
    expect(screen.getByText('Result Explorer')).toBeInTheDocument();
    expect(listResultFields).not.toHaveBeenCalled();
    expect(listResultFieldFiles).not.toHaveBeenCalled();
  });
});
