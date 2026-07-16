'use client';

import type { ComponentProps } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, FileCheck2, FlaskConical, Gauge } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface PreRunReviewDialogProps {
  open: boolean;
  simulationTitle: string;
  simulationId: string | null;
  parameterCount: number;
  hasInputPreview: boolean;
  warningCount: number;
  isVerifying: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void | Promise<void>;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
}

function ReviewRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof FlaskConical;
  label: string;
  value: string;
}) {
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#5d6b7c)]">{label}</dt>
        <dd className="mt-0.5 break-words text-sm font-medium text-[var(--pfm-text,#132238)]">{value}</dd>
      </div>
    </div>
  );
}

export function PreRunReviewDialog({
  open,
  simulationTitle,
  simulationId,
  parameterCount,
  hasInputPreview,
  warningCount,
  isVerifying,
  error,
  onOpenChange,
  onConfirm,
  onCloseAutoFocus,
}: PreRunReviewDialogProps) {
  const { t } = useOptionalLanguage();

  return (
    <Dialog open={open} onOpenChange={openValue => !isVerifying && onOpenChange(openValue)}>
      <DialogContent
        className="max-h-[min(92dvh,46rem)] max-w-xl overflow-y-auto border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-0"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="border-b border-[var(--pfm-border,#d9e2ec)] px-5 pb-4 pt-5 text-left">
          <div className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('simulation2.runReview.ready')}
          </div>
          <DialogTitle className="text-xl text-[var(--pfm-text,#132238)]">
            {t('simulation2.runReview.title')}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.runReview.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 px-5 py-4">
          <dl className="grid gap-2 sm:grid-cols-2">
            <ReviewRow
              icon={FlaskConical}
              label={t('simulation2.runReview.simulation')}
              value={`${simulationTitle}${simulationId ? ` · ${simulationId}` : ''}`}
            />
            <ReviewRow
              icon={Gauge}
              label={t('simulation2.runReview.parameters')}
              value={`${parameterCount}${warningCount > 0 ? ` · ${warningCount} warning${warningCount === 1 ? '' : 's'}` : ''}`}
            />
            <ReviewRow
              icon={FileCheck2}
              label={t('simulation2.runReview.input')}
              value={hasInputPreview
                ? t('simulation2.runReview.inputAvailable')
                : t('simulation2.runReview.inputUnavailable')}
            />
            <ReviewRow
              icon={Clock3}
              label={t('simulation2.runReview.runtime')}
              value={t('simulation2.runReview.notProvided')}
            />
          </dl>

          <div className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-relaxed text-amber-950">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">{t('simulation2.runReview.version')}: {t('simulation2.runReview.notProvided')}</p>
                <p className="mt-1">{t('simulation2.runReview.snapshotNotice')}</p>
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-[var(--pfm-radius-control,0.5rem)] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </p>
          )}
        </div>

        <DialogFooter className="border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-5 py-4 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={isVerifying}
            onClick={() => onOpenChange(false)}
          >
            {t('simulation2.runReview.cancel')}
          </Button>
          <Button
            type="button"
            className="min-h-11 bg-[var(--pfm-primary,#07539a)] px-5 text-white hover:brightness-95"
            disabled={isVerifying || !!error || !simulationId}
            onClick={() => void onConfirm()}
          >
            {isVerifying ? t('simulation2.runReview.verifying') : t('simulation2.runReview.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
