'use client';

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
} from 'react';
import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FlaskConical,
  Gauge,
} from 'lucide-react';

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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export interface PreRunJobMetadata {
  title: string;
  description: string | null;
}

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
  onConfirm: (metadata: PreRunJobMetadata) => void | Promise<void>;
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
  const [jobTitle, setJobTitle] = useState(() => simulationTitle.slice(0, 200));
  const [jobDescription, setJobDescription] = useState('');
  const wasOpenRef = useRef(open);
  const hasTitleError = jobTitle.trim().length === 0;

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setJobTitle(simulationTitle.slice(0, 200));
      setJobDescription('');
    }
    wasOpenRef.current = open;
  }, [open, simulationTitle]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = jobTitle.trim();
    if (!title || isVerifying || error || !simulationId) return;

    const description = jobDescription.trim();
    void onConfirm({
      title,
      description: description || null,
    });
  };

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

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-4">
            <section
              aria-labelledby="run-job-metadata-title"
              className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-4"
            >
              <div className="flex items-start gap-2.5">
                <BookOpenText
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pfm-primary,#07539a)]"
                  aria-hidden="true"
                />
                <div>
                  <h3
                    id="run-job-metadata-title"
                    className="text-sm font-semibold text-[var(--pfm-text,#132238)]"
                  >
                    {t('simulation2.runReview.jobMetadata')}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--pfm-text-muted,#5d6b7c)]">
                    {t('simulation2.runReview.jobMetadataHelp')}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="run-job-title" className="text-[var(--pfm-text,#132238)]">
                    {t('simulation2.runReview.jobTitle')}
                    <span className="ml-1 text-red-700" aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="run-job-title"
                    value={jobTitle}
                    maxLength={200}
                    required
                    autoFocus
                    disabled={isVerifying}
                    aria-invalid={hasTitleError}
                    aria-describedby={hasTitleError ? 'run-job-title-error' : 'run-job-title-help'}
                    placeholder={t('simulation2.runReview.jobTitlePlaceholder')}
                    className="border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]"
                    onChange={(event) => setJobTitle(event.target.value)}
                  />
                  {hasTitleError ? (
                    <p id="run-job-title-error" role="alert" className="text-xs text-red-700">
                      {t('simulation2.runReview.jobTitleRequired')}
                    </p>
                  ) : (
                    <p id="run-job-title-help" className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                      {t('simulation2.runReview.jobTitleHelp')}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="run-job-description" className="text-[var(--pfm-text,#132238)]">
                    {t('simulation2.runReview.jobDescription')}
                    <span className="ml-1 text-xs font-normal text-[var(--pfm-text-muted,#5d6b7c)]">
                      {t('simulation2.runReview.optional')}
                    </span>
                  </Label>
                  <Textarea
                    id="run-job-description"
                    value={jobDescription}
                    maxLength={2000}
                    rows={3}
                    disabled={isVerifying}
                    aria-describedby="run-job-description-help"
                    placeholder={t('simulation2.runReview.jobDescriptionPlaceholder')}
                    className="resize-y border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]"
                    onChange={(event) => setJobDescription(event.target.value)}
                  />
                  <p id="run-job-description-help" className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                    {t('simulation2.runReview.jobDescriptionHelp')}
                  </p>
                </div>
              </div>
            </section>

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
              type="submit"
              className="min-h-11 bg-[var(--pfm-primary,#07539a)] px-5 text-white hover:brightness-95"
              disabled={isVerifying || !!error || !simulationId || hasTitleError}
            >
              {isVerifying ? t('simulation2.runReview.verifying') : t('simulation2.runReview.confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
