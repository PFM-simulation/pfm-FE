import { useState } from 'react';
import { cleanup, fireEvent, render, renderHook, screen, act } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ParameterProfilePanel, type ParameterProfilePreviewMode } from '@/components/pages/simulation/simulation2/ParameterProfilePanel';
import { useParameterSectionNavigation } from '@/components/pages/simulation/simulation2/ParameterSectionTabs';
import { InputFilePreview, type InputFilePreviewProps } from '@/components/simulation/workbench/InputFilePreview';
import { ContextPanel } from '@/components/simulation/workbench/ContextPanel';
import { RunProgressSection } from '@/components/simulation/workbench/RunProgressSection';

afterEach(cleanup);

const inputText = 'TEMP = 873\nNXYZ = 256 128 1\n';

function Profile({ markdown = '# Conditions\n\nTemperature: **873 K**' }: { markdown?: string }) {
  const [mode, setMode] = useState<ParameterProfilePreviewMode>('markdown');
  return <ParameterProfilePanel document={{ markdown, configuredParameterCount: 2, totalParameterCount: 2, sectionCount: 1 }}
    panelId="profile-panel" tabId="profile-tab" previewMode={mode} onPreviewModeChange={setMode}
    inputPreview={{ content: inputText }} />;
}

describe('Profile-first parameter presentation', () => {
  it('starts with Profile and returns there when the selected section is no longer valid', () => {
    const { result } = renderHook(() => useParameterSectionNavigation([], 'ko'));
    expect(result.current.sections.slice(0, 2).map(section => section.id)).toEqual(['profile', 'input-setup']);
    expect(result.current.activeSectionId).toBe('profile');
    act(() => result.current.setActiveSectionId('input-setup'));
    expect(result.current.activeSectionId).toBe('input-setup');
    act(() => result.current.setActiveSectionId('removed-category'));
    expect(result.current.activeSectionId).toBe('profile');
  });

  it('switches formats inside one profile and displays updated Markdown when returning', () => {
    const view = render(<Profile />);
    expect(screen.getByRole('heading', { name: 'Conditions' })).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'AA_Input' }), { button: 0 });
    expect(screen.queryByRole('heading', { name: 'Conditions' })).toBeNull();
    expect(view.container.querySelector('[data-parameter-input-preview] pre')?.textContent).toContain('TEMP = 873');
    view.rerender(<Profile markdown={'# Updated\n\nTemperature: **900 K**'} />);
    expect(screen.getByRole('tab', { name: 'AA_Input' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Markdown' }), { button: 0 });
    expect(screen.getByRole('heading', { name: 'Updated' })).toBeTruthy();
    expect(view.container.textContent).toContain('900 K');
    expect(view.container.querySelectorAll('#profile-panel')).toHaveLength(1);
    expect(view.container.querySelector('[data-parameter-input-preview]')).toBeNull();
  });

  it.each([
    { hasUnsavedChanges: true },
    { isLoading: true },
    { error: new Error('Preview failed') },
  ])('does not expose a stale file while %o', state => {
    const { container } = render(<InputFilePreview content={inputText} {...state as Partial<InputFilePreviewProps>} />);
    expect(container.querySelector('pre')).toBeNull();
    expect(container.textContent).not.toContain('TEMP = 873');
    expect(container.querySelector('button[disabled]')).toBeTruthy();
  });

  it('keeps the Run panel mounted across Chat and Parameters without exposing it there', () => {
    const panel = <input aria-label="Retained viewer option" defaultValue="original" />;
    const view = render(<ContextPanel activeTab="results" visualizationPanel={panel} nodeMonitoringPanel={null} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'keep this value' } });
    for (const activeTab of ['chat', 'parameters'] as const) {
      view.rerender(<ContextPanel activeTab={activeTab} visualizationPanel={panel} nodeMonitoringPanel={null} />);
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(view.container.querySelector('input')).toBe(input);
    }
    view.rerender(<ContextPanel activeTab="results" visualizationPanel={panel} nodeMonitoringPanel={null} />);
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('keep this value');
  });

  it('keeps status and recent events in Run progress without duplicating the input file section', () => {
    const { container } = render(<RunProgressSection simulationId="simulation" jobId="job" statusLabel="Running"
      events={[{ eventId: 'event', type: 'running', message: 'Solver started', createdAt: '2026-09-07T00:00:00Z' }]}
      isWorkflowPending showRunProgress workflowError={null} />);
    expect(screen.getByRole('log').textContent).toContain('Solver started');
    expect(container.querySelector('time')?.dateTime).toBe('2026-09-07T00:00:00Z');
    expect(container.textContent).not.toContain('AA_PFM_input');
  });
});
