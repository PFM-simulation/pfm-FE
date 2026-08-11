import { useEffect, useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: 390,
  });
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

function mockControllableViewport(initiallyCompact: boolean) {
  let matches = initiallyCompact;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mediaQuery = {
    get matches() {
      return matches;
    },
    media: '(max-width: 1279px)',
    onchange: null,
    addEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList;

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockReturnValue(mediaQuery),
  });

  return (nextMatches: boolean) => {
    matches = nextMatches;
    const event = { matches, media: mediaQuery.media } as MediaQueryListEvent;
    act(() => listeners.forEach(listener => listener(event)));
  };
}

function renderWorkbench() {
  return render(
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
    const appHeader = document.createElement('header');
    const primaryHeader = document.createElement('div');
    primaryHeader.dataset.pfmGlobalHeaderPrimary = 'true';
    appHeader.append(primaryHeader);
    document.body.prepend(appHeader);
    const headerRectSpy = vi.spyOn(appHeader, 'getBoundingClientRect').mockReturnValue({
      width: 390,
      height: 49,
      top: 0,
      right: 390,
      bottom: 49,
      left: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    renderWorkbench();

    const leftTrigger = await screen.findByRole('button', { name: 'Open left panel' });
    const triggerRectSpy = vi.spyOn(leftTrigger, 'getBoundingClientRect').mockReturnValue({
      width: 36,
      height: 36,
      top: 56,
      right: 44,
      bottom: 92,
      left: 8,
      x: 8,
      y: 56,
      toJSON: () => ({}),
    });

    try {
      await user.click(leftTrigger);

      const leftDialog = screen.getByRole('dialog', { name: 'Workspace' });
      expect(leftDialog).toBeInTheDocument();
      const closeButton = screen.getByRole('button', { name: 'Collapse left panel' });
      expect(closeButton).toHaveClass('h-11', 'w-11');
      expect(closeButton.parentElement?.querySelector('h2')).not.toBeInTheDocument();
      expect(closeButton.parentElement?.firstElementChild).toBe(closeButton);
      expect(closeButton).toHaveStyle({
        insetInlineStart: '8px',
        insetBlockStart: '7px',
        width: '36px',
        height: '36px',
      });
      leftTrigger.focus();
      fireEvent.transitionEnd(leftDialog, { propertyName: 'transform' });
      expect(closeButton).toHaveFocus();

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
    } finally {
      triggerRectSpy.mockRestore();
      headerRectSpy.mockRestore();
      appHeader.remove();
    }
  });

  it('portals a viewport backdrop that closes either drawer without catching panel input', async () => {
    const user = userEvent.setup();
    const { container } = renderWorkbench();

    const leftTrigger = await screen.findByRole('button', { name: 'Open left panel' });
    await user.click(leftTrigger);

    const leftDialog = screen.getByRole('dialog', { name: 'Workspace' });
    const leftBackdrop = document.querySelector<HTMLElement>('[data-pfm-drawer-backdrop="true"]');
    expect(leftBackdrop).toBeInTheDocument();
    expect(document.body).toContainElement(leftBackdrop);
    expect(container).not.toContainElement(leftBackdrop);

    fireEvent.pointerDown(leftDialog);
    expect(leftDialog).toBeInTheDocument();

    fireEvent.pointerDown(leftBackdrop!);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Workspace' })).not.toBeInTheDocument();
    });
    expect(leftTrigger).toHaveFocus();
    expect(document.body.style.overflow).toBe('');

    const rightTrigger = screen.getByRole('button', { name: 'Open right panel' });
    await user.click(rightTrigger);
    expect(screen.getByRole('dialog', { name: 'Run Context' })).toBeInTheDocument();

    const rightBackdrop = document.querySelector<HTMLElement>('[data-pfm-drawer-backdrop="true"]');
    expect(rightBackdrop).toBeInTheDocument();
    fireEvent.pointerDown(rightBackdrop!);

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Run Context' })).not.toBeInTheDocument();
    });
    expect(rightTrigger).toHaveFocus();
  });

  it('anchors the compact overlay below the app header border and across the command bar', async () => {
    const user = userEvent.setup();
    const appHeader = document.createElement('header');
    const primaryHeader = document.createElement('div');
    primaryHeader.dataset.pfmGlobalHeaderPrimary = 'true';
    appHeader.append(primaryHeader);
    document.body.prepend(appHeader);
    const headerRectSpy = vi.spyOn(appHeader, 'getBoundingClientRect').mockReturnValue({
      width: 390,
      height: 49,
      top: 0,
      right: 390,
      bottom: 49,
      left: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    try {
      const { container } = renderWorkbench();
      await user.click(await screen.findByRole('button', { name: 'Open left panel' }));

      expect(document.documentElement.style.getPropertyValue('--pfm-drawer-viewport-top')).toBe('49px');
      expect(document.querySelector('[data-pfm-drawer-backdrop="true"]')).toBeInTheDocument();
      expect(appHeader).toHaveAttribute('inert');
      expect(appHeader).toHaveAttribute('data-pfm-drawer-inert', 'true');
      expect(container.querySelector('[data-pfm-command-bar="true"]')).toHaveAttribute('inert');

      await user.click(screen.getByRole('button', { name: 'Collapse left panel' }));
      await waitFor(() => {
        expect(document.documentElement.style.getPropertyValue('--pfm-drawer-viewport-top')).toBe('');
      });
      expect(appHeader).not.toHaveAttribute('inert');
      expect(appHeader).not.toHaveAttribute('data-pfm-drawer-inert');
    } finally {
      headerRectSpy.mockRestore();
      appHeader.remove();
      document.documentElement.style.removeProperty('--pfm-drawer-viewport-top');
    }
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

  it('keeps compact focus trapping out of persisted hidden panels', async () => {
    const user = userEvent.setup();
    render(
      <PfmWorkbenchLayout
        workspaceTitle="PFM Simulation"
        toolbarActions={null}
        sidebar={<div>Sidebar</div>}
        contextPanel={(
          <div>
            <Button type="button">Visible context action</Button>
            <div hidden>
              <Button type="button">Persisted hidden action</Button>
            </div>
          </div>
        )}
      >
        <div>Workbench content</div>
      </PfmWorkbenchLayout>,
    );

    await user.click(await screen.findByRole('button', { name: 'Open right panel' }));
    const closeButton = screen.getByRole('button', { name: 'Collapse right panel' });
    const visibleAction = screen.getByRole('button', { name: 'Visible context action' });

    await waitFor(() => expect(closeButton).toHaveFocus());
    await user.tab();
    expect(visibleAction).toHaveFocus();
    await user.tab();
    expect(closeButton).toHaveFocus();
    fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true });
    expect(visibleAction).toHaveFocus();
  });

  it('makes the complete drawer background inert while keeping the dialog interactive', async () => {
    const user = userEvent.setup();
    const { container } = renderWorkbench();

    await user.click(await screen.findByRole('button', { name: 'Open left panel' }));

    const dialog = screen.getByRole('dialog', { name: 'Workspace' });
    const main = container.querySelector('main');
    const hiddenContext = container.querySelector('#pfm-workbench-context');
    expect(dialog).not.toHaveAttribute('inert');
    expect(main).toHaveAttribute('inert');
    expect(hiddenContext).toHaveAttribute('inert');
    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(document.body.style.overflow).toBe('hidden');

    await user.click(screen.getByRole('button', { name: 'Collapse left panel' }));
    expect(main).not.toHaveAttribute('inert');
    expect(document.documentElement.style.overflow).toBe('');
    expect(document.body.style.overflow).toBe('');
  });

  it('closes the compact workspace after a leaf selection and moves focus to the workspace heading', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <PfmWorkbenchLayout
        workspaceTitle="Selected simulation"
        sidebarSelectionSignal={0}
        toolbarActions={null}
        sidebar={<Button type="button">Choose simulation</Button>}
        contextPanel={<div>Context</div>}
      >
        <div>Workbench content</div>
      </PfmWorkbenchLayout>,
    );

    await user.click(await screen.findByRole('button', { name: 'Open left panel' }));
    expect(screen.getByRole('dialog', { name: 'Workspace' })).toBeInTheDocument();

    rerender(
      <PfmWorkbenchLayout
        workspaceTitle="Selected simulation"
        sidebarSelectionSignal={1}
        toolbarActions={null}
        sidebar={<Button type="button">Choose simulation</Button>}
        contextPanel={<div>Context</div>}
      >
        <div>Workbench content</div>
      </PfmWorkbenchLayout>,
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Workspace' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Selected simulation' })).toHaveFocus();
  });

  it('preserves the same sidebar instance and its draft across the compact boundary', async () => {
    const user = userEvent.setup();
    const setCompactViewport = mockControllableViewport(false);
    const mounted = vi.fn();
    const unmounted = vi.fn();

    function StatefulSidebar() {
      const [search, setSearch] = useState('');

      useEffect(() => {
        mounted();
        return unmounted;
      }, []);

      return (
        <input
          aria-label="Search sessions"
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
      );
    }

    render(
      <PfmWorkbenchLayout
        workspaceTitle="PFM Simulation"
        toolbarActions={null}
        sidebar={<StatefulSidebar />}
        contextPanel={<div>Context</div>}
      >
        <div>Workbench content</div>
      </PfmWorkbenchLayout>,
    );

    const desktopSearch = await screen.findByRole('textbox', { name: 'Search sessions' });
    await user.type(desktopSearch, 'adaptive-boundary-draft');

    setCompactViewport(true);
    await user.click(screen.getByRole('button', { name: 'Open left panel' }));

    const compactSearch = screen.getByRole('textbox', { name: 'Search sessions' });
    expect(compactSearch).toBe(desktopSearch);
    expect(compactSearch).toHaveValue('adaptive-boundary-draft');

    setCompactViewport(false);

    expect(screen.getByRole('textbox', { name: 'Search sessions' })).toBe(desktopSearch);
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(unmounted).not.toHaveBeenCalled();
  });

  it('restores focus when an open compact drawer expands into the desktop panel', async () => {
    const user = userEvent.setup();
    const setCompactViewport = mockControllableViewport(true);
    renderWorkbench();

    await user.click(await screen.findByRole('button', { name: 'Open left panel' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Collapse left panel' })).toHaveFocus());

    setCompactViewport(false);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Collapse left panel' })).toHaveFocus();
    });
    expect(screen.queryByRole('dialog', { name: 'Workspace' })).not.toBeInTheDocument();
  });

  it('does not steal main-stage focus after a compact desktop compact roundtrip', async () => {
    const user = userEvent.setup();
    const setCompactViewport = mockControllableViewport(true);
    render(
      <PfmWorkbenchLayout
        workspaceTitle="PFM Simulation"
        toolbarActions={null}
        sidebar={<div>Sidebar</div>}
        contextPanel={<div>Context</div>}
      >
        <Button type="button">Main action</Button>
      </PfmWorkbenchLayout>,
    );

    await user.click(await screen.findByRole('button', { name: 'Open left panel' }));
    setCompactViewport(false);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Workspace' })).not.toBeInTheDocument();
    });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Collapse left panel' })).toHaveFocus());

    const mainAction = screen.getByRole('button', { name: 'Main action' });
    mainAction.focus();
    expect(mainAction).toHaveFocus();

    setCompactViewport(true);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open left panel' })).toBeInTheDocument());
    expect(mainAction).toHaveFocus();
  });

  it('leaves the default workbench height to viewport-aware CSS', async () => {
    mockControllableViewport(false);
    const { container } = render(
      <PfmWorkbenchLayout
        workspaceTitle="PFM Simulation"
        toolbarActions={null}
        sidebar={<div>Sidebar</div>}
        contextPanel={<div>Context</div>}
      >
        <div>Workbench content</div>
      </PfmWorkbenchLayout>,
    );

    await waitFor(() => expect(window.matchMedia).toHaveBeenCalled());

    expect(container.querySelector('section')?.style.getPropertyValue('--pfm-workbench-height')).toBe('');
  });

  it('lets the desktop workbench grow beyond the previous fixed maximum', async () => {
    mockControllableViewport(false);
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 1400,
      height: 1800,
      top: 0,
      right: 1400,
      bottom: 1800,
      left: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    try {
      const { container } = renderWorkbench();
      const heightHandle = await screen.findByRole('separator', {
        name: 'Resize workbench height',
      });

      fireEvent.pointerDown(heightHandle, { pointerId: 1, clientY: 100 });
      fireEvent.pointerMove(heightHandle, { pointerId: 1, clientY: 148 });

      expect(container.querySelector('section')?.style.getPropertyValue('--pfm-workbench-height'))
        .toBe('1848px');
      expect(heightHandle).toHaveAttribute('aria-valuemax', String(Number.MAX_SAFE_INTEGER));
    } finally {
      rectSpy.mockRestore();
    }
  });

  it.each([
    ['320px portrait', 320, 568],
    ['568px short landscape', 568, 320],
    ['200% desktop zoom equivalent', 640, 400],
  ])('keeps a long workspace title accessible without duplicating the compact layout at %s', async (_label, width, height) => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: width,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: height,
    });
    const longTitle = `PFM ${'adaptive-workspace-title-'.repeat(12)}`;

    render(
      <PfmWorkbenchLayout
        workspaceTitle={longTitle}
        toolbarActions={<Button type="button">Run simulation</Button>}
        sidebar={<div>Sidebar</div>}
        contextPanel={<div>Context</div>}
      >
        <Button type="button">Primary workspace action</Button>
      </PfmWorkbenchLayout>,
    );

    const heading = await screen.findByRole('heading', { level: 1, name: longTitle });
    expect(heading).toHaveAttribute('title', longTitle);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Primary workspace action' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeInTheDocument();
  });

  it('starts a roomy desktop at the wider sidebar default', async () => {
    mockControllableViewport(false);
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 1400,
      height: 800,
      top: 0,
      right: 1400,
      bottom: 800,
      left: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    try {
      const { container } = renderWorkbench();

      await waitFor(() => {
        expect(container.querySelector('section')?.style.getPropertyValue('--workbench-grid-columns'))
          .toBe('336px 8px minmax(0,1fr) 8px 330px');
      });
      const separators = screen.getAllByRole('separator');
      expect(separators[0]).toHaveAttribute('aria-valuenow', '336');
      expect(separators[1]).toHaveAttribute('aria-valuenow', '330');
    } finally {
      rectSpy.mockRestore();
    }
  });

  it('reclamps stored desktop panel widths so the main stage keeps its minimum width', async () => {
    mockControllableViewport(false);
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 1000,
      height: 700,
      top: 0,
      right: 1000,
      bottom: 700,
      left: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    try {
      const { container } = render(
        <PfmWorkbenchLayout
          workspaceTitle="PFM Simulation"
          toolbarActions={null}
          sidebar={<div>Sidebar</div>}
          contextPanel={<div>Context</div>}
        >
          <div>Workbench content</div>
        </PfmWorkbenchLayout>,
      );

      await waitFor(() => {
        expect(container.querySelector('section')?.style.getPropertyValue('--workbench-grid-columns'))
          .toBe('304px 8px minmax(0,1fr) 8px 260px');
      });
      const separators = screen.getAllByRole('separator');
      expect(separators[0]).toHaveAttribute('aria-valuemax', '304');
      expect(separators[1]).toHaveAttribute('aria-valuemax', '260');
      expect(separators[2]).toHaveAttribute('aria-valuemax', String(Number.MAX_SAFE_INTEGER));
      expect(separators[2]).toHaveAttribute('aria-valuenow', '700');
    } finally {
      rectSpy.mockRestore();
    }
  });
});
