'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useMobileWorkbenchPresentation } from '../workbench/useMobileWorkbenchPresentation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import styles from './VtkViewerToolbar.module.css';
import { MOBILE_WORKBENCH_MEDIA_QUERY } from '../workbench/useMobileWorkbenchPresentation';

export interface VtkViewerToolbarControlIds {
  settings: string;
  directTimestep: string;
  camera: string;
}

interface VtkViewerToolbarRenderState {
  advancedControlClassName: string;
  controlIds: VtkViewerToolbarControlIds;
  mobileAdvancedExpanded: boolean;
  mobileDisclosure: React.ReactNode;
  renderAdvancedControls: (controls: React.ReactNode) => React.ReactNode;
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
  const isMobile = useMobileWorkbenchPresentation();
  const [mobileAdvancedExpanded, setMobileAdvancedExpanded] = useState(false);
  const disclosureButtonRef = useRef<HTMLButtonElement>(null);
  const controlIds: VtkViewerToolbarControlIds = {
    settings: `${idPrefix}-settings`,
    directTimestep: `${idPrefix}-direct-timestep`,
    camera: `${idPrefix}-camera`,
  };
  const disclosureLabel = mobileAdvancedExpanded ? hideAdvancedLabel : showAdvancedLabel;
  const controlledIds = [controlIds.settings, controlIds.camera].join(' ');

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia(
      MOBILE_WORKBENCH_MEDIA_QUERY,
    );
    const restoreHiddenControlFocus = (event: MediaQueryListEvent | MediaQueryList) => {
      if (!event.matches || mobileAdvancedExpanded) return;

      const activeElement = document.activeElement;
      if (!(activeElement instanceof HTMLElement)) return;

      const focusWasInAdvancedControls = controlledIds.split(' ').some(controlId => (
        document.getElementById(controlId)?.contains(activeElement)
      ));
      if (!focusWasInAdvancedControls) return;

      disclosureButtonRef.current?.focus({ preventScroll: true });
      if (typeof window.requestAnimationFrame !== 'function') return;

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const visibleDisclosure = Array.from(
            document.querySelectorAll<HTMLButtonElement>('[data-vtk-advanced-disclosure="true"]'),
          ).find(button => button.getClientRects().length > 0);
          visibleDisclosure?.focus({ preventScroll: true });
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
      data-vtk-viewer-toolbar="true"
      className={cn(
        styles.toolbar,
        'border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]',
      )}
    >
      {children({
        renderAdvancedControls: controls => isMobile ? (
          <Dialog open={mobileAdvancedExpanded} onOpenChange={setMobileAdvancedExpanded}>
            <DialogContent aria-describedby={undefined} className="!w-[calc(100vw-24px)] !max-w-md rounded-xl"
              onCloseAutoFocus={event => { event.preventDefault(); disclosureButtonRef.current?.focus(); }}>
              <DialogHeader><DialogTitle className="pr-8">{showAdvancedLabel}</DialogTitle></DialogHeader>
              <div className="grid min-w-0 gap-3">{controls}</div>
            </DialogContent>
          </Dialog>
        ) : controls,
        advancedControlClassName: mobileAdvancedExpanded
          ? ''
          : styles.advancedClosed,
        controlIds,
        mobileAdvancedExpanded,
        mobileDisclosure: (
          <Button
            ref={disclosureButtonRef}
            type="button"
            variant={mobileAdvancedExpanded ? 'secondary' : 'outline'}
            size="icon"
            className={styles.disclosure}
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
