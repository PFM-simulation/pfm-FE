'use client';

import type { ReactNode } from 'react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { ContextPanelSection } from './ContextPanelSection';
import { WORKBENCH_DISCLOSURE_KEYS } from './workbenchPreferencesStorage';

interface ResultContextPanelProps {
  resultList: ReactNode;
}

export function ResultContextPanel({
  resultList,
}: ResultContextPanelProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <ContextPanelSection
          title={t('simulation2.context.resultList')}
          headingLevel={2}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.resultList}
        >
          {resultList}
        </ContextPanelSection>
      </div>
    </div>
  );
}
