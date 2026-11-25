'use client';

import { useEffect, useState } from 'react';
import { Pause, Play, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import type { JobStatus } from '@/lib/api/sharedTypes';
import type { JobCheckpointState } from '@/lib/api/jobCheckpoints';
import { useJobCheckpointControl } from './useJobCheckpointControl';

/** Shared desktop/mobile controls; scientific checkpoint operations remain in the hook/API. */
export function JobCheckpointControls({ jobId, status, disabled = false, onChanged, onBusyChange }: {
  jobId: string; status: JobStatus; disabled?: boolean; onChanged?: (state: JobCheckpointState) => void; onBusyChange?: (busy: boolean) => void;
}) {
  const { t } = useOptionalLanguage();
  const [open, setOpen] = useState(false);
  const { state, busy, error, run } = useJobCheckpointControl(jobId, onChanged);
  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);
  if (!['running', 'pausing', 'paused', 'resuming'].includes(status)) return null;
  const current = state?.status ?? status;
  const resume = current === 'paused' || current === 'resuming';
  const point = state?.checkpoint?.step ?? state?.latest?.step;
  return <>
    <Button type="button" variant="ghost" size="sm" disabled={disabled || busy}
      className="min-h-11 shrink-0 gap-1 px-2 text-xs"
      aria-label={t(resume ? 'simulation2.checkpoint.resume' : 'simulation2.checkpoint.pause')}
      onClick={() => { setOpen(true); void run('checkpoints'); }}>
      {resume ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
      {t(resume ? 'simulation2.checkpoint.resume' : 'simulation2.checkpoint.pause')}
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg" aria-busy={busy}>
        <DialogHeader>
          <DialogTitle>{t('simulation2.checkpoint.title')}</DialogTitle>
          <DialogDescription>{t('simulation2.checkpoint.help')}</DialogDescription>
        </DialogHeader>
        <p className="break-all text-xs text-muted-foreground">Job {jobId}</p>
        <p aria-live="polite">{t(`simulation2.jobResults.status${current[0].toUpperCase()}${current.slice(1)}`)}
          {point != null && ` · ${t('simulation2.checkpoint.step')} ${point}`}</p>
        {state?.reason && <p className="text-sm text-muted-foreground">{state.reason}</p>}
        {state?.checkpoint?.outputHistory && <p className="break-all text-xs">{t('simulation2.checkpoint.history')}: {state.checkpoint.outputHistory}</p>}
        {error != null && <ApiErrorNotice error={error} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={disabled || busy} onClick={() => void run('checkpoints')}>
            {t('simulation2.checkpoint.refresh')}
          </Button>
          <Button type="button" disabled={disabled || busy || !state || (resume ? !state.canResume && current !== 'resuming' : !state.canPause && current !== 'pausing')}
            onClick={() => void run(resume ? 'resume' : 'pause')}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />}
            {t(current === 'pausing' || current === 'resuming' ? 'simulation2.checkpoint.retry' : resume ? 'simulation2.checkpoint.resume' : 'simulation2.checkpoint.pause')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
