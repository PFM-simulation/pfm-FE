import { describe, expect, it } from 'vitest';
import { normalizeApiError } from '@/lib/api/errors';
import { createManualSimulationParameterDraftFromTemplate, buildSimulationInputPreviewBody, buildReplaceManualSimulationParametersBody } from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import type { SimulationInputTemplateDetail } from '@/lib/api/simulations';

describe('Solver 1.0.2 contract shared by desktop and mobile', () => {
  it('preserves the template pin and null filenames when material tables belong to the template', () => {
    const parameters = [['NPHAT', '2'], ['NFOLD_PH2', '999'], ['ANISOTROPY_FNAME', null], ['MOB_ANISO_FNAME', null], ['RNG_SEED', '+00042']]
      .map(([inputName, value]) => ({ inputName: inputName!, actualInputName: inputName!, parameterLabel: null, value }));
    const template: SimulationInputTemplateDetail = {
      inputTemplate: 'surface_nucleation', alloyType: 'ndfeb', dictionaryVersion: 'a'.repeat(64),
      inputTemplateVersion: 'b'.repeat(64), tdbFile: 'NDFEB_minimal.TDB', parameterCount: parameters.length,
      unmappedInputNames: [], requestPayload: { simulationName: null, alloyType: 'ndfeb', inputTemplate: 'surface_nucleation',
        inputTemplateVersion: 'b'.repeat(64), parameterDictionaryVersion: 'a'.repeat(64), tdbFile: 'NDFEB_minimal.TDB', mpiNodes: [], parameters },
    };
    const draft = createManualSimulationParameterDraftFromTemplate(template);
    const preview = buildSimulationInputPreviewBody(draft, { simulationTitle: 'Solver102' });
    expect(preview.inputTemplateVersion).toBe(template.inputTemplateVersion);
    expect(preview.parameters).toEqual(parameters);
    expect(buildReplaceManualSimulationParametersBody(draft).parameters).toEqual(parameters);
  });

  it('reports material table import as a non-retryable field error with its next action', () => {
    const result = normalizeApiError({ status: 422, code: 'SIMULATION_INPUT_TABLE_IMPORT_UNSUPPORTED',
      message: '원본 템플릿을 선택해 주세요.', details: { invalidFields: ['content'], retryable: false } });
    expect(JSON.stringify(result)).toContain('원본 템플릿');
    expect(result.invalidFields).toEqual(['content']);
    expect(result.retryable).toBe(false);
  });
});
