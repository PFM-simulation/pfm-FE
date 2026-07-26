import type { SimulationParametersDto } from '@/lib/api/sharedTypes';
import { isLabSimulationParameterKey } from '@/lib/api/labSimulationParameterCatalog';
import {
  normalizeSimulationCompositionDto,
  type ManualSimulationAlloyType,
  type ManualSimulationParameterValue,
  type ReplaceManualSimulationParametersBody,
  type SimulationInputTemplateDetail,
  type SimulationParameterDictionary,
  type UpdateSimulationBody,
} from '@/lib/api/simulations';

import type {
  EditableSimulationParameters,
  ManualParameterValue as EditorManualParameterValue,
} from './workflowTypes';

const MANAGED_CATALOG_PARAMETER_KEYS = new Set([
  'COOLRATE',
  'IMORI',
  'JMORI',
  'KMORI',
]);

const GRID_PARAMETER_KEYS = ['IMORI', 'JMORI', 'KMORI'] as const;
const MPI_PARAMETER_KEYS = ['NPX', 'NPY', 'NPZ'] as const;

const LEGACY_CATALOG_PARAMETER_ALIASES = {
  matrixPhase: 'Matrix',
  nucleationUndercooling: 'TUNDER',
  interfaceWidth: 'WIDTHINT',
  nucleationCheckInterval: 'NPERIOD',
  criticalDrivingForce: 'CRITDF',
  tempMin: 'ITMIN',
  tempMax: 'ITMAX',
  thermoCalcInterval: 'NSPA',
} as const;

interface LlmSimulationParameterSource {
  simulationType: string | null;
  alloySystem: string | null;
  composition: unknown;
  parameters: SimulationParametersDto;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isEditorManualParameterValue(
  value: unknown,
): value is EditorManualParameterValue {
  if (
    value === null
    || typeof value === 'string'
    || typeof value === 'number'
    || typeof value === 'boolean'
  ) {
    return typeof value !== 'number' || Number.isFinite(value);
  }
  if (Array.isArray(value)) return value.every(isEditorManualParameterValue);
  if (isRecord(value)) return Object.values(value).every(isEditorManualParameterValue);

  return false;
}

function getRecordValue(
  record: Record<string, unknown>,
  key: string,
): Record<string, unknown> {
  return isRecord(record[key]) ? record[key] : {};
}

function getFirstDefined(...values: unknown[]): unknown {
  return values.find(value => value !== undefined && value !== null);
}

function getString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function getPositiveNumber(value: unknown): number | null {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value)
      : Number.NaN;

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function getPositiveInteger(value: unknown): number | null {
  const parsed = getPositiveNumber(value);
  return parsed !== null && Number.isInteger(parsed) ? parsed : null;
}

function getPositiveIntegerTriplet(
  value: unknown,
): EditableSimulationParameters['gridSize'] {
  if (!Array.isArray(value) || value.length !== 3) return [null, null, null];

  return value.map(getPositiveInteger) as EditableSimulationParameters['gridSize'];
}

function formatElementSymbol(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';

  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1).toLowerCase()}`;
}

function inferSolventFromAlloy(alloySystem: string): string {
  const firstElement = alloySystem.match(/[A-Za-z]{1,2}/)?.[0] ?? '';
  return formatElementSymbol(firstElement);
}

function isManualParameterValue(value: unknown): value is ManualSimulationParameterValue {
  return isRecord(value)
    && typeof value.parameterName === 'string'
    && value.parameterName.length > 0
    && Number.isInteger(value.occurrence)
    && (value.occurrence as number) >= 1
    && (typeof value.value === 'string' || value.value === null);
}

function cloneRuntimeParameter(
  parameter: ManualSimulationParameterValue,
): ManualSimulationParameterValue {
  return {
    parameterName: parameter.parameterName,
    occurrence: parameter.occurrence,
    value: parameter.value,
  };
}

function setExtraParameterIfMissing(
  extraParameters: EditableSimulationParameters['extraParameters'],
  key: keyof EditableSimulationParameters['extraParameters'],
  value: unknown,
): void {
  if (
    extraParameters[key] === undefined
    && isEditorManualParameterValue(value)
  ) {
    extraParameters[key] = value;
  }
}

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

/**
 * Hydrates the documented LLM flat or canonical parameter response into the
 * existing per-field editor view model. Direct Lab keys always win over
 * derived aliases so an exact backend value is never overwritten.
 */
export function hydrateLlmSimulationParameters(
  source: LlmSimulationParameterSource,
): EditableSimulationParameters {
  const parameters = source.parameters;
  const domain = getRecordValue(parameters, 'domain');
  const process = getRecordValue(parameters, 'process');
  const thermodynamics = getRecordValue(parameters, 'thermodynamics');
  const phaseField = getRecordValue(parameters, 'phase_field');
  const nucleation = getRecordValue(parameters, 'nucleation');
  const output = getRecordValue(parameters, 'output');
  const temperatureRange = getRecordValue(parameters, 'temperatureRange');
  const alloySystem = getString(getFirstDefined(
    source.alloySystem,
    parameters.alloySystem,
    parameters.alloy_system,
    parameters.alloy,
  ));
  const composition = normalizeSimulationCompositionDto(
    isRecord(source.composition)
      ? source.composition
      : isRecord(parameters.composition)
        ? parameters.composition
        : null,
    alloySystem,
  ) ?? {
    solvent: inferSolventFromAlloy(alloySystem),
    solutes: {},
  };
  const extraParameters = Object.entries(parameters).reduce<
    EditableSimulationParameters['extraParameters']
  >((result, [key, value]) => {
    if (
      isLabSimulationParameterKey(key)
      && !MANAGED_CATALOG_PARAMETER_KEYS.has(key)
      && isEditorManualParameterValue(value)
    ) {
      result[key] = value;
    }

    return result;
  }, {});

  Object.entries(LEGACY_CATALOG_PARAMETER_ALIASES).forEach(([legacyKey, catalogKey]) => {
    setExtraParameterIfMissing(extraParameters, catalogKey, parameters[legacyKey]);
  });

  const mpiPartition = getFirstDefined(parameters.mpiPartition, domain.mpi);
  if (Array.isArray(mpiPartition)) {
    MPI_PARAMETER_KEYS.forEach((key, index) => {
      setExtraParameterIfMissing(extraParameters, key, mpiPartition[index]);
    });
  }

  setExtraParameterIfMissing(
    extraParameters,
    'ITMAX',
    getFirstDefined(temperatureRange.initial, thermodynamics.temp_max),
  );
  setExtraParameterIfMissing(
    extraParameters,
    'ITMIN',
    getFirstDefined(temperatureRange.final, thermodynamics.temp_min),
  );
  setExtraParameterIfMissing(
    extraParameters,
    'WIDTHINT',
    getFirstDefined(parameters.interfaceWidth, phaseField.interface_width),
  );
  setExtraParameterIfMissing(
    extraParameters,
    'NPERIOD',
    getFirstDefined(parameters.nucleationInterval, nucleation.check_period),
  );
  setExtraParameterIfMissing(
    extraParameters,
    'M_GRAPHIC',
    getFirstDefined(output.graphic_output_period_steps, output.graphic_interval),
  );

  const phases = Array.isArray(parameters.phases) ? parameters.phases : [];
  if (phases.length > 0) {
    setExtraParameterIfMissing(extraParameters, 'nPHAT', phases.length);
    (['PH1', 'PH2', 'PH3'] as const).forEach((key, index) => {
      setExtraParameterIfMissing(extraParameters, key, phases[index]);
    });
  }

  return {
    alloySystem,
    inputTemplate: getString(parameters.inputTemplate),
    composition,
    gridSize: getPositiveIntegerTriplet(
      getFirstDefined(parameters.gridSize, domain.grid),
    ).map((value, index) => (
      getPositiveInteger(parameters[GRID_PARAMETER_KEYS[index]]) ?? value
    )) as EditableSimulationParameters['gridSize'],
    coolingRate: getPositiveNumber(
      getFirstDefined(parameters.COOLRATE, parameters.coolingRate, process.cooling_rate),
    ),
    dimension: getString(parameters.dimension),
    simulationType: getString(
      getFirstDefined(source.simulationType, parameters.simulationType),
    ),
    extraParameters,
  };
}

export function createManualSimulationParameterDraftFromTemplate(
  template: SimulationInputTemplateDetail,
): EditableSimulationParameters {
  return {
    ...createManualSimulationParameterDraft(),
    inputTemplate: template.requestPayload.inputTemplate,
    alloyType: template.requestPayload.alloyType,
    inputTemplateVersion: template.requestPayload.inputTemplateVersion,
    parameterDictionaryVersion: template.requestPayload.parameterDictionaryVersion,
    runtimeParameters: template.requestPayload.parameters.map(cloneRuntimeParameter),
  };
}

export function createManualSimulationParameterDraftFromDictionary(
  dictionary: SimulationParameterDictionary,
): EditableSimulationParameters {
  return {
    ...createManualSimulationParameterDraft(),
    alloyType: null,
    inputTemplateVersion: null,
    parameterDictionaryVersion: dictionary.requestPayload.parameterDictionaryVersion,
    runtimeParameters: dictionary.requestPayload.parameters.map(cloneRuntimeParameter),
  };
}

export function buildReplaceManualSimulationParametersBody(
  params: EditableSimulationParameters,
): ReplaceManualSimulationParametersBody | null {
  if (
    !params.alloyType
    || !params.inputTemplate
    || !params.parameterDictionaryVersion
    || !params.runtimeParameters
  ) {
    return null;
  }

  return {
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion ?? null,
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.runtimeParameters.map(cloneRuntimeParameter),
  };
}

export function getEditableManualSimulationParameters(
  parameters: SimulationParametersDto,
): EditableSimulationParameters | null {
  const alloyType = parameters.alloyType;
  const inputTemplate = parameters.inputTemplate;
  const inputTemplateVersion = parameters.inputTemplateVersion;
  const parameterDictionaryVersion = parameters.parameterDictionaryVersion;
  const runtimeParameters = parameters.parameters;

  if (
    parameters.contract !== 'lab_parameter_dictionary_v1'
    || (alloyType !== 'aluminum' && alloyType !== 'ndfeb')
    || typeof inputTemplate !== 'string'
    || (inputTemplateVersion !== null && typeof inputTemplateVersion !== 'string')
    || typeof parameterDictionaryVersion !== 'string'
    || !Array.isArray(runtimeParameters)
    || !runtimeParameters.every(isManualParameterValue)
  ) {
    return null;
  }

  return {
    ...createManualSimulationParameterDraft(),
    alloyType: alloyType as ManualSimulationAlloyType,
    inputTemplate,
    inputTemplateVersion: inputTemplateVersion as string | null,
    parameterDictionaryVersion,
    runtimeParameters: runtimeParameters.map(cloneRuntimeParameter),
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
