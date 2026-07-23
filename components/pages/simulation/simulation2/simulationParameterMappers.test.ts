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
    composition: {
      solvent: 'Al',
      solutes: { Si: 10 },
    },
    gridSize: [500, 1, 500],
    coolingRate: 5,
    dimension: '2D',
    simulationType: 'directional_solidification',
    extraParameters: {
      phases: ['LIQUID', 'ALPHA'],
      mpiPartition: [1, 2, 1],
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
      gridSize: [500, 1, 500],
      coolingRate: 5,
      dimension: '2D',
      simulationType: '',
      extraParameters: {},
    });
  });

  it('builds the update simulation body without changing the existing wire shape', () => {
    expect(buildUpdateSimulationBody(createEditableParameters())).toEqual({
      parameters: {
        simulationType: 'directional_solidification',
        alloySystem: 'Al-Si',
        composition: {
          solvent: 'Al',
          solutes: { Si: 10 },
        },
        coolingRate: 5,
        dimension: '2D',
        gridSize: [500, 1, 500],
        phases: ['LIQUID', 'ALPHA'],
        mpiPartition: [1, 2, 1],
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
});
