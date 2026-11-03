import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import {
  getSimulationInputTemplate,
  getSimulationParameterDictionary,
  listSimulationInputTemplates,
  type SimulationInputTemplateDetail,
} from '@/lib/api/simulations';
import {
  applyManualParameterListValues,
  buildReplaceManualSimulationParametersBody,
  buildSimulationInputPreviewBody,
  createManualSimulationParameterDraftFromTemplate,
} from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import { createParameterCategoryDictionary } from '@/components/pages/simulation/simulation2/parameterCategories';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
afterEach(() => vi.resetAllMocks());

function template(values: Array<[string, string | null]>, revision = 'a'): SimulationInputTemplateDetail {
  return {
    inputTemplate: 'alsi_dendritic', alloyType: 'aluminum',
    dictionaryVersion: revision.repeat(64), inputTemplateVersion: revision.repeat(64),
    tdbFile: 'Al2022_GIGA_pycalphad.TXT', parameterCount: values.length,
    requestPayload: {
      simulationName: null, alloyType: 'aluminum', inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: revision.repeat(64), parameterDictionaryVersion: revision.repeat(64),
      tdbFile: 'Al2022_GIGA_pycalphad.TXT', mpiNodes: [],
      parameters: values.map(([inputName, value]) => ({
        inputName, actualInputName: inputName === 'NEW_SOLVER_CONTROL' ? 'New_Solver_Control' : inputName,
        parameterLabel: null, value,
      })),
    },
    unmappedInputNames: [],
  };
}

describe('live solver parameters shared by desktop and mobile', () => {
  it('requests current dictionary and templates without browser cache, including stored release lookups', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});
    await getSimulationParameterDictionary();
    await listSimulationInputTemplates();
    await getSimulationInputTemplate('alsi_dendritic');
    await getSimulationInputTemplate('alsi_dendritic', 'saved/id');
    expect(vi.mocked(apiRequest).mock.calls).toEqual([
      ['/api/v1/simulation-parameter-dictionary', { cache: 'no-store' }],
      ['/api/v1/simulation-input-templates', { cache: 'no-store' }],
      ['/api/v1/simulation-input-templates/alsi_dendritic', { cache: 'no-store' }],
      ['/api/v1/simulation-input-templates/alsi_dendritic?simulationId=saved%2Fid', { cache: 'no-store' }],
    ]);
  });

  it('carries changed values, nulls and newly added identities through draft, categories, save and preview', async () => {
    const previous = template([['M_BASIC', '1000'], ['CRITDF_PH2', '6.5D6']]);
    const latest = template([
      ['M_BASIC', '200'], ['CRITDF_PH2', null], ['NEW_SOLVER_CONTROL', '2.75D-04'],
    ], 'b');
    vi.mocked(apiRequest).mockResolvedValueOnce(previous).mockResolvedValueOnce(latest);
    const originalDraft = createManualSimulationParameterDraftFromTemplate(await getSimulationInputTemplate('alsi_dendritic'));
    const draft = createManualSimulationParameterDraftFromTemplate(await getSimulationInputTemplate('alsi_dendritic'));
    const expected = latest.requestPayload.parameters;
    expect(buildReplaceManualSimulationParametersBody(draft)?.parameters).toEqual(expected);
    expect(buildSimulationInputPreviewBody(draft, { simulationTitle: 'Latest solver' })?.parameters).toEqual(expected);
    expect(draft.parameterDictionaryVersion).toBe('b'.repeat(64));
    expect(draft.inputTemplateVersion).toBe('b'.repeat(64));
    expect(createParameterCategoryDictionary(draft.parameters).get('uncategorized')?.parameters[0].parameter)
      .toMatchObject(expected[2]);
    expect(originalDraft.parameters.map(parameter => parameter.value)).toEqual(['1000', '6.5D6']);
  });

  it('preserves supplied phase values and nulls when the user adds another phase', () => {
    const draft = createManualSimulationParameterDraftFromTemplate(template([
      ['NPHAT', '2'], ['PH1', 'LIQUID:L'], ['PH2', 'FCC_A1'], ['PH3', null], ['PH4', null],
      ['NPERIOD_PH1', null], ['NPERIOD_PH2', '2500'], ['NPERIOD_PH3', null], ['NPERIOD_PH4', '750'],
    ]));
    const changed = applyManualParameterListValues(draft, 'Phase', ['LIQUID:L', 'FCC_A1', 'BCC_A2', 'AL13FE4']);
    expect(changed.parameters.filter(parameter => parameter.inputName.startsWith('NPERIOD_PH'))
      .map(parameter => parameter.value)).toEqual([null, '2500', null, '750']);
    expect(changed.parameters.find(parameter => parameter.inputName === 'NPHAT')?.value).toBe('4');
    expect(draft.parameters.find(parameter => parameter.inputName === 'NPHAT')?.value).toBe('2');
  });
});
