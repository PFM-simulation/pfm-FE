import { describe, expect, it } from 'vitest';

import {
  extractLabSimulationParameterKeyFromValidationPath,
  getLabSimulationParameterCategory,
  getLabSimulationParameterDefinition,
  isLabSimulationParameterCategory,
  isLabSimulationParameterCategoryId,
  isLabSimulationParameterDefinition,
  isLabSimulationParameterKey,
  LAB_SIMULATION_PARAMETER_CATEGORIES,
  LAB_SIMULATION_PARAMETER_DEFINITIONS,
} from './labSimulationParameterCatalog';

const EXPECTED_CATEGORY_KEYS = [
  {
    id: 'elements-composition',
    label: 'Elements & Composition',
    keys: ['nABT', 'AB1', 'AB2', 'WFi'],
  },
  {
    id: 'phases',
    label: 'Phases',
    keys: ['nPHAT', 'PH1', 'PH2', 'PH3', 'Matrix', 'Primary'],
  },
  {
    id: 'grains',
    label: 'Grains',
    keys: [
      'NG1',
      'NG2',
      'NG3',
      'CYCLE1',
      'CYCLE2',
      'CYCLE3',
      'THETA1_X1',
      'THETA1_Y1',
      'THETA1_Z1',
      'THETA2_X1',
      'THETA2_Y1',
      'THETA2_Z1',
      'THETA3_X1',
      'THETA3_Y1',
      'THETA3_Z1',
    ],
  },
  {
    id: 'nucleation',
    label: 'Nucleation',
    keys: [
      'IRAD',
      'IWALL',
      'JWALL',
      'KWALL',
      'NUCL_BAN_RADIUS',
      'NUCL_BAN_RADIUS_PHi',
      'NPERIOD',
      'NPERIOD_PHi',
      'CRITDF',
      'CRITDF_PHi',
      'TUNDER',
      'NUCL_STEPS_FNAME_PHi',
      'HETERO_NUCL_SPOT_SWITCH',
      'HETERO_NUCL_PLANE',
      'HETERO_NUCL_SPACING',
      'HETERO_NUCL_POSITION_SHIFT',
      'HETERO_NUCL_RADIUS',
      'HETERO_NUCL_CRITDF_FACTOR',
      'TERMINATION_MATRIX_FRACTION',
      'ANTITRAPPING_PHi',
    ],
  },
  {
    id: 'process-conditions',
    label: 'Process Conditions',
    keys: [
      'TSTART',
      'COOLRATE',
      'TEMGRAD',
      'TEMGRADX',
      'TEMGRADY',
      'TEMGRADZ',
      'LATENT_HEAT_SWITCH',
      'LATENT_HEAT_MODE',
      'LATENT_HEAR_FACTOR',
      'TEMP_PROFILE_FILE',
      'TEMP_PROFILE_FORMAT',
      'TEMP_PROFILE_UNIT',
      'TEMP_PROFILE_3_R_RADIUS',
    ],
  },
  {
    id: 'domain-grid',
    label: 'Domain & Grid',
    keys: ['IMORI', 'JMORI', 'KMORI', 'NPX', 'NPY', 'NPZ', 'DXL', 'DYL', 'DZL', 'BCTYPE'],
  },
  {
    id: 'phase-field-parameters',
    label: 'Phase-Field Parameters',
    keys: ['WIDTHINT', 'AAA2', 'SIGMASL', 'SIGMASL_PHi', 'SIGMASS', 'GBMOB', 'CNOISE1', 'TIFACTOR'],
  },
  {
    id: 'anisotropy',
    label: 'Anisotropy',
    keys: [
      'ROT_NOTATION',
      'NFOLD',
      'NFOLD_PHi',
      'EPS2',
      'EPS4',
      'EPS6',
      'EPS111',
      'CUSP111',
      'EPS100',
      'CUSP100',
      'PPG',
      'QQG',
      'EEEPK',
      'PPK',
      'QQK',
      'BMMMU2',
      'BMMMU4',
      'BMMMU6',
      'BMMMU111',
      'BMMMU100',
      'ANISOTROPY_FNAME',
      'MOB_ANISO_FNAME',
      'ANISO_999_MOB_ORDER',
    ],
  },
  {
    id: 'thermodynamics',
    label: 'Thermodynamics',
    keys: ['ITMIN', 'ITMAX', 'NSPA', 'LSTAR'],
  },
  {
    id: 'diffusion',
    label: 'Diffusion',
    keys: [
      'IDIAG',
      'DIFFUSIVITY_FNAME',
      'DIFFUSION_SLOWDOWN_SWITCH',
      'DIFFUSION_SLOWDOWN_TRIGGER_PHASE',
      'DIFFUSION_SLOWDOWN_TRIGGER_MODE',
      'DIFFUSION_SLOWDOWN_TRIGGER_PFRACTION',
      'DIFFUSION_SLOWDOWN_FACTOR',
    ],
  },
  {
    id: 'molar-volumes',
    label: 'Molar Volumes',
    keys: ['Vm_AL', 'Vm_SI', 'VM_Zn', 'VM_Al'],
  },
  {
    id: 'output-configuration',
    label: 'Output Configuration',
    keys: [
      'M_BASIC',
      'M_GRAPHIC',
      'M_MEMORY',
      'OUTPUT_VTK',
      'VTK_DATA_LIST',
      'VTK_LENGTH_UNIT',
      'VTK_TIME_UNIT',
      'VTK_FLOAT_FORMAT',
      'OUTPUT_VTK_DBG',
      'OUTPUT_RAW',
      'RAW_DATA_LIST',
      'OUTPUT_GA',
      'OUTPUT_PPM_IMAGE',
      'PPM_IMAGE_DATA_LIST',
      'EBSD_VIEW_DIRECTION',
      'GB_MISORI_THRESHOLD',
      'PERF_MONITOR',
      'M_PERF',
      'PERF_DISPLAY_MODE',
    ],
  },
] as const;

function getKeysForLabel(label: string): string[] {
  return LAB_SIMULATION_PARAMETER_DEFINITIONS
    .filter(definition => definition.label === label)
    .map(definition => definition.key);
}

describe('Lab simulation parameter catalog', () => {
  it('preserves all category, key, and flattened-definition ordering', () => {
    expect(
      LAB_SIMULATION_PARAMETER_CATEGORIES.map(category => ({
        id: category.id,
        label: category.label,
        keys: category.parameters.map(parameter => parameter.key),
      })),
    ).toEqual(EXPECTED_CATEGORY_KEYS);

    const expectedKeys = EXPECTED_CATEGORY_KEYS.flatMap(category => category.keys);
    const actualKeys = LAB_SIMULATION_PARAMETER_DEFINITIONS.map(definition => definition.key);

    expect(LAB_SIMULATION_PARAMETER_CATEGORIES).toHaveLength(12);
    expect(actualKeys).toHaveLength(133);
    expect(actualKeys).toEqual(expectedKeys);
    expect(new Set(actualKeys)).toHaveProperty('size', 133);
  });

  it('keeps literal spellings instead of correcting or expanding pattern-like keys', () => {
    expect(isLabSimulationParameterKey('WFi')).toBe(true);
    expect(isLabSimulationParameterKey('WF1')).toBe(false);
    expect(isLabSimulationParameterKey('NUCL_BAN_RADIUS_PHi')).toBe(true);
    expect(isLabSimulationParameterKey('NUCL_BAN_RADIUS_PH1')).toBe(false);
    expect(isLabSimulationParameterKey('LATENT_HEAR_FACTOR')).toBe(true);
    expect(isLabSimulationParameterKey('LATENT_HEAT_FACTOR')).toBe(false);
    expect(getLabSimulationParameterDefinition('LATENT_HEAR_FACTOR')).toMatchObject({
      categoryLabel: 'Process Conditions',
      label: 'Latent heat scaling factor',
    });
  });

  it('preserves duplicate labels as separate exact key identities', () => {
    expect(getKeysForLabel('Alloy element')).toEqual(['AB1', 'AB2']);
    expect(getKeysForLabel('Phase')).toEqual(['PH1', 'PH2', 'PH3']);
    expect(getKeysForLabel('Six-fold interface energy anisotropy coefficient'))
      .toEqual(['PPG', 'QQG']);
    expect(getKeysForLabel('Six-fold interface kinetic anisotropy coefficient'))
      .toEqual(['PPK', 'QQK']);
    expect(getKeysForLabel('Molar volume of Al')).toEqual(['Vm_AL', 'VM_Al']);
  });

  it('keeps case-sensitive molar-volume keys independent', () => {
    const lowerPrefixDefinition = getLabSimulationParameterDefinition('Vm_AL');
    const upperPrefixDefinition = getLabSimulationParameterDefinition('VM_Al');

    expect(lowerPrefixDefinition).not.toBeNull();
    expect(upperPrefixDefinition).not.toBeNull();
    expect(lowerPrefixDefinition).not.toBe(upperPrefixDefinition);
    expect(lowerPrefixDefinition?.key).toBe('Vm_AL');
    expect(upperPrefixDefinition?.key).toBe('VM_Al');
    expect(isLabSimulationParameterKey('vm_al')).toBe(false);
    expect(isLabSimulationParameterKey('VM_AL')).toBe(false);
  });

  it('provides guarded category and definition lookups', () => {
    const category = getLabSimulationParameterCategory('domain-grid');
    const definition = getLabSimulationParameterDefinition('IMORI');

    expect(isLabSimulationParameterCategoryId('domain-grid')).toBe(true);
    expect(isLabSimulationParameterCategoryId('Domain & Grid')).toBe(false);
    expect(category?.label).toBe('Domain & Grid');
    expect(category && isLabSimulationParameterCategory(category)).toBe(true);
    expect(definition).toEqual({
      categoryId: 'domain-grid',
      categoryLabel: 'Domain & Grid',
      key: 'IMORI',
      label: 'Number of grid points in X direction',
    });
    expect(definition && isLabSimulationParameterDefinition(definition)).toBe(true);
    expect(getLabSimulationParameterCategory('DOMAIN-GRID')).toBeNull();
    expect(getLabSimulationParameterDefinition('imori')).toBeNull();
  });

  it('extracts exact catalog keys from dotted validation paths without normalization', () => {
    expect(
      extractLabSimulationParameterKeyFromValidationPath('body.parameters.NUCL_BAN_RADIUS'),
    ).toBe('NUCL_BAN_RADIUS');
    expect(
      extractLabSimulationParameterKeyFromValidationPath('body.parameters.WFi.0'),
    ).toBe('WFi');
    expect(
      extractLabSimulationParameterKeyFromValidationPath('parameters.Vm_AL'),
    ).toBe('Vm_AL');
    expect(
      extractLabSimulationParameterKeyFromValidationPath('body.parameters.VM_Al'),
    ).toBe('VM_Al');
    expect(
      extractLabSimulationParameterKeyFromValidationPath('body.parameters.VTK_DATA_LIST.Vm_AL'),
    ).toBe('VTK_DATA_LIST');
    expect(extractLabSimulationParameterKeyFromValidationPath('Vm_AL')).toBe('Vm_AL');

    expect(
      extractLabSimulationParameterKeyFromValidationPath('body.parameters.nucl_ban_radius'),
    ).toBeNull();
    expect(
      extractLabSimulationParameterKeyFromValidationPath('body.parameters.vm_al'),
    ).toBeNull();
    expect(
      extractLabSimulationParameterKeyFromValidationPath('body.parameters.VM_AL'),
    ).toBeNull();
    expect(extractLabSimulationParameterKeyFromValidationPath(null)).toBeNull();
  });
});
