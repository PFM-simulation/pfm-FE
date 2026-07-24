import { describe, expect, it } from 'vitest';

import {
  migratePfmDraftStore,
  PFM_DRAFT_STORE_VERSION,
} from './usePfmDraftStore';

describe('PFM draft store migration', () => {
  it('preserves chat drafts but clears legacy parameter and generated-file data', () => {
    const migrated = migratePfmDraftStore({
      chatInputs: {
        'chat-1': {
          value: 'keep this message',
          updatedAt: 1,
        },
      },
      parameterDrafts: {
        'simulation-1': {
          params: {
            coolingRate: 5,
            gridSize: [500, 1, 500],
          },
          manualParameterInputs: {},
          updatedAt: 1,
        },
      },
      recentSimulationFile: {
        simulationId: 'simulation-1',
        fileId: 'generated-input',
        name: 'AA_PFM_input.TXT',
        source: 'generated-input',
        content: 'legacy preview',
        contentPersisted: true,
        contentLength: 14,
        metadata: {},
        updatedAt: 1,
      },
    }, 1);

    expect(migrated.chatInputs).toEqual({
      'chat-1': {
        value: 'keep this message',
        updatedAt: 1,
      },
    });
    expect(migrated.parameterDrafts).toEqual({});
    expect(migrated.recentSimulationFile).toBeNull();
    expect(migrated.uncertainJobSubmissions).toEqual({});
    expect(migrated.uncertainVisualizationCreations).toEqual({});
  });

  it('keeps the current-version persisted shape', () => {
    const current = {
      chatInputs: {},
      parameterDrafts: {},
      recentSimulationFile: null,
      uncertainJobSubmissions: {},
      uncertainVisualizationCreations: {},
    };

    expect(migratePfmDraftStore(current, PFM_DRAFT_STORE_VERSION)).toEqual(current);
  });
});
