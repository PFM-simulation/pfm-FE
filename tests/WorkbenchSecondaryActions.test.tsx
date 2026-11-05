import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WorkbenchSecondaryActions } from '@/components/simulation/workbench/WorkbenchSecondaryActions';

afterEach(cleanup);

describe('WorkbenchSecondaryActions', () => {
  it('provides only one feedback entry in each desktop and compact presentation', async () => {
    const onOpenFeedback = vi.fn();
    const { container } = render(<WorkbenchSecondaryActions onRefresh={vi.fn()} onOpenFeedback={onOpenFeedback} />);
    const expanded = within(container.querySelector('[data-workbench-secondary-actions="expanded"]') as HTMLElement);
    const feedback = expanded.getByRole('button', { name: '피드백' });
    expect(expanded.queryByRole('button', { name: /시트/ })).toBeNull();
    fireEvent.click(feedback);
    expect(onOpenFeedback).toHaveBeenCalledTimes(1);

    const compact = within(container.querySelector('[data-workbench-secondary-actions="compact"]') as HTMLElement);
    const trigger = compact.getByRole('button');
    expect(trigger.getAttribute('aria-label')).not.toContain('시트');
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(2);
    expect(within(menu).queryByRole('menuitem', { name: /시트/ })).toBeNull();
    fireEvent.click(within(menu).getByRole('menuitem', { name: '피드백' }));
    // The compact menu restores focus before opening the feedback dialog.
    await waitFor(() => expect(onOpenFeedback).toHaveBeenCalledTimes(2));
  });

  it('does not expose feedback without the permission-gated callback', () => {
    render(<WorkbenchSecondaryActions onRefresh={vi.fn()} />);
    expect(screen.queryByRole('button', { name: '피드백' })).toBeNull();
    expect(screen.queryByText('시트')).toBeNull();
  });
});
