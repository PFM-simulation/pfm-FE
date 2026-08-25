'use client';

import { create } from 'zustand';
import {
  createJSONStorage,
  persist,
} from 'zustand/middleware';

export const PFM_DRAFT_STORE_VERSION = 9;
const PFM_DRAFT_OWNER_BOUND_VERSION = 8;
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
  ownerUserId: string | null;
  chatInputs: Record<string, PfmChatDraft>;
  recentSimulationFile: PfmRecentSimulationFile | null;
  uncertainJobSubmissions: Record<string, PfmUncertainCreateMarker>;
  setChatInput: (chatSessionId: string | null, value: string) => void;
  clearChatInput: (chatSessionId: string | null) => void;
  setRecentSimulationFile: (file: SetRecentSimulationFileInput) => void;
  clearRecentSimulationFile: (simulationId?: string | null) => void;
  markJobSubmissionUncertain: (simulationId: string, knownJobIds?: string[]) => void;
  clearJobSubmissionUncertain: (simulationId: string) => void;
  cleanupExpiredDrafts: () => void;
  activatePfmDraftOwner: (userId: string) => void;
  resetPfmDraftStore: () => void;
}

interface PfmDraftPersistedState {
  ownerUserId: string | null;
  chatInputs: Record<string, PfmChatDraft>;
  recentSimulationFile: PfmRecentSimulationFile | null;
  uncertainJobSubmissions: Record<string, PfmUncertainCreateMarker>;
}

function createEmptyPersistedState(ownerUserId: string | null = null): PfmDraftPersistedState {
  return {
    ownerUserId,
    chatInputs: {},
    recentSimulationFile: null,
    uncertainJobSubmissions: {},
  };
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
  const ownerUserId = typeof state.ownerUserId === 'string' && state.ownerUserId.length > 0
    ? state.ownerUserId
    : null;

  // Older persisted payloads were not bound to an authenticated owner. Keeping
  // them would expose one user's drafts to the next user in the same browser.
  if (
    version < PFM_DRAFT_OWNER_BOUND_VERSION
    || version > PFM_DRAFT_STORE_VERSION
    || !ownerUserId
  ) {
    return createEmptyPersistedState();
  }

  const chatInputs = isRecord(state.chatInputs)
    ? state.chatInputs as Record<string, PfmChatDraft>
    : {};

  if (version >= PFM_DRAFT_OWNER_BOUND_VERSION) {
    return {
      ownerUserId,
      chatInputs,
      recentSimulationFile: isRecord(state.recentSimulationFile)
        ? state.recentSimulationFile as unknown as PfmRecentSimulationFile
        : null,
      uncertainJobSubmissions: isRecord(state.uncertainJobSubmissions)
        ? state.uncertainJobSubmissions as Record<string, PfmUncertainCreateMarker>
        : {},
    };
  }

  return createEmptyPersistedState();
}

export const usePfmDraftStore = create<PfmDraftStoreState>()(
  persist(
    (set) => ({
      ownerUserId: null,
      chatInputs: {},
      recentSimulationFile: null,
      uncertainJobSubmissions: {},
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
      activatePfmDraftOwner: (userId) => {
        set((state) => (
          state.ownerUserId === userId
            ? state
            : createEmptyPersistedState(userId)
        ));
      },
      resetPfmDraftStore: () => {
        set(createEmptyPersistedState());
      },
    }),
    {
      name: 'pfm-draft-store-v1',
      version: PFM_DRAFT_STORE_VERSION,
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        ownerUserId: state.ownerUserId,
        chatInputs: state.chatInputs,
        recentSimulationFile: state.recentSimulationFile,
        uncertainJobSubmissions: state.uncertainJobSubmissions,
      }),
      migrate: migratePfmDraftStore,
    },
  ),
);
