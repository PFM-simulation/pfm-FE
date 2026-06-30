import type { UpdateSimulationBody } from '@/lib/api/simulations';

import type { EditableSimulationParameters } from './workflowTypes';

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
