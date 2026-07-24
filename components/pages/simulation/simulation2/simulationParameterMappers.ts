import type { SimulationParametersDto } from '@/lib/api/sharedTypes';
import type { UpdateSimulationBody } from '@/lib/api/simulations';

import type { EditableSimulationParameters } from './workflowTypes';

const CORE_PARAMETER_KEYS = new Set([
  'simulationType',
  'alloySystem',
  'inputTemplate',
  'composition',
  'coolingRate',
  'dimension',
  'gridSize',
]);

function hasCompleteGridSize(
  value: EditableSimulationParameters['gridSize'],
): value is [number, number, number] {
  return value.every(item => (
    typeof item === 'number'
    && Number.isInteger(item)
    && item > 0
  ));
}

function getExplicitExtraParameters(
  values: EditableSimulationParameters['extraParameters'],
): SimulationParametersDto {
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => (
      !CORE_PARAMETER_KEYS.has(key)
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
    inputTemplate: params.inputTemplate,
    ...(solvent ? { composition: { solvent, solutes } } : {}),
    ...getExplicitExtraParameters(params.extraParameters),
  };

  if (
    typeof params.coolingRate === 'number'
    && Number.isFinite(params.coolingRate)
    && params.coolingRate > 0
  ) {
    parameters.coolingRate = params.coolingRate;
  }
  if (params.dimension.trim()) {
    parameters.dimension = params.dimension;
  }
  if (hasCompleteGridSize(params.gridSize)) {
    parameters.gridSize = params.gridSize;
  }

  return {
    parameters,
  };
}
