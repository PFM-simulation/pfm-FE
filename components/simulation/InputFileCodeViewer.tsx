import { Fragment } from 'react';

import { InputFileSyntaxHighlight } from '@/components/simulation/InputFileSyntaxHighlight';
import { cn } from '@/lib/utils';

interface InputFileCodeViewerProps {
  ariaLabel: string;
  className?: string;
  content: string;
  isFocusable?: boolean;
}

/**
 * Presents the immutable solver-input text as a numbered code view.
 * Line numbers are visual metadata only; copy and download keep the raw text.
 */
export function InputFileCodeViewer({
  ariaLabel,
  className,
  content,
  isFocusable = true,
}: InputFileCodeViewerProps) {
  const lines = content.split(/\r\n|\r|\n/);

  return (
    <pre
      tabIndex={isFocusable ? 0 : undefined}
      aria-label={ariaLabel}
      className={cn(
        'min-w-0 overflow-auto overscroll-contain bg-[var(--pfm-surface-subtle,#f7f9fc)] font-mono text-[var(--pfm-text,#132238)] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#07539a)]',
        className,
      )}
    >
      <code className="grid min-w-full grid-cols-[max-content_minmax(0,1fr)]">
        {lines.map((line, lineIndex) => (
          <Fragment key={`line-${lineIndex}`}>
            <span
              aria-hidden="true"
              className="select-none border-r border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-2 text-right text-[var(--pfm-text-muted,#64748b)]"
            >
              {lineIndex + 1}
            </span>
            <span className="min-w-0 whitespace-pre-wrap px-3 [overflow-wrap:anywhere]">
              {line.length > 0
                ? <InputFileSyntaxHighlight content={line} />
                : '\u200b'}
            </span>
          </Fragment>
        ))}
      </code>
    </pre>
  );
}
