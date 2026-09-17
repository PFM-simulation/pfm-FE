'use client';

import { useEffect, useState } from 'react';
import { FileText, Maximize2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InputFileCodeViewer } from '@/components/simulation/InputFileCodeViewer';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import { InputFileCopyButton } from './InputFileCopyButton';

interface InputFilePreviewDialogProps {
  inputFileContent: string | null;
}

/**
 * Expands the read-only solver input into a viewport-sized, accessible dialog.
 */
export function InputFilePreviewDialog({
  inputFileContent,
}: InputFilePreviewDialogProps) {
  const { t } = useOptionalLanguage();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!inputFileContent) setIsOpen(false);
  }, [inputFileContent]);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-[var(--pfm-text-muted,#64748b)] aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          aria-disabled={!inputFileContent}
          title={t('simulation2.inputPreview.fullScreen')}
          aria-label={t('simulation2.inputPreview.fullScreen')}
          onClick={(event) => {
            if (!inputFileContent) event.preventDefault();
          }}
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </DialogTrigger>

      <DialogContent data-ui-dialog-layout="fullscreen" className="grid h-[calc(100dvh-1rem)] w-[calc(100%_-_1rem)] max-w-none grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-0 text-[var(--pfm-text,#132238)] sm:h-[92dvh] sm:w-[92vw] sm:rounded-[var(--pfm-radius-panel,0.75rem)] [&>button]:right-3 [&>button]:top-3 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
        <DialogHeader className="min-w-0 border-b border-[var(--pfm-border,#d9e2ec)] px-5 py-4 pr-16 text-left">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <DialogTitle className="flex min-w-0 items-center gap-2 text-base text-[var(--pfm-text,#132238)]">
              <FileText
                className="h-4 w-4 shrink-0 text-[var(--pfm-primary,#07539a)]"
                aria-hidden="true"
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">{t('simulation2.inputPreview.fullScreenTitle')}</span>
            </DialogTitle>
            <InputFileCopyButton
              content={inputFileContent}
              className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            />
          </div>
          <DialogDescription className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.inputPreview.fullScreenDescription')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 min-w-0 overflow-hidden bg-[var(--pfm-surface,#fff)] p-3 sm:p-4">
          <InputFileCodeViewer
            content={inputFileContent ?? ''}
            ariaLabel={t('simulation2.inputPreview.contentLabel')}
            className="h-full min-h-0 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] text-xs leading-5"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
