'use client';

import { create } from 'zustand';
import {
  createJSONStorage,
  persist,
} from 'zustand/middleware';

import type { EditableSimulationParameters } from '@/components/pages/simulation/simulation2/workflowTypes';

export const PFM_PARAMETER_DRAFT_STORE_VERSION = 6;
export const PFM_PARAMETER_DRAFT_STORAGE_KEY = 'pfm-parameter-draft-store-v1';
const PFM_PARAMETER_DRAFT_TTL_MS = 12 * 60 * 60 * 1000;
const NEW_MANUAL_SIMULATION_DRAFT_KEY = '__new-manual-simulation__';

export interface PfmParameterDraft {
  params: EditableSimulationParameters;
  updatedAt: number;
}

interface PfmParameterDraftStoreState {
  parameterDrafts: Record<string, PfmParameterDraft>;
  setParameterDraft: (
    simulationId: string | null,
    params: EditableSimulationParameters,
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

function isNullableManualAlloyType(value: unknown): value is EditableSimulationParameters['alloyType'] {
  return value === null || value === 'aluminum' || value === 'ndfeb';
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isPersistedManualParameter(value: unknown): boolean {
  if (!isRecord(value)) return false;

  return (
    typeof value.inputName === 'string'
    && value.inputName.length > 0
    && typeof value.actualInputName === 'string'
    && value.actualInputName.length > 0
    && value.actualInputName.toUpperCase() === value.inputName
    && (typeof value.parameterLabel === 'string' || value.parameterLabel === null)
    && typeof value.parameterName === 'string'
    && value.parameterName.length > 0
    && Number.isInteger(value.occurrence)
    && (value.occurrence as number) >= 1
    && (typeof value.value === 'string' || value.value === null)
  );
}

function readEditableSimulationParameters(
  value: unknown,
): EditableSimulationParameters | null {
  if (!isRecord(value) || !Array.isArray(value.parameters)) return null;
  const alloyType = value.alloyType;
  const inputTemplate = value.inputTemplate;
  const inputTemplateVersion = value.inputTemplateVersion;
  const parameterDictionaryVersion = value.parameterDictionaryVersion;
  const parameters = value.parameters;

  if (
    !isNullableManualAlloyType(alloyType)
    || !isNullableString(inputTemplate)
    || !isNullableString(inputTemplateVersion)
    || typeof parameterDictionaryVersion !== 'string'
    || !parameters.every(isPersistedManualParameter)
  ) {
    return null;
  }

  return {
    alloyType,
    inputTemplate,
    inputTemplateVersion,
    parameterDictionaryVersion,
    parameters: parameters.map((parameter) => {
      const item = parameter as Record<string, unknown>;
      return {
        inputName: item.inputName as string,
        actualInputName: item.actualInputName as string,
        parameterLabel: item.parameterLabel as string | null,
        parameterName: item.parameterName as string,
        occurrence: item.occurrence as number,
        value: item.value as string | null,
      };
    }),
  };
}

function migrateParameterDrafts(
  persistedState: unknown,
  version: number,
): Partial<PfmParameterDraftStoreState> {
  // Version 6 adds the dictionary-provided exact runtime spelling. Older drafts
  // cannot recover mixed-case names safely without the live dictionary.
  if (version < 6) return { parameterDrafts: {} };

  if (!isRecord(persistedState) || !isRecord(persistedState.parameterDrafts)) {
    return { parameterDrafts: {} };
  }

  const parameterDrafts = Object.entries(persistedState.parameterDrafts)
    .reduce<Record<string, PfmParameterDraft>>((migrated, [draftKey, draftValue]) => {
      if (!isRecord(draftValue) || !isRecord(draftValue.params)) return migrated;

      const params = readEditableSimulationParameters(draftValue.params);
      if (!params) return migrated;
      const updatedAt = typeof draftValue.updatedAt === 'number'
        ? draftValue.updatedAt
        : Date.now();

      migrated[draftKey] = {
        params,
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
      setParameterDraft: (simulationId, params) => {
        const key = getPfmParameterDraftKey(simulationId);

        set((state) => ({
          parameterDrafts: {
            ...state.parameterDrafts,
            [key]: {
              params,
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
