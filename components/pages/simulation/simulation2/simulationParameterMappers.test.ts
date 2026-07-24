import { describe, expect, it } from 'vitest';

import type { EditableSimulationParameters } from './workflowTypes';
import {
  buildUpdateSimulationBody,
  createManualSimulationParameterDraft,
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
});
