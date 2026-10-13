import { describe, expect, it } from 'vitest';

import {
  applyAcceptedActualInputNames,
  buildSimulationInputPreviewBody,
  getEditableCanonicalSimulationParameters,
  hasUnappliedCanonicalParameterValues,
} from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import type { EditableSimulationParameters } from '@/components/pages/simulation/simulation2/workflowTypes';

import { parameterSnapshot } from './fixtures/parameterContract';

function createParams(value: string, actualInputName: string | null): EditableSimulationParameters {
  const params = getEditableCanonicalSimulationParameters(parameterSnapshot([['COOLRATE', value]]))!;
  params.parameters[0].actualInputName = actualInputName;
  return params;
}

const createStoredSnapshot = (value: string) => parameterSnapshot([['COOLRATE', value]], false);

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


describe('completed chat editor reconciliation', () => {
  const original = parameterSnapshot([['IWALL', '-1'], ['TEMGRADX', '0'], ['PRIMARY', 'PH2']]);
  const applied = getEditableCanonicalSimulationParameters(original)!;

  it.each(['chat-before-simulation', 'simulation-before-chat'])('shows persisted spatial values with %s event ordering', ordering => {
    const updated = parameterSnapshot([['IWALL', '1'], ['TEMGRADX', '100000'], ['PRIMARY', 'PH2']]);
    const workflowSnapshot = ordering === 'simulation-before-chat' ? updated : original;
    // A dirty editor retains its applied baseline even when the WS updates workflow state.
    const canonicalChanged = JSON.stringify(updated) !== JSON.stringify(workflowSnapshot);
    expect(canonicalChanged).toBe(ordering === 'chat-before-simulation');
    expect(canonicalChanged || hasUnappliedCanonicalParameterValues(updated, applied)).toBe(true);
    expect(getEditableCanonicalSimulationParameters(updated)?.parameters.map(row => row.value))
      .toEqual(['1', '100000', 'PH2']);
  });

  it('keeps local edits for a read-only response and ignores runtime-name enrichment', () => {
    const storedWithoutNames = parameterSnapshot([['IWALL', '-1'], ['TEMGRADX', '0'], ['PRIMARY', 'PH2']], false);
    expect(hasUnappliedCanonicalParameterValues(storedWithoutNames, applied)).toBe(false);
    expect(hasUnappliedCanonicalParameterValues(original, applied)).toBe(false);
    expect(hasUnappliedCanonicalParameterValues({}, applied)).toBe(false);
    expect(hasUnappliedCanonicalParameterValues(original, null)).toBe(false);
  });

  it.each([
    { inputTemplate: 'new-template' },
    { parameterDictionaryVersion: 'dictionary-v2' },
    { parameters: [] },
  ])('recognizes changed authoritative contract %j', changes => {
    expect(hasUnappliedCanonicalParameterValues({ ...original, ...changes }, applied)).toBe(true);
  });
});
