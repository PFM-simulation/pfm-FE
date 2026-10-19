import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WorkbenchTabs } from '@/components/simulation/workbench/WorkbenchTabs';

afterEach(cleanup);

describe('VTK upload workbench navigation', () => {
  const content = {
    activeTab: 'vtkUpload' as const,
    simulationStatus: null,
    onTabChange: vi.fn(),
    chatView: <div>chat</div>,
    parameterView: <div>parameters</div>,
    visualizationView: <div>visualization</div>,
    resultFooter: <div>controls</div>,
    nodeMonitoringView: <div>resources</div>,
    showNodeMonitoringTab: true,
    vtkUploadView: <div>local vtk canvas</div>,
    layoutPersistenceEnabled: false,
  };

  it('places the upload tab after computing resources on desktop', () => {
    const { container } = render(<WorkbenchTabs {...content} isMobilePresentation={false} />);
    const tabs = [...container.querySelectorAll('[data-workbench-tab]')].map(tab => tab.getAttribute('data-workbench-tab'));
    expect(tabs.slice(-2)).toEqual(['nodeMonitoring', 'vtkUpload']);
    expect(screen.getByText('local vtk canvas')).toBeTruthy();
  });

  it('exposes upload navigation and its selected canvas on mobile', () => {
    const { container } = render(<WorkbenchTabs {...content} isMobilePresentation />);
    expect(container.querySelector('[data-workbench-tab="vtkUpload"]')).toBeTruthy();
    expect(container.querySelector('[data-workbench-bottom-navigation]')?.getAttribute('data-tab-count')).toBe('6');
    expect(screen.getByText('local vtk canvas')).toBeTruthy();
  });
});
