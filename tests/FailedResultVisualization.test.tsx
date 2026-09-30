import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminSimulationResultsPanel } from '@/components/pages/admin/adminSimulationResultsPanel';
import {
  getLatestVisualizationResultsByJobId,
  getResultVisualizationFields,
  pickLatestVisualizationCandidateResult,
  resolveResultVisualizationFields,
} from '@/components/simulation/viewer/visualizationFields';
import type { ResultDetail, ResultSummary } from '@/lib/api/results';
import { listResultFields } from '@/lib/api/results';

vi.mock('@/lib/api/results', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/results')>();
  return { ...actual, listResultFields: vi.fn() };
});

vi.mock('@/components/simulation/viewer/VtkResultViewer', () => ({
  VtkResultViewer: ({ resultId, jobId, jobStatus, fieldsAvailable, fillContainer }: {
    resultId: string;
    jobId?: string | null;
    jobStatus: string;
    fieldsAvailable: string[];
    fillContainer?: boolean;
  }) => (
    <div
      data-testid="vtk-viewer"
      data-job-id={jobId}
      data-fields={fieldsAvailable.join(',')}
      data-fill-container={String(fillContainer)}
    >{resultId}:{jobStatus}</div>
  ),
}));

afterEach(cleanup);

const completed: ResultSummary = {
  resultId: 'completed-result', jobId: 'job', status: 'completed', createdAt: '2026-09-19T00:00:00Z',
};
const failed: ResultSummary = {
  resultId: 'failed-result', jobId: 'job', status: 'failed', createdAt: '2026-09-20T00:00:00Z',
};

function detail(fields: string[]): ResultDetail {
  return {
    resultId: failed.resultId, jobId: failed.jobId, simulationId: 'simulation', status: 'failed',
    completedAt: null, files: [], summary: { fields, jobStatus: 'failed' },
  };
}

function renderAdmin(fields: string[], confirmedFields?: string[]): void {
  const idle = { error: null, isError: false, isFetching: false, isLoading: false };
  const resultFields = confirmedFields
    ? {
        ...idle,
        data: {
          resultId: failed.resultId,
          fields: confirmedFields,
          items: [],
          totalFiles: confirmedFields.length,
          totalSizeBytes: null,
          catalogStatus: 'ready',
        },
      }
    : idle;
  render(<AdminSimulationResultsPanel
    fallbackFieldNames={fields} resultFieldItems={[]} selectedFieldName=""
    fieldFileFilters={{ page: '1', size: '20', timestep: '', fromTimestep: '', toTimestep: '' }}
    fieldFiles={idle} resultFields={resultFields} results={{ ...idle, data: { items: [failed] } }}
    selectedResult={{ ...idle, data: detail(fields) }} selectedResultId={failed.resultId}
    onFieldFileFiltersChange={vi.fn()} onLoadFieldFiles={vi.fn()} onLoadFields={vi.fn()}
    onRefreshResults={vi.fn()} onSelectResult={vi.fn()}
  />);
}

function openVisualization(): void {
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Visualization' }), {
    button: 0,
    ctrlKey: false,
  });
}

describe('failed result visualization', () => {
  it('manual refresh reads newly generated fields despite an old nonfailed summary', async () => {
    const previous = { ...detail(['SI']), status: 'completed' as const };
    vi.mocked(listResultFields).mockResolvedValue({ resultId: previous.resultId,
      fields: ['SI', 'temperature'], items: [], totalFiles: 2, totalSizeBytes: null, catalogStatus: 'ready' });
    expect(await resolveResultVisualizationFields(previous)).toEqual(['SI']);
    expect(await resolveResultVisualizationFields(previous, undefined, true)).toEqual(['SI', 'temperature']);
  });
  it('publishes known fields before live fields finish, and leaves them usable after failure', async () => {
    let fail!: (error: Error) => void;
    vi.mocked(listResultFields).mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; }));
    const publish = vi.fn();
    const pending = resolveResultVisualizationFields(detail(['SI']), publish);
    expect(publish).toHaveBeenCalledWith(['SI']);
    fail(new Error('fields unavailable'));
    await expect(pending).rejects.toThrow('fields unavailable');
    expect(publish).toHaveBeenCalledTimes(1);
  });
  it('loads the authoritative catalog when failed result detail has no field summary', async () => {
    vi.mocked(listResultFields).mockResolvedValue({
      resultId: failed.resultId, fields: ['phase'], items: [], totalFiles: 1,
      totalSizeBytes: null, catalogStatus: 'ready',
    });
    expect(await resolveResultVisualizationFields(detail([]))).toEqual(['phase']);
    expect(listResultFields).toHaveBeenCalledWith(failed.resultId);
  });

  it('does not add a catalog request when detail already supplies fields', async () => {
    expect(await resolveResultVisualizationFields({ ...detail(['phase']), status: 'completed' })).toEqual(['phase']);
    expect(listResultFields).not.toHaveBeenCalled();
  });

  it('replaces stale failed-result fields with the live partial-output catalog', async () => {
    vi.mocked(listResultFields).mockResolvedValue({ resultId: failed.resultId, fields: ['SI'], items: [], totalFiles: 2, totalSizeBytes: null, catalogStatus: 'live' });
    const result = detail(['obsolete']);
    expect(await resolveResultVisualizationFields(result)).toEqual(['SI']);
    expect(result.status).toBe('failed');
    expect(result.summary?.fields).toEqual(['obsolete']);
  });

  it('confirms a truly empty catalog and propagates catalog errors', async () => {
    vi.mocked(listResultFields).mockResolvedValue({
      resultId: failed.resultId, fields: [], items: [], totalFiles: 0,
      totalSizeBytes: null, catalogStatus: 'empty',
    });
    expect(await resolveResultVisualizationFields(detail([]))).toEqual([]);
    vi.mocked(listResultFields).mockRejectedValue(new Error('catalog unavailable'));
    await expect(resolveResultVisualizationFields(detail([]))).rejects.toThrow('catalog unavailable');
  });
  it('selects the latest failed result instead of an older completed result', () => {
    expect(pickLatestVisualizationCandidateResult([failed, completed], 'job')).toBe(failed);
    expect(pickLatestVisualizationCandidateResult([completed, failed])).toBe(failed);
  });

  it('never substitutes another Job result and preserves empty selection', () => {
    expect(pickLatestVisualizationCandidateResult([completed, failed], 'other-job')).toBeNull();
    expect(pickLatestVisualizationCandidateResult([])).toBeNull();
    expect(pickLatestVisualizationCandidateResult([completed], 'job')).toBe(completed);
  });

  it('keeps failed results in the shared desktop/mobile Job option mapping', () => {
    const other = { ...completed, jobId: 'other-job' };
    const results = [completed, other, failed];
    expect([...getLatestVisualizationResultsByJobId(results).values()]).toEqual([failed, other]);
    expect(results).toEqual([completed, other, failed]);
  });

  it('uses available fields without inventing output for an empty failed result', () => {
    expect(getResultVisualizationFields(detail(['phase']))).toEqual(['phase']);
    expect(getResultVisualizationFields(detail([]))).toEqual([]);
  });

  it('mounts the admin viewer with the actual failed Job status', () => {
    renderAdmin(['phase']);
    openVisualization();
    expect(screen.getByTestId('admin-result-visualization-workspace')).toBeTruthy();
    expect(screen.getByTestId('visualization-status-portal')).toBeTruthy();
    const viewer = screen.getByTestId('vtk-viewer');
    expect(viewer.textContent).toBe('failed-result:failed');
    expect(viewer.dataset.jobId).toBe('job');
    expect(viewer.dataset.fillContainer).toBe('true');
  });

  it('uses the confirmed field catalog instead of stale summary fields', () => {
    renderAdmin(['obsolete'], ['phase']);
    openVisualization();
    expect(screen.getByTestId('vtk-viewer').dataset.fields).toBe('phase');
  });

  it('keeps the no-field state for a failed result with no output', () => {
    renderAdmin([]);
    openVisualization();
    expect(screen.queryByTestId('vtk-viewer')).toBeNull();
    expect(screen.getByText('No visualization field available')).toBeTruthy();
  });
});
