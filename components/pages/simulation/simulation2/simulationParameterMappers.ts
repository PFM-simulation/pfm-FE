import { isThermalProfile, profileField } from '@/lib/thermalProfile';
import {
  SIMULATION_PARAMETER_GENERATION_STATUSES,
  type ManualSimulationAlloyType,
  type ManualSimulationParameterValue,
  type ReplaceManualSimulationParametersBody,
  type SimulationInputPayloadConversion,
  type SimulationInputPreviewBody,
  type SimulationInputTemplateDetail,
  type SimulationParameterDictionary,
  type SimulationParameterGenerationStatus,
} from '@/lib/api/simulations';
import type { SimulationParametersDto } from '@/lib/api/sharedTypes';

import type {
  EditableManualParameterValue,
  EditableSimulationParameters,
} from './workflowTypes';
import { getParameterFriendlyName } from './parameterCategories';
import {
  buildParameterDiagnosticsSummary,
  createParameterDiagnosticViewModel,
  isParameterReviewConfirmable,
} from './parameterDiagnostics';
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

type EditableParameterSourceValue = Omit<ManualSimulationParameterValue, 'actualInputName'> & {
  actualInputName?: string;
  generationStatus?: SimulationParameterGenerationStatus;
  diagnostic?: unknown;
};

type StoredCanonicalParameterValue = EditableParameterSourceValue & {
  generationStatus: SimulationParameterGenerationStatus;
};

const SIMULATION_PARAMETER_GENERATION_STATUS_SET = new Set<string>(
  SIMULATION_PARAMETER_GENERATION_STATUSES,
);

function isStoredCanonicalParameterValue(
  value: unknown,
): value is StoredCanonicalParameterValue {
  if (!isRecord(value)) return false;

  const expectedKeys = value.actualInputName === undefined
    ? ['inputName', 'parameterLabel', 'value', 'generationStatus']
    : ['inputName', 'actualInputName', 'parameterLabel', 'value', 'generationStatus'];
  if (Object.prototype.hasOwnProperty.call(value, 'diagnostic')) expectedKeys.push('diagnostic');

  return (
    hasExactKeys(value, expectedKeys)
    && typeof value.inputName === 'string'
    && value.inputName.length > 0
    && (
      value.actualInputName === undefined
      || (
        typeof value.actualInputName === 'string'
        && value.actualInputName.length > 0
        && value.actualInputName.toUpperCase() === value.inputName
      )
    )
    && (typeof value.parameterLabel === 'string' || value.parameterLabel === null)
    && (typeof value.value === 'string' || value.value === null)
    && typeof value.generationStatus === 'string'
    && SIMULATION_PARAMETER_GENERATION_STATUS_SET.has(value.generationStatus)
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
  parameter: {
    inputName: string;
    actualInputName?: string | null;
    parameterLabel: string | null;
  },
): string {
  return getParameterFriendlyName(parameter);
}

function createEditableManualParameterValues(
  parameters: readonly EditableParameterSourceValue[],
): EditableManualParameterValue[] {
  const occurrencesByDisplayName = new Map<string, number>();

  return parameters.map((parameter) => {
    const parameterName = getManualParameterDisplayName(parameter);
    const occurrence = (occurrencesByDisplayName.get(parameterName) ?? 0) + 1;
    occurrencesByDisplayName.set(parameterName, occurrence);

    return {
      inputName: parameter.inputName,
      actualInputName: parameter.actualInputName ?? null,
      parameterLabel: parameter.parameterLabel,
      parameterName,
      occurrence,
      value: parameter.value,
    };
  });
}

/** Returns server-authored parameter identities that still require user review. */
export function getReviewRequiredParameterInputNames(
  parameters: SimulationParametersDto,
): Set<string> {
  if (!getEditableCanonicalSimulationParameters(parameters)) return new Set();

  const canonicalParameters = parameters.parameters as StoredCanonicalParameterValue[];
  return new Set(canonicalParameters.flatMap(parameter => (
    isParameterReviewConfirmable(parameter)
      ? [parameter.inputName]
      : []
  )));
}

/** Read assessments from the authoritative snapshot, never from a persisted editor draft. */
export function getParameterDiagnosticsSummary(parameters: SimulationParametersDto) {
  const editable = getEditableCanonicalSimulationParameters(parameters);
  if (!editable) return null;
  const canonicalParameters = parameters.parameters as StoredCanonicalParameterValue[];
  return buildParameterDiagnosticsSummary(editable.parameters.map((parameter, index) => {
    const source = canonicalParameters[index];
    return {
      ...parameter,
      generationStatus: source.generationStatus,
      ...(Object.prototype.hasOwnProperty.call(source, 'diagnostic')
        ? { diagnostic: createParameterDiagnosticViewModel(source.diagnostic, source.value) }
        : {}),
    };
  }));
}

/** Input review does not grant execution approval; server-side rendering still validates the snapshot. */
export function canPreviewSavedSimulationInput(
  parameters: SimulationParametersDto,
  missingFields: readonly string[],
): boolean {
  if (missingFields.some(field => field !== 'llmValidation')) return false;
  const editable = getEditableCanonicalSimulationParameters(parameters);
  if (!editable?.parameters.some(parameter => parameter.value?.trim())) return false;
  return !(parameters.parameters as StoredCanonicalParameterValue[]).some(parameter => {
    const diagnostic = createParameterDiagnosticViewModel(parameter.diagnostic, parameter.value);
    return diagnostic.status === 'REQUIRED_MISSING' || diagnostic.status === 'INVALID';
  });
}

function toManualParameterValue(
  parameter: EditableManualParameterValue,
): ManualSimulationParameterValue | null {
  if (!parameter.actualInputName) return null;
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
    ...profileField(params.thermalProfile),
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.parameters.map(cloneEditableManualParameterValue),
  };
}

/**
 * Applies an ordered editor value list to the canonical parameter rows.
 * Phase rows are an indexed Lab family whose active length is controlled by
 * NPHAT. Empty rows are ignored, the remaining values are compacted to
 * existing PH1, PH2, ... rows, and NPHAT is kept in sync without a separate
 * visible editor. Runtime identities are never synthesized beyond the current
 * dictionary contract.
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
  const boundedPhaseValues = normalizedPhaseValues.slice(0, indexedPhaseParameters.length);

  return {
    ...params,
    parameters: params.parameters.map((parameter) => {
      if (parameter.inputName === PHASE_COUNT_INPUT_NAME) {
        return { ...parameter, value: String(boundedPhaseValues.length) };
      }
      // Preserve Lab phase defaults and nulls when revealing another phase.
      if (parameter.parameterName !== PHASE_PARAMETER) return parameter;

      return {
        ...parameter,
        value: boundedPhaseValues[parameter.occurrence - 1] ?? null,
      };
    }),
  };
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

function haveSameManualParameterRuntimeIdentities(
  left: readonly { inputName: string; actualInputName?: string | null }[],
  right: readonly { inputName: string; actualInputName?: string | null }[],
): boolean {
  return left.length === right.length && left.every((parameter, index) => (
    parameter.inputName === right[index].inputName
    && parameter.actualInputName === right[index].actualInputName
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
 * Applies a converted payload only when the dictionary version, order,
 * canonical identities, and authoritative runtime spellings all match.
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
    || !haveSameManualParameterRuntimeIdentities(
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
      actualInputName: conversion.requestPayload.parameters[index].actualInputName,
      parameterLabel: conversion.requestPayload.parameters[index].parameterLabel,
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
    simulationId?: string | null;
    tdbFile?: string | null;
    mpiNodes?: string[];
  },
): SimulationInputPreviewBody | null {
  if (!params.alloyType || !params.inputTemplate || !params.parameterDictionaryVersion) {
    return null;
  }

  const parameters = params.parameters.map(toManualParameterValue);
  if (parameters.some(parameter => parameter === null)) return null;

  const tdbFile = options.tdbFile ?? null;
  const previewParameters = (parameters as ManualSimulationParameterValue[]).map(parameter => (
    parameter.inputName === 'TDB_FILE' && tdbFile
      ? { ...parameter, value: JSON.stringify(`./db/${tdbFile}`) }
      : parameter
  ));

  return {
    ...(options.simulationId ? { simulationId: options.simulationId } : {}),
    simulationName: createSimulationInputPreviewName(options.simulationTitle),
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion,
    ...profileField(params.thermalProfile),
    tdbFile,
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: previewParameters,
    mpiNodes: options.mpiNodes ? [...options.mpiNodes] : [],
  };
}

/**
 * Identifies the historical spelling rejected by the current Lab input reader.
 * The literal is never copied to the supported identity automatically.
 */
export function findIgnoredLatentHeatParameterIndex(
  params: EditableSimulationParameters,
): number {
  return params.parameters.findIndex(parameter => (
    parameter.inputName === 'LATENT_HEAR_FACTOR' && parameter.value !== null
  ));
}

/**
 * The template detail is the authority for the selected-case defaults. Its
 * runtime literals are copied exactly into the editable input state; the
 * frontend never parses or reconstructs them.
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
 * Keeps only the selected template's identity and ordered parameter skeleton.
 * This is reserved for imported input payloads whose converted values must be
 * applied independently from the selected template defaults.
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

/**
 * Checks every public identity against the live case before rendering or running.
 * A null template version is permitted by the Lab request contract.
 */
export function matchesCurrentPreviewTemplate(
  params: EditableSimulationParameters,
  template: SimulationInputTemplateDetail,
): boolean {
  const payload = template.requestPayload;

  return (
    params.alloyType === payload.alloyType
    && params.inputTemplate === payload.inputTemplate
    && params.parameterDictionaryVersion === template.dictionaryVersion
    && (params.inputTemplateVersion === null
      || params.inputTemplateVersion === template.inputTemplateVersion)
    && haveSameManualParameterIdentities(params.parameters, payload.parameters)
  );
}

/**
 * Resolve a saved template only for the same canonical contract. Manual value
 * edits keep that contract; choosing/importing a different template uses the
 * live catalog. The API independently verifies ownership and stored provenance.
 */
export function getStoredTemplateSimulationId(
  params: EditableSimulationParameters | null,
  storedParameters: SimulationParametersDto | null,
  simulationId: string | null,
): string | null {
  if (!simulationId || !params || !storedParameters) return null;
  const stored = getEditableCanonicalSimulationParameters(storedParameters);
  if (!stored) return null;
  return params.alloyType === stored.alloyType
    && params.inputTemplate === stored.inputTemplate
    && params.inputTemplateVersion === stored.inputTemplateVersion
    && params.parameterDictionaryVersion === stored.parameterDictionaryVersion
    && haveSameManualParameterIdentities(params.parameters, stored.parameters)
    ? simulationId : null;
}

/**
 * Worker-derived canonical snapshots omit runtime spelling. Resolve it only
 * from the authoritative template detail before preview or persistence.
 */
export function applyTemplateActualInputNames(
  params: EditableSimulationParameters,
  template: SimulationInputTemplateDetail,
): EditableSimulationParameters {
  if (
    params.inputTemplate !== template.requestPayload.inputTemplate
    || params.parameterDictionaryVersion
      !== template.requestPayload.parameterDictionaryVersion
  ) {
    return params;
  }

  const actualInputNameByInputName = new Map(
    template.requestPayload.parameters.map(parameter => [
      parameter.inputName,
      parameter.actualInputName,
    ]),
  );

  return {
    ...params,
    parameters: params.parameters.map(parameter => ({
      ...parameter,
      actualInputName: actualInputNameByInputName.get(parameter.inputName)
        ?? parameter.actualInputName,
    })),
  };
}

/**
 * A successful parameter PUT can return the stored canonical snapshot without
 * `actualInputName`. The request that produced that response has already been
 * checked against the current dictionary by the server, so it is safe to use
 * its runtime identities to keep the returned values renderable.
 *
 * Server-returned runtime names still win when present, and no identity is
 * copied when the template contract or ordered canonical identities changed.
 */
export function applyAcceptedActualInputNames(
  savedParams: EditableSimulationParameters,
  acceptedParams: EditableSimulationParameters,
): EditableSimulationParameters {
  if (
    savedParams.alloyType !== acceptedParams.alloyType
    || savedParams.inputTemplate !== acceptedParams.inputTemplate
    || savedParams.inputTemplateVersion !== acceptedParams.inputTemplateVersion
    || savedParams.parameterDictionaryVersion !== acceptedParams.parameterDictionaryVersion
    || !haveSameManualParameterIdentities(
      savedParams.parameters,
      acceptedParams.parameters,
    )
  ) {
    return savedParams;
  }

  const acceptedActualInputNames = new Map(
    acceptedParams.parameters.map(parameter => [
      parameter.inputName,
      parameter.actualInputName,
    ]),
  );

  return {
    ...savedParams,
    parameters: savedParams.parameters.map(parameter => ({
      ...parameter,
      actualInputName: parameter.actualInputName
        ?? acceptedActualInputNames.get(parameter.inputName)
        ?? null,
    })),
  };
}

export type ReplaceManualSimulationParametersBlockerCode =
  | 'PARAMETER_SAVE_ALLOY_TYPE_REQUIRED'
  | 'PARAMETER_SAVE_INPUT_TEMPLATE_REQUIRED'
  | 'PARAMETER_SAVE_DICTIONARY_VERSION_REQUIRED'
  | 'PARAMETER_SAVE_COMPOSITION_INVALID'
  | 'PARAMETER_SAVE_COMPOSITION_SUM_INVALID'
  | 'PARAMETER_SAVE_LIQUID_MATRIX_INVALID'
  | 'PARAMETER_SAVE_ACTUAL_INPUT_NAME_REQUIRED'
  | 'PARAMETER_SAVE_COMPOSITION_FIELD_COUNT_EXCEEDED';

export interface ReplaceManualSimulationParametersBlocker {
  code: ReplaceManualSimulationParametersBlockerCode;
  message: string;
  details?: Record<string, unknown>;
}

/**
 * Explains why the current editor snapshot cannot be represented by the
 * canonical parameter PUT contract. Runtime parameter values are deliberately
 * excluded from diagnostic details.
 */
export function getReplaceManualSimulationParametersBlocker(
  params: EditableSimulationParameters,
): ReplaceManualSimulationParametersBlocker | null {
  if (!params.alloyType) {
    return {
      code: 'PARAMETER_SAVE_ALLOY_TYPE_REQUIRED',
      message: '파라미터 저장을 위해 합금 계열을 선택해야 합니다.',
    };
  }
  if (!params.inputTemplate) {
    return {
      code: 'PARAMETER_SAVE_INPUT_TEMPLATE_REQUIRED',
      message: '파라미터 저장을 위해 공식 입력 템플릿을 선택해야 합니다.',
    };
  }
  if (!params.parameterDictionaryVersion) {
    return {
      code: 'PARAMETER_SAVE_DICTIONARY_VERSION_REQUIRED',
      message: '현재 파라미터 dictionary version을 확인할 수 없습니다.',
    };
  }

  const compositionValues = expandLegacyWeightFractionValues(
    params.parameters
      .filter(parameter => parameter.parameterName === ALLOY_COMPOSITION_PARAMETER)
      .map(parameter => parameter.value),
  );
  const compositionValidationError = validateWeightFractionLiterals(compositionValues);
  if (compositionValidationError === 'invalid') {
    return {
      code: 'PARAMETER_SAVE_COMPOSITION_INVALID',
      message: '조성은 0 이상 1 미만의 중량 분율, E/D 지수 표기 또는 % 값이어야 합니다.',
    };
  }
  if (compositionValidationError === 'sum') {
    return {
      code: 'PARAMETER_SAVE_COMPOSITION_SUM_INVALID',
      message: '첨가 원소 조성의 합은 1보다 작아야 합니다.',
    };
  }

  const liquidMatrixError = getLiquidMatrixParameterError(params);
  if (liquidMatrixError) {
    return {
      code: 'PARAMETER_SAVE_LIQUID_MATRIX_INVALID',
      message: liquidMatrixError,
    };
  }

  const missingActualInputNames = params.parameters
    .filter(parameter => !parameter.actualInputName)
    .map(parameter => parameter.inputName);
  if (missingActualInputNames.length > 0) {
    return {
      code: 'PARAMETER_SAVE_ACTUAL_INPUT_NAME_REQUIRED',
      message: '일부 파라미터의 Lab runtime 입력 이름을 확인할 수 없습니다.',
      details: { missingInputNames: missingActualInputNames },
    };
  }

  const compositionParameterCount = params.parameters.filter(
    parameter => parameter.parameterName === ALLOY_COMPOSITION_PARAMETER,
  ).length;
  if (compositionValues.length > compositionParameterCount) {
    return {
      code: 'PARAMETER_SAVE_COMPOSITION_FIELD_COUNT_EXCEEDED',
      message: '입력한 조성값 개수가 저장 가능한 조성 필드 개수를 초과했습니다.',
      details: {
        compositionValueCount: compositionValues.length,
        compositionFieldCount: compositionParameterCount,
      },
    };
  }

  return null;
}

export function buildReplaceManualSimulationParametersBody(
  params: EditableSimulationParameters,
): ReplaceManualSimulationParametersBody | null {
  if (getReplaceManualSimulationParametersBlocker(params)) return null;

  const compositionValues = expandLegacyWeightFractionValues(
    params.parameters
      .filter(parameter => parameter.parameterName === ALLOY_COMPOSITION_PARAMETER)
      .map(parameter => parameter.value),
  );

  let compositionIndex = 0;

  return {
    alloyType: params.alloyType,
    inputTemplate: params.inputTemplate,
    inputTemplateVersion: params.inputTemplateVersion,
    ...profileField(params.thermalProfile),
    parameterDictionaryVersion: params.parameterDictionaryVersion,
    parameters: params.parameters.map((parameter) => {
      if (parameter.parameterName !== ALLOY_COMPOSITION_PARAMETER) {
        return toManualParameterValue(parameter) as ManualSimulationParameterValue;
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
  const expectedKeys = parameters.tdbFile === undefined
    ? [
      'contract',
      'alloyType',
      'inputTemplate',
      'inputTemplateVersion',
      'parameterDictionaryVersion',
      'parameters',
    ]
    : [
      'contract',
      'alloyType',
      'inputTemplate',
      'inputTemplateVersion',
      'tdbFile',
      'parameterDictionaryVersion',
      'parameters',
    ];

  if (
    !hasExactKeys(parameters, parameters.thermalProfile === undefined ? expectedKeys : [...expectedKeys, 'thermalProfile'])
    || (parameters.thermalProfile !== undefined && !isThermalProfile(parameters.thermalProfile))
    || parameters.contract !== 'lab_parameter_dictionary_v2'
    || !isManualSimulationAlloyType(alloyType)
    || typeof inputTemplate !== 'string'
    || inputTemplate.length === 0
    || (parameters.tdbFile !== undefined && (
      typeof parameters.tdbFile !== 'string'
      || parameters.tdbFile.length === 0
    ))
    || typeof parameterDictionaryVersion !== 'string'
    || parameterDictionaryVersion.length === 0
    || !Array.isArray(manualParameters)
    || !manualParameters.every(isStoredCanonicalParameterValue)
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
    ...profileField(parameters.thermalProfile as import('@/lib/thermalProfile').ThermalProfile | undefined),
    parameterDictionaryVersion,
    parameters: createEditableManualParameterValues(manualParameters),
  };
}

/** @deprecated Use getEditableCanonicalSimulationParameters. */
export const getEditableManualSimulationParameters = getEditableCanonicalSimulationParameters;

/**
 * Compare a completed chat's persisted values with the editor's last applied
 * snapshot. A Simulation event can update workflow state before chat finishes
 * while unsaved edits deliberately keep the editor on its previous baseline.
 * Resolved display labels/runtime names do not constitute a new server write.
 */
export function hasUnappliedCanonicalParameterValues(
  parameters: SimulationParametersDto,
  lastAppliedParameters: EditableSimulationParameters | null,
): boolean {
  const next = getEditableCanonicalSimulationParameters(parameters);
  if (!next || !lastAppliedParameters) return false;

  if (next.alloyType !== lastAppliedParameters.alloyType
    || JSON.stringify(next.thermalProfile ?? null) !== JSON.stringify(lastAppliedParameters.thermalProfile ?? null)
    || next.inputTemplate !== lastAppliedParameters.inputTemplate
    || next.inputTemplateVersion !== lastAppliedParameters.inputTemplateVersion
    || next.parameterDictionaryVersion !== lastAppliedParameters.parameterDictionaryVersion
    || next.parameters.length !== lastAppliedParameters.parameters.length) return true;

  const appliedValues = new Map(lastAppliedParameters.parameters.map(parameter => [parameter.inputName, parameter.value]));
  return next.parameters.some(parameter => (
    !appliedValues.has(parameter.inputName)
    || appliedValues.get(parameter.inputName) !== parameter.value
  ));
}
