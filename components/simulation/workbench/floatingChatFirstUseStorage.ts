'use client';

type FloatingChatFirstUseStatus = 'pending' | 'handled';

interface FloatingChatFirstUsePayload {
  version: 1;
  status: FloatingChatFirstUseStatus;
}

const FLOATING_CHAT_FIRST_USE_STORAGE_KEY = 'pfm-floating-chat-first-use-v1';

function writeFloatingChatFirstUseStatus(status: FloatingChatFirstUseStatus): void {
  if (typeof window === 'undefined') return;

  const payload: FloatingChatFirstUsePayload = {
    version: 1,
    status,
  };

  try {
    window.localStorage.setItem(
      FLOATING_CHAT_FIRST_USE_STORAGE_KEY,
      JSON.stringify(payload),
    );
  } catch {
    // Storage restrictions must not prevent access to the simulation workbench.
  }
}

/** Keeps the guide pending until the user opens the highlighted chat button. */
export function shouldShowFloatingChatFirstUseGuide(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const serialized = window.localStorage.getItem(FLOATING_CHAT_FIRST_USE_STORAGE_KEY);
    if (serialized) {
      const parsed: unknown = JSON.parse(serialized);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const candidate = parsed as Partial<FloatingChatFirstUsePayload>;
        if (candidate.version === 1 && candidate.status === 'handled') return false;
        if (candidate.version === 1 && candidate.status === 'pending') return true;
      }
    }

    writeFloatingChatFirstUseStatus('pending');
    return true;
  } catch {
    return true;
  }
}

/** Records successful discovery only after the real floating chat button opens. */
export function markFloatingChatFirstUseHandled(): void {
  writeFloatingChatFirstUseStatus('handled');
}
