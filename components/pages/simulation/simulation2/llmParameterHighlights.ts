import type { EditableSimulationParameters } from './workflowTypes';

/**
 * Compares one accepted LLM request boundary without normalizing runtime
 * literals. The canonical input name is the stable identity; a non-null value
 * is highlighted only when it is new or differs from the applied baseline.
 */
export function getLlmUpdatedParameterInputNames(
  baseline: EditableSimulationParameters | null,
  refreshed: EditableSimulationParameters,
): Set<string> {
  if (
    baseline
    && (
      baseline.alloyType !== refreshed.alloyType
      || baseline.inputTemplate !== refreshed.inputTemplate
      || baseline.inputTemplateVersion !== refreshed.inputTemplateVersion
      || baseline.parameterDictionaryVersion !== refreshed.parameterDictionaryVersion
    )
  ) {
    return new Set();
  }

  const baselineValuesByInputName = new Map(
    baseline?.parameters.map(parameter => [parameter.inputName, parameter.value]) ?? [],
  );

  return new Set(
    refreshed.parameters.flatMap((parameter) => {
      if (parameter.value === null) return [];

      const existedInBaseline = baselineValuesByInputName.has(parameter.inputName);
      const baselineValue = baselineValuesByInputName.get(parameter.inputName);
      return !existedInBaseline || baselineValue !== parameter.value
        ? [parameter.inputName]
        : [];
    }),
  );
}
