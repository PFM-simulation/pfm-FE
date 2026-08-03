import { beforeEach, describe, expect, it } from 'vitest';

import type { EditableSimulationParameters } from '@/components/pages/simulation/simulation2/workflowTypes';

import {
  getPfmParameterDraftKey,
  PFM_PARAMETER_DRAFT_STORE_VERSION,
  PFM_PARAMETER_DRAFT_STORAGE_KEY,
  usePfmParameterDraftStore,
} from './usePfmParameterDraftStore';

const manualParams: EditableSimulationParameters = {
  alloyType: 'aluminum',
  inputTemplate: 'alsi_dendritic',
  inputTemplateVersion: 'template-v1',
  parameterDictionaryVersion: 'dictionary-v1',
  parameters: [
    { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
    { parameterName: 'Phase', occurrence: 2, value: null },
  ],
};

describe('PFM parameter draft local store', () => {
  beforeEach(() => {
    localStorage.clear();
    usePfmParameterDraftStore.getState().resetPfmParameterDraftStore();
  });

  it('persists a complete public-identity draft before a simulation exists', () => {
    usePfmParameterDraftStore.getState().setParameterDraft(null, manualParams);

    expect(usePfmParameterDraftStore.getState().getParameterDraft(null)).toMatchObject({
      params: manualParams,
    });
    const persistedStore = JSON.parse(
      localStorage.getItem(PFM_PARAMETER_DRAFT_STORAGE_KEY) ?? '{}',
    );
    expect(
      persistedStore.state.parameterDrafts[getPfmParameterDraftKey(null)],
    ).toMatchObject({
      params: manualParams,
    });
    expect(
      persistedStore.state.parameterDrafts[getPfmParameterDraftKey(null)],
    ).not.toHaveProperty('manualParameterInputs');
  });

  it('moves the pre-save draft to the backend simulation id', () => {
    usePfmParameterDraftStore.getState().setParameterDraft(null, manualParams);

    usePfmParameterDraftStore.getState().moveParameterDraft(null, 'sim-1');

    expect(usePfmParameterDraftStore.getState().getParameterDraft(null)).toBeNull();
    expect(usePfmParameterDraftStore.getState().getParameterDraft('sim-1')).toMatchObject({
      params: manualParams,
    });
  });

  it('discards v2 raw-key or typed drafts instead of guessing a current dictionary mapping', async () => {
    localStorage.setItem(PFM_PARAMETER_DRAFT_STORAGE_KEY, JSON.stringify({
      version: PFM_PARAMETER_DRAFT_STORE_VERSION - 1,
      state: {
        parameterDrafts: {
          [getPfmParameterDraftKey(null)]: {
            params: {
              values: {
                nABT: 2,
                AB1: 'Al',
                COOLRATE: 5,
              },
              contract: { kind: 'typed' },
            },
            manualParameterInputs: {
              COOLRATE: '5',
            },
            updatedAt: Date.now(),
          },
        },
      },
    }));

    await usePfmParameterDraftStore.persist.rehydrate();

    expect(usePfmParameterDraftStore.getState().getParameterDraft(null)).toBeNull();
  });

  it('discards a structurally valid pre-v4 draft even though its shape still parses', async () => {
    localStorage.setItem(PFM_PARAMETER_DRAFT_STORAGE_KEY, JSON.stringify({
      version: PFM_PARAMETER_DRAFT_STORE_VERSION - 1,
      state: {
        parameterDrafts: {
          [getPfmParameterDraftKey(null)]: {
            params: manualParams,
            updatedAt: Date.now(),
          },
        },
      },
    }));

    await usePfmParameterDraftStore.persist.rehydrate();

    expect(usePfmParameterDraftStore.getState().getParameterDraft(null)).toBeNull();
  });
});
