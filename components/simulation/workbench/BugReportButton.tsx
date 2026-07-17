'use client';

import { Bug, ExternalLink } from 'lucide-react';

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
  return (
    <Button asChild variant="outline" size="sm" className={className}>
      <a
        href={BUG_REPORT_FORM_URL}
        target="_blank"
        rel="noopener noreferrer"
        title="새 탭에서 버그 리포트 Google Form 열기"
      >
        <Bug className="h-3.5 w-3.5" />
        버그 리포트
        <ExternalLink className="h-3 w-3 text-muted-foreground" />
      </a>
    </Button>
  );
}
