import { beforeEach, describe, expect, it } from 'vitest';

import { createManualSimulationParameterDraft } from '@/components/pages/simulation/simulation2/simulationParameterMappers';

import {
  getPfmParameterDraftKey,
  PFM_PARAMETER_DRAFT_STORAGE_KEY,
  usePfmParameterDraftStore,
} from './usePfmParameterDraftStore';

describe('PFM parameter draft local store', () => {
  beforeEach(() => {
    localStorage.clear();
    usePfmParameterDraftStore.getState().resetPfmParameterDraftStore();
  });

  it('persists a new manual simulation draft in localStorage before a simulation exists', () => {
    const params = {
      ...createManualSimulationParameterDraft(),
      alloySystem: 'Al-Si',
    };

    usePfmParameterDraftStore.getState().setParameterDraft(null, params, {
      WIDTHINT: '1e',
    });

    expect(usePfmParameterDraftStore.getState().getParameterDraft(null)).toMatchObject({
      params: {
        alloySystem: 'Al-Si',
      },
      manualParameterInputs: {
        WIDTHINT: '1e',
      },
    });
    const persistedStore = JSON.parse(
      localStorage.getItem(PFM_PARAMETER_DRAFT_STORAGE_KEY) ?? '{}',
    );
    expect(
      persistedStore.state.parameterDrafts[getPfmParameterDraftKey(null)],
    ).toMatchObject({
      params: {
        alloySystem: 'Al-Si',
      },
      manualParameterInputs: {
        WIDTHINT: '1e',
      },
    });
  });

  it('moves the pre-save draft to the backend simulation id', () => {
    usePfmParameterDraftStore.getState().setParameterDraft(
      null,
      createManualSimulationParameterDraft(),
      {},
    );

    usePfmParameterDraftStore.getState().moveParameterDraft(null, 'sim-1');

    expect(usePfmParameterDraftStore.getState().getParameterDraft(null)).toBeNull();
    expect(usePfmParameterDraftStore.getState().getParameterDraft('sim-1')).not.toBeNull();
  });
});
