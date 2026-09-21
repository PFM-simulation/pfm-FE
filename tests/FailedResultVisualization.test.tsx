import { cleanup, render, screen } from '@testing-library/react';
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

vi.mock('@/lib/api/results', () => ({ listResultFields: vi.fn() }));

vi.mock('@/components/simulation/viewer/VtkResultViewer', () => ({
  VtkResultViewer: ({ resultId, jobStatus }: { resultId: string; jobStatus: string }) => (
    <div data-testid="vtk-viewer">{resultId}:{jobStatus}</div>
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

function renderAdmin(fields: string[]): void {
  const idle = { error: null, isError: false, isFetching: false, isLoading: false };
  render(<AdminSimulationResultsPanel
    fallbackFieldNames={fields} resultFieldItems={[]} selectedFieldName=""
    fieldFileFilters={{ page: '1', size: '20', timestep: '', fromTimestep: '', toTimestep: '' }}
    fieldFiles={idle} resultFields={idle} results={{ ...idle, data: { items: [failed] } }}
    selectedResult={{ ...idle, data: detail(fields) }} selectedResultId={failed.resultId}
    onFieldFileFiltersChange={vi.fn()} onLoadFieldFiles={vi.fn()} onLoadFields={vi.fn()}
    onRefreshResults={vi.fn()} onSelectResult={vi.fn()}
  />);
}

describe('failed result visualization', () => {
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
    expect(screen.getByTestId('vtk-viewer').textContent).toBe('failed-result:failed');
  });

  it('keeps the no-field state for a failed result with no output', () => {
    renderAdmin([]);
    expect(screen.queryByTestId('vtk-viewer')).toBeNull();
    expect(screen.getByText('No visualization field available')).toBeTruthy();
  });
});
