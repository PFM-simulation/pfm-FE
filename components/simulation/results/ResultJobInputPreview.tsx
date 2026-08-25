'use client';

import { FileText, Loader2, RotateCcw } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InputFilePreviewDialog } from '@/components/simulation/workbench/InputFilePreviewDialog';
import { Button } from '@/components/ui/button';
import { RESULT_SUBTLE_SURFACE_STYLE } from './ResultPresentation';
import { useResultJobInputPreview } from './useResultExplorerData';

interface ResultJobInputPreviewProps {
  jobId: string | null;
}

function formatBytes(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '-';
  if (value === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = value;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

/** Displays the exact Lab AA_PFM_input.TXT used by the Result's owning Job. */
export function ResultJobInputPreview({
  jobId,
}: ResultJobInputPreviewProps) {
  const { t } = useOptionalLanguage();
  const {
    inputFile,
    isLoading,
    error,
    retry,
  } = useResultJobInputPreview({ jobId });

  if (!jobId) return null;

  return (
    <section
      className="space-y-2.5"
      aria-labelledby="result-job-input-preview-title"
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h4
            id="result-job-input-preview-title"
            className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--pfm-text,#132238)]"
          >
            <FileText
              className="h-3.5 w-3.5 shrink-0 text-[var(--pfm-primary,#07539a)]"
              aria-hidden="true"
            />
            {t('simulation2.resultInput.title')}
          </h4>
          <p className="mt-1 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.resultInput.description')}
          </p>
        </div>

        {inputFile && (
          <InputFilePreviewDialog
            key={inputFile.jobId}
            inputFileContent={inputFile.content || null}
          />
        )}
      </div>

      {isLoading && !inputFile && (
        <div
          className="flex min-h-28 items-center justify-center gap-2 rounded-[var(--pfm-radius-control,8px)] border px-4 py-6 text-xs text-[var(--pfm-text-muted,#5d6b7c)]"
          style={RESULT_SUBTLE_SURFACE_STYLE}
        >
          <Loader2
            className="h-4 w-4 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
          {t('simulation2.resultInput.loading')}
        </div>
      )}

      {error != null && (
        <div className="space-y-2">
          <ApiErrorNotice
            error={error}
            title={t('simulation2.resultInput.errorTitle')}
            compact
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-9 rounded-[var(--pfm-radius-control,8px)] text-xs [@media(pointer:coarse)]:min-h-11"
            disabled={isLoading}
            onClick={retry}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t('simulation2.resultInput.retry')}
          </Button>
        </div>
      )}

      {inputFile && (
        <div
          className="overflow-hidden rounded-[var(--pfm-radius-control,8px)] border"
          style={RESULT_SUBTLE_SURFACE_STYLE}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-[var(--pfm-border,#d9e2ec)] px-3 py-2 text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
            <span
              className="max-w-full truncate font-semibold text-[var(--pfm-text,#132238)]"
              title={inputFile.jobTitle}
            >
              {inputFile.jobTitle}
            </span>
            <span aria-hidden="true">·</span>
            <span>{inputFile.filename}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(inputFile.sizeBytes)}</span>
          </div>

          {inputFile.jobDescription && (
            <p className="border-b border-[var(--pfm-border,#d9e2ec)] px-3 py-2 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {inputFile.jobDescription}
            </p>
          )}

          {inputFile.content ? (
            <pre
              tabIndex={0}
              aria-label={t('simulation2.resultInput.contentLabel')}
              className="max-h-80 min-h-32 overflow-auto overscroll-contain whitespace-pre-wrap p-3 font-mono text-xs leading-5 text-[var(--pfm-text,#132238)] outline-none [overflow-wrap:anywhere] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#07539a)]"
            >
              {inputFile.content}
            </pre>
          ) : (
            <p className="px-3 py-6 text-center text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.resultInput.empty')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
