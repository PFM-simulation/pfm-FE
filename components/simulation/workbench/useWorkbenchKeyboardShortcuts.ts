'use client';

import { useContext, useEffect } from 'react';
import { WorkbenchSettingsContext } from './useWorkbenchSettings';
import { getWorkbenchShortcutKey, WORKBENCH_SHORTCUT_ACTIONS, type WorkbenchShortcutAction } from './workbenchShortcuts';

interface UseWorkbenchKeyboardShortcutsParams {
  enabled: boolean;
  /** Only available actions are registered; absent handlers do not consume keyboard events. */
  handlers: Partial<Record<WorkbenchShortcutAction, () => void>>;
}

function isEditableOrModalTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"]') !== null;
}

/** Routes shared shortcuts to the current UI owner, never hidden or unavailable actions. */
export function useWorkbenchKeyboardShortcuts({
  enabled,
  handlers,
}: UseWorkbenchKeyboardShortcutsParams): void {
  const controller = useContext(WorkbenchSettingsContext);
  const bindings = controller?.settings.shortcutBindings;
  const shortcutsEnabled = !!controller?.isReady && controller.settings.keyboardShortcutsEnabled && enabled;
  useEffect(() => {
    if (!shortcutsEnabled || !bindings) return undefined;

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented
        || event.repeat
        || event.isComposing
        || isEditableOrModalTarget(event.target)
        || document.querySelector('[aria-modal="true"][data-state="open"]')
        || document.querySelector('.preferences-page[data-ui-preferences-surface="true"]')
      ) return;

      const key = getWorkbenchShortcutKey(event);
      if (!key) return;
      const action = WORKBENCH_SHORTCUT_ACTIONS.find(action => bindings[action.key] === key)?.key;
      const handler = action && handlers[action];
      if (!handler) return;

      event.preventDefault();
      handler();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [bindings, handlers, shortcutsEnabled]);
}
