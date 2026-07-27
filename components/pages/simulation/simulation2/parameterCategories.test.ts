import { describe, expect, it } from 'vitest';

import {
  groupParametersByCategory,
  PARAMETER_CATEGORY_DEFINITIONS,
} from './parameterCategories';

describe('parameterCategories', () => {
  it('defines the requested twelve categories in document order', () => {
    expect(PARAMETER_CATEGORY_DEFINITIONS.map(category => category.label.en)).toEqual([
      'Elements & Composition',
      'Phases',
      'Grains',
      'Nucleation',
      'Process Conditions',
      'Domain & Grid',
      'Phase-Field Parameters',
      'Anisotropy',
      'Thermodynamics',
      'Diffusion',
      'Molar Volumes',
      'Output Configuration',
    ]);
  });

  it('groups public parameter identities without changing their original indexes or order', () => {
    const parameters = [
      { parameterName: 'Cooling rate', occurrence: 1, value: '6' },
      { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
      { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
      { parameterName: 'VTK output switch', occurrence: 1, value: '1' },
    ];

    const groups = groupParametersByCategory(parameters);

    expect(groups.map(group => group.label.en)).toEqual([
      'Elements & Composition',
      'Process Conditions',
      'Output Configuration',
    ]);
    expect(groups[0].parameters).toEqual([
      { parameter: parameters[1], originalIndex: 1 },
      { parameter: parameters[2], originalIndex: 2 },
    ]);
    expect(groups[1].parameters).toEqual([
      { parameter: parameters[0], originalIndex: 0 },
    ]);
    expect(groups[2].parameters).toEqual([
      { parameter: parameters[3], originalIndex: 3 },
    ]);
  });

  it('keeps future dictionary parameters visible in a conditional fallback group', () => {
    const unknownParameter = {
      parameterName: 'Future Lab parameter',
      occurrence: 1,
      value: null,
    };

    expect(groupParametersByCategory([unknownParameter])).toEqual([
      expect.objectContaining({
        id: 'uncategorized',
        number: null,
        parameters: [{ parameter: unknownParameter, originalIndex: 0 }],
      }),
    ]);
  });
});
