'use client';

import { create } from 'zustand';
import {
  createJSONStorage,
  persist,
} from 'zustand/middleware';

import type { EditableSimulationParameters } from '@/components/pages/simulation/simulation2/workflowTypes';
import {
  isLabSimulationParameterKey,
  normalizeLabSimulationParameterValues,
} from '@/lib/api/labSimulationParameterCatalog';

export const PFM_PARAMETER_DRAFT_STORE_VERSION = 2;
export const PFM_PARAMETER_DRAFT_STORAGE_KEY = 'pfm-parameter-draft-store-v1';
const PFM_PARAMETER_DRAFT_TTL_MS = 12 * 60 * 60 * 1000;
const NEW_MANUAL_SIMULATION_DRAFT_KEY = '__new-manual-simulation__';

export interface PfmParameterDraft {
  params: EditableSimulationParameters;
  manualParameterInputs: Record<string, string>;
  updatedAt: number;
}

interface PfmParameterDraftStoreState {
  parameterDrafts: Record<string, PfmParameterDraft>;
  setParameterDraft: (
    simulationId: string | null,
    params: EditableSimulationParameters,
    manualParameterInputs: Record<string, string>,
  ) => void;
  getParameterDraft: (simulationId: string | null) => PfmParameterDraft | null;
  clearParameterDraft: (simulationId: string | null) => void;
  moveParameterDraft: (
    sourceSimulationId: string | null,
    targetSimulationId: string,
  ) => void;
  cleanupExpiredParameterDrafts: () => void;
  resetPfmParameterDraftStore: () => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function migrateParameterDrafts(persistedState: unknown): Partial<PfmParameterDraftStoreState> {
  if (!isRecord(persistedState) || !isRecord(persistedState.parameterDrafts)) {
    return { parameterDrafts: {} };
  }

  const parameterDrafts = Object.entries(persistedState.parameterDrafts)
    .reduce<Record<string, PfmParameterDraft>>((migrated, [draftKey, draftValue]) => {
      if (!isRecord(draftValue) || !isRecord(draftValue.params)) return migrated;

      const manualParameterInputs = isRecord(draftValue.manualParameterInputs)
        ? Object.fromEntries(
          Object.entries(draftValue.manualParameterInputs).filter(
            (entry): entry is [string, string] => (
              isLabSimulationParameterKey(entry[0]) && typeof entry[1] === 'string'
            ),
          ),
        )
        : {};
      const updatedAt = typeof draftValue.updatedAt === 'number'
        ? draftValue.updatedAt
        : Date.now();

      migrated[draftKey] = {
        params: {
          values: normalizeLabSimulationParameterValues(draftValue.params),
        },
        manualParameterInputs,
        updatedAt,
      };
      return migrated;
    }, {});

  return { parameterDrafts };
}

export function getPfmParameterDraftKey(simulationId: string | null): string {
  return simulationId || NEW_MANUAL_SIMULATION_DRAFT_KEY;
}

function isExpired(updatedAt: number, now = Date.now()): boolean {
  return now - updatedAt > PFM_PARAMETER_DRAFT_TTL_MS;
}

export const usePfmParameterDraftStore = create<PfmParameterDraftStoreState>()(
  persist(
    (set, get) => ({
      parameterDrafts: {},
      setParameterDraft: (simulationId, params, manualParameterInputs) => {
        const key = getPfmParameterDraftKey(simulationId);

        set((state) => ({
          parameterDrafts: {
            ...state.parameterDrafts,
            [key]: {
              params,
              manualParameterInputs,
              updatedAt: Date.now(),
            },
          },
        }));
      },
      getParameterDraft: (simulationId) => {
        const key = getPfmParameterDraftKey(simulationId);
        const draft = get().parameterDrafts[key];
        if (!draft || isExpired(draft.updatedAt)) return null;

        return draft;
      },
      clearParameterDraft: (simulationId) => {
        const key = getPfmParameterDraftKey(simulationId);

        set((state) => {
          const parameterDrafts = { ...state.parameterDrafts };
          delete parameterDrafts[key];
          return { parameterDrafts };
        });
      },
      moveParameterDraft: (sourceSimulationId, targetSimulationId) => {
        const sourceKey = getPfmParameterDraftKey(sourceSimulationId);
        const targetKey = getPfmParameterDraftKey(targetSimulationId);

        set((state) => {
          const sourceDraft = state.parameterDrafts[sourceKey];
          if (!sourceDraft || sourceKey === targetKey) return state;

          const parameterDrafts = {
            ...state.parameterDrafts,
            [targetKey]: {
              ...sourceDraft,
              updatedAt: Date.now(),
            },
          };
          delete parameterDrafts[sourceKey];
          return { parameterDrafts };
        });
      },
      cleanupExpiredParameterDrafts: () => {
        const now = Date.now();

        set((state) => ({
          parameterDrafts: Object.fromEntries(
            Object.entries(state.parameterDrafts).filter(
              ([, draft]) => !isExpired(draft.updatedAt, now),
            ),
          ),
        }));
      },
      resetPfmParameterDraftStore: () => {
        set({ parameterDrafts: {} });
      },
    }),
    {
      name: PFM_PARAMETER_DRAFT_STORAGE_KEY,
      version: PFM_PARAMETER_DRAFT_STORE_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        parameterDrafts: state.parameterDrafts,
      }),
      migrate: migrateParameterDrafts,
    },
  ),
);
