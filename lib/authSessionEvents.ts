export type AuthSessionLossReason =
  | 'logout'
  | 'missing-refresh-token'
  | 'refresh-rejected'
  | 'unauthorized-after-refresh'
  | 'access-revoked';

const AUTH_SESSION_LOST_EVENT = 'pfm:auth-session-lost';

let lossEventDispatched = false;

export function resetAuthSessionLoss(): void {
  lossEventDispatched = false;
}

export function notifyAuthSessionLost(reason: AuthSessionLossReason): void {
  if (typeof window === 'undefined' || lossEventDispatched) return;

  lossEventDispatched = true;
  window.dispatchEvent(new CustomEvent<AuthSessionLossReason>(AUTH_SESSION_LOST_EVENT, {
    detail: reason,
  }));
}

export function subscribeAuthSessionLost(
  listener: (reason: AuthSessionLossReason) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleSessionLost = (event: Event) => {
    listener((event as CustomEvent<AuthSessionLossReason>).detail);
  };

  window.addEventListener(AUTH_SESSION_LOST_EVENT, handleSessionLost);
  return () => window.removeEventListener(AUTH_SESSION_LOST_EVENT, handleSessionLost);
}
