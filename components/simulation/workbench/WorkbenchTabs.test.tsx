import { useEffect, useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { WorkbenchResultMode, WorkbenchTab } from './types';
import { WorkbenchTabs } from './WorkbenchTabs';

function mockControllableCompactQuery(initiallyCompact: boolean) {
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
    act(() => {
      listeners.forEach(listener => listener({ matches, media: mediaQuery.media } as MediaQueryListEvent));
    });
  };
}

function StatefulDraft({ label, onMount }: { label: string; onMount: () => void }) {
  const [value, setValue] = useState('');

  useEffect(() => {
    onMount();
  }, [onMount]);

  return (
    <input
      aria-label={label}
      value={value}
      onChange={event => setValue(event.target.value)}
    />
  );
}

describe('WorkbenchTabs adaptive information architecture', () => {
  it('keeps visited Chat, Parameters, and Results views mounted with their drafts', async () => {
    const user = userEvent.setup();
    const chatMount = vi.fn();
    const parameterMount = vi.fn();
    const explorerMount = vi.fn();
    const visualizationMount = vi.fn();

    function ControlledWorkbenchTabs() {
      const [activeTab, setActiveTab] = useState<WorkbenchTab>('chat');
      const [resultMode, setResultMode] = useState<WorkbenchResultMode>('explorer');

      return (
        <WorkbenchTabs
          activeTab={activeTab}
          resultMode={resultMode}
          onTabChange={setActiveTab}
          onResultModeChange={setResultMode}
          chatView={<StatefulDraft label="Chat draft" onMount={chatMount} />}
          parameterView={<StatefulDraft label="New parameter key" onMount={parameterMount} />}
          resultExplorerView={<StatefulDraft label="Result filter" onMount={explorerMount} />}
          visualizationView={<StatefulDraft label="Visualization state" onMount={visualizationMount} />}
        />
      );
    }

    render(<ControlledWorkbenchTabs />);

    const chatDraft = screen.getByRole('textbox', { name: 'Chat draft' });
    await user.type(chatDraft, 'chat-value');
    await user.click(screen.getByRole('tab', { name: 'Parameters' }));

    const parameterDraft = screen.getByRole('textbox', { name: 'New parameter key' });
    await user.type(parameterDraft, 'mobility');
    await user.click(screen.getByRole('tab', { name: 'Results' }));
    await user.click(screen.getByRole('tab', { name: 'Visualization' }));

    const visualizationDraft = screen.getByRole('textbox', { name: 'Visualization state' });
    await user.type(visualizationDraft, 'camera-position');
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await user.click(screen.getByRole('tab', { name: 'Visualization' }));

    expect(screen.getByRole('textbox', { name: 'Visualization state' })).toBe(visualizationDraft);
    expect(visualizationDraft).toHaveValue('camera-position');

    await user.click(screen.getByRole('tab', { name: 'Parameters' }));
    expect(screen.getByRole('textbox', { name: 'New parameter key' })).toBe(parameterDraft);
    expect(parameterDraft).toHaveValue('mobility');

    await user.click(screen.getByRole('tab', { name: 'Chat' }));
    expect(screen.getByRole('textbox', { name: 'Chat draft' })).toBe(chatDraft);
    expect(chatDraft).toHaveValue('chat-value');
    expect(chatMount).toHaveBeenCalledTimes(1);
    expect(parameterMount).toHaveBeenCalledTimes(1);
    expect(explorerMount).toHaveBeenCalledTimes(1);
    expect(visualizationMount).toHaveBeenCalledTimes(1);
  });

  it('moves focus to the destination tab after an in-panel navigation action', async () => {
    const user = userEvent.setup();

    function ControlledWorkbenchTabs() {
      const [activeTab, setActiveTab] = useState<WorkbenchTab>('chat');
      const [resultMode, setResultMode] = useState<WorkbenchResultMode>('explorer');

      return (
        <WorkbenchTabs
          activeTab={activeTab}
          resultMode={resultMode}
          onTabChange={setActiveTab}
          onResultModeChange={setResultMode}
          chatView={<button type="button" onClick={() => setActiveTab('parameters')}>Review parameters</button>}
          parameterView={<div>Parameter view</div>}
          resultExplorerView={<button type="button" onClick={() => setResultMode('visualization')}>Open result visualization</button>}
          visualizationView={<div>Visualization view</div>}
        />
      );
    }

    render(<ControlledWorkbenchTabs />);

    await user.click(screen.getByRole('button', { name: 'Review parameters' }));
    expect(screen.getByRole('tab', { name: 'Parameters' })).toHaveFocus();

    await user.click(screen.getByRole('tab', { name: 'Results' }));
    await user.click(screen.getByRole('button', { name: 'Open result visualization' }));
    expect(screen.getByRole('tab', { name: 'Visualization' })).toHaveFocus();
  });

  it('restores Node monitoring after a temporary compact fallback', () => {
    const setCompact = mockControllableCompactQuery(false);

    function ControlledWorkbenchTabs() {
      const [activeTab, setActiveTab] = useState<WorkbenchTab>('nodeMonitoring');
      const [resultMode, setResultMode] = useState<WorkbenchResultMode>('explorer');

      return (
        <WorkbenchTabs
          activeTab={activeTab}
          resultMode={resultMode}
          onTabChange={setActiveTab}
          onResultModeChange={setResultMode}
          chatView={<div>Chat view</div>}
          parameterView={<div>Parameter view</div>}
          resultExplorerView={<div>Result view</div>}
          visualizationView={<div>Visualization view</div>}
          nodeMonitoringView={<div>Node monitoring view</div>}
          showNodeMonitoringTab
        />
      );
    }

    render(<ControlledWorkbenchTabs />);

    const nodesTab = screen.getByRole('tab', { name: 'Nodes' });
    nodesTab.focus();
    expect(nodesTab).toHaveAttribute('data-state', 'active');

    setCompact(true);
    const resultsTab = screen.getByRole('tab', { name: 'Results' });
    expect(resultsTab).toHaveAttribute('data-state', 'active');
    expect(resultsTab).toHaveFocus();

    setCompact(false);
    expect(nodesTab).toHaveAttribute('data-state', 'active');
    expect(nodesTab).toHaveFocus();
  });

  it('uses vertical ARIA and ArrowDown navigation for the short-landscape rail', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('max-height: 536px'),
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    function ControlledWorkbenchTabs() {
      const [activeTab, setActiveTab] = useState<WorkbenchTab>('chat');
      const [resultMode, setResultMode] = useState<WorkbenchResultMode>('explorer');

      return (
        <WorkbenchTabs
          activeTab={activeTab}
          resultMode={resultMode}
          onTabChange={setActiveTab}
          onResultModeChange={setResultMode}
          chatView={<div>Chat view</div>}
          parameterView={<div>Parameter view</div>}
          resultExplorerView={<div>Result view</div>}
          visualizationView={<div>Visualization view</div>}
        />
      );
    }

    render(<ControlledWorkbenchTabs />);

    const tabList = screen.getByRole('tablist', { name: 'PFM Simulation Workbench' });
    expect(tabList).toHaveAttribute('aria-orientation', 'vertical');
    const chatTab = screen.getByRole('tab', { name: 'Chat' });
    chatTab.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('tab', { name: 'Parameters' })).toHaveFocus();
  });
});
