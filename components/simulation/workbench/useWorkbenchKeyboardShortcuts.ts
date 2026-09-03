'use client';

import { useEffect } from 'react';

import type { WorkbenchTab } from './types';
import type { WorkbenchShortcutBindings } from './workbenchSettingsStorage';

interface UseWorkbenchKeyboardShortcutsParams {
  enabled: boolean;
  shortcutBindings: WorkbenchShortcutBindings;
  canOpenNodeMonitoring: boolean;
  onTabChange: (tab: WorkbenchTab) => void;
}

function isEditableOrModalTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.matches('input, textarea, select, [contenteditable="true"]')
    || target.closest('[role="dialog"], [role="alertdialog"]') !== null;
}

/** Maps browser-local Alt+number bindings to primary workbench tab changes. */
export function useWorkbenchKeyboardShortcuts({
  enabled,
  shortcutBindings,
  canOpenNodeMonitoring,
  onTabChange,
}: UseWorkbenchKeyboardShortcutsParams): void {
  useEffect(() => {
    if (!enabled) return undefined;

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented
        || event.repeat
        || !event.altKey
        || event.ctrlKey
        || event.metaKey
        || event.shiftKey
        || isEditableOrModalTarget(event.target)
      ) return;

      const matchingAction = (Object.entries(shortcutBindings) as Array<[
        WorkbenchTab,
        string | null,
      ]>).find(([, shortcutKey]) => shortcutKey === event.key)?.[0];
      if (!matchingAction) return;
      if (matchingAction === 'nodeMonitoring' && !canOpenNodeMonitoring) return;

      event.preventDefault();
      onTabChange(matchingAction);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canOpenNodeMonitoring, enabled, onTabChange, shortcutBindings]);
}
