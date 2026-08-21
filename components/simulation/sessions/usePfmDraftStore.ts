'use client';

import { create } from 'zustand';
import {
  createJSONStorage,
  persist,
} from 'zustand/middleware';

export const PFM_DRAFT_STORE_VERSION = 7;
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

export interface PfmUncertainCreateMarker {
  updatedAt: number;
  /** POST 직전에 이미 존재하던 job ID. 새 attempt를 기존 active job과 구분한다. */
  knownJobIds?: string[];
}

export interface PfmVisualizationExportJobReference {
  exportJobId: string;
  updatedAt: number;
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
  recentSimulationFile: PfmRecentSimulationFile | null;
  uncertainJobSubmissions: Record<string, PfmUncertainCreateMarker>;
  uncertainVisualizationCreations: Record<string, PfmUncertainCreateMarker>;
  uncertainVisualizationExports: Record<string, PfmUncertainCreateMarker>;
  visualizationExportJobs: Record<string, PfmVisualizationExportJobReference>;
  setChatInput: (chatSessionId: string | null, value: string) => void;
  clearChatInput: (chatSessionId: string | null) => void;
  setRecentSimulationFile: (file: SetRecentSimulationFileInput) => void;
  clearRecentSimulationFile: (simulationId?: string | null) => void;
  markJobSubmissionUncertain: (simulationId: string, knownJobIds?: string[]) => void;
  clearJobSubmissionUncertain: (simulationId: string) => void;
  markVisualizationCreationUncertain: (resultId: string) => void;
  clearVisualizationCreationUncertain: (resultId: string) => void;
  markVisualizationExportUncertain: (visualizationId: string) => void;
  clearVisualizationExportUncertain: (visualizationId: string) => void;
  rememberVisualizationExportJob: (visualizationId: string, exportJobId: string) => void;
  forgetVisualizationExportJob: (visualizationId: string) => void;
  cleanupExpiredDrafts: () => void;
  resetPfmDraftStore: () => void;
}

interface PfmDraftPersistedState {
  chatInputs: Record<string, PfmChatDraft>;
  recentSimulationFile: PfmRecentSimulationFile | null;
  uncertainJobSubmissions: Record<string, PfmUncertainCreateMarker>;
  uncertainVisualizationCreations: Record<string, PfmUncertainCreateMarker>;
  uncertainVisualizationExports: Record<string, PfmUncertainCreateMarker>;
  visualizationExportJobs: Record<string, PfmVisualizationExportJobReference>;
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
      recentSimulationFile: isRecord(state.recentSimulationFile)
        ? state.recentSimulationFile as unknown as PfmRecentSimulationFile
        : null,
      uncertainJobSubmissions: isRecord(state.uncertainJobSubmissions)
        ? state.uncertainJobSubmissions as Record<string, PfmUncertainCreateMarker>
        : {},
      uncertainVisualizationCreations: isRecord(state.uncertainVisualizationCreations)
        ? state.uncertainVisualizationCreations as Record<string, PfmUncertainCreateMarker>
        : {},
      uncertainVisualizationExports: isRecord(state.uncertainVisualizationExports)
        ? state.uncertainVisualizationExports as Record<string, PfmUncertainCreateMarker>
        : {},
      visualizationExportJobs: isRecord(state.visualizationExportJobs)
        ? state.visualizationExportJobs as Record<string, PfmVisualizationExportJobReference>
        : {},
    };
  }

  if (version >= 2 && version < PFM_DRAFT_STORE_VERSION) {
    return {
      chatInputs,
      recentSimulationFile: isRecord(state.recentSimulationFile)
        ? state.recentSimulationFile as unknown as PfmRecentSimulationFile
        : null,
      uncertainJobSubmissions: isRecord(state.uncertainJobSubmissions)
        ? state.uncertainJobSubmissions as Record<string, PfmUncertainCreateMarker>
        : {},
      uncertainVisualizationCreations: isRecord(state.uncertainVisualizationCreations)
        ? state.uncertainVisualizationCreations as Record<string, PfmUncertainCreateMarker>
        : {},
      uncertainVisualizationExports: isRecord(state.uncertainVisualizationExports)
        ? state.uncertainVisualizationExports as Record<string, PfmUncertainCreateMarker>
        : {},
      visualizationExportJobs: isRecord(state.visualizationExportJobs)
        ? state.visualizationExportJobs as Record<string, PfmVisualizationExportJobReference>
        : {},
    };
  }

  if (version < 2) {
    return {
      chatInputs,
      recentSimulationFile: null,
      uncertainJobSubmissions: {},
      uncertainVisualizationCreations: {},
      uncertainVisualizationExports: {},
      visualizationExportJobs: {},
    };
  }

  return {
    chatInputs: {},
    recentSimulationFile: null,
    uncertainJobSubmissions: {},
    uncertainVisualizationCreations: {},
    uncertainVisualizationExports: {},
    visualizationExportJobs: {},
  };
}

export const usePfmDraftStore = create<PfmDraftStoreState>()(
  persist(
    (set) => ({
      chatInputs: {},
      recentSimulationFile: null,
      uncertainJobSubmissions: {},
      uncertainVisualizationCreations: {},
      uncertainVisualizationExports: {},
      visualizationExportJobs: {},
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
      markJobSubmissionUncertain: (simulationId, knownJobIds) => {
        set((state) => ({
          uncertainJobSubmissions: {
            ...state.uncertainJobSubmissions,
            [simulationId]: {
              updatedAt: Date.now(),
              ...(knownJobIds ? { knownJobIds: [...new Set(knownJobIds)] } : {}),
            },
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
      markVisualizationExportUncertain: (visualizationId) => {
        set((state) => ({
          uncertainVisualizationExports: {
            ...state.uncertainVisualizationExports,
            [visualizationId]: { updatedAt: Date.now() },
          },
        }));
      },
      clearVisualizationExportUncertain: (visualizationId) => {
        set((state) => {
          const uncertainVisualizationExports = {
            ...state.uncertainVisualizationExports,
          };
          delete uncertainVisualizationExports[visualizationId];
          return { uncertainVisualizationExports };
        });
      },
      rememberVisualizationExportJob: (visualizationId, exportJobId) => {
        set((state) => ({
          visualizationExportJobs: {
            ...state.visualizationExportJobs,
            [visualizationId]: {
              exportJobId,
              updatedAt: Date.now(),
            },
          },
        }));
      },
      forgetVisualizationExportJob: (visualizationId) => {
        set((state) => {
          const visualizationExportJobs = { ...state.visualizationExportJobs };
          delete visualizationExportJobs[visualizationId];
          return { visualizationExportJobs };
        });
      },
      cleanupExpiredDrafts: () => {
        const now = Date.now();

        set((state) => {
          const chatInputs = Object.fromEntries(
            Object.entries(state.chatInputs).filter(([, draft]) => !isExpired(draft.updatedAt, now)),
          );
          const recentSimulationFile = state.recentSimulationFile
            && !isExpired(state.recentSimulationFile.updatedAt, now)
            ? state.recentSimulationFile
            : null;
          return {
            chatInputs,
            recentSimulationFile,
          };
        });
      },
      resetPfmDraftStore: () => {
        set({
          chatInputs: {},
          recentSimulationFile: null,
          uncertainJobSubmissions: {},
          uncertainVisualizationCreations: {},
          uncertainVisualizationExports: {},
          visualizationExportJobs: {},
        });
      },
    }),
    {
      name: 'pfm-draft-store-v1',
      version: PFM_DRAFT_STORE_VERSION,
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        chatInputs: state.chatInputs,
        recentSimulationFile: state.recentSimulationFile,
        uncertainJobSubmissions: state.uncertainJobSubmissions,
        uncertainVisualizationCreations: state.uncertainVisualizationCreations,
        uncertainVisualizationExports: state.uncertainVisualizationExports,
        visualizationExportJobs: state.visualizationExportJobs,
      }),
      migrate: migratePfmDraftStore,
    },
  ),
);
