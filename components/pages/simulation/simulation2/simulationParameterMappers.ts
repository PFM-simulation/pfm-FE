import type {
  ManualSimulationAlloyType,
  ManualSimulationParameterValue,
  ReplaceManualSimulationParametersBody,
  SimulationInputTemplateDetail,
  SimulationParameterDictionary,
} from '@/lib/api/simulations';
import type { SimulationParametersDto } from '@/lib/api/sharedTypes';

import type { EditableSimulationParameters } from './workflowTypes';
import {
  createManualParameterDefaultDraftParameters,
} from './manualParameterDefaults';
import {
  expandLegacyWeightFractionValues,
  normalizeWeightFractionLiteral,
  validateWeightFractionLiterals,
} from './parameterNumericDraft';

const ALLOY_COMPOSITION_PARAMETER = 'Weight fraction of alloy element';
const PHASE_PARAMETER = 'Phase';
const MATRIX_PHASE_PARAMETER = 'Initial matrix phase';
const REQUIRED_LIQUID_PHASE = 'LIQUID:L';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isManualSimulationAlloyType(value: unknown): value is ManualSimulationAlloyType {
  return value === 'aluminum' || value === 'ndfeb';
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function hasExactKeys(value: Record<string, unknown>, expectedKeys: readonly string[]): boolean {
  const actualKeys = Object.keys(value);
  return actualKeys.length === expectedKeys.length
    && expectedKeys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}

function isManualParameterValue(value: unknown): value is ManualSimulationParameterValue {
  if (!isRecord(value)) return false;

  return (
    hasExactKeys(value, ['parameterName', 'occurrence', 'value'])
    && typeof value.parameterName === 'string'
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
 *
 * Display-only: do not use this as an editing baseline or PUT payload. The
 * API server's merge baseline is `null` (dictionary skeleton), not the
 * template default literal — sending the default literal for an untouched
 * row makes it a "non-null request value" that overwrites any preserved
 * legacy value at that identity. Use `createBlankManualSimulationParameterDraftFromTemplate`
 * for editing baselines instead, and read this template's `requestPayload.parameters`
 * separately when a default value is needed for placeholder/hint display.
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
 * Editing baseline for a selected case. Frontend-owned Manual PFM defaults
 * start as explicit values and determine the occurrence count of their
 * repeated parameters. Every other value starts `null` so an unedited row
 * keeps the case baseline under the API server's
 * `null < legacy < non-null request value` merge rule. `inputTemplateVersion`
 * is nulled because the API server no longer validates it at PUT time.
 */
export function createBlankManualSimulationParameterDraftFromTemplate(
  template: SimulationInputTemplateDetail,
): EditableSimulationParameters {
  const draft = createManualSimulationParameterDraftFromTemplate(template);

  return {
    ...draft,
    inputTemplateVersion: null,
    parameters: createManualParameterDefaultDraftParameters(draft.parameters),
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
  const expectedParameters = createManualParameterDefaultDraftParameters(payload.parameters);

  return (
    params.alloyType === payload.alloyType
    && params.inputTemplate === payload.inputTemplate
    && params.inputTemplateVersion === payload.inputTemplateVersion
    && params.parameterDictionaryVersion === payload.parameterDictionaryVersion
    && haveSameManualParameterIdentities(params.parameters, expectedParameters)
  );
}

export function buildReplaceManualSimulationParametersBody(
  params: EditableSimulationParameters,
): ReplaceManualSimulationParametersBody | null {
  if (!params.alloyType || !params.inputTemplate || !params.parameterDictionaryVersion) {
    return null;
  }

  const compositionValues = expandLegacyWeightFractionValues(
    params.parameters
      .filter(parameter => parameter.parameterName === ALLOY_COMPOSITION_PARAMETER)
      .map(parameter => parameter.value),
  );
  if (validateWeightFractionLiterals(compositionValues) !== null) return null;
  if (getLiquidMatrixParameterError(params) !== null) return null;

  const normalizedCompositionParameters = compositionValues.map((value, index) => ({
    parameterName: ALLOY_COMPOSITION_PARAMETER,
    occurrence: index + 1,
    value: value === null ? null : normalizeWeightFractionLiteral(value),
  }));
  let hasInsertedCompositionParameters = false;

  return {
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion,
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.parameters.flatMap((parameter) => {
      const cloned = cloneManualParameterValue(parameter);
      if (cloned.parameterName !== ALLOY_COMPOSITION_PARAMETER) {
        return [cloned];
      }
      if (hasInsertedCompositionParameters) return [];
      hasInsertedCompositionParameters = true;

      return normalizedCompositionParameters;
    }),
  };
}

export function getLiquidMatrixParameterError(
  params: EditableSimulationParameters,
): string | null {
  const explicitlySelectedPhases = params.parameters.filter(parameter => (
    parameter.parameterName === PHASE_PARAMETER
    && parameter.value !== null
    && parameter.value.trim() !== ''
  ));
  if (explicitlySelectedPhases.length === 0) return null;

  const firstPhase = explicitlySelectedPhases.find(parameter => parameter.occurrence === 1);
  if (firstPhase?.value?.trim().toUpperCase() !== REQUIRED_LIQUID_PHASE) {
    return '첫 번째 상(PH1)은 초기 matrix 상인 LIQUID:L이어야 합니다.';
  }

  const matrixPhase = params.parameters.find(
    parameter => parameter.parameterName === MATRIX_PHASE_PARAMETER,
  );
  if (matrixPhase?.value?.trim().toUpperCase() !== 'PH1') {
    return 'Initial matrix phase는 LIQUID:L을 가리키는 PH1이어야 합니다.';
  }
  return null;
}

export function getLiquidMatrixPreviewError(content: string): string | null {
  let parsedPreview: unknown = null;
  try {
    parsedPreview = JSON.parse(content) as unknown;
  } catch {
    // A rendered AA_PFM input is plain text, so validate its assignments below.
  }

  if (isRecord(parsedPreview) && Array.isArray(parsedPreview.parameters)) {
    const parameters = parsedPreview.parameters.filter(isRecord);
    const phaseOne = parameters.find(parameter => (
      parameter.parameter_name === PHASE_PARAMETER
      && parameter.occurrence === 1
    ));
    const matrixPhase = parameters.find(
      parameter => parameter.parameter_name === MATRIX_PHASE_PARAMETER,
    );
    if (
      typeof phaseOne?.value !== 'string'
      || phaseOne.value.trim().toUpperCase() !== REQUIRED_LIQUID_PHASE
    ) {
      return '생성된 Lab 요청의 첫 번째 상(PH1)이 LIQUID:L이 아니어서 실행할 수 없습니다.';
    }
    if (
      typeof matrixPhase?.value !== 'string'
      || matrixPhase.value.trim().toUpperCase() !== 'PH1'
    ) {
      return '생성된 Lab 요청의 Initial matrix phase가 PH1을 가리키지 않아 실행할 수 없습니다.';
    }
    return null;
  }

  const assignments = new Map<string, string>();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split('!', 1)[0];
    const match = /^\s*(PH1|MATRIX)\s*=\s*([^\s]+)\s*$/i.exec(line);
    if (match) assignments.set(match[1].toUpperCase(), match[2].toUpperCase());
  }

  if (assignments.get('PH1') !== REQUIRED_LIQUID_PHASE) {
    return '생성된 input.txt의 PH1이 LIQUID:L이 아니어서 실행할 수 없습니다.';
  }
  if (assignments.get('MATRIX') !== 'PH1') {
    return '생성된 input.txt의 Matrix가 PH1을 가리키지 않아 실행할 수 없습니다.';
  }
  return null;
}

/**
 * Detail reads preserve legacy data untouched. A current canonical contract
 * can be hydrated regardless of whether manual PUT or validated LLM output
 * persisted it.
 */
export function getEditableCanonicalSimulationParameters(
  parameters: SimulationParametersDto,
): EditableSimulationParameters | null {
  const alloyType = parameters.alloyType;
  const inputTemplate = parameters.inputTemplate;
  const inputTemplateVersion = parameters.inputTemplateVersion;
  const parameterDictionaryVersion = parameters.parameterDictionaryVersion;
  const manualParameters = parameters.parameters;

  if (
    !hasExactKeys(parameters, [
      'contract',
      'alloyType',
      'inputTemplate',
      'inputTemplateVersion',
      'parameterDictionaryVersion',
      'parameters',
    ])
    || parameters.contract !== 'lab_parameter_dictionary_v1'
    || !isManualSimulationAlloyType(alloyType)
    || typeof inputTemplate !== 'string'
    || inputTemplate.length === 0
    || typeof parameterDictionaryVersion !== 'string'
    || parameterDictionaryVersion.length === 0
    || !Array.isArray(manualParameters)
    || !manualParameters.every(isManualParameterValue)
    || !isNullableString(inputTemplateVersion)
  ) {
    return null;
  }

  const parameterIdentities = manualParameters.map(getManualParameterIdentityKey);
  if (new Set(parameterIdentities).size !== parameterIdentities.length) return null;

  return {
    alloyType,
    inputTemplate,
    inputTemplateVersion,
    parameterDictionaryVersion,
    parameters: manualParameters.map(cloneManualParameterValue),
  };
}

/** @deprecated Use getEditableCanonicalSimulationParameters. */
export const getEditableManualSimulationParameters = getEditableCanonicalSimulationParameters;
