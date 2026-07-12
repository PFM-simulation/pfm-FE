import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { PfmWorkbenchLayout } from './PfmWorkbenchLayout';

function mockCompactViewport() {
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: 844,
  });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(max-width: 1279px)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function renderWorkbench() {
  render(
    <PfmWorkbenchLayout
      workspaceTitle="PFM Simulation"
      workspaceSubtitle="Ready"
      toolbarActions={<Button type="button">Run</Button>}
      sidebar={(
        <div>
          <p>Session tree</p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button">Delete session</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this session?</AlertDialogTitle>
                <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep session</AlertDialogCancel>
                <AlertDialogAction>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
      contextPanel={<div>Visualization tools</div>}
    >
      <div>Workbench content</div>
    </PfmWorkbenchLayout>,
  );
}

describe('PfmWorkbenchLayout compact drawers', () => {
  beforeEach(() => {
    mockCompactViewport();
  });

  it('provides explicit drawer close controls and restores focus', async () => {
    const user = userEvent.setup();
    renderWorkbench();

    const leftTrigger = await screen.findByRole('button', { name: 'Open left panel' });
    await user.click(leftTrigger);

    expect(screen.getByRole('dialog', { name: 'Workspace' })).toBeInTheDocument();
    const closeButton = screen.getByRole('button', { name: 'Collapse left panel' });
    expect(closeButton).toHaveClass('h-11', 'w-11');

    await user.click(closeButton);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Workspace' })).not.toBeInTheDocument();
    });
    expect(leftTrigger).toHaveFocus();

    const rightTrigger = screen.getByRole('button', { name: 'Open right panel' });
    await user.click(rightTrigger);
    expect(screen.getByRole('dialog', { name: 'Run Context' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Run Context' })).not.toBeInTheDocument();
    });
    expect(rightTrigger).toHaveFocus();
  });

  it('keeps a nested confirmation dialog operable above the drawer', async () => {
    const user = userEvent.setup();
    renderWorkbench();

    await user.click(await screen.findByRole('button', { name: 'Open left panel' }));
    await user.click(screen.getByRole('button', { name: 'Delete session' }));

    expect(screen.getByRole('alertdialog', { name: 'Delete this session?' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog', { name: 'Delete this session?' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('dialog', { name: 'Workspace' })).toBeInTheDocument();
  });
});
