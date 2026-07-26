import { describe, expect, it } from 'vitest';

import type { EditableSimulationParameters } from './workflowTypes';
import {
  buildReplaceManualSimulationParametersBody,
  buildUpdateSimulationBody,
  createManualSimulationParameterDraft,
  createManualSimulationParameterDraftFromTemplate,
  hydrateLlmSimulationParameters,
} from './simulationParameterMappers';

function createEditableParameters(
  overrides: Partial<EditableSimulationParameters> = {},
): EditableSimulationParameters {
  return {
    alloySystem: 'Al-Si',
    inputTemplate: 'alsi_dendritic',
    composition: {
      solvent: 'Al',
      solutes: { Si: 0.07 },
    },
    gridSize: [500, 1, 500],
    coolingRate: 5,
    dimension: '2D',
    simulationType: 'directional_solidification',
    extraParameters: {
      Matrix: 'LIQUID',
      NPX: 1,
      NPY: 2,
      NPZ: 1,
    },
    ...overrides,
  };
}

describe('simulation parameter mappers', () => {
  it('creates a neutral manual draft without guessing scientific inputs', () => {
    expect(createManualSimulationParameterDraft()).toEqual({
      alloySystem: '',
      composition: {
        solvent: '',
        solutes: {},
      },
      inputTemplate: '',
      gridSize: [null, null, null],
      coolingRate: null,
      dimension: '',
      simulationType: '',
      extraParameters: {},
    });
  });

  it('uses exact Lab dictionary keys for runtime parameters', () => {
    expect(buildUpdateSimulationBody(createEditableParameters())).toEqual({
      parameters: {
        simulationType: 'directional_solidification',
        alloySystem: 'Al-Si',
        inputTemplate: 'alsi_dendritic',
        composition: {
          solvent: 'Al',
          solutes: { Si: 0.07 },
        },
        COOLRATE: 5,
        dimension: '2D',
        IMORI: 500,
        JMORI: 1,
        KMORI: 500,
        Matrix: 'LIQUID',
        NPX: 1,
        NPY: 2,
        NPZ: 1,
      },
    });
  });

  it('keeps empty optional string fields as undefined like the previous inline builder', () => {
    expect(
      buildUpdateSimulationBody(createEditableParameters({
        alloySystem: '',
        simulationType: '',
        extraParameters: {},
      })),
    ).toMatchObject({
      parameters: {
        simulationType: undefined,
        alloySystem: undefined,
      },
    });
  });

  it('omits empty runtime overrides so the selected case baseline is preserved', () => {
    expect(
      buildUpdateSimulationBody(createEditableParameters({
        coolingRate: null,
        dimension: '',
        gridSize: [null, null, null],
        extraParameters: {
          PH1: '',
          VTK_DATA_LIST: [],
          Matrix: '   ',
          OUTPUT_GA: null,
          unknownParameter: 42,
        } as unknown as EditableSimulationParameters['extraParameters'],
      })),
    ).toEqual({
      parameters: {
        simulationType: 'directional_solidification',
        alloySystem: 'Al-Si',
        inputTemplate: 'alsi_dendritic',
        composition: {
          solvent: 'Al',
          solutes: { Si: 0.07 },
        },
      },
    });
  });

  it('preserves independently supplied exact grid axes', () => {
    expect(
      buildUpdateSimulationBody(createEditableParameters({
        gridSize: [128, null, 64],
      })).parameters,
    ).toMatchObject({
      IMORI: 128,
      KMORI: 64,
    });
    expect(
      buildUpdateSimulationBody(createEditableParameters({
        gridSize: [128, null, 64],
      })).parameters,
    ).not.toHaveProperty('JMORI');
  });

  it('preserves case-sensitive dictionary keys without passing unknown keys through', () => {
    expect(
      buildUpdateSimulationBody(createEditableParameters({
        extraParameters: {
          Vm_AL: 1,
          VM_Al: 2,
          NUCL_BAN_RADIUS: 3,
          unknownParameter: 4,
        } as unknown as EditableSimulationParameters['extraParameters'],
      })).parameters,
    ).toMatchObject({
      Vm_AL: 1,
      VM_Al: 2,
      NUCL_BAN_RADIUS: 3,
    });
    expect(
      buildUpdateSimulationBody(createEditableParameters({
        extraParameters: {
          unknownParameter: 4,
        } as unknown as EditableSimulationParameters['extraParameters'],
      })).parameters,
    ).not.toHaveProperty('unknownParameter');
  });

  it('omits a neutral blank composition instead of sending an empty physical value', () => {
    expect(
      buildUpdateSimulationBody({
        ...createManualSimulationParameterDraft(),
        inputTemplate: 'alsi_dendritic',
      }),
    ).toEqual({
      parameters: {
        simulationType: undefined,
        alloySystem: undefined,
        inputTemplate: 'alsi_dendritic',
      },
    });
  });

  it('omits every unfilled manual field so a partial draft can be saved', () => {
    expect(
      buildUpdateSimulationBody(createManualSimulationParameterDraft()),
    ).toEqual({
      parameters: {
        simulationType: undefined,
        alloySystem: undefined,
      },
    });
  });

  it('hydrates every documented flat LLM parameter into its individual editor control', () => {
    const hydrated = hydrateLlmSimulationParameters({
      simulationType: 'equiaxed_solidification',
      alloySystem: null,
      composition: null,
      parameters: {
        alloy: 'Al-Si',
        dimension: '3D',
        gridSize: [64, 32, 16],
        mpiPartition: [4, 2, 1],
        coolingRate: 8,
        temperatureRange: {
          initial: 933,
          final: 700,
        },
        interfaceWidth: 4,
        nucleationInterval: 20,
        phases: ['LIQUID', 'FCC_A1'],
        output: {
          graphic_output_period_steps: 25,
        },
      },
    });

    expect(hydrated).toMatchObject({
      alloySystem: 'Al-Si',
      composition: {
        solvent: 'Al',
        solutes: {},
      },
      dimension: '3D',
      gridSize: [64, 32, 16],
      coolingRate: 8,
      simulationType: 'equiaxed_solidification',
      extraParameters: {
        NPX: 4,
        NPY: 2,
        NPZ: 1,
        ITMAX: 933,
        ITMIN: 700,
        WIDTHINT: 4,
        NPERIOD: 20,
        nPHAT: 2,
        PH1: 'LIQUID',
        PH2: 'FCC_A1',
        M_GRAPHIC: 25,
      },
    });
  });

  it('hydrates nested canonical LLM parameters while preserving exact direct Lab values', () => {
    const hydrated = hydrateLlmSimulationParameters({
      simulationType: null,
      alloySystem: null,
      composition: null,
      parameters: {
        alloy_system: 'Nd-Fe-B',
        composition: {
          solvent: 'Nd',
          solutes: {
            Fe: 0.7,
            B: 0.1,
          },
        },
        domain: {
          grid: [80, 40, 20],
          mpi: [2, 2, 1],
        },
        process: {
          cooling_rate: 12,
        },
        thermodynamics: {
          temp_max: 1400,
          temp_min: 900,
        },
        phase_field: {
          interface_width: 5,
        },
        nucleation: {
          check_period: 30,
        },
        output: {
          graphic_interval: 50,
        },
        WIDTHINT: '5.0D0',
      },
    });

    expect(hydrated).toMatchObject({
      alloySystem: 'Nd-Fe-B',
      composition: {
        solvent: 'Nd',
        solutes: {
          Fe: 0.7,
          B: 0.1,
        },
      },
      gridSize: [80, 40, 20],
      coolingRate: 12,
      extraParameters: {
        NPX: 2,
        NPY: 2,
        NPZ: 1,
        ITMAX: 1400,
        ITMIN: 900,
        WIDTHINT: '5.0D0',
        NPERIOD: 30,
        M_GRAPHIC: 50,
      },
    });
  });

  it('copies template runtime literals without parsing and builds an exact PUT body', () => {
    const editable = createManualSimulationParameterDraftFromTemplate({
      inputTemplate: 'alsi_dendritic',
      alloyType: 'aluminum',
      dictionaryVersion: 'dictionary-v1',
      inputTemplateVersion: 'template-v1',
      parameterCount: 2,
      requestPayload: {
        simulationName: null,
        alloyType: 'aluminum',
        inputTemplate: 'alsi_dendritic',
        inputTemplateVersion: 'template-v1',
        parameterDictionaryVersion: 'dictionary-v1',
        parameters: [
          {
            parameterName: 'Cooling rate',
            occurrence: 1,
            value: '1.0D-3',
          },
          {
            parameterName: 'Phase',
            occurrence: 1,
            value: "'LIQUID:L'",
          },
        ],
        mpiNodes: [],
      },
      unmappedInputNames: [],
    });

    expect(buildReplaceManualSimulationParametersBody(editable)).toEqual({
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: 'template-v1',
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        {
          parameterName: 'Cooling rate',
          occurrence: 1,
          value: '1.0D-3',
        },
        {
          parameterName: 'Phase',
          occurrence: 1,
          value: "'LIQUID:L'",
        },
      ],
    });
  });
});
