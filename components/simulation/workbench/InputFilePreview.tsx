'use client';

import { Download, Loader2 } from 'lucide-react';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InputFileCodeViewer } from '@/components/simulation/InputFileCodeViewer';
import { Button } from '@/components/ui/button';
import { AA_PFM_INPUT_FILENAME } from '@/lib/api/simulations';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import { InputFileCopyButton } from './InputFileCopyButton';
import { InputFilePreviewDialog } from './InputFilePreviewDialog';

export interface InputFilePreviewProps {
  content: string | null;
  isLoading?: boolean;
  error?: unknown | null;
  hasUnsavedChanges?: boolean;
}

/** Displays the existing server-rendered text without generating or saving parameters. */
export function InputFilePreview({ content, isLoading = false, error = null, hasUnsavedChanges = false }: InputFilePreviewProps) {
  const { t } = useOptionalLanguage();
  const isMobilePresentation = useMobileWorkbenchPresentation() === true;
  const availableContent = hasUnsavedChanges || isLoading || error ? null : content;

  const downloadInput = () => {
    if (!availableContent) return;
    const url = URL.createObjectURL(new Blob([availableContent], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = AA_PFM_INPUT_FILENAME;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-w-0" data-parameter-input-preview="true">
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pfm-border)] px-3 ${isMobilePresentation ? 'py-0' : 'py-2'}`}>
        <p className={isMobilePresentation ? 'sr-only' : 'min-w-0 break-words text-xs text-[var(--pfm-text-muted)]'}>{t('simulation2.inputPreview.readOnly')}</p>
        <div className="flex shrink-0 items-center gap-1">
          <InputFilePreviewDialog inputFileContent={availableContent} />
          <InputFileCopyButton content={availableContent} />
          <Button type="button" variant="ghost" size="icon" disabled={!availableContent}
            title={t('simulation2.inputPreview.download')} aria-label={t('simulation2.inputPreview.download')}
            onClick={downloadInput}>
            <Download className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
      {hasUnsavedChanges ? (
        <p className="px-4 py-4 text-sm text-[var(--pfm-text-muted)]" role="status">{t('simulation2.inputPreview.saveChanges')}</p>
      ) : isLoading ? (
        <p className="flex items-center gap-2 px-4 py-4 text-sm text-[var(--pfm-text-muted)]" role="status">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t('simulation2.inputPreview.loading')}
        </p>
      ) : error ? (
        <div className="p-4"><ApiErrorNotice error={error} compact /></div>
      ) : availableContent ? (
        <InputFileCodeViewer content={availableContent} ariaLabel={t('simulation2.inputPreview.contentLabel')}
          className="w-full max-w-full overflow-x-hidden px-1 py-3 text-xs leading-5" />
      ) : (
        <p className="px-4 py-4 text-sm text-[var(--pfm-text-muted)]">{t('simulation2.inputPreview.unavailable')}</p>
      )}
    </div>
  );
}
