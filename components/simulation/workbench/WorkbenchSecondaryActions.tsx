'use client';

import {
  Bug,
  ExternalLink,
  FileSpreadsheet,
  FlaskConical,
  MoreHorizontal,
  RefreshCw,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  BugReportButton,
} from './BugReportButton';
import { BUG_REPORT_FORM_URL } from './bugReportLink';

interface WorkbenchSecondaryActionsProps {
  onRefresh: () => void;
  onOpenExperimentDashboard?: () => void;
  onOpenFeedbackSheet?: () => void;
}

/**
 * 좁은 화면에서 보조 명령을 하나의 overflow menu로 압축하는 Presentation 경계다.
 */
export function WorkbenchSecondaryActions({
  onRefresh,
  onOpenExperimentDashboard,
  onOpenFeedbackSheet,
}: WorkbenchSecondaryActionsProps) {
  const { t } = useOptionalLanguage();
  const menuLabel = [
    t('simulation2.toolbar.refresh'),
    ...(onOpenExperimentDashboard ? ['실험 대시보드'] : []),
    ...(onOpenFeedbackSheet ? ['Feedback sheet'] : []),
    t('pfm.action.bug_report'),
  ].join(' / ');

  return (
    <>
      <div className="hidden items-center gap-1.5 sm:flex [@media(max-width:932px)_and_(max-height:536px)]:hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-[var(--pfm-primary,#07539a)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          onClick={onRefresh}
          title={t('simulation2.toolbar.refresh')}
          aria-label={t('simulation2.toolbar.refresh')}
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
        {onOpenExperimentDashboard && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] px-2.5 text-xs text-[var(--pfm-text-muted,#5d6b7c)] [@media(pointer:coarse)]:h-11"
            onClick={onOpenExperimentDashboard}
            title="실험 대시보드 열기"
            aria-label="실험 대시보드 열기"
          >
            <FlaskConical className="h-3.5 w-3.5 min-[900px]:mr-1.5" />
            <span className="hidden min-[900px]:inline">실험</span>
          </Button>
        )}
        {onOpenFeedbackSheet && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] px-2.5 text-xs text-[var(--pfm-text-muted,#5d6b7c)] [@media(pointer:coarse)]:h-11"
            onClick={onOpenFeedbackSheet}
            title="Feedback sheet 열기"
          >
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
            Sheet
          </Button>
        )}
        <BugReportButton className="h-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] px-2.5 text-xs text-[var(--pfm-text-muted,#5d6b7c)] [@media(pointer:coarse)]:h-11" />
      </div>

      <div className="sm:hidden [@media(max-width:932px)_and_(max-height:536px)]:block">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 min-h-11 w-11 min-w-11 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-[var(--pfm-primary,#07539a)]"
              title={menuLabel}
              aria-label={menuLabel}
            >
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="min-w-48 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-1.5 shadow-[var(--pfm-shadow-overlay)]"
          >
            <DropdownMenuItem
              className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
              onSelect={onRefresh}
            >
              <RefreshCw className="h-4 w-4" />
              {t('simulation2.toolbar.refresh')}
            </DropdownMenuItem>
            {onOpenExperimentDashboard && (
              <DropdownMenuItem
                className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
                onSelect={onOpenExperimentDashboard}
              >
                <FlaskConical className="h-4 w-4" />
                실험 대시보드
              </DropdownMenuItem>
            )}
            {onOpenFeedbackSheet && (
              <DropdownMenuItem
                className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
                onSelect={onOpenFeedbackSheet}
              >
                <FileSpreadsheet className="h-4 w-4" />
                Feedback sheet
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <a
                href={BUG_REPORT_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
              >
                <Bug className="h-4 w-4" />
                {t('pfm.action.bug_report')}
                <ExternalLink className="ml-auto h-3.5 w-3.5 text-[var(--pfm-text-muted,#5d6b7c)]" />
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}
