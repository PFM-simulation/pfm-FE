'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface VtkViewerToolbarControlIds {
  settings: string;
  jumpBackward: string;
  directTimestep: string;
  jumpForward: string;
  camera: string;
}

interface VtkViewerToolbarRenderState {
  advancedControlClassName: string;
  controlIds: VtkViewerToolbarControlIds;
  mobileAdvancedExpanded: boolean;
  mobileDisclosure: React.ReactNode;
}

interface VtkViewerToolbarProps {
  ariaLabel: string;
  showAdvancedLabel: string;
  hideAdvancedLabel: string;
  children: (state: VtkViewerToolbarRenderState) => React.ReactNode;
}

export function VtkViewerToolbar({
  ariaLabel,
  showAdvancedLabel,
  hideAdvancedLabel,
  children,
}: VtkViewerToolbarProps) {
  const idPrefix = useId();
  const [mobileAdvancedExpanded, setMobileAdvancedExpanded] = useState(false);
  const disclosureButtonRef = useRef<HTMLButtonElement>(null);
  const controlIds: VtkViewerToolbarControlIds = {
    settings: `${idPrefix}-settings`,
    jumpBackward: `${idPrefix}-jump-backward`,
    directTimestep: `${idPrefix}-direct-timestep`,
    jumpForward: `${idPrefix}-jump-forward`,
    camera: `${idPrefix}-camera`,
  };
  const disclosureLabel = mobileAdvancedExpanded ? hideAdvancedLabel : showAdvancedLabel;
  const controlledIds = Object.values(controlIds).join(' ');

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia(
      '(max-width: 639px), (max-height: 600px) and (orientation: landscape)',
    );
    const restoreHiddenControlFocus = (event: MediaQueryListEvent | MediaQueryList) => {
      if (!event.matches || mobileAdvancedExpanded) return;

      const activeElement = document.activeElement;
      if (!(activeElement instanceof HTMLElement)) return;

      const focusWasInAdvancedControls = controlledIds.split(' ').some(controlId => (
        document.getElementById(controlId)?.contains(activeElement)
      ));
      if (!focusWasInAdvancedControls) return;

      disclosureButtonRef.current?.focus();
      if (typeof window.requestAnimationFrame !== 'function') return;

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const visibleDisclosure = Array.from(
            document.querySelectorAll<HTMLButtonElement>('[data-vtk-advanced-disclosure="true"]'),
          ).find(button => button.getClientRects().length > 0);
          visibleDisclosure?.focus();
        });
      });
    };

    mediaQuery.addEventListener('change', restoreHiddenControlFocus);
    return () => mediaQuery.removeEventListener('change', restoreHiddenControlFocus);
  }, [controlledIds, mobileAdvancedExpanded]);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'flex min-h-11 flex-wrap items-center gap-2 overflow-x-hidden border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-2.5 py-1.5 md:px-3',
        mobileAdvancedExpanded && 'max-sm:max-h-36 max-sm:overflow-y-auto [@media(max-height:536px)]:max-h-20 [@media(max-height:536px)]:overflow-y-auto [@media(max-height:600px)_and_(orientation:landscape)]:max-h-20 [@media(max-height:600px)_and_(orientation:landscape)]:overflow-y-auto',
      )}
    >
      {children({
        advancedControlClassName: mobileAdvancedExpanded
          ? ''
          : 'max-sm:hidden [@media(max-height:600px)_and_(orientation:landscape)]:!hidden',
        controlIds,
        mobileAdvancedExpanded,
        mobileDisclosure: (
          <Button
            ref={disclosureButtonRef}
            type="button"
            variant={mobileAdvancedExpanded ? 'secondary' : 'outline'}
            size="icon"
            className="ml-auto h-11 w-11 shrink-0 rounded-[var(--pfm-radius-control,8px)] sm:hidden max-sm:sticky max-sm:top-0 max-sm:z-20 [@media(max-height:600px)_and_(orientation:landscape)]:!flex [@media(max-height:600px)_and_(orientation:landscape)]:sticky [@media(max-height:600px)_and_(orientation:landscape)]:top-0 [@media(max-height:600px)_and_(orientation:landscape)]:z-20"
            title={disclosureLabel}
            aria-label={disclosureLabel}
            aria-expanded={mobileAdvancedExpanded}
            aria-controls={controlledIds}
            data-vtk-advanced-disclosure="true"
            onClick={() => setMobileAdvancedExpanded(expanded => !expanded)}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </Button>
        ),
      })}
    </div>
  );
}
