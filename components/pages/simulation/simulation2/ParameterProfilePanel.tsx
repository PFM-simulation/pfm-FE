'use client';

import type { ReactElement } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { TextCopyButton } from '@/components/common/TextCopyButton';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';

import type { ParameterProfileDocument } from './parameterProfile';

export interface ParameterProfilePanelProps {
  document: ParameterProfileDocument;
  panelId: string;
  tabId: string;
}

/** Renders the generated parameter Markdown while copying its unmodified source text. */
export function ParameterProfilePanel({
  document,
  panelId,
  tabId,
}: ParameterProfilePanelProps): ReactElement {
  const { t } = useOptionalLanguage();

  return (
    <section
      id={panelId}
      role="tabpanel"
      aria-labelledby={tabId}
      className="overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] shadow-[0_1px_3px_rgb(15_23_42/0.08)]"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
            {t('simulation2.parameters.profileTitle')}
          </h2>
          <p className="mt-1 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.parameters.profileDescription')}
          </p>
        </div>
        <TextCopyButton
          content={document.markdown}
          idleLabel={t('simulation2.parameters.profileCopy')}
          copiedLabel={t('simulation2.parameters.profileCopied')}
          failedLabel={t('simulation2.parameters.profileCopyFailed')}
          showLabel
        />
      </header>
      <div className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-2 text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">
        {t('simulation2.parameters.profileConfiguredCount')}
        {' '}
        <span className="font-mono tabular-nums text-[var(--pfm-text,#132238)]">
          {document.configuredParameterCount}/{document.totalParameterCount}
        </span>
        <span aria-hidden="true"> · </span>
        {t('simulation2.parameters.profileSectionCount')}
        {' '}
        <span className="font-mono tabular-nums text-[var(--pfm-text,#132238)]">
          {document.sectionCount}
        </span>
      </div>
      <div className="max-w-none overflow-x-auto px-4 py-4 text-sm text-[var(--pfm-text,#132238)]">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ node, ...props }) => {
              void node;
              return <h1 {...props} className="mb-3 text-xl font-bold tracking-tight" />;
            },
            h2: ({ node, ...props }) => {
              void node;
              return <h2 {...props} className="mb-2 mt-5 border-b border-[var(--pfm-border,#e2e8f0)] pb-1.5 text-sm font-semibold first:mt-0" />;
            },
            blockquote: ({ node, ...props }) => {
              void node;
              return <blockquote {...props} className="my-3 border-l-2 border-[var(--pfm-primary,#07539a)] pl-3 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]" />;
            },
            ul: ({ node, ...props }) => {
              void node;
              return <ul {...props} className="my-2 list-disc space-y-1.5 pl-5 leading-6" />;
            },
            p: ({ node, ...props }) => {
              void node;
              return <p {...props} className="my-2 leading-6" />;
            },
            code: ({ node, ...props }) => {
              void node;
              return <code {...props} className="rounded bg-[var(--pfm-surface-inset,#eef3f8)] px-1 py-0.5 font-mono text-[0.8em] [overflow-wrap:anywhere]" />;
            },
          }}
        >
          {document.markdown}
        </ReactMarkdown>
      </div>
    </section>
  );
}
