import { describe, expect, it } from 'vitest';

import type {
  SimulationInputTemplateDetail,
  SimulationParameterDictionary,
} from '@/lib/api/simulations';

import {
  buildReplaceManualSimulationParametersBody,
  createBlankManualSimulationParameterDraftFromTemplate,
  createManualSimulationParameterDraft,
  createManualSimulationParameterDraftFromTemplate,
  getEditableCanonicalSimulationParameters,
  getLiquidMatrixPreviewError,
  getLiquidMatrixParameterError,
  getManualParameterIdentityKey,
  matchesManualInputTemplate,
} from './simulationParameterMappers';

const dictionary: SimulationParameterDictionary = {
  dictionaryVersion: 'dictionary-v1',
  sourceDocument: 'Lab Runtime Dictionary',
  parameterCount: 2,
  mappings: [
    {
      inputName: 'COOLRATE',
      parameterName: 'Cooling rate',
      occurrence: 1,
      mappingSource: 'document',
    },
    {
      inputName: 'PHASE',
      parameterName: 'Phase',
      occurrence: 2,
      mappingSource: 'indexed_template_extension',
    },
  ],
  requestPayload: {
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: [
      { parameterName: 'Cooling rate', occurrence: 1, value: null },
      { parameterName: 'Phase', occurrence: 2, value: null },
    ],
  },
  unmappedInputNames: [],
};

const template: SimulationInputTemplateDetail = {
  inputTemplate: 'alsi_dendritic',
  alloyType: 'aluminum',
  dictionaryVersion: 'dictionary-v1',
  inputTemplateVersion: 'template-v1',
  tdbFile: 'AlSi.TDB',
  parameterCount: 2,
  requestPayload: {
    simulationName: null,
    alloyType: 'aluminum',
    inputTemplate: 'alsi_dendritic',
    inputTemplateVersion: 'template-v1',
    tdbFile: 'AlSi.TDB',
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: [
      { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
      { parameterName: 'Phase', occurrence: 2, value: null },
    ],
    mpiNodes: ['node-1'],
  },
  unmappedInputNames: [],
};

describe('simulation parameter mappers', () => {
  it('creates a dictionary draft using only the public name and occurrence identity', () => {
    expect(createManualSimulationParameterDraft(dictionary)).toEqual({
      alloyType: null,
      inputTemplate: null,
      inputTemplateVersion: null,
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        { parameterName: 'Cooling rate', occurrence: 1, value: null },
        { parameterName: 'Phase', occurrence: 2, value: null },
      ],
    });
  });

  it('copies only the template request payload fields that the manual PUT accepts', () => {
    expect(createManualSimulationParameterDraftFromTemplate(template)).toEqual({
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: 'template-v1',
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
        { parameterName: 'Phase', occurrence: 2, value: null },
      ],
    });
  });

  it('creates a new-template draft with every parameter value cleared and inputTemplateVersion nulled', () => {
    const draft = createBlankManualSimulationParameterDraftFromTemplate(template);

    expect(draft.inputTemplateVersion).toBeNull();
    expect(draft.parameters).toEqual([
      { parameterName: 'Cooling rate', occurrence: 1, value: null },
      { parameterName: 'Phase', occurrence: 2, value: null },
    ]);
  });

  it('uses frontend Manual PFM defaults and their requested repeat counts for a new draft', () => {
    const manualTemplate: SimulationInputTemplateDetail = {
      ...template,
      parameterCount: 7,
      requestPayload: {
        ...template.requestPayload,
        parameters: [
          { parameterName: 'Number of nucleation cycles for phase', occurrence: 1, value: '1' },
          { parameterName: 'Number of nucleation cycles for phase', occurrence: 2, value: '1' },
          { parameterName: 'Number of nucleation cycles for phase', occurrence: 3, value: '1000' },
          { parameterName: 'Number of grain orientations for phase', occurrence: 1, value: '1' },
          { parameterName: 'Number of grain orientations for phase', occurrence: 2, value: '1' },
          { parameterName: 'Number of grain orientations for phase', occurrence: 3, value: '1' },
          { parameterName: 'Grid spacing', occurrence: 1, value: '1.0D-7' },
        ],
      },
    };

    const draft = createBlankManualSimulationParameterDraftFromTemplate(manualTemplate);
    expect(draft.parameters).toEqual([
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 1, value: '1' },
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 2, value: '5' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 1, value: '1' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 2, value: '10' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 3, value: '20' },
      { parameterName: 'Grid spacing', occurrence: 1, value: '1.0D-6' },
    ]);
    expect(buildReplaceManualSimulationParametersBody(draft)?.parameters).toEqual([
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 1, value: '1' },
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 2, value: '5' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 1, value: '1' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 2, value: '10' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 3, value: '20' },
      { parameterName: 'Grid spacing', occurrence: 1, value: '1.0D-6' },
    ]);
    expect(matchesManualInputTemplate({
      ...draft,
      inputTemplateVersion: manualTemplate.inputTemplateVersion,
    }, manualTemplate)).toBe(true);
  });

  it('does not build a manual PUT until the required template selection is present', () => {
    expect(
      buildReplaceManualSimulationParametersBody(createManualSimulationParameterDraft(dictionary)),
    ).toBeNull();
  });

  it('preserves exact runtime literals and strips trace-only inputName fields from PUT payloads', () => {
    const params = createManualSimulationParameterDraftFromTemplate(template);
    params.parameters[0] = {
      ...params.parameters[0],
      inputName: 'COOLRATE',
    } as never;

    expect(buildReplaceManualSimulationParametersBody(params)).toEqual({
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: 'template-v1',
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
        { parameterName: 'Phase', occurrence: 2, value: null },
      ],
    });
  });

  it('normalizes only alloy weight fractions at the outbound PUT boundary', () => {
    const params = createManualSimulationParameterDraftFromTemplate(template);
    params.parameters.push(
      { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '0.5%' },
      { parameterName: 'Weight fraction of alloy element', occurrence: 2, value: '7e-2' },
    );

    expect(buildReplaceManualSimulationParametersBody(params)?.parameters).toEqual([
      { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
      { parameterName: 'Phase', occurrence: 2, value: null },
      { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '5.0D-03' },
      { parameterName: 'Weight fraction of alloy element', occurrence: 2, value: '7.0D-02' },
    ]);
  });

  it('expands a legacy comma-delimited composition before the outbound PUT', () => {
    const params = createManualSimulationParameterDraftFromTemplate(template);
    params.parameters.push(
      {
        parameterName: 'Weight fraction of alloy element',
        occurrence: 1,
        value: '0.07, 0.5%',
      },
    );

    expect(buildReplaceManualSimulationParametersBody(params)?.parameters).toEqual([
      { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
      { parameterName: 'Phase', occurrence: 2, value: null },
      { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '7.0D-02' },
      { parameterName: 'Weight fraction of alloy element', occurrence: 2, value: '5.0D-03' },
    ]);
  });

  it('does not build an outbound PUT for an invalid alloy composition', () => {
    const params = createManualSimulationParameterDraftFromTemplate(template);
    params.parameters.push(
      { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '5' },
    );

    expect(buildReplaceManualSimulationParametersBody(params)).toBeNull();
  });

  it('requires an explicitly selected phase list to start with LIQUID:L and Matrix PH1', () => {
    const params = createManualSimulationParameterDraftFromTemplate(template);
    params.parameters = [
      { parameterName: 'Phase', occurrence: 1, value: 'FCC_A1' },
      { parameterName: 'Phase', occurrence: 2, value: 'LIQUID:L' },
      { parameterName: 'Initial matrix phase', occurrence: 1, value: 'PH2' },
    ];

    expect(getLiquidMatrixParameterError(params)).toMatch(/PH1.*LIQUID:L/);
    expect(buildReplaceManualSimulationParametersBody(params)).toBeNull();

    params.parameters = [
      { parameterName: 'Phase', occurrence: 1, value: 'LIQUID:L' },
      { parameterName: 'Phase', occurrence: 2, value: 'FCC_A1' },
      { parameterName: 'Initial matrix phase', occurrence: 1, value: 'PH1' },
    ];
    expect(getLiquidMatrixParameterError(params)).toBeNull();
    expect(buildReplaceManualSimulationParametersBody(params)).not.toBeNull();
  });

  it('validates the liquid matrix invariant in rendered input text', () => {
    expect(getLiquidMatrixPreviewError(`
      PH1=LiqUID:L ! This should be initial matrix phase
      PH2=FCC_A1
      Matrix=PH1 ! Matrix phase in initial state
    `)).toBeNull();
    expect(getLiquidMatrixPreviewError('PH1=FCC_A1\nMatrix=PH1')).toMatch(/PH1.*LIQUID:L/);
    expect(getLiquidMatrixPreviewError('PH1=LIQUID:L\nMatrix=PH2')).toMatch(/Matrix.*PH1/);
  });

  it('validates the actual Lab request JSON returned by input-preview', () => {
    const createPreview = (phaseOne: string, matrixPhase: string) => JSON.stringify({
      simulation_name: 'Al-Si test',
      parameters: [
        { parameter_name: 'Initial matrix phase', occurrence: 1, value: matrixPhase },
        { parameter_name: 'Number of phases', occurrence: 1, value: '2' },
        { parameter_name: 'Phase', occurrence: 1, value: phaseOne },
        { parameter_name: 'Phase', occurrence: 2, value: 'FCC_A1' },
      ],
    });

    expect(getLiquidMatrixPreviewError(createPreview('LIQUID:L', 'PH1'))).toBeNull();
    expect(getLiquidMatrixPreviewError(createPreview('FCC_A1', 'PH1'))).toMatch(
      /Lab 요청.*PH1.*LIQUID:L/,
    );
    expect(getLiquidMatrixPreviewError(createPreview('LIQUID:L', 'PH2'))).toMatch(
      /Lab 요청.*Initial matrix phase.*PH1/,
    );
  });

  it('hydrates a source-independent canonical Lab dictionary snapshot and keeps values uncoerced', () => {
    const snapshot = {
      contract: 'lab_parameter_dictionary_v1',
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: null,
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
        { parameterName: 'Phase', occurrence: 2, value: null },
      ],
    } as const;

    expect(getEditableCanonicalSimulationParameters(snapshot)).toEqual({
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: null,
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
        { parameterName: 'Phase', occurrence: 2, value: null },
      ],
    });
    expect(getEditableCanonicalSimulationParameters({ contract: { kind: 'typed' } })).toBeNull();
    expect(getEditableCanonicalSimulationParameters({
      ...snapshot,
      parameters: [{ parameterName: '', occurrence: 0, value: '5.0E+00' }],
    })).toBeNull();
  });

  it('rejects non-exact canonical shapes and duplicate public identities', () => {
    const snapshot = {
      contract: 'lab_parameter_dictionary_v1',
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: null,
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        { parameterName: 'Phase', occurrence: 1, value: 'Al' },
        { parameterName: 'Phase', occurrence: 1, value: 'Si' },
      ],
    } as const;

    expect(getEditableCanonicalSimulationParameters(snapshot)).toBeNull();
    expect(getEditableCanonicalSimulationParameters({
      ...snapshot,
      extra: 'not-in-contract',
    })).toBeNull();
    expect(getEditableCanonicalSimulationParameters({
      ...snapshot,
      parameters: [{ ...snapshot.parameters[0], inputName: 'PHASE' }],
    })).toBeNull();
  });

  it('uses parameterName and occurrence together as the public identity', () => {
    expect(getManualParameterIdentityKey({ parameterName: 'Phase', occurrence: 1 }))
      .not.toBe(getManualParameterIdentityKey({ parameterName: 'Phase', occurrence: 2 }));
  });

  it('restores a selected-template draft only when its current template precondition matches', () => {
    const params = createManualSimulationParameterDraftFromTemplate(template);

    expect(matchesManualInputTemplate(params, template)).toBe(true);
    expect(matchesManualInputTemplate({
      ...params,
      inputTemplateVersion: 'template-v0',
    }, template)).toBe(false);
    expect(matchesManualInputTemplate({
      ...params,
      parameters: [{ parameterName: 'Phase', occurrence: 2, value: null }],
    }, template)).toBe(false);
  });
});
