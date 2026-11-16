import {
  CHAT_MESSAGE_PROCESSING_STALE_MS,
  type ChatMessage as ApiChatMessage,
} from '@/lib/api/chatSessions';

import type { ChatMessage } from './workflowTypes';

/** Returns whether a server pending message still blocks a new LLM request. */
export function isActivePendingChatMessage(
  message: ApiChatMessage,
  now = Date.now(),
): boolean {
  if (message.status !== 'pending') return false;

  const createdAt = Date.parse(message.createdAt);
  if (!Number.isFinite(createdAt)) return true;

  return now - createdAt < CHAT_MESSAGE_PROCESSING_STALE_MS;
}

/** Finds the newly persisted user row for one optimistic operation. */
export function findNewMatchingUserMessage(
  items: ApiChatMessage[],
  content: string,
  knownServerMessageIds: ReadonlySet<string>,
): ApiChatMessage | undefined {
  return items.find(message => (
    message.role === 'user'
    && message.content === content
    && !knownServerMessageIds.has(message.messageId)
  ));
}

function getApiChatMessageDeliveryStatus(
  message: ApiChatMessage,
): ChatMessage['deliveryStatus'] {
  if (message.role !== 'user') return undefined;

  // A server DTO proves that transport delivery has completed. The independent
  // processingStatus below tracks whether the LLM worker is still responding.
  return 'sent';
}

/** Maps the authoritative API DTO collection to chat UI view models. */
export function mapApiChatMessages(items: ApiChatMessage[]): ChatMessage[] {
  const now = Date.now();

  return items.map((message, messageIndex) => {
    let hasUsableAssistantResponse = false;
    if (message.role === 'user' && message.status === 'completed') {
      for (let index = messageIndex + 1; index < items.length; index += 1) {
        const nextMessage = items[index];
        if (nextMessage.role === 'user') break;
        if (nextMessage.role === 'assistant' && (nextMessage.content.trim() || nextMessage.images?.length)) {
          hasUsableAssistantResponse = true;
          break;
        }
      }
    }

    return {
      id: message.messageId,
      role: message.role,
      content: message.content,
      ...(message.analysisEvidence ? { analysisEvidence: message.analysisEvidence } : {}),
      ...(message.parameterEvidence ? { parameterEvidence: message.parameterEvidence } : {}),
      ...(message.researchEvidence ? { researchEvidence: message.researchEvidence } : {}),
      ...(message.researchDraftReview ? { researchDraftReview: message.researchDraftReview } : {}),
      ...(message.images === undefined ? {} : { images: message.images }),
      timestamp: new Date(message.createdAt),
      deliveryStatus: getApiChatMessageDeliveryStatus(message),
      processingStatus: message.status,
      processingTimedOut: message.role === 'user'
        && message.status === 'pending'
        && !isActivePendingChatMessage(message, now),
      assistantResponseMissing: message.role === 'user'
        && message.status === 'completed'
        && !hasUsableAssistantResponse,
    };
  });
}

/** Merges a fresh server snapshot without dropping unconfirmed local sends. */
export function mergeRefreshedChatMessages(
  current: ChatMessage[],
  serverMessages: ChatMessage[],
): ChatMessage[] {
  const serverMessageIds = new Set(
    serverMessages.flatMap(message => message.id ? [message.id] : []),
  );
  const serverClientMessageIds = new Set(
    serverMessages.flatMap(message => message.clientId ? [message.clientId] : []),
  );
  const displayedServerMessageIds = new Set(
    current.flatMap(message => message.id ? [message.id] : []),
  );

  // Only newly observed server messages can acknowledge an optimistic send.
  // Matching the full history would collapse a legitimate repeated message.
  const unmatchedNewServerUserMessages = serverMessages.filter(message => (
    message.role === 'user'
    && !!message.id
    && !displayedServerMessageIds.has(message.id)
  ));
  const acknowledgedLocalMessages = new Set<ChatMessage>();
  const localMessagesAwaitingAcknowledgement = current
    .filter(message => (
      !message.id
      && message.role === 'user'
      && (message.deliveryStatus === 'sending' || message.deliveryStatus === 'failed')
    ))
    .sort((left, right) => {
      if (left.deliveryStatus !== right.deliveryStatus) {
        return left.deliveryStatus === 'sending' ? -1 : 1;
      }

      return right.timestamp.getTime() - left.timestamp.getTime();
    });

  unmatchedNewServerUserMessages.forEach((serverMessage) => {
    const matchingLocalMessage = localMessagesAwaitingAcknowledgement.find(message => (
      !acknowledgedLocalMessages.has(message)
      && message.content === serverMessage.content
    ));
    if (matchingLocalMessage) acknowledgedLocalMessages.add(matchingLocalMessage);
  });

  const localOnlyMessages = current.filter(message => {
    if (message.clientId && serverClientMessageIds.has(message.clientId)) return false;
    if (message.id) {
      return !serverMessageIds.has(message.id)
        && (message.deliveryStatus === 'sending' || message.deliveryStatus === 'failed');
    }
    if (acknowledgedLocalMessages.has(message)) return false;

    return message.deliveryStatus === 'sending' || message.deliveryStatus === 'failed';
  });

  return [...serverMessages, ...localOnlyMessages];
}

function deduplicateChatMessagesByServerId(messages: ChatMessage[]): ChatMessage[] {
  const seenMessageIds = new Set<string>();

  return messages.filter(message => {
    if (!message.id) return true;
    if (seenMessageIds.has(message.id)) return false;

    seenMessageIds.add(message.id);
    return true;
  });
}

/** Reconciles one accepted POST response into the visible chat atomically. */
export function reconcilePostedChatMessages(
  messages: ChatMessage[],
  clientMessageId: string,
  userMessage: ApiChatMessage,
  assistantMessage: ApiChatMessage | null,
): ChatMessage[] {
  const [serverUserMessage, serverAssistantMessage] = mapApiChatMessages([
    userMessage,
    ...(assistantMessage ? [assistantMessage] : []),
  ]);
  let didReconcileMessage = false;
  const reconciledMessages = messages.map((message) => {
    if (
      message.clientId !== clientMessageId
      && message.id !== userMessage.messageId
    ) return message;

    didReconcileMessage = true;
    return {
      ...serverUserMessage,
      clientId: message.clientId ?? clientMessageId,
    };
  });

  if (!didReconcileMessage) {
    reconciledMessages.push({
      ...serverUserMessage,
      clientId: clientMessageId,
    });
  }

  if (serverAssistantMessage) {
    const assistantIndex = reconciledMessages.findIndex(
      message => message.id === serverAssistantMessage.id,
    );
    if (assistantIndex < 0) {
      reconciledMessages.push(serverAssistantMessage);
    } else {
      reconciledMessages[assistantIndex] = serverAssistantMessage;
    }
  }

  return deduplicateChatMessagesByServerId(reconciledMessages);
}
