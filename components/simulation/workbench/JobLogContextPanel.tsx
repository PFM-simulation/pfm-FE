'use client';

import { FileText, Loader2, TriangleAlert } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { DEFAULT_JOB_LOG_LINES } from '@/lib/api/jobs';
import { useJobLog } from './useJobLog';

interface JobLogContextPanelProps {
  jobId: string | null;
  enabled: boolean;
}

/** Displays the selected Result Job's read-only Lab log tail at the panel bottom. */
export function JobLogContextPanel({
  jobId,
  enabled,
}: JobLogContextPanelProps) {
  const { t } = useOptionalLanguage();
  const {
    data,
    error,
    isLoading,
    isRefreshing,
  } = useJobLog({
    jobId,
    enabled,
    lines: DEFAULT_JOB_LOG_LINES,
  });
  const readableLog = data && !data.error && !data.message ? data : null;

  return (
    <section
      className="space-y-3 border-t border-[var(--pfm-border,#e2e8f0)] pt-4 text-[var(--pfm-text,#0f172a)]"
      aria-label={t('simulation2.jobLog.title')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-[var(--pfm-primary,#1d4ed8)]" />
            <h2 className="truncate text-sm font-semibold tracking-tight">
              {t('simulation2.jobLog.title')}
            </h2>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--pfm-text-muted,#64748b)]" title={jobId ?? '-'}>
            {jobId ?? t('simulation2.jobLog.noJob')}
          </p>
        </div>
        {jobId && (
          <div className="flex shrink-0 items-center gap-1.5 text-[10px] text-[var(--pfm-text-muted,#64748b)]">
            {isRefreshing && (
              <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
            )}
            <span>{t('simulation2.jobLog.polling')}</span>
          </div>
        )}
      </div>

      {!jobId ? (
        <div className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-dashed border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-4 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.jobLog.noJobDescription')}
        </div>
      ) : (
        <div className="space-y-3">
          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-[var(--pfm-text-muted,#64748b)]" aria-live="polite">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--pfm-primary,#1d4ed8)] motion-reduce:animate-none" />
              {t('simulation2.jobLog.loading')}
            </div>
          )}

          {!isLoading && error && (
            <ApiErrorNotice
              error={error}
              title={t('simulation2.jobLog.loadFailed')}
              compact
            />
          )}

          {!isLoading && data?.error && (
            <div role="alert" className="space-y-2 rounded-[var(--pfm-radius-panel,0.75rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-danger,#b23b47)_30%,transparent)] bg-[var(--pfm-status-danger-soft,#fff1f2)] p-3 text-xs text-[var(--pfm-status-danger,#b23b47)]">
              <div className="flex items-center gap-2 font-semibold">
                <TriangleAlert className="h-4 w-4 shrink-0" />
                {t('simulation2.jobLog.readFailed')}
              </div>
              <p className="break-words leading-5">{data.error}</p>
            </div>
          )}

          {!isLoading && data?.message && (
            <div className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-dashed border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-4 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
              {t('simulation2.jobLog.notFound')}
            </div>
          )}

          {readableLog && (
            <>
              <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--pfm-text-muted,#64748b)]" aria-live="polite">
                <span>{t('simulation2.jobLog.latest')} {DEFAULT_JOB_LOG_LINES}{t('simulation2.jobLog.linesUnit')}</span>
                <span>
                  {t('simulation2.jobLog.total')} {readableLog.totalLines ?? 0}{t('simulation2.jobLog.linesUnit')}
                </span>
              </div>
              {readableLog.log ? (
                <pre
                  className="max-h-96 min-h-48 min-w-0 max-w-full overflow-auto whitespace-pre rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-log-background,#0f172a)] p-3 font-mono text-[11px] leading-5 text-[var(--pfm-log-text,#e2e8f0)]"
                  aria-label={t('simulation2.jobLog.content')}
                  tabIndex={0}
                >
                  {readableLog.log}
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
