import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { ResultExplorerPanel } from '@/components/simulation/results/ResultExplorerPanel';
import { ResultWorkspace } from '@/components/pages/simulation/simulation2/ResultWorkspace';

vi.mock('@/components/simulation/viewer/VtkResultViewer', () => ({
  VtkResultViewer: ({ showThicknessShortcut }: { showThicknessShortcut: boolean }) => (
    <div data-testid="viewer" data-thickness={showThicknessShortcut} />
  ),
}));

afterEach(cleanup);

it('places PC running nodes beside the Result job status in the info summary', () => {
  const detail = {
    resultId: 'result', simulationId: 'simulation', jobId: 'job',
    status: 'completed' as const, completedAt: '2026-10-20T00:44:12Z',
    files: [], summary: { jobStatus: 'running' as const },
  };
  const view = render(<ResultExplorerPanel resultId="result" initialDetail={detail}
    runningNodesValue="i003, i004" />);

  const jobStatus = screen.getByText('Job Status').closest('div');
  const nodes = screen.getByText(/Running nodes|실행 노드/).closest('div');
  expect(jobStatus?.parentElement).toBe(nodes?.parentElement);
  expect(jobStatus?.nextElementSibling).toBe(nodes);
  expect(nodes?.textContent).toContain('i003, i004');
  expect(screen.queryByText('계면 두께 분석')).toBeNull();

  view.rerender(<ResultExplorerPanel resultId="result" initialDetail={detail} />);
  expect(screen.queryByText(/Running nodes|실행 노드/)).toBeNull();
});

it('excludes uploads and ignores stale result details when enabling the viewer shortcut', () => {
  const props = {
    mode: 'viewer' as const, selectedResultField: 'rP2', fieldsAvailable: ['rP2'],
    onSelectedResultFieldChange: vi.fn(), showVisualization: true, visualizationResultId: 'one',
    visualizationJobStatus: 'completed' as const, selectedResultSummary: null,
  };
  const upload = {
    resultId: 'one', simulationId: 'simulation', jobId: 'job', sourceType: 'uploaded' as const,
    status: 'completed' as const, completedAt: null, files: [], summary: {},
  };
  const view = render(<ResultWorkspace {...props} selectedResultDetail={upload} />);
  const enabled = () => screen.getByTestId('viewer').dataset.thickness;
  expect(enabled()).toBe('false');
  view.rerender(<ResultWorkspace {...props} selectedResultDetail={upload} visualizationResultId="two" />);
  expect(enabled()).toBe('true');
  view.rerender(<ResultWorkspace {...props} selectedResultSummary={{ ...upload, createdAt: '2026-12-17' }} />);
  expect(enabled()).toBe('false');
  view.rerender(<ResultWorkspace {...props} visualizationJobStatus="running" />);
  expect(enabled()).toBe('true');
  view.rerender(<ResultWorkspace {...props} visualizationJobStatus="imported" />);
  expect(enabled()).toBe('false');
});
