import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VisualizationContextPanel } from '@/components/simulation/workbench/VisualizationContextPanel';

vi.mock('@/components/simulation/workbench/JobInputPreview', () => ({ JobInputPreview: () => <div>solver-input-request</div> }));
vi.mock('@/components/simulation/viewer/integrated/IntegratedChartsButton', () => ({ IntegratedChartsButton: () => <div>solver-csv-request</div> }));
vi.mock('@/components/simulation/viewer/ElectricPotentialPanel', () => ({ ElectricPotentialPanel: () => <div>solver-derived-request</div> }));
vi.mock('@/components/simulation/workbench/VisualizationResultSelector', () => ({ VisualizationResultSelector: () => <div>result-selector</div> }));
afterEach(cleanup);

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
