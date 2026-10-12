import type { SimulationParametersDto } from '@/lib/api/sharedTypes';

/** Canonical persisted snapshot shared by parameter refresh regression cases. */
export function parameterSnapshot(
  values: Array<[string, string | null]>,
  withRuntimeNames = true,
): SimulationParametersDto {
  return {
    contract: 'lab_parameter_dictionary_v2', alloyType: 'aluminum',
    inputTemplate: 'aluminum-default', inputTemplateVersion: 'template-v1',
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: values.map(([inputName, value]) => ({
      inputName, ...(withRuntimeNames ? { actualInputName: inputName } : {}),
      parameterLabel: null, value, generationStatus: 'AI_GENERATED',
    })),
  };
}
