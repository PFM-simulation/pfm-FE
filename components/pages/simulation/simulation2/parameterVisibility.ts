import type { EditableManualParameterValue } from './workflowTypes';

interface ConditionalParameterGroup {
  controllerInputName: string;
  dependentInputNames: readonly string[];
}

export interface ParameterToggleState {
  isChecked: boolean;
  checkedValue: string;
  uncheckedValue: string;
}

const NUMERIC_TOGGLE_INPUT_NAMES = new Set([
  'OUTPUT_VTK',
  'OUTPUT_RAW',
  'OUTPUT_PPM_IMAGE',
]);

/** Derives the active phase count for phase-indexed editors on every viewport. */
export function getActiveParameterPhaseCount(
  parameters: readonly EditableManualParameterValue[],
  parameterDefaults?: ReadonlyMap<string, string | null> | null,
): number {
  const phaseCount = parameters.find(parameter => parameter.inputName === 'NPHAT');
  const phaseCountValue = phaseCount?.value ?? parameterDefaults?.get('NPHAT');
  if (phaseCountValue?.trim() && /^\d+$/.test(phaseCountValue.trim())) {
    return Number(phaseCountValue);
  }

  return parameters.filter(parameter => (
    /^PH[1-9]\d*$/.test(parameter.inputName)
    && (parameter.value ?? parameterDefaults?.get(parameter.inputName))?.trim()
  )).length;
}

/** Phase-indexed rows use NPHAT rather than manual add/remove. */
export function isPhaseCountControlledParameter(inputName: string): boolean {
  return /^(?:(?:NG|CYCLE)[1-9]\d*|(?:NPERIOD|NFOLD|NUCL_SITES|NUCL_DT_MEAN|NUCL_DT_SIGMA|EPSK?(?:2|4|6|100|111)|CUSP(?:100|111)|(?:PP|QQ)[GK]|ANISO_999_MOB_ORDER|ANISO_999_MOB_LEGACY)_PH[1-9]\d*)$/.test(inputName);
}

const CONDITIONAL_PARAMETER_GROUPS = [
  {
    controllerInputName: 'HETERO_NUCL_SPOT_SWITCH',
    dependentInputNames: [
      'HETERO_NUCL_PLANE',
      'HETERO_NUCL_SPACING',
      'HETERO_NUCL_SPACING_AXIS',
      'HETERO_NUCL_POSITION_SHIFT',
      'HETERO_NUCL_RADIUS',
      'HETERO_NUCL_CRITDF_FACTOR',
    ],
  },
  {
    controllerInputName: 'OUTPUT_VTK',
    dependentInputNames: [
      'VTK_DATA_LIST',
      'VTK_LENGTH_UNIT',
      'VTK_TIME_UNIT',
      'VTK_FLOAT_FORMAT',
      'OUTPUT_VTK_DBG',
    ],
  },
  {
    controllerInputName: 'OUTPUT_RAW',
    dependentInputNames: ['RAW_DATA_LIST'],
  },
  {
    controllerInputName: 'OUTPUT_PPM_IMAGE',
    dependentInputNames: [
      'PPM_IMAGE_DATA_LIST',
      'EBSD_VIEW_DIRECTION',
      'GB_MISORI_THRESHOLD',
    ],
  },
] as const satisfies readonly ConditionalParameterGroup[];

/**
 * Maps a switch's presentation state back to its verified runtime literal.
 * Generic ON/OFF parameters keep those exact strings, while the three output
 * switches documented by the mockup retain their integer 1/0 contract.
 */
export function getParameterToggleState(
  inputName: string,
  value: string | null | undefined,
  defaultValue: string | null | undefined,
): ParameterToggleState | null {
  const normalizedValue = (value ?? defaultValue)?.trim().toUpperCase();

  if (normalizedValue === 'ON' || normalizedValue === 'OFF') {
    return {
      isChecked: normalizedValue === 'ON',
      checkedValue: 'ON',
      uncheckedValue: 'OFF',
    };
  }

  if (
    (NUMERIC_TOGGLE_INPUT_NAMES.has(inputName.toUpperCase())
      || /^KIN_FACET_ONLY_PH[1-9]\d*_PH[1-9]\d*$/.test(inputName.toUpperCase()))
    && (normalizedValue === '1' || normalizedValue === '0')
  ) {
    return {
      isChecked: normalizedValue === '1',
      checkedValue: '1',
      uncheckedValue: '0',
    };
  }

  return null;
}

/**
 * Derives presentation-only visibility from ON/OFF controller values verified
 * by the parameter editor mockup. Hidden rows remain in canonical form state
 * and therefore keep their exact dictionary identities and saved values.
 */
export function getConditionallyHiddenParameterInputNames(
  parameters: readonly EditableManualParameterValue[],
  parameterDefaults: ReadonlyMap<string, string | null> | null | undefined,
): ReadonlySet<string> {
  const parameterByInputName = new Map(
    parameters.map(parameter => [parameter.inputName.toUpperCase(), parameter]),
  );
  const hiddenInputNames = new Set<string>();
  const phaseCount = getActiveParameterPhaseCount(parameters, parameterDefaults);

  // Pair slots beyond NPHAT remain in the draft and outbound payload, just as
  // other inactive phase slots do. Do not offer them as active conditions.
  if (phaseCount > 0) {
    parameters.forEach(({ inputName }) => {
      const pair = inputName.toUpperCase().match(/^(?:SIGMA|MOBILITY|KIN_(?:SLOWDOWN|LENGTH|FACET_ONLY|FACET_AR|FACET_STRENGTH))_PH([1-9]\d*)_PH([1-9]\d*)$/);
      if (pair && (Number(pair[1]) > phaseCount || Number(pair[2]) > phaseCount)) {
        hiddenInputNames.add(inputName.toUpperCase());
      }
    });
  }

  CONDITIONAL_PARAMETER_GROUPS.forEach(({ controllerInputName, dependentInputNames }) => {
    const controller = parameterByInputName.get(controllerInputName);
    if (!controller) return;

    const toggleState = getParameterToggleState(
      controller.inputName,
      controller.value,
      parameterDefaults?.get(controller.inputName),
    );
    if (!toggleState || toggleState.isChecked) return;

    dependentInputNames.forEach(inputName => hiddenInputNames.add(inputName));
  });

  return hiddenInputNames;
}
