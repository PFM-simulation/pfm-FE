'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ClipboardCheck, ClipboardX, Copy } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type CopyState = 'copied' | 'failed' | 'idle';

export interface TextCopyButtonProps {
  className?: string;
  content: string | null;
  copiedLabel: string;
  failedLabel: string;
  idleLabel: string;
  showLabel?: boolean;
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

/** Copies exact text with Clipboard API and a legacy textarea fallback. */
export function TextCopyButton({
  className,
  content,
  copiedLabel,
  failedLabel,
  idleLabel,
  showLabel = false,
}: TextCopyButtonProps): ReactElement {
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
    ? copiedLabel
    : copyState === 'failed'
      ? failedLabel
      : idleLabel;

  const copyText = async () => {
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
        variant={showLabel ? 'outline' : 'ghost'}
        size={showLabel ? 'sm' : 'icon'}
        className={cn(
          showLabel
            ? 'h-9 shrink-0 gap-2 px-3 text-xs [@media(pointer:coarse)]:h-11'
            : 'h-7 w-7 shrink-0 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11',
          className,
        )}
        disabled={!content}
        title={buttonLabel}
        aria-label={buttonLabel}
        onClick={() => { void copyText(); }}
      >
        {copyIcon}
        {showLabel ? <span>{buttonLabel}</span> : null}
      </Button>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {copyState === 'idle' ? '' : buttonLabel}
      </span>
    </>
  );
}
