'use client';

import { useCallback, useRef, useState } from 'react';

import {
  getPfmChatDraftKey,
  usePfmDraftStore,
} from '@/components/simulation/sessions/usePfmDraftStore';
import type { ChatMessage as ApiChatMessage } from '@/lib/api/chatSessions';

import {
  findNewMatchingUserMessage,
  isActivePendingChatMessage,
  mapApiChatMessages,
} from './chatMessageState';
import type { ChatMessage } from './workflowTypes';

const CHAT_UNCERTAIN_RECONCILIATION_MAX_MISSES = 3;

export interface PendingChatMessageOperation {
  clientMessageId: string;
  content: string;
  createdAt: Date;
  knownServerMessageIds: ReadonlySet<string>;
  phase: 'sending' | 'pending' | 'uncertain' | 'failed';
  error?: string;
  failureKind?: ChatMessage['deliveryFailureKind'];
  reconciliationMisses?: number;
}

interface ChatMessageOperations {
  pendingSessionIds: ReadonlySet<string>;
  serverPendingSessionIds: ReadonlySet<string>;
  getOperationForSession: (
    sessionId: string | null | undefined,
  ) => PendingChatMessageOperation | undefined;
  setOperationForSession: (
    sessionId: string | null,
    operation: PendingChatMessageOperation,
  ) => void;
  updateOperationPhase: (
    sessionId: string | null,
    clientMessageId: string,
    phase: PendingChatMessageOperation['phase'],
    error?: string,
    failureKind?: ChatMessage['deliveryFailureKind'],
  ) => void;
  clearOperationForSession: (
    sessionId: string | null,
    expectedClientMessageId?: string,
  ) => void;
  forgetSession: (sessionId: string) => void;
  reconcileSessionMessages: (
    sessionId: string,
    items: ApiChatMessage[],
  ) => ChatMessage[];
}

/** Owns per-session optimistic message operations and authoritative reconciliation. */
export function useChatMessageOperations(): ChatMessageOperations {
  const clearChatInputDraft = usePfmDraftStore(state => state.clearChatInput);
  const operationsRef = useRef(new Map<string, PendingChatMessageOperation>());
  const [pendingSessionIds, setPendingSessionIds] =
    useState<ReadonlySet<string>>(() => new Set());
  const [serverPendingSessionIds, setServerPendingSessionIds] =
    useState<ReadonlySet<string>>(() => new Set());

  const syncPendingSession = useCallback((sessionId: string, isPending: boolean) => {
    setPendingSessionIds(current => {
      if (current.has(sessionId) === isPending) return current;

      const next = new Set(current);
      if (isPending) next.add(sessionId);
      else next.delete(sessionId);
      return next;
    });
  }, []);

  const syncServerPendingSession = useCallback((
    sessionId: string,
    isPending: boolean,
  ) => {
    setServerPendingSessionIds(current => {
      if (current.has(sessionId) === isPending) return current;

      const next = new Set(current);
      if (isPending) next.add(sessionId);
      else next.delete(sessionId);
      return next;
    });
  }, []);

  const getOperationForSession = useCallback((
    sessionId: string | null | undefined,
  ): PendingChatMessageOperation | undefined => (
    sessionId ? operationsRef.current.get(sessionId) : undefined
  ), []);

  const setOperationForSession = useCallback((
    sessionId: string | null,
    operation: PendingChatMessageOperation,
  ) => {
    if (!sessionId) return;

    operationsRef.current.set(sessionId, operation);
    syncPendingSession(sessionId, operation.phase !== 'failed');
  }, [syncPendingSession]);

  const updateOperationPhase = useCallback((
    sessionId: string | null,
    clientMessageId: string,
    phase: PendingChatMessageOperation['phase'],
    error?: string,
    failureKind?: ChatMessage['deliveryFailureKind'],
  ) => {
    if (!sessionId) return;

    const current = operationsRef.current.get(sessionId);
    if (!current || current.clientMessageId !== clientMessageId) return;

    operationsRef.current.set(sessionId, {
      ...current,
      phase,
      ...(error ? { error } : {}),
      ...(failureKind ? { failureKind } : {}),
    });
    syncPendingSession(sessionId, phase !== 'failed');
  }, [syncPendingSession]);

  const clearOperationForSession = useCallback((
    sessionId: string | null,
    expectedClientMessageId?: string,
  ) => {
    if (!sessionId) return;

    const current = operationsRef.current.get(sessionId);
    if (
      expectedClientMessageId
      && current?.clientMessageId !== expectedClientMessageId
    ) return;

    operationsRef.current.delete(sessionId);
    syncPendingSession(sessionId, false);
  }, [syncPendingSession]);

  const forgetSession = useCallback((sessionId: string) => {
    operationsRef.current.delete(sessionId);
    syncPendingSession(sessionId, false);
    syncServerPendingSession(sessionId, false);
  }, [syncPendingSession, syncServerPendingSession]);

  const recordReconciliationMiss = useCallback((
    sessionId: string,
  ): PendingChatMessageOperation | null => {
    const current = operationsRef.current.get(sessionId);
    if (!current || current.phase !== 'uncertain') return null;

    const reconciliationMisses = (current.reconciliationMisses ?? 0) + 1;
    const next: PendingChatMessageOperation = {
      ...current,
      reconciliationMisses,
      phase: reconciliationMisses >= CHAT_UNCERTAIN_RECONCILIATION_MAX_MISSES
        ? 'failed'
        : 'uncertain',
    };
    operationsRef.current.set(sessionId, next);
    syncPendingSession(sessionId, next.phase !== 'failed');
    return next;
  }, [syncPendingSession]);

  const reconcileSessionMessages = useCallback((
    sessionId: string,
    items: ApiChatMessage[],
  ): ChatMessage[] => {
    syncServerPendingSession(sessionId, items.some(message => (
      message.status === 'pending'
    )));

    const serverMessages = mapApiChatMessages(items);
    const pendingOperation = operationsRef.current.get(sessionId);
    if (!pendingOperation) return serverMessages;

    const matchingServerMessage = findNewMatchingUserMessage(
      items,
      pendingOperation.content,
      pendingOperation.knownServerMessageIds,
    );
    if (matchingServerMessage) {
      const ownedDraft = usePfmDraftStore.getState()
        .chatInputs[getPfmChatDraftKey(sessionId)];
      if (
        pendingOperation.phase !== 'failed'
        && ownedDraft?.value === pendingOperation.content
      ) {
        clearChatInputDraft(sessionId);
      }

      if (isActivePendingChatMessage(matchingServerMessage)) {
        updateOperationPhase(
          sessionId,
          pendingOperation.clientMessageId,
          'pending',
        );
      } else {
        clearOperationForSession(sessionId, pendingOperation.clientMessageId);
      }
      return serverMessages;
    }

    const reconciledOperation = pendingOperation.phase === 'uncertain'
      ? recordReconciliationMiss(sessionId) ?? pendingOperation
      : pendingOperation;
    const isFailed = reconciledOperation.phase === 'failed';

    return [...serverMessages, {
      clientId: pendingOperation.clientMessageId,
      role: 'user',
      content: pendingOperation.content,
      timestamp: pendingOperation.createdAt,
      deliveryStatus: isFailed ? 'failed' : 'sending',
      ...(reconciledOperation.failureKind ? { deliveryFailureKind: reconciledOperation.failureKind } : {}),
      ...(reconciledOperation.error
        ? { deliveryError: reconciledOperation.error }
        : {}),
    }];
  }, [
    clearChatInputDraft,
    clearOperationForSession,
    recordReconciliationMiss,
    syncServerPendingSession,
    updateOperationPhase,
  ]);

  return {
    pendingSessionIds,
    serverPendingSessionIds,
    getOperationForSession,
    setOperationForSession,
    updateOperationPhase,
    clearOperationForSession,
    forgetSession,
    reconcileSessionMessages,
  };
}
