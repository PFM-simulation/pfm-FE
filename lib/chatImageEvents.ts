const listeners = new Set<(sessionId: string) => void>();

/** Revoke local image access after either soft or permanent session deletion succeeds. */
export function notifyChatImagesDeleted(sessionId: string): void {
  listeners.forEach(listener => listener(sessionId));
}

export function subscribeChatImagesDeleted(listener: (sessionId: string) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
