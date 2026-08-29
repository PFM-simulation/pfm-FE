let statusBarEl = null;

export function initStatusBar(el) {
  statusBarEl = el;
}

export function setStatus(text) {
  if (statusBarEl) statusBarEl.textContent = text;
}
