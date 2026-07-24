import type { SimulationParametersDto } from '@/lib/api/sharedTypes';
import { isLabSimulationParameterKey } from '@/lib/api/labSimulationParameterCatalog';
import type { UpdateSimulationBody } from '@/lib/api/simulations';

import type { EditableSimulationParameters } from './workflowTypes';

const MANAGED_CATALOG_PARAMETER_KEYS = new Set([
  'COOLRATE',
  'IMORI',
  'JMORI',
  'KMORI',
]);

const GRID_PARAMETER_KEYS = ['IMORI', 'JMORI', 'KMORI'] as const;

function getExplicitExtraParameters(
  values: EditableSimulationParameters['extraParameters'],
): SimulationParametersDto {
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => (
      isLabSimulationParameterKey(key)
      && !MANAGED_CATALOG_PARAMETER_KEYS.has(key)
      && value !== null
      && !(typeof value === 'string' && value.trim() === '')
      && !(Array.isArray(value) && value.length === 0)
      && !(
        typeof value === 'object'
        && !Array.isArray(value)
        && Object.keys(value).length === 0
      )
    )),
  );
}

export function createManualSimulationParameterDraft(): EditableSimulationParameters {
  return {
    alloySystem: '',
    inputTemplate: '',
    composition: {
      solvent: '',
      solutes: {},
    },
    gridSize: [null, null, null],
    coolingRate: null,
    dimension: '',
    simulationType: '',
    extraParameters: {},
  };
}

export function buildUpdateSimulationBody(
  params: EditableSimulationParameters,
): UpdateSimulationBody {
  const solvent = params.composition.solvent.trim();
  const solutes = Object.fromEntries(
    Object.entries(params.composition.solutes)
      .filter(([element]) => element.trim())
      .map(([element, value]) => [element.trim(), value]),
  );
  const parameters: SimulationParametersDto = {
    simulationType: params.simulationType || undefined,
    alloySystem: params.alloySystem || undefined,
    ...(params.inputTemplate ? { inputTemplate: params.inputTemplate } : {}),
    ...(solvent ? { composition: { solvent, solutes } } : {}),
    ...getExplicitExtraParameters(params.extraParameters),
  };

  if (
    typeof params.coolingRate === 'number'
    && Number.isFinite(params.coolingRate)
    && params.coolingRate > 0
  ) {
    parameters.COOLRATE = params.coolingRate;
  }
  if (params.dimension.trim()) {
    parameters.dimension = params.dimension;
  }
  params.gridSize.forEach((value, index) => {
    if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
      parameters[GRID_PARAMETER_KEYS[index]] = value;
    }
  });

  return {
    parameters,
  };
}
