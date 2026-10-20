import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { ResultExplorerPanel } from '@/components/simulation/results/ResultExplorerPanel';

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

  view.rerender(<ResultExplorerPanel resultId="result" initialDetail={detail} />);
  expect(screen.queryByText(/Running nodes|실행 노드/)).toBeNull();
});
