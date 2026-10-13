'use client';

import React from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkBreaks from 'remark-breaks';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

import { cn } from '@/lib/utils';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { transformChatMarkdownUrl } from './chatMarkdownUrls';

interface MarkdownMessageProps {
  content: string;
  className?: string;
}

// 챗 버블에 맞춘 prose 스타일: stock prose 마진 축소, bg-muted 위 코드블록 대비 확보,
// 긴 URL/표/display 수식 오버플로 처리.
const PROSE_CLASSES =
  'prose prose-sm dark:prose-invert min-w-0 max-w-full text-sm [overflow-wrap:anywhere] ' +
  'prose-p:my-1 prose-headings:my-2 prose-pre:my-2 prose-ul:my-1 prose-ol:my-1 ' +
  'prose-li:my-0.5 prose-blockquote:my-2 prose-hr:my-3 prose-table:my-2 ' +
  'prose-pre:bg-background/60 prose-pre:border prose-pre:text-foreground ' +
  'prose-code:before:content-none prose-code:after:content-none prose-a:text-primary ' +
  '[&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden';

/**
 * Convert LaTeX delimiters only outside code. Display delimiters must occupy
 * their own paragraph: escaped interval brackets inside a table are data and
 * must never consume the following cells or rows as one display equation.
 */
function normalizeMathDelimiters(text: string): string {
  const normalizeProse = (prose: string) => prose
    .replace(/(^|\n)[ \t]*\\\[([\s\S]*?)\\\][ \t]*(?=\n|$)/g,
      (_, prefix: string, expr: string) => `${prefix}\n$$\n${expr.trim()}\n$$\n`)
    .replace(/\\\(([^\n]*?)\\\)/g, (_, expr: string) => `$${expr.trim()}$`);
  const codeRegions = /(`+|~{3,})[\s\S]*?\1/g;
  let result = '';
  let position = 0;
  for (const match of text.matchAll(codeRegions)) {
    const start = match.index!;
    result += normalizeProse(text.slice(position, start)) + match[0];
    position = start + match[0].length;
  }
  return result + normalizeProse(text.slice(position));
}

function ChatMarkdownTable({ children, className, ...props }: React.ComponentPropsWithoutRef<'table'>) {
  const { t } = useOptionalLanguage();

  return (
    <div
      className="my-2 min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-md border border-[var(--pfm-border,#e2e8f0)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pfm-primary,#1d4ed8)]"
      role="region"
      aria-label={t('simulation2.chat.dataTable')}
      tabIndex={0}
    >
      <table
        {...props}
        className={cn(
          '!my-0 w-full min-w-[24rem] text-left text-xs text-[var(--pfm-text,#132238)]',
          '[&_th]:whitespace-nowrap [&_th]:bg-[var(--pfm-surface-subtle,#f7f9fc)] [&_th]:px-3 [&_th]:py-2',
          '[&_td]:border-t [&_td]:border-[var(--pfm-border,#e2e8f0)] [&_td]:px-3 [&_td]:py-2 [&_td]:align-top',
          '[&_tr:nth-child(even)]:bg-[var(--pfm-surface,#fff)]',
          className,
        )}
      >
        {children}
      </table>
    </div>
  );
}

// react-markdown은 커스텀 컴포넌트에 `node` prop을 넘기므로 destructure로 제거해 DOM에 새지 않게 한다.
const markdownComponents: Components = {
  img: ({ node, src, alt, className, ...props }) => {
    void node;

    if (!src) return <span>{alt}</span>;

    return (
      // Inline scientific PNGs must not be sent to Next's remote image optimizer.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        {...props}
        src={src}
        alt={alt || 'Scientific diagram'}
        loading="lazy"
        decoding="async"
        className={cn('my-2 h-auto max-w-full rounded-md object-contain', className)}
      />
    );
  },
  a: ({ node, children, ...props }) => {
    void node;

    return (
      <a {...props} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  pre: ({ node, children, className, ...props }) => {
    void node;

    return (
      <pre {...props} className={cn('min-w-0 max-w-full overflow-x-auto whitespace-pre', className)}>
        {children}
      </pre>
    );
  },
  table: ({ node, children, ...props }) => {
    void node;

    return <ChatMarkdownTable {...props}>{children}</ChatMarkdownTable>;
  },
};

/**
 * 어시스턴트 채팅 메시지를 GitHub Flavored Markdown + LaTeX 수식으로 렌더링한다.
 * 사용자/시스템 메시지에는 사용하지 않는다 (평문 유지).
 * KaTeX CSS는 app/layout.tsx에서 전역 import.
 */
export function MarkdownMessage({ content, className }: MarkdownMessageProps) {
  if (!content || content.trim().length === 0) return null;

  const normalized = normalizeMathDelimiters(content);

  return (
    <div className={cn(PROSE_CLASSES, className)}>
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm, remarkMath, remarkBreaks]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false }]]}
        components={markdownComponents}
        urlTransform={transformChatMarkdownUrl}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
