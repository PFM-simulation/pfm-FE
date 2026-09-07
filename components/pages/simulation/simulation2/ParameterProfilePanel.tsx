'use client';

import type { ReactElement } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { TextCopyButton } from '@/components/common/TextCopyButton';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InputFilePreview, type InputFilePreviewProps } from '@/components/simulation/workbench/InputFilePreview';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import type { ParameterProfileDocument } from './parameterProfile';

export type ParameterProfilePreviewMode = 'markdown' | 'input';

export interface ParameterProfilePanelProps {
  document: ParameterProfileDocument;
  panelId: string;
  tabId: string;
  previewMode: ParameterProfilePreviewMode;
  onPreviewModeChange: (mode: ParameterProfilePreviewMode) => void;
  inputPreview: InputFilePreviewProps;
}

/** Switches between the current Markdown summary and the saved input file preview. */
export function ParameterProfilePanel({
  document,
  panelId,
  tabId,
  previewMode,
  onPreviewModeChange,
  inputPreview,
}: ParameterProfilePanelProps): ReactElement {
  const { t } = useOptionalLanguage();
  const isMobilePresentation = useMobileWorkbenchPresentation() === true;
  const copyAction = previewMode === 'markdown' ? (
    <TextCopyButton
      content={document.markdown}
      idleLabel={t('simulation2.parameters.profileCopy')}
      copiedLabel={t('simulation2.parameters.profileCopied')}
      failedLabel={t('simulation2.parameters.profileCopyFailed')}
      showLabel={!isMobilePresentation}
    />
  ) : null;

  return (
    <section
      id={panelId}
      role="tabpanel"
      aria-labelledby={tabId}
      className="min-w-0 overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] shadow-[0_1px_3px_rgb(15_23_42/0.08)]"
    >
      {!isMobilePresentation && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
              {t('simulation2.parameters.profileTitle')}
            </h2>
            <p className="mt-1 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.parameters.profileDescription')}
            </p>
          </div>
          {copyAction}
        </header>
      )}
      <Tabs value={previewMode} onValueChange={value => onPreviewModeChange(value as ParameterProfilePreviewMode)}>
        <div className="flex min-w-0 items-center gap-[var(--spacing-sm)] border-b border-[var(--pfm-border)] px-[var(--page-gutter)] py-[var(--spacing-xs)]">
          <TabsList className="grid min-w-0 flex-1 grid-cols-2" aria-label={t('simulation2.parameters.profilePreviewFormat')}>
            <TabsTrigger value="markdown">{t('simulation2.parameters.profileMarkdownPreview')}</TabsTrigger>
            <TabsTrigger value="input">{t('simulation2.parameters.profileInputPreview')}</TabsTrigger>
          </TabsList>
          {isMobilePresentation && copyAction}
        </div>
        <TabsContent value="markdown" className="mt-0">
          <div className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-2 text-[0.6875rem] text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.parameters.profileConfiguredCount')}
            {' '}
            <span className="font-mono tabular-nums text-[var(--pfm-text,#132238)]">
              {document.configuredParameterCount}
            </span>
            <span aria-hidden="true"> · </span>
            {t('simulation2.parameters.profileSectionCount')}
            {' '}
            <span className="font-mono tabular-nums text-[var(--pfm-text,#132238)]">
              {document.sectionCount}
            </span>
          </div>
          <div className="min-w-0 max-w-none p-[var(--card-padding)] text-sm text-[var(--pfm-text,#132238)] [overflow-wrap:anywhere]">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                h1: ({ node, ...props }) => {
                  void node;
                  return <h1 {...props} className="mb-[var(--spacing-md)] text-[length:var(--font-size-title)] font-semibold leading-snug" />;
                },
                h2: ({ node, ...props }) => {
                  void node;
                  return <h2 {...props} className="mb-[var(--spacing-sm)] mt-[var(--section-spacing)] border-b border-[var(--pfm-border,#e2e8f0)] pb-1 text-[length:var(--font-size-section)] font-semibold first:mt-0" />;
                },
                blockquote: ({ node, ...props }) => {
                  void node;
                  return <blockquote {...props} className="my-3 border-l-2 border-[var(--pfm-primary,#07539a)] pl-3 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]" />;
                },
                ul: ({ node, ...props }) => {
                  void node;
                  return <ul {...props} className="my-[var(--spacing-sm)] list-disc space-y-1 pl-5 leading-normal" />;
                },
                p: ({ node, ...props }) => {
                  void node;
                  return <p {...props} className="my-[var(--spacing-sm)] leading-normal" />;
                },
                table: ({ node, ...props }) => {
                  void node;
                  return <div className="min-w-0 overflow-x-auto"><table {...props} className="w-full text-left" /></div>;
                },
                pre: ({ node, ...props }) => {
                  void node;
                  return <pre {...props} className="min-w-0 max-w-full overflow-x-auto whitespace-pre" />;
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
        </TabsContent>
        <TabsContent value="input" className="mt-0">
          <InputFilePreview {...inputPreview} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
