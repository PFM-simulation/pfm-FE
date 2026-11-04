import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';
import { createManualSimulationParameterDraftFromTemplate, buildSimulationInputPreviewBody, buildReplaceManualSimulationParametersBody } from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import { resolveParameterCategoryId } from '@/components/pages/simulation/simulation2/parameterCategories';
import { getParameterSelectOptions } from '@/components/pages/simulation/simulation2/parameterFormLayout';
import type { SimulationInputTemplateDetail } from '@/lib/api/simulations';

afterEach(cleanup);

const values: Array<[string, string | null]> = [
  ['NPHAT', '2'], ['NUCL_MODEL', 'SITE_LIST'], ['NUCL_UNDERCOOLING', 'LOCAL'],
  ['NUCL_SITES_PH1', null], ['NUCL_SITES_PH2', '12'], ['NUCL_SITES_PH3', '9'],
  ['EPS4_PH1', null], ['EPS4_PH2', '0.017D0'], ['EPS4_PH3', '0.04'],
  ['INIT_STEP_WF2', '0.0125D0'], ['BASE_DIFFUSIVITY_FILE', null],
];
const template: SimulationInputTemplateDetail = {
  inputTemplate: 'alsi_dendritic', alloyType: 'aluminum', dictionaryVersion: 'a'.repeat(64),
  inputTemplateVersion: 'b'.repeat(64), tdbFile: 'Al2022_GIGA_pycalphad.TXT',
  parameterCount: values.length, unmappedInputNames: [],
  requestPayload: {
    simulationName: null, alloyType: 'aluminum', inputTemplate: 'alsi_dendritic',
    inputTemplateVersion: 'b'.repeat(64), parameterDictionaryVersion: 'a'.repeat(64),
    tdbFile: 'Al2022_GIGA_pycalphad.TXT', mpiNodes: [],
    parameters: values.map(([inputName, value]) => ({ inputName, actualInputName: inputName, parameterLabel: null, value })),
  },
};

describe('installed solver input editor', () => {
  it.each(['desktop', 'mobile'])('edits current phase inputs in the shared %s panel without losing inactive values', (viewport) => {
    const draft = createManualSimulationParameterDraftFromTemplate(template);
    const onListChange = vi.fn();
    const panel = (section: string) => <ParameterPanel
      editableParams={draft} activeParameterSectionId={section} parameterSectionIdPrefix={viewport}
      inputTemplates={[]} hasUnsavedChanges compositionValidationError={null} validationErrorDetails={null}
      isLoading={false} warnings={[]} onInputTemplateChange={vi.fn()} onCreateBlankParameters={vi.fn()}
      onImportHistoricalParameters={vi.fn()} onImportInputPayloadFile={vi.fn()} onParameterValueChange={vi.fn()}
      onParameterListValueChange={onListChange} onConfirmParameterReview={vi.fn()}
    />;
    const { rerender } = render(panel('nucleation'));
    expect(screen.getByLabelText('Number of nucleation sites for phase 2')).toBeTruthy();
    expect(screen.queryByLabelText('Number of nucleation sites for phase 3')).toBeNull();
    fireEvent.change(screen.getByLabelText('Number of nucleation sites for phase 2'), { target: { value: '24' } });
    expect(onListChange).toHaveBeenCalledWith('Number of nucleation sites for phase', [null, '24', '9']);
    rerender(panel('anisotropy'));
    expect(screen.getByLabelText('EPS4 for phase 2')).toBeTruthy();
    expect(screen.queryByLabelText('EPS4 for phase 3')).toBeNull();
    expect(buildSimulationInputPreviewBody(draft, { simulationTitle: 'CurrentSolver' })?.parameters).toEqual(template.requestPayload.parameters);
    expect(buildReplaceManualSimulationParametersBody(draft)?.parameters).toEqual(template.requestPayload.parameters);
  });

  it.each([
    ['INIT_STEP_WF2', 'elements-composition'], ['INIT_FILL_PH', 'phases'],
    ['INITIAL_CONDITION_FILE', 'phases'], ['INIT_STEP_X', 'domain-grid'],
    ['NUCL_DT_SIGMA_PH2', 'nucleation'], ['EPSK111_PH2', 'anisotropy'],
    ['BASE_DIFFUSIVITY_FILE', 'diffusion'], ['MSTO_ZKG', 'diffusion'],
    ['FCT_DIAG', 'output-configuration'], ['KIN_RELAX_MAX', 'phase-field-parameters'],
  ])('places %s in %s', (inputName, category) => {
    expect(resolveParameterCategoryId({ inputName, parameterLabel: null })).toBe(category);
  });

  it('offers verified nucleation modes without substituting unknown stored literals', () => {
    expect(getParameterSelectOptions('NUCL_MODEL', null, null, 'ko')?.map(option => option.value)).toEqual(['LEGACY', 'SITE_LIST']);
    expect(getParameterSelectOptions('NUCL_UNDERCOOLING', 'FUTURE_VALUE', null, 'ko')?.map(option => option.value))
      .toEqual(['FUTURE_VALUE', 'NOMINAL', 'LOCAL']);
  });
});
