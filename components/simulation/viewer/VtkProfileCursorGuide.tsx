'use client';

import { forwardRef } from 'react';

import { cn } from '@/lib/utils';

export type VtkProfileCursorGuideStage = 'start' | 'end' | 'restart';

interface VtkProfileCursorGuideProps {
  visible: boolean;
  stage: VtkProfileCursorGuideStage;
  startLabel: string;
  endLabel: string;
  restartLabel: string;
}

/** Non-blocking pointer guidance for the desktop profile keyboard workflow. */
export const VtkProfileCursorGuide = forwardRef<HTMLDivElement, VtkProfileCursorGuideProps>(
  function VtkProfileCursorGuide({ visible, stage, startLabel, endLabel, restartLabel }, ref) {
    const shortcutKey = stage === 'end' ? '2' : '1';
    const label = stage === 'start'
      ? startLabel
      : stage === 'end'
        ? endLabel
        : restartLabel;

    return (
      <div
        ref={ref}
        role="status"
        aria-live="polite"
        aria-hidden={!visible}
        data-vtk-profile-cursor-guide={visible ? stage : 'hidden'}
        className={cn(
          'pointer-events-none absolute left-0 top-0 z-30 flex max-w-[260px] items-center gap-2 rounded-md border border-slate-700/20 bg-slate-950/90 px-2.5 py-2 text-xs font-medium leading-4 text-white shadow-lg backdrop-blur-sm transition-opacity duration-100',
          visible ? 'opacity-100' : 'opacity-0',
        )}
      >
        <kbd className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded border border-white/35 bg-white/15 px-1.5 font-mono text-xs font-semibold text-white shadow-sm">
          {shortcutKey}
        </kbd>
        <span>{label}</span>
      </div>
    );
  },
);
