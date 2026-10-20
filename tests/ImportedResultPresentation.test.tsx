import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VisualizationContextPanel } from '@/components/simulation/workbench/VisualizationContextPanel';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';
import { getAdminSimulationRunningNodes } from '@/lib/api/admin';

vi.mock('@/components/simulation/workbench/JobInputPreview', () => ({ JobInputPreview: () => <div>solver-input-request</div> }));
vi.mock('@/components/simulation/viewer/integrated/IntegratedChartsButton', () => ({ IntegratedChartsButton: () => <div>solver-csv-request</div> }));
vi.mock('@/components/simulation/viewer/ElectricPotentialPanel', () => ({ ElectricPotentialPanel: () => <div>solver-derived-request</div> }));
vi.mock('@/components/simulation/workbench/VisualizationResultSelector', () => ({ VisualizationResultSelector: () => <div>result-selector</div> }));
vi.mock('@/components/simulation/workbench/useMobileWorkbenchPresentation', () => ({ useMobileWorkbenchPresentation: vi.fn() }));
vi.mock('@/lib/api/admin', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/api/admin')>(),
  getAdminSimulationRunningNodes: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.mocked(useMobileWorkbenchPresentation).mockReset();
  vi.mocked(getAdminSimulationRunningNodes).mockReset();
});

it.each([true, false])('shows the uploaded source without claiming solver execution (uploaded=%s)', isImported => {
  render(<VisualizationContextPanel isImported={isImported} resultId="result" resultSelectorProps={{
    options: [{ jobId: 'job', jobTitle: 'original', submittedAt: '', resultId: 'result' }],
    selectedJobId: 'job', isLoadingJobs: false, hasJobsError: false, onSelectedJobChange: vi.fn(),
  }} resultSummaryContent={<div>source-summary</div>} runProgress={<div>solver-completed</div>}
  downloadContent={<div>solver-download</div>} selectedField={null} fieldsAvailable={[]}
  selectedPaneIndex={0} electricPotentialTimestep={0} isElectricPotentialActive={false}
  onElectricPotentialConversionStateChange={vi.fn()} onFieldChange={vi.fn()} onToolsPortalElementChange={vi.fn()} />);
  for (const label of ['solver-input-request', 'solver-csv-request', 'solver-derived-request', 'solver-download', 'solver-completed']) {
    expect(!!screen.queryByText(label)).toBe(!isImported);
  }
  expect(!!document.querySelector('[data-imported-result-notice]')).toBe(isImported);
  expect(screen.getByText('result-selector')).toBeTruthy();
});

it('shows running nodes in the Visualization info preview on PC only', async () => {
  vi.mocked(useMobileWorkbenchPresentation).mockReturnValue(false);
  vi.mocked(getAdminSimulationRunningNodes).mockResolvedValue(['i003', 'i004']);
  const props = {
    simulationId: 'simulation', adminOwnerUserId: 'owner', resultId: 'result',
    resultSelectorProps: {
      options: [], selectedJobId: null, isLoadingJobs: false, hasJobsError: false,
      onSelectedJobChange: vi.fn(),
    },
    resultSummaryContent: (runningNodesValue: string | null) => (
      <div>source-summary{runningNodesValue && <span>{runningNodesValue}</span>}</div>
    ), runProgress: <div>run-progress</div>,
    selectedField: null, fieldsAvailable: [], selectedPaneIndex: 0,
    electricPotentialTimestep: 0, isElectricPotentialActive: false,
    onElectricPotentialConversionStateChange: vi.fn(), onFieldChange: vi.fn(),
    onToolsPortalElementChange: vi.fn(),
    onRefreshRunningJobNodes: vi.fn(),
  };
  const view = render(<VisualizationContextPanel {...props} />);
  expect(getAdminSimulationRunningNodes).not.toHaveBeenCalled();
  const button = screen.getByRole('button', { name: /Overview|결과 요약/ });
  fireEvent.mouseEnter(button.parentElement!);
  await waitFor(() => expect(screen.getByText('i003, i004')).toBeTruthy());
  expect(getAdminSimulationRunningNodes).toHaveBeenCalledWith('simulation', 'owner', { signal: expect.any(AbortSignal) });
  expect(props.onRefreshRunningJobNodes).toHaveBeenCalledTimes(1);

  view.rerender(<VisualizationContextPanel {...props} adminOwnerUserId={null}
    hasJobSnapshot />);
  fireEvent.mouseEnter(button.parentElement!);
  expect(screen.queryByText('i005')).toBeNull();
  view.rerender(<VisualizationContextPanel {...props} adminOwnerUserId={null}
    runningJobNodes={['i005']} hasJobSnapshot />);
  expect(screen.getByText('i005')).toBeTruthy();
  expect(getAdminSimulationRunningNodes).toHaveBeenCalledTimes(1);
  expect(props.onRefreshRunningJobNodes).toHaveBeenCalledTimes(2);

  vi.mocked(useMobileWorkbenchPresentation).mockReturnValue(true);
  view.rerender(<VisualizationContextPanel {...props} adminOwnerUserId={null}
    runningJobNodes={['i005']} hasJobSnapshot />);
  expect(screen.queryByText('i005')).toBeNull();
  fireEvent.mouseEnter(button.parentElement!);
  expect(getAdminSimulationRunningNodes).toHaveBeenCalledTimes(1);
  expect(props.onRefreshRunningJobNodes).toHaveBeenCalledTimes(2);
});
