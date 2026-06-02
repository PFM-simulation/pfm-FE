'use client';

import React from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkBreaks from 'remark-breaks';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

import { cn } from '@/lib/utils';

interface MarkdownMessageProps {
  content: string;
  className?: string;
}

// 챗 버블에 맞춘 prose 스타일: stock prose 마진 축소, bg-muted 위 코드블록 대비 확보,
// 긴 URL/표/display 수식 오버플로 처리.
const PROSE_CLASSES =
  'prose prose-sm dark:prose-invert max-w-none text-sm max-md:text-xs break-words ' +
  'prose-p:my-1 prose-headings:my-2 prose-pre:my-2 prose-ul:my-1 prose-ol:my-1 ' +
  'prose-li:my-0.5 prose-blockquote:my-2 prose-hr:my-3 prose-table:my-2 ' +
  'prose-pre:bg-background/60 prose-pre:border prose-pre:text-foreground ' +
  'prose-code:before:content-none prose-code:after:content-none prose-a:text-primary ' +
  '[&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden';

// react-markdown은 커스텀 컴포넌트에 `node` prop을 넘기므로 destructure로 제거해 DOM에 새지 않게 한다.
const markdownComponents: Components = {
  a: ({ node, children, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  pre: ({ node, children, className, ...props }) => (
    <pre {...props} className={cn('overflow-x-auto', className)}>
      {children}
    </pre>
  ),
  table: ({ node, children, ...props }) => (
    <div className="overflow-x-auto">
      <table {...props}>{children}</table>
    </div>
  ),
};

/**
 * 어시스턴트 채팅 메시지를 GitHub Flavored Markdown + LaTeX 수식으로 렌더링한다.
 * 사용자/시스템 메시지에는 사용하지 않는다 (평문 유지).
 * KaTeX CSS는 app/layout.tsx에서 전역 import.
 */
export function MarkdownMessage({ content, className }: MarkdownMessageProps) {
  if (!content || content.trim().length === 0) return null;

  return (
    <div className={cn(PROSE_CLASSES, className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkBreaks]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false }]]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
