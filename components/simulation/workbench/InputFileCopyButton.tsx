'use client';

import { useEffect, useRef, useState } from 'react';
import { ClipboardCheck, ClipboardX, Copy } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type CopyState = 'copied' | 'failed' | 'idle';

interface InputFileCopyButtonProps {
  className?: string;
  content: string | null;
}

function copyWithTextareaFallback(content: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = content;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();

  const didCopy = document.execCommand('copy');
  textarea.remove();

  return didCopy;
}

/** Copies the exact server-rendered input text without transforming it. */
export function InputFileCopyButton({
  className,
  content,
}: InputFileCopyButtonProps) {
  const { t } = useOptionalLanguage();
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setCopyState('idle');
  }, [content]);

  useEffect(() => () => {
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
  }, []);

  const buttonLabel = copyState === 'copied'
    ? t('simulation2.inputPreview.copySuccess')
    : copyState === 'failed'
      ? t('simulation2.inputPreview.copyFailed')
      : t('simulation2.inputPreview.copy');

  const copyInputFile = async () => {
    if (!content) return;

    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);

    try {
      try {
        await navigator.clipboard.writeText(content);
      } catch {
        if (!copyWithTextareaFallback(content)) throw new Error('Clipboard copy failed');
      }

      setCopyState('copied');
      resetTimerRef.current = window.setTimeout(() => {
        setCopyState('idle');
        resetTimerRef.current = null;
      }, 1600);
    } catch {
      setCopyState('failed');
    }
  };

  const copyIcon = copyState === 'copied'
    ? <ClipboardCheck className="h-3.5 w-3.5 text-[var(--pfm-status-success,#166a4f)]" aria-hidden="true" />
    : copyState === 'failed'
      ? <ClipboardX className="h-3.5 w-3.5 text-[var(--pfm-status-danger,#b42318)]" aria-hidden="true" />
      : <Copy className="h-3.5 w-3.5" aria-hidden="true" />;

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn(
          'h-7 w-7 shrink-0 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11',
          className,
        )}
        disabled={!content}
        title={buttonLabel}
        aria-label={buttonLabel}
        onClick={() => { void copyInputFile(); }}
      >
        {copyIcon}
      </Button>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {copyState === 'idle' ? '' : buttonLabel}
      </span>
    </>
  );
}
