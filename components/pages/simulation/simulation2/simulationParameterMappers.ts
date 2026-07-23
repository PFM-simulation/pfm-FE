import type { UpdateSimulationBody } from '@/lib/api/simulations';

import type { EditableSimulationParameters } from './workflowTypes';

export function createManualSimulationParameterDraft(): EditableSimulationParameters {
  return {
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
  };
}

export function buildUpdateSimulationBody(
  params: EditableSimulationParameters,
): UpdateSimulationBody {
  return {
    parameters: {
      simulationType: params.simulationType || undefined,
      alloySystem: params.alloySystem || undefined,
      composition: params.composition,
      coolingRate: params.coolingRate,
      dimension: params.dimension,
      gridSize: params.gridSize,
      ...params.extraParameters,
    },
  };
}
