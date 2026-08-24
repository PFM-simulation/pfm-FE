'use client';

import { FileText, Loader2, RotateCw, TriangleAlert } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import type { JobLogResponse } from '@/lib/api/jobs';

interface JobLogContextPanelProps {
  jobId: string | null;
  data: JobLogResponse | null;
  error: unknown | null;
  isLoading: boolean;
  isRefreshing: boolean;
  onRetry: () => void;
}

/** Displays the selected Result Job's current read-only Lab log section snapshot. */
export function JobLogContextPanel({
  jobId,
  data,
  error,
  isLoading,
  isRefreshing,
  onRetry,
}: JobLogContextPanelProps) {
  const { t } = useOptionalLanguage();
  const hasReadableSnapshot = !!data && (
    data.message === null
    || data.log.length > 0
    || data.totalLines > 0
  );

  return (
    <section
      className="space-y-3 border-t border-[var(--pfm-border,#e2e8f0)] pt-4 text-[var(--pfm-text,#0f172a)]"
      aria-label={t('simulation2.jobLog.title')}
    >
      <div className="flex min-w-0 items-center gap-2">
        <FileText className="h-4 w-4 shrink-0 text-[var(--pfm-primary,#1d4ed8)]" />
        <h2 className="truncate text-sm font-semibold tracking-tight">
          {t('simulation2.jobLog.title')}
        </h2>
        {isRefreshing && (
          <Loader2 className="ml-auto h-4 w-4 shrink-0 animate-spin text-[var(--pfm-primary,#1d4ed8)] motion-reduce:animate-none" />
        )}
      </div>

      {!jobId ? (
        <div className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-dashed border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-4 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.jobLog.noJobDescription')}
        </div>
      ) : (
        <div className="space-y-3">
          {!isLoading && !error && !data && (
            <div className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-dashed border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-4 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
              {t('simulation2.jobLog.refreshDescription')}
            </div>
          )}

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-[var(--pfm-text-muted,#64748b)]" aria-live="polite">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--pfm-primary,#1d4ed8)] motion-reduce:animate-none" />
              {t('simulation2.jobLog.loading')}
            </div>
          )}

          {!isLoading && error && (
            <div className="space-y-2">
              <ApiErrorNotice
                error={error}
                title={t('simulation2.jobLog.loadFailed')}
                compact
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isRefreshing}
                onClick={onRetry}
              >
                <RotateCw className="mr-2 h-4 w-4" aria-hidden="true" />
                {t('simulation2.jobLog.retry')}
              </Button>
            </div>
          )}

          {!isLoading && data?.stale && (
            <div role="status" className="space-y-2 rounded-[var(--pfm-radius-panel,0.75rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-warning,#a15c07)_30%,transparent)] bg-[var(--pfm-status-warning-soft,#fef3c7)] p-3 text-xs text-[var(--pfm-status-warning,#a15c07)]">
              <div className="flex items-center gap-2 font-semibold">
                <TriangleAlert className="h-4 w-4 shrink-0" />
                {t('simulation2.jobLog.stale')}
              </div>
            </div>
          )}

          {!isLoading && data?.message && (
            <div className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-dashed border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-4 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
              {t('simulation2.jobLog.notFound')}
            </div>
          )}

          {hasReadableSnapshot && data && (
            <>
              <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--pfm-text-muted,#64748b)]" aria-live="polite">
                <span>{t('simulation2.jobLog.currentSection')}</span>
                <span>
                  {t('simulation2.jobLog.total')} {data.totalLines}{t('simulation2.jobLog.linesUnit')}
                </span>
              </div>
              {data.log ? (
                <pre
                  className="max-h-96 min-h-48 min-w-0 max-w-full overflow-x-hidden overflow-y-auto whitespace-pre-wrap break-words rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3 text-[11px] leading-5 text-[var(--pfm-text,#0f172a)]"
                  aria-label={t('simulation2.jobLog.content')}
                  tabIndex={0}
                >
                  {data.log}
                </pre>
              ) : (
                <div className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-dashed border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-4 text-xs text-[var(--pfm-text-muted,#64748b)]">
                  {t('simulation2.jobLog.empty')}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
