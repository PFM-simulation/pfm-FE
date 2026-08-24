const NEW_EMPTY_CHAT_SESSION_MARKER_KEY = 'pfm-new-empty-chat-session-v1';
const NEW_EMPTY_CHAT_SESSION_MARKER_TTL_MS = 60_000;
const CLOCK_SKEW_TOLERANCE_MS = 5_000;

interface NewEmptyChatSessionMarker {
  sessionId: string;
  createdAt: number;
}

function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function markNewEmptyChatSession(sessionId: string): void {
  const normalizedSessionId = sessionId.trim();
  if (!normalizedSessionId) return;

  try {
    getSessionStorage()?.setItem(
      NEW_EMPTY_CHAT_SESSION_MARKER_KEY,
      JSON.stringify({
        sessionId: normalizedSessionId,
        createdAt: Date.now(),
      } satisfies NewEmptyChatSessionMarker),
    );
  } catch {
    // Storage can be unavailable. The safe fallback is to require a fresh
    // message-history read before enabling the composer.
  }
}

export function consumeNewEmptyChatSessionMarker(sessionId: string): boolean {
  const storage = getSessionStorage();
  if (!storage) return false;

  try {
    const rawMarker = storage.getItem(NEW_EMPTY_CHAT_SESSION_MARKER_KEY);
    if (!rawMarker) return false;
    storage.removeItem(NEW_EMPTY_CHAT_SESSION_MARKER_KEY);

    const marker: unknown = JSON.parse(rawMarker);
    if (!marker || typeof marker !== 'object') return false;

    const candidate = marker as Partial<NewEmptyChatSessionMarker>;
    if (
      candidate.sessionId !== sessionId
      || typeof candidate.createdAt !== 'number'
      || !Number.isFinite(candidate.createdAt)
    ) return false;

    const age = Date.now() - candidate.createdAt;
    return age >= -CLOCK_SKEW_TOLERANCE_MS
      && age <= NEW_EMPTY_CHAT_SESSION_MARKER_TTL_MS;
  } catch {
    try {
      storage.removeItem(NEW_EMPTY_CHAT_SESSION_MARKER_KEY);
    } catch {
      // The marker cannot be trusted or consumed when storage is unavailable.
    }
    return false;
  }
}
