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

const CONDITIONAL_PARAMETER_GROUPS = [
  {
    controllerInputName: 'HETERO_NUCL_SPOT_SWITCH',
    dependentInputNames: [
      'HETERO_NUCL_PLANE',
      'HETERO_NUCL_SPACING',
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
    NUMERIC_TOGGLE_INPUT_NAMES.has(inputName.toUpperCase())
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
