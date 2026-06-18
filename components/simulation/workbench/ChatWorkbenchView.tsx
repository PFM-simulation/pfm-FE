'use client';

import type { ReactNode } from 'react';
import { FileText, FlaskConical, PlayCircle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';

interface ChatWorkbenchViewProps {
  simulationId: string | null;
  jobId: string | null;
  statusLabel: string;
  hasInputFile: boolean;
  children: ReactNode;
}

export function ChatWorkbenchView({
  simulationId,
  jobId,
  statusLabel,
  hasInputFile,
  children,
}: ChatWorkbenchViewProps) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3">
      <div className="grid gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm sm:grid-cols-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase text-slate-500">
            <FlaskConical className="h-3.5 w-3.5" />
            Simulation
          </div>
          <p className="mt-1 truncate font-mono text-xs text-slate-900" title={simulationId ?? '-'}>
            {simulationId ?? '-'}
          </p>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase text-slate-500">
            <PlayCircle className="h-3.5 w-3.5" />
            Job
          </div>
          <p className="mt-1 truncate font-mono text-xs text-slate-900" title={jobId ?? '-'}>
            {jobId ?? '-'}
          </p>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase text-slate-500">
              <FileText className="h-3.5 w-3.5" />
              Input
            </div>
            <div className="mt-1 flex min-w-0 items-center gap-1.5">
              <Badge variant={hasInputFile ? 'default' : 'secondary'} className="max-w-full truncate text-[10px]">
                {hasInputFile ? 'ready' : 'none'}
              </Badge>
              <span className="truncate text-xs text-slate-500">{statusLabel}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1">
        {children}
      </div>
    </div>
  );
}
