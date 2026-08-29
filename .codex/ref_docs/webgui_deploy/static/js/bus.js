// Minimal pub/sub so tab renderers can signal "state changed" without a
// circular import on main.js (which owns preview regeneration + status bar).
const listeners = new Set();

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyChange() {
  for (const fn of listeners) fn();
}
