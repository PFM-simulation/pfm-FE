import { beforeEach, describe, expect, it } from 'vitest';

import { createManualSimulationParameterDraft } from '@/components/pages/simulation/simulation2/simulationParameterMappers';

import {
  getPfmParameterDraftKey,
  PFM_PARAMETER_DRAFT_STORE_VERSION,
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
      values: {
        ...createManualSimulationParameterDraft().values,
        nABT: 2,
        AB1: 'Al',
        AB2: 'Si',
      },
    };

    usePfmParameterDraftStore.getState().setParameterDraft(null, params, {
      WIDTHINT: '1e',
    });

    expect(usePfmParameterDraftStore.getState().getParameterDraft(null)).toMatchObject({
      params: {
        values: {
          nABT: 2,
          AB1: 'Al',
          AB2: 'Si',
        },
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
        values: {
          nABT: 2,
          AB1: 'Al',
          AB2: 'Si',
        },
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

  it('migrates supported legacy values and discards non-dictionary fields', async () => {
    localStorage.setItem(PFM_PARAMETER_DRAFT_STORAGE_KEY, JSON.stringify({
      version: PFM_PARAMETER_DRAFT_STORE_VERSION - 1,
      state: {
        parameterDrafts: {
          [getPfmParameterDraftKey(null)]: {
            params: {
              inputTemplate: 'alsi_dendritic',
              contract: { kind: 'typed' },
              composition: {
                solvent: 'Al',
                solutes: { Si: 0.07 },
              },
              coolingRate: 5,
              gridSize: [64, 32, 1],
              extraParameters: {
                WIDTHINT: 3,
                unknownParameter: 42,
              },
            },
            manualParameterInputs: {
              WIDTHINT: '3',
              contract: 'typed',
            },
            updatedAt: Date.now(),
          },
        },
      },
    }));

    await usePfmParameterDraftStore.persist.rehydrate();

    expect(usePfmParameterDraftStore.getState().getParameterDraft(null)).toMatchObject({
      params: {
        values: {
          nABT: 2,
          AB1: 'Al',
          AB2: 'Si',
          WFi: 0.07,
          COOLRATE: 5,
          IMORI: 64,
          JMORI: 32,
          KMORI: 1,
          WIDTHINT: 3,
        },
      },
      manualParameterInputs: {
        WIDTHINT: '3',
      },
    });
  });
});
