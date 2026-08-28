'use client';

import { useEffect, useState } from 'react';
import { FileText, Maximize2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InputFileSyntaxHighlight } from '@/components/simulation/InputFileSyntaxHighlight';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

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

      <DialogContent className="grid h-[calc(100dvh-1rem)] w-[calc(100%_-_1rem)] max-w-none grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-0 text-[var(--pfm-text,#132238)] sm:h-[92dvh] sm:w-[92vw] sm:rounded-[var(--pfm-radius-panel,0.75rem)] [&>button]:right-3 [&>button]:top-3 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
        <DialogHeader className="border-b border-[var(--pfm-border,#d9e2ec)] px-5 py-4 pr-16 text-left">
          <DialogTitle className="flex items-center gap-2 text-base text-[var(--pfm-text,#132238)]">
            <FileText
              className="h-4 w-4 shrink-0 text-[var(--pfm-primary,#07539a)]"
              aria-hidden="true"
            />
            {t('simulation2.inputPreview.fullScreenTitle')}
          </DialogTitle>
          <DialogDescription className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.inputPreview.fullScreenDescription')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-hidden bg-[var(--pfm-surface,#fff)] p-3 sm:p-4">
          <pre
            tabIndex={0}
            aria-label={t('simulation2.inputPreview.contentLabel')}
            className="h-full min-h-0 overflow-auto overscroll-contain whitespace-pre-wrap rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-4 font-mono text-xs leading-5 text-[var(--pfm-text,#132238)] outline-none [overflow-wrap:anywhere] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#07539a)]"
          >
            <InputFileSyntaxHighlight content={inputFileContent ?? ''} />
          </pre>
        </div>
      </DialogContent>
    </Dialog>
  );
}
