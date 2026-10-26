import { describe, expect, it } from 'vitest';

import {
  applyAcceptedActualInputNames,
  buildSimulationInputPreviewBody,
  findIgnoredLatentHeatParameterIndex,
  getEditableCanonicalSimulationParameters,
  hasUnappliedCanonicalParameterValues,
  matchesCurrentPreviewTemplate,
} from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import type { EditableSimulationParameters } from '@/components/pages/simulation/simulation2/workflowTypes';
import type { SimulationInputTemplateDetail } from '@/lib/api/simulations';

import { parameterSnapshot } from './fixtures/parameterContract';

function createParams(value: string, actualInputName: string | null): EditableSimulationParameters {
  const params = getEditableCanonicalSimulationParameters(parameterSnapshot([['COOLRATE', value]]))!;
  params.parameters[0].actualInputName = actualInputName;
  return params;
}

const createStoredSnapshot = (value: string) => parameterSnapshot([['COOLRATE', value]], false);

describe('saved parameter input preview refresh', () => {
  it('quotes the TDB_FILE runtime path and matches the selected top-level TDB', () => {
    const params = createParams('-20.0D0', 'COOLRATE');
    params.parameters.push({
      ...params.parameters[0], inputName: 'TDB_FILE', actualInputName: 'TDB_FILE',
      value: './db/old.TXT',
    });

    const body = buildSimulationInputPreviewBody(params, {
      simulationTitle: 'Cooling test', tdbFile: 'Al2022_GIGA_pycalphad.TXT',
    });

    expect(body?.tdbFile).toBe('Al2022_GIGA_pycalphad.TXT');
    expect(body?.parameters.find(parameter => parameter.inputName === 'TDB_FILE')).toEqual({
      inputName: 'TDB_FILE', actualInputName: 'TDB_FILE', parameterLabel: null,
      value: '"./db/Al2022_GIGA_pycalphad.TXT"',
    });
    expect(body?.parameters[0].value).toBe('-20.0D0');
    expect(params.parameters[1].value).toBe('./db/old.TXT');
  });

  it('blocks only an active legacy latent heat spelling without rewriting literals', () => {
    const saved = createParams('-20.0D0', 'COOLRATE');
    const oldName = { ...saved.parameters[0], inputName: 'LATENT_HEAR_FACTOR',
      actualInputName: 'LATENT_HEAR_FACTOR', value: '1.0' };
    const readerName = { ...saved.parameters[0], inputName: 'LATENT_HEAT_FACTOR',
      actualInputName: 'LATENT_HEAT_FACTOR', value: '0.75D0' };
    const params = { ...saved, parameters: [oldName, readerName] };

    expect(findIgnoredLatentHeatParameterIndex(params)).toBe(0);
    expect(params.parameters.map(parameter => parameter.value)).toEqual(['1.0', '0.75D0']);
    expect(findIgnoredLatentHeatParameterIndex({
      ...params, parameters: [{ ...oldName, value: null }, readerName],
    })).toBe(-1);
  });

  it('rejects a saved 260-row contract when the live template has 502 identities', () => {
    const saved = createParams('-20.0D0', 'COOLRATE');
    const oldParameters = Array.from({ length: 260 }, (_, index) => ({
      ...saved.parameters[0], inputName: `P${index + 1}`,
    }));
    const currentParameters = Array.from({ length: 502 }, (_, index) => ({
      inputName: `P${index + 1}`, actualInputName: `P${index + 1}`,
      parameterLabel: null, value: null,
    }));
    const template = {
      inputTemplate: saved.inputTemplate,
      dictionaryVersion: 'current-dictionary',
      inputTemplateVersion: 'current-template',
      requestPayload: {
        alloyType: saved.alloyType,
        inputTemplate: saved.inputTemplate,
        parameters: currentParameters,
      },
    } as SimulationInputTemplateDetail;

    expect(matchesCurrentPreviewTemplate({ ...saved, parameters: oldParameters }, template))
      .toBe(false);
    const currentSnapshot = {
      ...saved,
      parameterDictionaryVersion: 'current-dictionary',
      parameters: currentParameters.map(parameter => ({
        ...saved.parameters[0], inputName: parameter.inputName,
      })),
    };
    expect(matchesCurrentPreviewTemplate({ ...currentSnapshot, inputTemplateVersion: null }, template))
      .toBe(true);
    expect(matchesCurrentPreviewTemplate({
      ...currentSnapshot, inputTemplateVersion: 'old-template',
    }, template)).toBe(false);
  });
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
