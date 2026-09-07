import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readWorkbenchSize, writeWorkbenchSize, WORKBENCH_LAYOUT_STORAGE_KEY } from '@/components/simulation/workbench/workbenchLayoutStorage';
import { usePersistentWorkbenchSize } from '@/components/simulation/workbench/usePersistentWorkbenchSize';
import { readWorkbenchDisclosurePreference, writeWorkbenchDisclosurePreference, WORKBENCH_DISCLOSURE_KEYS } from '@/components/simulation/workbench/workbenchPreferencesStorage';
import { PfmWorkbenchLayout } from '@/components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout';
import { WorkbenchBottomPanel } from '@/components/simulation/workbench/WorkbenchBottomPanel';

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal('matchMedia', vi.fn(() => Object.assign(new EventTarget(), { matches: false })));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, width: 1440, height: 900, top: 0, left: 0, right: 1440, bottom: 900, toJSON: () => ({}) });
});
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('last-used workbench layout', () => {
  it.each([1440, 1920])('defaults to a 3:1 main/context ratio at width %s and restores custom widths', width => {
    vi.stubGlobal('innerWidth', width);
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue({ x: 0, y: 0, width, height: 900, top: 0, left: 0, right: width, bottom: 900, toJSON: () => ({}) });
    const surface = <PfmWorkbenchLayout sidebarEdgeRevealEnabled contextPanelEnabled toolbarActions={null}
      sidebar={null} contextPanel={<div>Context</div>}>
      {() => <div>Main</div>}
    </PfmWorkbenchLayout>;
    const first = render(surface);
    const panelWidth = () => (document.querySelector('[data-pfm-workbench="true"]') as HTMLElement)
      .style.getPropertyValue('--pfm-context-preferred-width');
    expect(panelWidth()).toBe(`${(width - 8) / 4}px`);
    expect(readWorkbenchSize('contextWidth')).toBeNull();
    first.unmount();
    writeWorkbenchSize('contextWidth', 410);
    render(surface);
    expect(panelWidth()).toBe('410px');
  });

  it.each([1440, 390])('ignores retired page height and removes the bottom handle at width %s', width => {
    vi.stubGlobal('innerWidth', width);
    localStorage.setItem(WORKBENCH_LAYOUT_STORAGE_KEY, JSON.stringify({
      version: 1, sizes: { workbenchHeight: 3000, sidebarWidth: 412 },
    }));
    const view = render(<PfmWorkbenchLayout sidebarEdgeRevealEnabled contextPanelEnabled toolbarActions={null}
      sidebar={<div>Workspace</div>} contextPanel={<div>Context</div>}>
      {slots => <div>{slots.navigationLeadingAction}{slots.navigationTrailingActions}</div>}
    </PfmWorkbenchLayout>);
    expect(view.container.querySelector('[data-pfm-workbench-height-resize]')).toBeNull();
    expect((view.container.querySelector('[data-pfm-workbench="true"]') as HTMLElement).style.getPropertyValue('--pfm-workbench-height')).toBe('');
    writeWorkbenchSize('contextWidth', 350);
    expect(JSON.parse(localStorage.getItem(WORKBENCH_LAYOUT_STORAGE_KEY)!).sizes).toEqual({ sidebarWidth: 412, contextWidth: 350 });
  });

  it('validates dimensions and preserves unrelated sizes and disclosure data', () => {
    writeWorkbenchSize('sidebarWidth', 412);
    writeWorkbenchSize('contextWidth', 368);
    writeWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.jobLogPanel, true);
    writeWorkbenchSize('sidebarWidth', NaN);
    writeWorkbenchSize('chatPanePercent', 200);
    expect(readWorkbenchSize('sidebarWidth')).toBe(412);
    expect(readWorkbenchSize('contextWidth')).toBe(368);
    expect(readWorkbenchSize('chatPanePercent')).toBeNull();
    expect(readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.jobLogPanel)).toBe(true);
    localStorage.setItem(WORKBENCH_LAYOUT_STORAGE_KEY, '{broken');
    expect(readWorkbenchSize('sidebarWidth')).toBeNull();
  });

  it('restores a user resize after remount without storing default or viewport adjustments', () => {
    const first = renderHook(() => usePersistentWorkbenchSize('chatPanePercent', 50));
    expect(localStorage.getItem(WORKBENCH_LAYOUT_STORAGE_KEY)).toBeNull();
    act(() => first.result.current[1](64));
    first.unmount();
    const second = renderHook(() => usePersistentWorkbenchSize('chatPanePercent', 50));
    expect(second.result.current[0]).toBe(64);
    act(() => second.result.current[1](value => value - 5));
    expect(readWorkbenchSize('chatPanePercent')).toBe(59);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('blocked'); });
    act(() => second.result.current[1](60));
    expect(second.result.current[0]).toBe(60);
  });

  it('keeps tutorial size changes separate from saved workbench preferences', () => {
    writeWorkbenchSize('chatPanePercent', 64);
    const tutorial = renderHook(() => usePersistentWorkbenchSize('chatPanePercent', 50, false));
    expect(tutorial.result.current[0]).toBe(50);
    act(() => tutorial.result.current[1](35));
    expect(readWorkbenchSize('chatPanePercent')).toBe(64);
  });

  it('restores manually opened Workspace and closed context after remount', () => {
    writeWorkbenchSize('sidebarWidth', 412);
    const surface = <PfmWorkbenchLayout sidebarEdgeRevealEnabled contextPanelEnabled toolbarActions={null}
      sidebar={<div>Workspace</div>} contextPanel={<div>Context</div>}>
      {slots => <div>{slots.navigationLeadingAction}{slots.navigationTrailingActions}</div>}
    </PfmWorkbenchLayout>;
    const first = render(surface);
    fireEvent.click(first.container.querySelector('[data-pfm-sidebar-toggle="navigation"]')!);
    fireEvent.click(first.container.querySelector('[data-pfm-context-toggle="true"]')!);
    expect(readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.leftSidebar)).toBe(true);
    first.unmount();
    const second = render(surface);
    expect((second.container.querySelector('[data-pfm-workbench="true"]') as HTMLElement).style.getPropertyValue('--pfm-workspace-overlay-width')).toBe('412px');
    expect(second.container.querySelector('[data-pfm-sidebar-toggle="navigation"]')!.getAttribute('aria-expanded')).toBe('true');
    expect(second.container.querySelector('[data-pfm-context-toggle="true"]')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('restores log height and does not overwrite it when the available height becomes smaller', () => {
    writeWorkbenchSize('jobLogHeight', 500);
    const surface = (maxHeight: number) => <WorkbenchBottomPanel title="Log" resizeAriaLabel="Resize log" open maxHeight={maxHeight}>Log content</WorkbenchBottomPanel>;
    const view = render(surface(720));
    expect(view.getByRole('separator').getAttribute('aria-valuenow')).toBe('500');
    view.rerender(surface(300));
    expect(view.getByRole('separator').getAttribute('aria-valuenow')).toBe('300');
    expect(readWorkbenchSize('jobLogHeight')).toBe(500);
    view.rerender(surface(720));
    expect(view.getByRole('separator').getAttribute('aria-valuenow')).toBe('500');
    fireEvent.keyDown(view.getByRole('separator'), { key: 'ArrowUp' });
    expect(readWorkbenchSize('jobLogHeight')).toBe(524);
  });

  it('restores compact drawer choice without overwriting desktop sidebar preferences', () => {
    vi.stubGlobal('innerWidth', 390);
    writeWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.leftSidebar, false);
    writeWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.mobileLeftSidebar, true);
    const surface = <PfmWorkbenchLayout sidebarEdgeRevealEnabled contextPanelEnabled toolbarActions={null}
      sidebar={<div>Workspace</div>} contextPanel={<div>Context</div>}>
      {slots => <div>{slots.navigationLeadingAction}{slots.navigationTrailingActions}</div>}
    </PfmWorkbenchLayout>;
    const first = render(surface);
    expect(first.container.querySelector('[data-pfm-sidebar-toggle="navigation"]')!.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(first.container.querySelector('[data-pfm-context-toggle="true"]')!);
    expect(readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.mobileLeftSidebar)).toBe(false);
    expect(readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.mobileRightSidebar)).toBe(true);
    expect(readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.leftSidebar)).toBe(false);
    first.unmount();
    const second = render(surface);
    expect(second.container.querySelector('[data-pfm-context-toggle="true"]')!.getAttribute('aria-expanded')).toBe('true');
  });
});
