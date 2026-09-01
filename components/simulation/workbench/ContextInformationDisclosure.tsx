'use client';

import type { ReactNode } from 'react';
import { useId } from 'react';
import { Info } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';

interface ContextInformationDisclosureProps {
  children: ReactNode;
  heading?: ReactNode;
  className?: string;
  contentClassName?: string;
}

/** Keeps technical run identities in a compact hover/focus preview. */
export function ContextInformationDisclosure({
  children,
  heading = null,
  className = '',
  contentClassName = '',
}: ContextInformationDisclosureProps) {
  const { t } = useOptionalLanguage();
  const contentId = useId();
  const previewLabel = t('simulation2.context.previewInformation');

  return (
    <div className={className}>
      <div className={`flex items-center gap-3 ${heading ? 'justify-between' : 'justify-end'}`}>
        {heading}
        <div className="group relative shrink-0">
          <span
            role="img"
            tabIndex={0}
            className="inline-flex h-8 w-8 cursor-help items-center justify-center rounded-full text-[var(--pfm-text-muted,#64748b)] outline-none transition-colors hover:text-[var(--pfm-primary,#1d4ed8)] focus-visible:text-[var(--pfm-primary,#1d4ed8)] focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#1d4ed8)] focus-visible:ring-offset-2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            aria-label={previewLabel}
            aria-describedby={contentId}
          >
            <Info className="h-4 w-4" aria-hidden="true" />
          </span>

          <div
            id={contentId}
            role="tooltip"
            tabIndex={-1}
            className="pointer-events-auto invisible absolute right-0 top-full z-50 w-56 max-w-[calc(100vw-2rem)] origin-top-right translate-y-1 pt-2 opacity-0 transition-[opacity,transform,visibility] group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 motion-reduce:transition-none"
          >
            <div
              className={`relative cursor-text select-text rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] p-3 text-[var(--pfm-text,#0f172a)] shadow-lg ${contentClassName}`.trim()}
            >
              <span
                className="absolute -top-[0.3125rem] right-[0.6875rem] h-2.5 w-2.5 rotate-45 border-l border-t border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)]"
                aria-hidden="true"
              />
              <div className="relative">
                {children}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
