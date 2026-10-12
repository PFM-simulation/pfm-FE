import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';
import { buildReplaceManualSimulationParametersBody, getEditableCanonicalSimulationParameters } from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import { parameterSnapshot } from './fixtures/parameterContract';

afterEach(cleanup);

const values: Array<[string, string]> = [
  ['IWALL', '0'], ['TEMGRADX', '1.0D+05'], ['TEMGRADY', '0.0'], ['TEMGRADZ', '0.0'],
  ['COOLRATE', '-10'], ['PRIMARY', 'PH2'], ['BCTYPE', 'ADIABATIC_X'],
];

it.each([
  ['nucleation', 'Nucleation position constraint in X direction', '0'],
  ['process-conditions', 'Temperature gradient in X direction', '1.0D+05'],
  ['process-conditions', 'Cooling rate', '-10'],
  ['phases', 'Primary phase', 'PH2'],
  ['domain-grid', 'Boundary condition type', 'ADIABATIC_X'],
] as const)('shows persisted spatial values in %s: %s', (section, label, value) => {
  // These are already validated/persisted server values, not a physical recipe.
  const params = getEditableCanonicalSimulationParameters(parameterSnapshot(values))!;
  params.parameters[0].actualInputName = 'iwall';
  render(<ParameterPanel editableParams={params} activeParameterSectionId={section}
    parameterSectionIdPrefix="applied" inputTemplates={[]} hasUnsavedChanges={false}
    compositionValidationError={null} validationErrorDetails={null} isLoading={false} warnings={[]}
    onInputTemplateChange={vi.fn()} onCreateBlankParameters={vi.fn()} onImportHistoricalParameters={vi.fn()}
    onImportInputPayloadFile={vi.fn()} onParameterValueChange={vi.fn()} onParameterListValueChange={vi.fn()}
    onConfirmParameterReview={vi.fn()} />);
  if (section === 'domain-grid') {
    expect(screen.getByRole('combobox', { name: label }).textContent).toContain(value);
  } else {
    expect((screen.getByRole('textbox', { name: label }) as HTMLInputElement).value).toBe(value);
  }
  const payload = buildReplaceManualSimulationParametersBody(params)!;
  expect(payload.parameters.map(row => [row.inputName, row.value])).toEqual(values);
  expect(payload.parameters[0].actualInputName).toBe('iwall');
});
