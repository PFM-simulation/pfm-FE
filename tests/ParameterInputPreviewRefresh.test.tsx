import { describe, expect, it } from 'vitest';

import {
  applyAcceptedActualInputNames,
  buildSimulationInputPreviewBody,
  getEditableCanonicalSimulationParameters,
} from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import type { EditableSimulationParameters } from '@/components/pages/simulation/simulation2/workflowTypes';

function createParams(value: string, actualInputName: string | null): EditableSimulationParameters {
  return {
    alloyType: 'aluminum',
    inputTemplate: 'aluminum-default',
    inputTemplateVersion: 'template-v1',
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: [{
      inputName: 'COOLRATE',
      actualInputName,
      parameterLabel: 'Cooling rate',
      parameterName: 'Cooling rate',
      occurrence: 1,
      value,
    }],
  };
}

function createStoredSnapshot(value: string): Record<string, unknown> {
  return {
    contract: 'lab_parameter_dictionary_v2',
    alloyType: 'aluminum',
    inputTemplate: 'aluminum-default',
    inputTemplateVersion: 'template-v1',
    parameterDictionaryVersion: 'dictionary-v1',
    parameters: [{
      inputName: 'COOLRATE',
      parameterLabel: 'Cooling rate',
      value,
      generationStatus: 'USER_CREATED',
    }],
  };
}

describe('saved parameter input preview refresh', () => {
  it('renders the latest saved value when the PUT response omits runtime names', () => {
    const firstAcceptedDraft = createParams('-1000.0D0', 'COOLRATE');
    const firstSavedSnapshot = getEditableCanonicalSimulationParameters(
      createStoredSnapshot('-1000.0D0'),
    );
    expect(firstSavedSnapshot).not.toBeNull();
    const firstPreviewParams = applyAcceptedActualInputNames(
      firstSavedSnapshot!,
      firstAcceptedDraft,
    );

    const changedAcceptedDraft = createParams('-2500.0D0', 'COOLRATE');
    const changedSavedSnapshot = getEditableCanonicalSimulationParameters(
      createStoredSnapshot('-2500.0D0'),
    );
    expect(changedSavedSnapshot).not.toBeNull();
    const changedPreviewParams = applyAcceptedActualInputNames(
      changedSavedSnapshot!,
      changedAcceptedDraft,
    );

    expect(buildSimulationInputPreviewBody(firstPreviewParams, {
      simulationTitle: 'Cooling test',
    })?.parameters[0]).toMatchObject({
      actualInputName: 'COOLRATE',
      value: '-1000.0D0',
    });
    expect(buildSimulationInputPreviewBody(changedPreviewParams, {
      simulationTitle: 'Cooling test',
    })?.parameters[0]).toMatchObject({
      actualInputName: 'COOLRATE',
      value: '-2500.0D0',
    });
  });

  it('does not copy runtime names across incompatible parameter contracts', () => {
    const savedSnapshot = createParams('-2500.0D0', null);
    const staleAcceptedDraft = {
      ...createParams('-1000.0D0', 'COOLRATE'),
      parameterDictionaryVersion: 'dictionary-v0',
    };

    expect(applyAcceptedActualInputNames(savedSnapshot, staleAcceptedDraft))
      .toBe(savedSnapshot);
    expect(buildSimulationInputPreviewBody(savedSnapshot, {
      simulationTitle: 'Cooling test',
    })).toBeNull();
  });
});
