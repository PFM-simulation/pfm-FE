import { describe, expect, it } from 'vitest';

import type { EditableSimulationParameters } from './workflowTypes';
import {
  buildUpdateSimulationBody,
  createManualSimulationParameterDraft,
  normalizeLabSimulationParameterValues,
} from './simulationParameterMappers';

function createEditableParameters(
  values: EditableSimulationParameters['values'] = {},
): EditableSimulationParameters {
  return { values };
}

describe('simulation parameter mappers', () => {
  it('creates a neutral dictionary-only manual draft', () => {
    expect(createManualSimulationParameterDraft()).toEqual({ values: {} });
  });

  it('uses only exact Lab dictionary keys in the PATCH body', () => {
    const values = {
      nABT: 2,
      AB1: 'Al',
      AB2: 'Si',
      WFi: 0.07,
      COOLRATE: 5,
      IMORI: 500,
      NPX: 2,
      contract: { kind: 'typed' },
      simulationType: 'directional_solidification',
      inputTemplate: 'alsi_dendritic',
    } as unknown as EditableSimulationParameters['values'];

    expect(buildUpdateSimulationBody(createEditableParameters(values))).toEqual({
      parameters: {
        nABT: 2,
        AB1: 'Al',
        AB2: 'Si',
        WFi: 0.07,
        COOLRATE: 5,
        IMORI: 500,
        NPX: 2,
      },
    });
  });

  it('omits blank values while preserving case-sensitive dictionary keys', () => {
    const values = {
      Vm_AL: 1,
      VM_Al: 2,
      PH1: '',
      Matrix: '   ',
      OUTPUT_GA: null,
      VTK_DATA_LIST: [],
      TEMP_PROFILE_FILE: {},
    } as unknown as EditableSimulationParameters['values'];

    expect(buildUpdateSimulationBody(createEditableParameters(values))).toEqual({
      parameters: {
        Vm_AL: 1,
        VM_Al: 2,
      },
    });
  });

  it('sends null when an entirely empty partial draft has no dictionary values', () => {
    expect(buildUpdateSimulationBody(createManualSimulationParameterDraft())).toEqual({
      parameters: null,
    });
  });

  it('sends null when every legacy value is incompatible with the dictionary', () => {
    const values = {
      contract: { kind: 'typed' },
      inputTemplate: 'alsi_dendritic',
      simulationType: 'directional_solidification',
      unknownParameter: 42,
    } as unknown as EditableSimulationParameters['values'];

    expect(buildUpdateSimulationBody(createEditableParameters(values))).toEqual({
      parameters: null,
    });
  });

  it('converts supported legacy typed values and discards unknown values', () => {
    expect(normalizeLabSimulationParameterValues({
      inputTemplate: 'alsi_dendritic',
      simulationType: 'directional_solidification',
      alloySystem: 'Al-Si',
      dimension: '2D',
      contract: { kind: 'typed' },
      composition: {
        solvent: 'Al',
        solutes: { Si: 0.07, Mg: 0.01 },
      },
      coolingRate: 5,
      gridSize: [500, 1, 500],
      mpiPartition: [2, 1, 4],
      matrixPhase: 'LIQUID',
      primaryPhase: 'FCC_A1',
      nucleationUndercooling: 10,
      extraParameters: {
        TSTART: 900,
        unknownParameter: 42,
      },
    })).toEqual({
      nABT: 2,
      AB1: 'Al',
      AB2: 'Si',
      WFi: 0.07,
      COOLRATE: 5,
      IMORI: 500,
      JMORI: 1,
      KMORI: 500,
      NPX: 2,
      NPY: 1,
      NPZ: 4,
      Matrix: 'LIQUID',
      Primary: 'FCC_A1',
      TUNDER: 10,
      TSTART: 900,
    });
  });

  it('keeps exact current keys ahead of converted legacy values', () => {
    expect(normalizeLabSimulationParameterValues({
      COOLRATE: 20,
      coolingRate: 5,
      IMORI: 256,
      gridSize: [500, 500, 500],
      Matrix: 'CURRENT',
      matrixPhase: 'LEGACY',
      values: {
        NPX: 8,
      },
      mpiPartition: [2, 2, 2],
    })).toEqual({
      COOLRATE: 20,
      IMORI: 256,
      Matrix: 'CURRENT',
      NPX: 8,
      JMORI: 500,
      KMORI: 500,
      NPY: 2,
      NPZ: 2,
    });
  });
});
