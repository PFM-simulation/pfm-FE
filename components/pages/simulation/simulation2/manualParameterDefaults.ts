import type { ManualSimulationParameterValue } from '@/lib/api/simulations';

/**
 * Product defaults for a newly-created Manual PFM parameter draft.
 *
 * These values are frontend-owned. They replace the selected Lab case's
 * defaults only for new manual drafts; saved simulations keep their canonical
 * backend snapshot unchanged.
 */
export const MANUAL_PARAMETER_DEFAULTS = new Map<string, readonly string[]>([
  ['Number of nucleation cycles for phase', ['1', '5']],
  ['Number of grain orientations for phase', ['1', '10', '20']],
  ['Heterogeneous nucleation site position shift', ['25']],
  ['Heterogeneous nucleation site spacing', ['10.0D-6']],
  ['Heterogeneous nucleation site control switch', ['ON']],
  ['Nucleation check interval', ['1000']],
  ['Nucleation check interval for phase', ['100']],
  ['Default nucleation exclusion radius', ['2']],
  ['Nucleation exclusion radius for phase', ['2', '2']],
  ['Temperature gradient in X direction', ['0.0D0']],
  ['Number of grid points in X direction', ['100']],
  ['Number of grid points in Z direction', ['100']],
  ['Number of MPI partitions in Z direction', ['1']],
  ['Field data output interval', ['1000']],
  ['Integrated data output interval', ['1000']],
  ['Grid spacing', ['1.0D-6']],
]);

function replaceManualParameterDefaults(
  parameters: readonly ManualSimulationParameterValue[],
  getUnmanagedValue: (parameter: ManualSimulationParameterValue) => string | null,
): ManualSimulationParameterValue[] {
  const insertedParameterNames = new Set<string>();

  return parameters.flatMap((parameter) => {
    const defaults = MANUAL_PARAMETER_DEFAULTS.get(parameter.parameterName);
    if (!defaults) return [{ ...parameter, value: getUnmanagedValue(parameter) }];
    if (insertedParameterNames.has(parameter.parameterName)) return [];

    insertedParameterNames.add(parameter.parameterName);
    return defaults.map((value, index) => ({
      parameterName: parameter.parameterName,
      occurrence: index + 1,
      value,
    }));
  });
}

/**
 * Makes the repeated-parameter identity count agree with the frontend default
 * list while retaining the selected template's overall parameter order.
 */
export function createManualParameterDefaultDraftParameters(
  parameters: readonly ManualSimulationParameterValue[],
): ManualSimulationParameterValue[] {
  return replaceManualParameterDefaults(parameters, () => null);
}

/**
 * Replaces selected-case display defaults, including removal of obsolete
 * trailing occurrences from repeated parameters.
 */
export function createManualParameterDisplayDefaults(
  parameters: readonly ManualSimulationParameterValue[],
): ManualSimulationParameterValue[] {
  return replaceManualParameterDefaults(parameters, parameter => parameter.value);
}
