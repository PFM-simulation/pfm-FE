import type { ChatMessage } from '@/lib/api/chatSessions';
import type { PfmParameterDraft } from '@/components/simulation/sessions/usePfmParameterDraftStore';

/** Resolve the latest successful apply for this simulation, independent of list ordering. */
export function getLatestAppliedChatMessage(
  messages: readonly ChatMessage[], simulationId: string | null,
): ChatMessage | null {
  if (!simulationId) return null;
  return messages.reduce<ChatMessage | null>((latest, message) => {
    if (message.role !== 'assistant' || message.status !== 'completed'
      || message.simulationDraft?.draftUpdateAllowed !== true
      || message.simulationDraft.simulationId !== simulationId
      || !Number.isFinite(Date.parse(message.createdAt))) return latest;
    return !latest || Date.parse(message.createdAt) >= Date.parse(latest.createdAt) ? message : latest;
  }, null);
}

/** Historical receipts must not discard edits made after that same application. */
export function isParameterDraftSupersededByChat(
  draft: PfmParameterDraft | null, latestReceipt: ChatMessage | null,
): boolean {
  return !!draft && !!latestReceipt && draft.appliedChatMessageId !== undefined
    && draft.appliedChatMessageId !== latestReceipt.messageId;
}
