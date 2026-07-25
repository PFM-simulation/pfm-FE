import type {
  ManualSimulationAlloyType,
  ManualSimulationParameterValue,
  ReplaceManualSimulationParametersBody,
  SimulationInputTemplateDetail,
  SimulationParameterDictionary,
} from '@/lib/api/simulations';
import type { SimulationParametersDto } from '@/lib/api/sharedTypes';

import type { EditableSimulationParameters } from './workflowTypes';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isManualSimulationAlloyType(value: unknown): value is ManualSimulationAlloyType {
  return value === 'aluminum' || value === 'ndfeb';
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isManualParameterValue(value: unknown): value is ManualSimulationParameterValue {
  if (!isRecord(value)) return false;

  return (
    typeof value.parameterName === 'string'
    && value.parameterName.length > 0
    && Number.isInteger(value.occurrence)
    && (value.occurrence as number) >= 1
    && (typeof value.value === 'string' || value.value === null)
  );
}

function cloneManualParameterValue(
  parameter: ManualSimulationParameterValue,
): ManualSimulationParameterValue {
  return {
    parameterName: parameter.parameterName,
    occurrence: parameter.occurrence,
    value: parameter.value,
  };
}

export function getManualParameterIdentityKey(
  parameter: Pick<ManualSimulationParameterValue, 'parameterName' | 'occurrence'>,
): string {
  return `${parameter.parameterName}\u0000${parameter.occurrence}`;
}

export function cloneEditableParams(
  params: EditableSimulationParameters,
): EditableSimulationParameters {
  return {
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion,
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.parameters.map(cloneManualParameterValue),
  };
}

export function haveSameManualParameterIdentities(
  left: ManualSimulationParameterValue[],
  right: ManualSimulationParameterValue[],
): boolean {
  return left.length === right.length && left.every((parameter, index) => (
    getManualParameterIdentityKey(parameter) === getManualParameterIdentityKey(right[index])
  ));
}

export function createManualSimulationParameterDraft(
  dictionary: SimulationParameterDictionary,
): EditableSimulationParameters {
  return {
    alloyType: null,
    inputTemplate: null,
    inputTemplateVersion: null,
    parameterDictionaryVersion: dictionary.requestPayload.parameterDictionaryVersion,
    parameters: dictionary.requestPayload.parameters.map(cloneManualParameterValue),
  };
}

/**
 * The template detail is the authority for the selected-case defaults. Its
 * runtime literals are copied exactly; the frontend never parses them.
 */
export function createManualSimulationParameterDraftFromTemplate(
  template: SimulationInputTemplateDetail,
): EditableSimulationParameters {
  return {
    alloyType: template.requestPayload.alloyType,
    inputTemplate: template.requestPayload.inputTemplate,
    inputTemplateVersion: template.requestPayload.inputTemplateVersion,
    parameterDictionaryVersion: template.requestPayload.parameterDictionaryVersion,
    parameters: template.requestPayload.parameters.map(cloneManualParameterValue),
  };
}

/**
 * A locally persisted draft can be restored only when its template precondition
 * and public parameter identities still match the current template detail.
 */
export function matchesManualInputTemplate(
  params: EditableSimulationParameters,
  template: SimulationInputTemplateDetail,
): boolean {
  const payload = template.requestPayload;

  return (
    params.alloyType === payload.alloyType
    && params.inputTemplate === payload.inputTemplate
    && params.inputTemplateVersion === payload.inputTemplateVersion
    && params.parameterDictionaryVersion === payload.parameterDictionaryVersion
    && haveSameManualParameterIdentities(params.parameters, payload.parameters)
  );
}

export function buildReplaceManualSimulationParametersBody(
  params: EditableSimulationParameters,
): ReplaceManualSimulationParametersBody | null {
  if (!params.alloyType || !params.inputTemplate || !params.parameterDictionaryVersion) {
    return null;
  }

  return {
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion,
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.parameters.map(cloneManualParameterValue),
  };
}

/**
 * Detail reads preserve legacy data untouched. Only the current manual
 * contract is safe to hydrate into the editor without a backend PUT.
 */
export function getEditableManualSimulationParameters(
  parameters: SimulationParametersDto,
): EditableSimulationParameters | null {
  const alloyType = parameters.alloyType;
  const inputTemplate = parameters.inputTemplate;
  const inputTemplateVersion = parameters.inputTemplateVersion;
  const parameterDictionaryVersion = parameters.parameterDictionaryVersion;
  const manualParameters = parameters.parameters;

  if (
    parameters.contract !== 'lab_parameter_dictionary_v1'
    || !isManualSimulationAlloyType(alloyType)
    || typeof inputTemplate !== 'string'
    || typeof parameterDictionaryVersion !== 'string'
    || !Array.isArray(manualParameters)
    || !manualParameters.every(isManualParameterValue)
    || !isNullableString(inputTemplateVersion)
  ) {
    return null;
  }

  return {
    alloyType,
    inputTemplate,
    inputTemplateVersion,
    parameterDictionaryVersion,
    parameters: manualParameters.map(cloneManualParameterValue),
  };
}
