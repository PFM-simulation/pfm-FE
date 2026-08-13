import { describe, expect, it } from 'vitest';

import {
  createManualParameterDisplayDefaults,
  MANUAL_PARAMETER_DEFAULTS,
} from './manualParameterDefaults';

describe('Manual PFM frontend defaults', () => {
  it('contains the approved manual parameter literals', () => {
    expect(Object.fromEntries(MANUAL_PARAMETER_DEFAULTS)).toEqual({
      'Number of nucleation cycles for phase': ['1', '5'],
      'Number of grain orientations for phase': ['1', '10', '20'],
      'Heterogeneous nucleation site position shift': ['25'],
      'Heterogeneous nucleation site spacing': ['10.0D-6'],
      'Heterogeneous nucleation site control switch': ['ON'],
      'Nucleation check interval': ['1000'],
      'Nucleation check interval for phase': ['100'],
      'Default nucleation exclusion radius': ['2'],
      'Nucleation exclusion radius for phase': ['2', '2'],
      'Temperature gradient in X direction': ['0.0D0'],
      'Number of grid points in X direction': ['100'],
      'Number of grid points in Z direction': ['100'],
      'Number of MPI partitions in Z direction': ['1'],
      'Field data output interval': ['1000'],
      'Integrated data output interval': ['1000'],
      'Grid spacing': ['1.0D-6'],
    });
  });

  it('removes obsolete trailing occurrences from displayed case defaults', () => {
    expect(createManualParameterDisplayDefaults([
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 1, value: '1' },
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 2, value: '1' },
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 3, value: '1000' },
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 4, value: '1000' },
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 5, value: '1000' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 1, value: '1' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 2, value: '1' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 3, value: '1' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 4, value: '1' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 5, value: '1' },
    ])).toEqual([
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 1, value: '1' },
      { parameterName: 'Number of nucleation cycles for phase', occurrence: 2, value: '5' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 1, value: '1' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 2, value: '10' },
      { parameterName: 'Number of grain orientations for phase', occurrence: 3, value: '20' },
    ]);
  });
});
