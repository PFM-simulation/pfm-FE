import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';
import { createManualSimulationParameterDraftFromTemplate, buildSimulationInputPreviewBody, buildReplaceManualSimulationParametersBody } from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import { getParameterFriendlyName, resolveParameterCategoryId } from '@/components/pages/simulation/simulation2/parameterCategories';
import { getParameterSelectOptions } from '@/components/pages/simulation/simulation2/parameterFormLayout';
import { getConditionallyHiddenParameterInputNames, getParameterToggleState } from '@/components/pages/simulation/simulation2/parameterVisibility';
import { summarizePhysicalConditions } from '@/components/pages/simulation/simulation2/physicalProfileSummary';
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
  it('keeps randomness literals and null defaults exact in both save and preview payloads', () => {
    const source = structuredClone(template);
    source.requestPayload.parameters.push(
      { inputName: 'RNG_SEED', actualInputName: 'RNG_SEED', parameterLabel: null, value: '+00042' },
      { inputName: 'RNG_RESEED', actualInputName: 'RNG_RESEED', parameterLabel: null, value: null },
    );
    source.parameterCount = source.requestPayload.parameters.length;
    const draft = createManualSimulationParameterDraftFromTemplate(source);
    expect(buildSimulationInputPreviewBody(draft, { simulationTitle: 'Seed' }).parameters).toEqual(source.requestPayload.parameters);
    expect(buildReplaceManualSimulationParametersBody(draft).parameters).toEqual(source.requestPayload.parameters);
    expect(resolveParameterCategoryId({ inputName: 'RNG_SEED' })).toBe('output-configuration');
    expect(getParameterSelectOptions('RNG_RESEED', null, null, 'en')?.map(option => option.value)).toEqual(['0', '1']);
  });
  it.each(['desktop', 'mobile'])('edits the new spacing axis and preserves wall literals in the shared %s panel', async viewport => {
    const source = structuredClone(template);
    source.requestPayload.parameters = [
      ['HETERO_NUCL_SPOT_SWITCH', 'ON'], ['HETERO_NUCL_PLANE', 'XN'],
      ['HETERO_NUCL_SPACING_AXIS', null], ['JWALL', '12'], ['KWALL', '24'], ['TUNDER', null],
    ].map(([inputName, value]) => ({ inputName: inputName!, actualInputName: inputName!, parameterLabel: null, value }));
    source.parameterCount = source.requestPayload.parameters.length;
    const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    function Editor() {
      const [draft, setDraft] = useState(() => createManualSimulationParameterDraftFromTemplate(source));
      return <>
        <ParameterPanel editableParams={draft} activeParameterSectionId="nucleation" parameterSectionIdPrefix={viewport}
          inputTemplates={[]} hasUnsavedChanges compositionValidationError={null} validationErrorDetails={null}
          isLoading={false} warnings={[]} onInputTemplateChange={vi.fn()} onCreateBlankParameters={vi.fn()}
          onImportHistoricalParameters={vi.fn()} onImportInputPayloadFile={vi.fn()} onParameterListValueChange={vi.fn()}
          onConfirmParameterReview={vi.fn()} onParameterValueChange={(name, occurrence, value) => setDraft(current => ({
            ...current, parameters: current.parameters.map(row => row.parameterName === name && row.occurrence === occurrence
              ? { ...row, value } : row),
          }))} />
        <output data-testid="serialized">{JSON.stringify({
          preview: buildSimulationInputPreviewBody(draft, { simulationTitle: 'SpacingAxis' }),
          saved: buildReplaceManualSimulationParametersBody(draft),
        })}</output>
      </>;
    }
    try {
      render(<Editor />);
      const trigger = screen.getByLabelText('Heterogeneous nucleation spacing axis');
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });
      const option = await screen.findByRole('option', { name: 'Z' });
      fireEvent.keyDown(option, { key: 'Enter' });
      const serialized = JSON.parse(screen.getByTestId('serialized').textContent!);
      const expected = source.requestPayload.parameters.map(row => row.inputName === 'HETERO_NUCL_SPACING_AXIS'
        ? { ...row, value: 'Z' } : row);
      expect(serialized.preview.parameters).toEqual(expected);
      expect(serialized.saved.parameters).toEqual(expected);
      const draft = createManualSimulationParameterDraftFromTemplate(source);
      draft.parameters = draft.parameters.map(row => row.inputName === 'HETERO_NUCL_SPOT_SWITCH' ? { ...row, value: 'OFF' } : row);
      expect(getConditionallyHiddenParameterInputNames(draft.parameters, null).has('HETERO_NUCL_SPACING_AXIS')).toBe(true);
    } finally {
      if (scroll) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', scroll);
      else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    }
  });

  it('labels IDIAG according to the current reader and retains unknown stored axis values', () => {
    expect(getParameterSelectOptions('IDIAG', null, null, 'en')?.map(option => option.label))
      .toEqual(['0 — diagonal only', '1 — full matrix']);
    expect(getParameterSelectOptions('HETERO_NUCL_SPACING_AXIS', 'FUTURE', null, 'ko')?.map(option => option.value))
      .toEqual(['FUTURE', 'X', 'Y', 'Z']);
  });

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
    ['KIN_SLOWDOWN_PH2_PH3', 'phase-field-parameters'], ['KIN_LENGTH_PH2_PH3', 'phase-field-parameters'],
    ['KIN_FACET_ONLY_PH1_PH2', 'phase-field-parameters'], ['KIN_FACET_AR_PH1_PH2', 'phase-field-parameters'],
    ['KIN_FACET_STRENGTH_PH1_PH2', 'phase-field-parameters'],
  ])('places %s in %s', (inputName, category) => {
    expect(resolveParameterCategoryId({ inputName, parameterLabel: null })).toBe(category);
  });

  it('offers verified nucleation modes without substituting unknown stored literals', () => {
    expect(getParameterSelectOptions('NUCL_MODEL', null, null, 'ko')?.map(option => option.value)).toEqual(['LEGACY', 'SITE_LIST']);
    expect(getParameterSelectOptions('NUCL_UNDERCOOLING', 'FUTURE_VALUE', null, 'ko')?.map(option => option.value))
      .toEqual(['FUTURE_VALUE', 'NOMINAL', 'LOCAL']);
  });

  it('keeps kinetic phase pairs distinct and serializes their exact literals', () => {
    const pairs = ['KIN_SLOWDOWN_PH1_PH2', 'KIN_SLOWDOWN_PH2_PH3'];
    expect(getParameterFriendlyName({ inputName: pairs[0] })).not.toBe(getParameterFriendlyName({ inputName: pairs[1] }));
    const source = structuredClone(template);
    source.requestPayload.parameters = [
      { inputName: 'NPHAT', actualInputName: 'NPHAT', parameterLabel: null, value: '3' },
      ...pairs.map(inputName => ({ inputName, actualInputName: inputName, parameterLabel: null, value: '2.50D+0' })),
      { inputName: 'KIN_LENGTH_PH2_PH3', actualInputName: 'KIN_LENGTH_PH2_PH3', parameterLabel: null, value: '2.0d-7' },
      { inputName: 'KIN_LENGTH_PH8_PH9', actualInputName: 'KIN_LENGTH_PH8_PH9', parameterLabel: null, value: null },
    ];
    source.parameterCount = source.requestPayload.parameters.length;
    const draft = createManualSimulationParameterDraftFromTemplate(source);
    const body = buildSimulationInputPreviewBody(draft, { simulationTitle: 'KineticContract' });
    expect(body?.parameters).toEqual(source.requestPayload.parameters);
    expect(buildReplaceManualSimulationParametersBody(draft)?.parameters).toEqual(source.requestPayload.parameters);
    const hidden = getConditionallyHiddenParameterInputNames(draft.parameters, null);
    expect(hidden.has('KIN_LENGTH_PH8_PH9')).toBe(true);
    expect(hidden.has('KIN_LENGTH_PH2_PH3')).toBe(false);
    expect(getParameterToggleState('KIN_FACET_ONLY_PH1_PH2', '1', null)?.uncheckedValue).toBe('0');
    expect(getParameterToggleState('KIN_FACET_ONLY_PH1_PH2', '2', null)).toBeNull();
  });

  it.each(['ko', 'en'] as const)('summarizes active solid–solid kinetics without converting values in %s', language => {
    const result = summarizePhysicalConditions([
      { inputName: 'NPHAT', resolvedValue: '3' },
      { inputName: 'PH2', resolvedValue: 'FCC_A1' }, { inputName: 'PH3', resolvedValue: 'DIAMOND_A4' },
      { inputName: 'KIN_SLOWDOWN_PH2_PH3', resolvedValue: '2.50D+0' },
      { inputName: 'KIN_LENGTH_PH2_PH3', resolvedValue: '2.0d-7' },
      { inputName: 'KIN_LENGTH_PH8_PH9', resolvedValue: '99' },
    ], language);
    const text = JSON.stringify(result.sections);
    expect(text).toContain('FCC_A1'); expect(text).toContain('DIAMOND_A4');
    expect(text).toContain('2.50D+0'); expect(text).toContain('2.0d-7');
    expect(text).not.toContain('99');
  });
});
