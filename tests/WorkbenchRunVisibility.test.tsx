import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkbenchRunControls } from '@/components/simulation/workbench/WorkbenchRunControls';
import { isWorkflowJobActive } from '@/components/pages/simulation/simulation2/workflowHelpers';
import type { JobStatus } from '@/lib/api/jobs';

afterEach(cleanup);

describe('workbench execution controls', () => {
  const props = {
    canRun: true, runReason: '', isStarting: false, canStop: true,
    stopDisabled: false, isStopping: false, stopTitle: 'Stop', onRun: vi.fn(), onStop: vi.fn(),
  };

  it('removes both run controls immediately during the request and restores them after failure', () => {
    const view = render(<WorkbenchRunControls {...props} />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    view.rerender(<WorkbenchRunControls {...props} isStarting />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    view.rerender(<WorkbenchRunControls {...props} />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it.each<JobStatus>(['submitted', 'pending', 'running'])('hides run actions for restored %s jobs and restores them on completion', status => {
    const view = render(<WorkbenchRunControls {...props} isExecutionActive={isWorkflowJobActive(status, 'running')} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    view.rerender(<WorkbenchRunControls {...props} isExecutionActive={isWorkflowJobActive('completed', 'running')} />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });
});
