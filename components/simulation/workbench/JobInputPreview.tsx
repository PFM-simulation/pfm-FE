'use client';

import { useContext } from 'react';
import { Download, Loader2, RotateCw } from 'lucide-react';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InputFileCodeViewer } from '@/components/simulation/InputFileCodeViewer';
import { Button } from '@/components/ui/button';
import { ContextPanelSection } from './ContextPanelSection';
import { InputFilePreviewDialog } from './InputFilePreviewDialog';
import { useJobInputPreview } from './useJobInputPreview';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import { WORKBENCH_DISCLOSURE_KEYS } from './workbenchPreferencesStorage';
import { ContextPanelActive } from './ContextPanel';

/** Independent execution-sidebar section for an existing Job's immutable input, including Jobs without Results. */
export function JobInputPreview({ jobId }: { jobId: string | null }) {
  return (
    <ContextPanelSection title="AA_PFM_Input Preview" persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationInputPreview} unmountOnCollapse>
      <JobInputPreviewContent jobId={jobId} />
    </ContextPanelSection>
  );
}

function JobInputPreviewContent({ jobId }: { jobId: string | null }) {
  const { t } = useOptionalLanguage();
  const isActive = useContext(ContextPanelActive);
  const preview = useJobInputPreview(jobId, isActive);
  const isMobile = useMobileWorkbenchPresentation() === true;
  const content = preview.file?.content ?? null;

  return (
      <div className="min-w-0 space-y-2" data-job-input-preview={isMobile ? 'mobile' : 'desktop'} aria-busy={preview.status === 'loading' || preview.status === 'waiting'}>
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs text-[var(--pfm-text-muted,#64748b)]" title={preview.file?.title}>
            {preview.file?.title ?? t('simulation2.jobInputPreview.readOnly')}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" data-job-input-download
              disabled={preview.status !== 'ready' || !preview.file} onClick={preview.download}
              aria-label={t('simulation2.inputPreview.download')} title={t('simulation2.inputPreview.download')}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8"
              disabled={!jobId || !preview.canRetry} onClick={preview.retry}
              aria-label={t('simulation2.jobInputPreview.reload')}>
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <InputFilePreviewDialog key={jobId + ':' + preview.status + ':' + isActive} inputFileContent={content} />
          </div>
        </div>
        {!jobId ? (
          <p className="text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.jobInputPreview.selectJob')}</p>
        ) : preview.status === 'waiting' || preview.status === 'loading' ? (
          <p className="flex items-center gap-2 text-xs" role="status">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            {t('simulation2.jobInputPreview.' + (preview.status === 'waiting' ? 'waiting' : 'loading'))}
          </p>
        ) : preview.status === 'error' || preview.status === 'unavailable' ? (
          <div className="space-y-2">
            {preview.message ? (
              <p className="break-words text-xs" role={preview.status === 'error' ? 'alert' : 'status'}>
                {t('simulation2.jobInputPreview.' + preview.message)}
              </p>
            ) : <ApiErrorNotice error={preview.error} title={t('simulation2.inputPreview.error')} compact />}
            {preview.canRetry && <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={preview.retry}>
              {t('simulation2.jobInputPreview.checkAgain')}
            </Button>}
          </div>
        ) : preview.file && content !== null ? (
          <>
            {!isMobile && <p className="break-all text-xs text-[var(--pfm-text-muted,#64748b)]">{preview.file.filename}</p>}
            <InputFileCodeViewer content={content} ariaLabel={t('simulation2.inputPreview.contentLabel')}
              className={isMobile ? 'max-h-[min(28dvh,12rem)] py-2 text-[11px] leading-4' : 'max-h-80 py-3 text-xs leading-5'} />
            {content.length === 0 && <p className="text-xs" role="status">{t('simulation2.jobInputPreview.empty')}</p>}
          </>
        ) : null}
      </div>
  );
}
