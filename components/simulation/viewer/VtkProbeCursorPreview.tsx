'use client';

import { forwardRef } from 'react';
import { Crosshair } from 'lucide-react';

import { cn } from '@/lib/utils';

interface VtkProbeCursorPreviewProps {
  visible: boolean;
  coordinate: string;
  scalarName: string;
  scalarValue: string;
}

/** Displays a non-blocking coordinate and scalar preview beside the probe pointer. */
export const VtkProbeCursorPreview = forwardRef<HTMLDivElement, VtkProbeCursorPreviewProps>(
  function VtkProbeCursorPreview({ visible, coordinate, scalarName, scalarValue }, ref) {
    return (
      <div
        ref={ref}
        aria-hidden={!visible}
        data-vtk-probe-cursor-preview={visible ? 'visible' : 'hidden'}
        className={cn(
          'pointer-events-none absolute left-0 top-0 z-30 min-w-48 max-w-[280px] rounded-md border border-slate-700/20 bg-slate-950/90 px-2.5 py-2 text-xs leading-4 text-white shadow-lg backdrop-blur-sm transition-opacity duration-100',
          visible ? 'opacity-100' : 'opacity-0',
        )}
      >
        <div className="mb-1.5 flex items-center gap-1.5 font-medium text-white/90">
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-mono tabular-nums">{coordinate}</span>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-t border-white/15 pt-1.5">
          <span className="truncate text-white/70">{scalarName}</span>
          <span className="font-mono font-semibold tabular-nums">{scalarValue}</span>
        </div>
      </div>
    );
  },
);
