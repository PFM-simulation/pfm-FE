'use client';

import { Bug, ExternalLink } from 'lucide-react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { BUG_REPORT_FORM_URL } from './bugReportLink';

interface BugReportButtonProps {
  className?: string;
}

/**
 * PFM 시뮬레이션 사용자가 버그를 발견했을 때 외부 Google Form으로 이동하는 UI 경계 컴포넌트.
 */
export function BugReportButton({ className }: BugReportButtonProps) {
  const { t } = useLanguage();

  return (
    <Button asChild variant="outline" size="sm" className={className}>
      <a
        href={BUG_REPORT_FORM_URL}
        target="_blank"
        rel="noopener noreferrer"
        title={t('pfm.action.open_bug_report_form')}
      >
        <Bug className="h-4 w-4" />
        <span className="hidden sm:inline">{t('pfm.action.bug_report')}</span>
        <ExternalLink className="hidden h-3 w-3 text-muted-foreground md:block" />
      </a>
    </Button>
  );
}
