import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { WorkbenchSecondaryActions } from './WorkbenchSecondaryActions';

describe('WorkbenchSecondaryActions', () => {
  it('exposes the experiment dashboard in the direct actions and compact overflow menu', async () => {
    const user = userEvent.setup();
    const onOpenExperimentDashboard = vi.fn();

    render(
      <WorkbenchSecondaryActions
        onRefresh={vi.fn()}
        onOpenExperimentDashboard={onOpenExperimentDashboard}
      />,
    );

    await user.click(screen.getByRole('button', { name: '실험 대시보드 열기' }));
    expect(onOpenExperimentDashboard).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', {
      name: 'Refresh / 실험 대시보드 / Bug report',
    }));
    await user.click(await screen.findByRole('menuitem', { name: '실험 대시보드' }));

    expect(onOpenExperimentDashboard).toHaveBeenCalledTimes(2);
  });

  it('omits the experiment dashboard when its action is unavailable', async () => {
    const user = userEvent.setup();

    render(<WorkbenchSecondaryActions onRefresh={vi.fn()} />);

    expect(screen.queryByRole('button', { name: '실험 대시보드 열기' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Refresh / Bug report' }));
    expect(screen.queryByRole('menuitem', { name: '실험 대시보드' })).not.toBeInTheDocument();
  });
});
