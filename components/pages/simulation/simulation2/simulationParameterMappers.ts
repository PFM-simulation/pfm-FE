import type {
  ManualSimulationAlloyType,
  ManualSimulationParameterValue,
  ReplaceManualSimulationParametersBody,
  SimulationInputPayloadConversion,
  SimulationInputPreviewBody,
  SimulationInputTemplateDetail,
  SimulationParameterDictionary,
} from '@/lib/api/simulations';
import type { SimulationParametersDto } from '@/lib/api/sharedTypes';

import type {
  EditableManualParameterValue,
  EditableSimulationParameters,
} from './workflowTypes';
import { getParameterFriendlyName } from './parameterCategories';
import {
  expandLegacyWeightFractionValues,
  normalizeWeightFractionLiteral,
  validateWeightFractionLiterals,
} from './parameterNumericDraft';

const ALLOY_COMPOSITION_PARAMETER = 'Weight fraction of alloy element';
const PHASE_PARAMETER = 'Phase';
const PHASE_COUNT_INPUT_NAME = 'NPHAT';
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
    hasExactKeys(value, ['inputName', 'actualInputName', 'parameterLabel', 'value'])
    && typeof value.inputName === 'string'
    && value.inputName.length > 0
    && typeof value.actualInputName === 'string'
    && value.actualInputName.length > 0
    && value.actualInputName.toUpperCase() === value.inputName
    && (typeof value.parameterLabel === 'string' || value.parameterLabel === null)
    && (typeof value.value === 'string' || value.value === null)
  );
}

function cloneEditableManualParameterValue(
  parameter: EditableManualParameterValue,
): EditableManualParameterValue {
  return { ...parameter };
}

/**
 * The current parameter DB may omit display labels. Keep the editor's
 * presentation categories stable by deriving only the known indexed Lab
 * families from their canonical identity; all other rows keep their label or
 * fall back to the public input name.
 */
export function getManualParameterDisplayName(
  parameter: Pick<
    ManualSimulationParameterValue,
    'inputName' | 'actualInputName' | 'parameterLabel'
  >,
): string {
  return getParameterFriendlyName(parameter);
}

function createEditableManualParameterValues(
  parameters: readonly ManualSimulationParameterValue[],
): EditableManualParameterValue[] {
  const occurrencesByDisplayName = new Map<string, number>();

  return parameters.map((parameter) => {
    const parameterName = getManualParameterDisplayName(parameter);
    const occurrence = (occurrencesByDisplayName.get(parameterName) ?? 0) + 1;
    occurrencesByDisplayName.set(parameterName, occurrence);

    return {
      inputName: parameter.inputName,
      actualInputName: parameter.actualInputName,
      parameterLabel: parameter.parameterLabel,
      parameterName,
      occurrence,
      value: parameter.value,
    };
  });
}

function toManualParameterValue(
  parameter: EditableManualParameterValue,
): ManualSimulationParameterValue {
  return {
    inputName: parameter.inputName,
    actualInputName: parameter.actualInputName,
    parameterLabel: parameter.parameterLabel,
    value: parameter.value,
  };
}

export function getManualParameterIdentityKey(
  parameter: Pick<ManualSimulationParameterValue, 'inputName'>,
): string {
  return parameter.inputName;
}

export function cloneEditableParams(
  params: EditableSimulationParameters,
): EditableSimulationParameters {
  return {
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion,
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.parameters.map(cloneEditableManualParameterValue),
  };
}

/**
 * Applies a comma-separated editor list to the canonical parameter rows.
 * Phase rows are an indexed Lab family whose active length is controlled by
 * NPHAT. Empty comma items are ignored, the remaining values are compacted to
 * PH1, PH2, ..., and NPHAT is kept in sync without a separate visible editor.
 * The API server remains responsible for validating the Lab parser's range.
 */
export function applyManualParameterListValues(
  params: EditableSimulationParameters,
  parameterName: string,
  values: readonly (string | null)[],
): EditableSimulationParameters {
  const matchingParameters = params.parameters.filter(
    parameter => parameter.parameterName === parameterName,
  );
  if (matchingParameters.length === 0) return params;

  if (parameterName !== PHASE_PARAMETER) {
    return {
      ...params,
      parameters: params.parameters.map((parameter) => (
        parameter.parameterName === parameterName
          ? { ...parameter, value: values[parameter.occurrence - 1] ?? null }
          : parameter
      )),
    };
  }

  const phaseCountParameter = params.parameters.find(
    parameter => parameter.inputName === PHASE_COUNT_INPUT_NAME,
  );
  const indexedPhaseParameters = matchingParameters.flatMap((parameter) => {
    const match = /^PH([1-9]\d*)$/.exec(parameter.inputName);
    return match ? [{ parameter, index: Number(match[1]) }] : [];
  });
  if (!phaseCountParameter || indexedPhaseParameters.length !== matchingParameters.length) {
    return params;
  }

  const normalizedPhaseValues = values.flatMap((value) => {
    const normalizedValue = value?.trim();
    return normalizedValue ? [normalizedValue] : [];
  });
  const phaseParameterByIndex = new Map(
    indexedPhaseParameters.map(({ parameter, index }) => [index, parameter]),
  );
  const referencePhase = indexedPhaseParameters
    .slice()
    .sort((left, right) => left.index - right.index)[0].parameter;
  const actualInputNameMatch = /^(.*?)([1-9]\d*)$/.exec(referencePhase.actualInputName);
  const actualInputNamePrefix = actualInputNameMatch?.[1] ?? 'PH';
  const visiblePhaseRowCount = Math.max(normalizedPhaseValues.length, 1);
  const nextPhaseParameters = Array.from({ length: visiblePhaseRowCount }, (_, offset) => {
    const phaseIndex = offset + 1;
    const existingParameter = phaseParameterByIndex.get(phaseIndex);
    const inputName = `PH${phaseIndex}`;
    const derivedActualInputName = `${actualInputNamePrefix}${phaseIndex}`;

    return {
      ...(existingParameter ?? referencePhase),
      inputName,
      actualInputName: derivedActualInputName.toUpperCase() === inputName
        ? derivedActualInputName
        : inputName,
      parameterName: PHASE_PARAMETER,
      occurrence: phaseIndex,
      value: normalizedPhaseValues[offset] ?? null,
    };
  });
  const firstPhasePosition = params.parameters.findIndex(
    parameter => parameter.parameterName === PHASE_PARAMETER,
  );
  const parametersWithoutPhases = params.parameters
    .filter(parameter => parameter.parameterName !== PHASE_PARAMETER)
    .map(parameter => (
      parameter.inputName === PHASE_COUNT_INPUT_NAME
        ? { ...parameter, value: String(normalizedPhaseValues.length) }
        : parameter
    ));
  const phaseInsertPosition = params.parameters
    .slice(0, firstPhasePosition)
    .filter(parameter => parameter.parameterName !== PHASE_PARAMETER)
    .length;
  parametersWithoutPhases.splice(phaseInsertPosition, 0, ...nextPhaseParameters);

  return { ...params, parameters: parametersWithoutPhases };
}

export function haveSameManualParameterIdentities<
  TLeft extends Pick<ManualSimulationParameterValue, 'inputName'>,
  TRight extends Pick<ManualSimulationParameterValue, 'inputName'>,
>(
  left: readonly TLeft[],
  right: readonly TRight[],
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
    parameters: createEditableManualParameterValues(dictionary.requestPayload.parameters),
  };
}

/**
 * Creates an unclassified editable draft from a converted AA_PFM_input.TXT.
 * The conversion endpoint intentionally does not infer template/alloy metadata,
 * so those fields remain unset until the user chooses a supported case.
 */
export function createManualSimulationParameterDraftFromInputPayload(
  conversion: SimulationInputPayloadConversion,
  dictionary: SimulationParameterDictionary,
): EditableSimulationParameters | null {
  return applySimulationInputPayloadToTemplateDraft(
    createManualSimulationParameterDraft(dictionary),
    conversion,
  );
}

/**
 * Applies converted runtime literals to a selected template only when the
 * dictionary version, order, and public identities are exactly compatible.
 */
export function applySimulationInputPayloadToTemplateDraft(
  templateDraft: EditableSimulationParameters,
  conversion: SimulationInputPayloadConversion,
): EditableSimulationParameters | null {
  if (
    templateDraft.parameterDictionaryVersion
      !== conversion.requestPayload.parameterDictionaryVersion
    || !haveSameManualParameterIdentities(
      templateDraft.parameters,
      conversion.requestPayload.parameters,
    )
  ) {
    return null;
  }

  return {
    ...templateDraft,
    parameters: templateDraft.parameters.map((parameter, index) => ({
      ...parameter,
      value: conversion.requestPayload.parameters[index].value,
    })),
  };
}

/**
 * Preserves an imported/edited payload while assigning a supported template.
 * This is used after a file is imported before the template is selected.
 */
export function applyManualParameterValuesToTemplateDraft(
  templateDraft: EditableSimulationParameters,
  sourceDraft: EditableSimulationParameters,
): EditableSimulationParameters | null {
  if (
    templateDraft.parameterDictionaryVersion !== sourceDraft.parameterDictionaryVersion
    || !haveSameManualParameterIdentities(templateDraft.parameters, sourceDraft.parameters)
  ) {
    return null;
  }

  return {
    ...templateDraft,
    parameters: sourceDraft.parameters.map(cloneEditableManualParameterValue),
  };
}

function createSimulationInputPreviewName(simulationTitle: string | null): string {
  const asciiName = (simulationTitle ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const prefixedName = /^[A-Za-z]/.test(asciiName)
    ? asciiName
    : `PFM_${asciiName}`;
  const boundedName = prefixedName.slice(0, 50).replace(/_+$/g, '');

  return boundedName || 'PFM_preview';
}

/**
 * Builds the public Lab renderer request from the current canonical editor
 * snapshot. MPI defaults to live worker selection and is not inferred here.
 */
export function buildSimulationInputPreviewBody(
  params: EditableSimulationParameters,
  options: {
    simulationTitle: string | null;
    tdbFile?: string | null;
    mpiNodes?: string[];
  },
): SimulationInputPreviewBody | null {
  if (!params.alloyType || !params.inputTemplate || !params.parameterDictionaryVersion) {
    return null;
  }

  return {
    simulationName: createSimulationInputPreviewName(options.simulationTitle),
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion,
    tdbFile: options.tdbFile ?? null,
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.parameters.map(toManualParameterValue),
    mpiNodes: options.mpiNodes ? [...options.mpiNodes] : [],
  };
}

/**
 * The template detail is the authority for the selected-case defaults. Its
 * runtime literals are copied exactly; the frontend never parses them.
 *
 * Display-only: do not use this as an editing baseline or PUT payload. A
 * `null` value means "keep the selected case baseline"; copying template
 * literals would turn untouched rows into explicit values. Use
 * `createBlankManualSimulationParameterDraftFromTemplate` for editing and
 * read this template separately for placeholder/hint display.
 */
export function createManualSimulationParameterDraftFromTemplate(
  template: SimulationInputTemplateDetail,
): EditableSimulationParameters {
  return {
    alloyType: template.requestPayload.alloyType,
    inputTemplate: template.requestPayload.inputTemplate,
    inputTemplateVersion: template.requestPayload.inputTemplateVersion,
    parameterDictionaryVersion: template.requestPayload.parameterDictionaryVersion,
    parameters: createEditableManualParameterValues(template.requestPayload.parameters),
  };
}

/**
 * The dictionary-skeleton editing baseline for a selected case: keeps the
 * template's identity, order and parameter count, but every value starts
 * `null` so an unedited row means "keep case baseline" under the API
 * server's `null < legacy < non-null request value` merge rule. `inputTemplateVersion`
 * is also nulled — the API server no longer validates it at PUT time, so
 * sending a possibly-stale non-null value only risks a later job-submission
 * failure with no early feedback.
 */
export function createBlankManualSimulationParameterDraftFromTemplate(
  template: SimulationInputTemplateDetail,
): EditableSimulationParameters {
  const draft = createManualSimulationParameterDraftFromTemplate(template);

  return {
    ...draft,
    inputTemplateVersion: null,
    parameters: draft.parameters.map(parameter => ({
      ...parameter,
      value: null,
    })),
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

  const compositionValues = expandLegacyWeightFractionValues(
    params.parameters
      .filter(parameter => parameter.parameterName === ALLOY_COMPOSITION_PARAMETER)
      .map(parameter => parameter.value),
  );
  if (validateWeightFractionLiterals(compositionValues) !== null) return null;
  if (getLiquidMatrixParameterError(params) !== null) return null;

  const compositionParameterCount = params.parameters.filter(
    parameter => parameter.parameterName === ALLOY_COMPOSITION_PARAMETER,
  ).length;
  if (compositionValues.length > compositionParameterCount) return null;
  let compositionIndex = 0;

  return {
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion,
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.parameters.map((parameter) => {
      if (parameter.parameterName !== ALLOY_COMPOSITION_PARAMETER) {
        return toManualParameterValue(parameter);
      }
      const value = compositionValues[compositionIndex] ?? null;
      compositionIndex += 1;

      return {
        inputName: parameter.inputName,
        actualInputName: parameter.actualInputName,
        parameterLabel: parameter.parameterLabel,
        value: value === null ? null : normalizeWeightFractionLiteral(value),
      };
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
    const phaseOne = parameters.find(parameter => parameter.input_name === 'PH1');
    const matrixPhase = parameters.find(
      parameter => parameter.input_name === 'MATRIX',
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
    || parameters.contract !== 'lab_parameter_dictionary_v2'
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
    parameters: createEditableManualParameterValues(manualParameters),
  };
}

/** @deprecated Use getEditableCanonicalSimulationParameters. */
export const getEditableManualSimulationParameters = getEditableCanonicalSimulationParameters;
