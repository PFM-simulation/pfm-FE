'use client';

import { create } from 'zustand';
import {
  createJSONStorage,
  persist,
} from 'zustand/middleware';

import type { Composition } from '@/lib/api/sharedTypes';
import type { LabSimulationParameterKey } from '@/lib/api/labSimulationParameterCatalog';
import type { LabInputTemplate } from '@/lib/api/simulations';

export const PFM_DRAFT_STORE_VERSION = 3;
const PFM_DRAFT_TTL_MS = 12 * 60 * 60 * 1000;
export const PFM_RECENT_FILE_CONTENT_STORE_SAFE_MAX_LENGTH = 1024 * 1024;
const NEW_CHAT_SESSION_DRAFT_KEY = '__new-chat-session__';

export type PfmRecentSimulationFileSource = 'generated-input' | 'result-excerpt';

export interface PfmRecentSimulationFile {
  simulationId: string;
  resultId?: string | null;
  fileId: string;
  name: string;
  source: PfmRecentSimulationFileSource;
  content: string | null;
  contentPersisted: boolean;
  contentLength: number;
  metadata: Record<string, string | number | boolean | null>;
  updatedAt: number;
}

interface PfmChatDraft {
  value: string;
  updatedAt: number;
}

interface PfmParameterDraft {
  params: PfmEditableSimulationParameters;
  manualParameterInputs: Record<string, string>;
  updatedAt: number;
}

interface PfmUncertainCreateMarker {
  updatedAt: number;
}

type PfmManualParameterValue =
  | string
  | number
  | boolean
  | null
  | PfmManualParameterValue[]
  | { [key: string]: PfmManualParameterValue };

interface PfmEditableSimulationParameters {
  alloySystem: string;
  inputTemplate: LabInputTemplate | '';
  composition: Composition;
  gridSize: [number | null, number | null, number | null];
  coolingRate: number | null;
  dimension: string;
  simulationType: string;
  extraParameters: Partial<Record<LabSimulationParameterKey, PfmManualParameterValue>>;
}

interface SetRecentSimulationFileInput {
  simulationId: string;
  resultId?: string | null;
  fileId: string;
  name: string;
  source: PfmRecentSimulationFileSource;
  content: string;
  metadata?: Record<string, string | number | boolean | null>;
}

interface PfmDraftStoreState {
  chatInputs: Record<string, PfmChatDraft>;
  parameterDrafts: Record<string, PfmParameterDraft>;
  recentSimulationFile: PfmRecentSimulationFile | null;
  uncertainJobSubmissions: Record<string, PfmUncertainCreateMarker>;
  uncertainVisualizationCreations: Record<string, PfmUncertainCreateMarker>;
  setChatInput: (chatSessionId: string | null, value: string) => void;
  clearChatInput: (chatSessionId: string | null) => void;
  setParameterDraft: (
    simulationId: string | null,
    params: PfmEditableSimulationParameters,
    manualParameterInputs: Record<string, string>,
  ) => void;
  getParameterDraft: (simulationId: string | null) => PfmParameterDraft | null;
  clearParameterDraft: (simulationId: string | null) => void;
  setRecentSimulationFile: (file: SetRecentSimulationFileInput) => void;
  clearRecentSimulationFile: (simulationId?: string | null) => void;
  markJobSubmissionUncertain: (simulationId: string) => void;
  clearJobSubmissionUncertain: (simulationId: string) => void;
  markVisualizationCreationUncertain: (resultId: string) => void;
  clearVisualizationCreationUncertain: (resultId: string) => void;
  cleanupExpiredDrafts: () => void;
  resetPfmDraftStore: () => void;
}

interface PfmDraftPersistedState {
  chatInputs: Record<string, PfmChatDraft>;
  parameterDrafts: Record<string, PfmParameterDraft>;
  recentSimulationFile: PfmRecentSimulationFile | null;
  uncertainJobSubmissions: Record<string, PfmUncertainCreateMarker>;
  uncertainVisualizationCreations: Record<string, PfmUncertainCreateMarker>;
}

export function getPfmChatDraftKey(chatSessionId: string | null): string {
  return chatSessionId || NEW_CHAT_SESSION_DRAFT_KEY;
}

function isExpired(updatedAt: number, now = Date.now()): boolean {
  return now - updatedAt > PFM_DRAFT_TTL_MS;
}

function sanitizeRecentFileContent(content: string): {
  content: string | null;
  contentPersisted: boolean;
  contentLength: number;
} {
  const contentLength = content.length;
  const contentPersisted = contentLength <= PFM_RECENT_FILE_CONTENT_STORE_SAFE_MAX_LENGTH;

  return {
    content: contentPersisted ? content : null,
    contentPersisted,
    contentLength,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function migratePfmDraftStore(
  persistedState: unknown,
  version: number,
): PfmDraftPersistedState {
  const state = isRecord(persistedState) ? persistedState : {};
  const chatInputs = isRecord(state.chatInputs)
    ? state.chatInputs as Record<string, PfmChatDraft>
    : {};

  if (version === PFM_DRAFT_STORE_VERSION) {
    return {
      chatInputs,
      parameterDrafts: isRecord(state.parameterDrafts)
        ? state.parameterDrafts as Record<string, PfmParameterDraft>
        : {},
      recentSimulationFile: isRecord(state.recentSimulationFile)
        ? state.recentSimulationFile as unknown as PfmRecentSimulationFile
        : null,
      uncertainJobSubmissions: isRecord(state.uncertainJobSubmissions)
        ? state.uncertainJobSubmissions as Record<string, PfmUncertainCreateMarker>
        : {},
      uncertainVisualizationCreations: isRecord(state.uncertainVisualizationCreations)
        ? state.uncertainVisualizationCreations as Record<string, PfmUncertainCreateMarker>
        : {},
    };
  }

  if (version === 2) {
    return {
      chatInputs,
      parameterDrafts: {},
      recentSimulationFile: isRecord(state.recentSimulationFile)
        ? state.recentSimulationFile as unknown as PfmRecentSimulationFile
        : null,
      uncertainJobSubmissions: isRecord(state.uncertainJobSubmissions)
        ? state.uncertainJobSubmissions as Record<string, PfmUncertainCreateMarker>
        : {},
      uncertainVisualizationCreations: isRecord(state.uncertainVisualizationCreations)
        ? state.uncertainVisualizationCreations as Record<string, PfmUncertainCreateMarker>
        : {},
    };
  }

  if (version < 2) {
    return {
      chatInputs,
      parameterDrafts: {},
      recentSimulationFile: null,
      uncertainJobSubmissions: {},
      uncertainVisualizationCreations: {},
    };
  }

  return {
    chatInputs: {},
    parameterDrafts: {},
    recentSimulationFile: null,
    uncertainJobSubmissions: {},
    uncertainVisualizationCreations: {},
  };
}

export const usePfmDraftStore = create<PfmDraftStoreState>()(
  persist(
    (set, get) => ({
      chatInputs: {},
      parameterDrafts: {},
      recentSimulationFile: null,
      uncertainJobSubmissions: {},
      uncertainVisualizationCreations: {},
      setChatInput: (chatSessionId, value) => {
        const key = getPfmChatDraftKey(chatSessionId);

        set((state) => {
          const chatInputs = { ...state.chatInputs };
          if (value.length === 0) {
            delete chatInputs[key];
          } else {
            chatInputs[key] = {
              value,
              updatedAt: Date.now(),
            };
          }

          return { chatInputs };
        });
      },
      clearChatInput: (chatSessionId) => {
        const key = getPfmChatDraftKey(chatSessionId);

        set((state) => {
          const chatInputs = { ...state.chatInputs };
          delete chatInputs[key];
          return { chatInputs };
        });
      },
      setParameterDraft: (simulationId, params, manualParameterInputs) => {
        if (!simulationId) return;

        set((state) => ({
          parameterDrafts: {
            ...state.parameterDrafts,
            [simulationId]: {
              params,
              manualParameterInputs,
              updatedAt: Date.now(),
            },
          },
        }));
      },
      getParameterDraft: (simulationId) => {
        if (!simulationId) return null;

        const draft = get().parameterDrafts[simulationId];
        if (!draft || isExpired(draft.updatedAt)) return null;

        return draft;
      },
      clearParameterDraft: (simulationId) => {
        if (!simulationId) return;

        set((state) => {
          const parameterDrafts = { ...state.parameterDrafts };
          delete parameterDrafts[simulationId];
          return { parameterDrafts };
        });
      },
      setRecentSimulationFile: (file) => {
        const sanitizedContent = sanitizeRecentFileContent(file.content);

        set({
          recentSimulationFile: {
            simulationId: file.simulationId,
            resultId: file.resultId ?? null,
            fileId: file.fileId,
            name: file.name,
            source: file.source,
            ...sanitizedContent,
            metadata: file.metadata ?? {},
            updatedAt: Date.now(),
          },
        });
      },
      clearRecentSimulationFile: (simulationId) => {
        set((state) => {
          if (!state.recentSimulationFile) return state;
          if (simulationId && state.recentSimulationFile.simulationId !== simulationId) return state;

          return { recentSimulationFile: null };
        });
      },
      markJobSubmissionUncertain: (simulationId) => {
        set((state) => ({
          uncertainJobSubmissions: {
            ...state.uncertainJobSubmissions,
            [simulationId]: { updatedAt: Date.now() },
          },
        }));
      },
      clearJobSubmissionUncertain: (simulationId) => {
        set((state) => {
          const uncertainJobSubmissions = { ...state.uncertainJobSubmissions };
          delete uncertainJobSubmissions[simulationId];
          return { uncertainJobSubmissions };
        });
      },
      markVisualizationCreationUncertain: (resultId) => {
        set((state) => ({
          uncertainVisualizationCreations: {
            ...state.uncertainVisualizationCreations,
            [resultId]: { updatedAt: Date.now() },
          },
        }));
      },
      clearVisualizationCreationUncertain: (resultId) => {
        set((state) => {
          const uncertainVisualizationCreations = {
            ...state.uncertainVisualizationCreations,
          };
          delete uncertainVisualizationCreations[resultId];
          return { uncertainVisualizationCreations };
        });
      },
      cleanupExpiredDrafts: () => {
        const now = Date.now();

        set((state) => {
          const chatInputs = Object.fromEntries(
            Object.entries(state.chatInputs).filter(([, draft]) => !isExpired(draft.updatedAt, now)),
          );
          const parameterDrafts = Object.fromEntries(
            Object.entries(state.parameterDrafts).filter(([, draft]) => !isExpired(draft.updatedAt, now)),
          );
          const recentSimulationFile = state.recentSimulationFile
            && !isExpired(state.recentSimulationFile.updatedAt, now)
            ? state.recentSimulationFile
            : null;

          return {
            chatInputs,
            parameterDrafts,
            recentSimulationFile,
          };
        });
      },
      resetPfmDraftStore: () => {
        set({
          chatInputs: {},
          parameterDrafts: {},
          recentSimulationFile: null,
          uncertainJobSubmissions: {},
          uncertainVisualizationCreations: {},
        });
      },
    }),
    {
      name: 'pfm-draft-store-v1',
      version: PFM_DRAFT_STORE_VERSION,
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        chatInputs: state.chatInputs,
        parameterDrafts: state.parameterDrafts,
        recentSimulationFile: state.recentSimulationFile,
        uncertainJobSubmissions: state.uncertainJobSubmissions,
        uncertainVisualizationCreations: state.uncertainVisualizationCreations,
      }),
      migrate: migratePfmDraftStore,
    },
  ),
);
