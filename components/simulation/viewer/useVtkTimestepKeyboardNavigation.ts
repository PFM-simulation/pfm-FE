'use client';

import { useEffect } from 'react';

interface VtkTimestepKeyboardNavigationOptions {
  /** Only the active, selected result viewer may own the horizontal arrows. */
  enabled: boolean;
  onMove: (direction: -1 | 1) => void;
}

/** Keeps timestep navigation outside text editing, controls and modal keyboard scopes. */
export function useVtkTimestepKeyboardNavigation({ enabled, onMove }: VtkTimestepKeyboardNavigationOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest([
        'input', 'textarea', 'select', 'button', 'a[href]', '[contenteditable]:not([contenteditable="false"])',
        '[role="textbox"]', '[role="combobox"]', '[role="slider"]', '[role="spinbutton"]',
        '[role="button"]', '[role="link"]', '[role="tablist"]', '[role="separator"]',
        '[role="menu"]', '[role="menuitem"]', '[role="listbox"]', '[role="option"]',
        '[role="dialog"]', '[role="alertdialog"]',
      ].join(', '))) return;
      if (document.querySelector('[aria-modal="true"][data-state="open"], .preferences-page[data-ui-preferences-surface="true"]')) return;

      event.preventDefault();
      onMove(event.key === 'ArrowLeft' ? -1 : 1);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onMove]);
}
