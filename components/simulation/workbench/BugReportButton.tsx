'use client';

import { Bug, ExternalLink } from 'lucide-react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';

const BUG_REPORT_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfq8A5N4OiazD8WgRkgotzd8MEpmveOCr7OzDZNutBU9764Hw/viewform';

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
        <Bug className="h-3.5 w-3.5" />
        {t('pfm.action.bug_report')}
        <ExternalLink className="h-3 w-3 text-muted-foreground" />
      </a>
    </Button>
  );
}
