'use client';

import type { ReactNode } from 'react';
import { useId, useState } from 'react';
import { Info } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';

interface ContextInformationDisclosureProps {
  children: ReactNode;
  heading?: ReactNode;
  className?: string;
  contentClassName?: string;
}

/** Keeps technical run identities hidden until the user explicitly requests them. */
export function ContextInformationDisclosure({
  children,
  heading = null,
  className = '',
  contentClassName = '',
}: ContextInformationDisclosureProps) {
  const { t } = useOptionalLanguage();
  const contentId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const buttonLabel = isExpanded
    ? t('simulation2.context.hideInformation')
    : t('simulation2.context.showInformation');

  return (
    <div className={`space-y-3 ${className}`.trim()}>
      <div className={`flex items-center gap-3 ${heading ? 'justify-between' : 'justify-end'}`}>
        {heading}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={`h-8 w-8 shrink-0 rounded-full border-[var(--pfm-border,#e2e8f0)] transition-colors [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 ${
            isExpanded
              ? 'border-[var(--pfm-primary,#1d4ed8)] bg-[var(--pfm-primary-soft,#eff6ff)] text-[var(--pfm-primary,#1d4ed8)]'
              : 'text-[var(--pfm-text-muted,#64748b)]'
          }`}
          title={buttonLabel}
          aria-label={buttonLabel}
          aria-expanded={isExpanded}
          aria-controls={contentId}
          onClick={() => setIsExpanded(current => !current)}
        >
          <Info className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {isExpanded && (
        <div id={contentId} className={contentClassName}>
          {children}
        </div>
      )}
    </div>
  );
}
