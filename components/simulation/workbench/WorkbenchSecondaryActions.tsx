'use client';

import { useRef } from 'react';
import {
  Archive,
  MessageSquarePlus,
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

interface WorkbenchSecondaryActionsProps {
  onRefresh: () => void;
  onOpenFeedback?: () => void;
  onOpenExperimentBoard?: () => void;
}

/**
 * 좁은 화면에서 보조 명령을 하나의 overflow menu로 압축하는 Presentation 경계다.
 */
export function WorkbenchSecondaryActions({
  onRefresh,
  onOpenFeedback,
  onOpenExperimentBoard,
}: WorkbenchSecondaryActionsProps) {
  const { t } = useOptionalLanguage();
  const openAfterMenuRef = useRef<(() => void) | null>(null);
  const menuLabel = [
    t('simulation2.toolbar.refresh'),
    ...(onOpenFeedback ? [t('simulation2.toolbar.feedback')] : []),
    ...(onOpenExperimentBoard ? [t('nav.experimentBoard')] : []),
  ].join(' / ');

  return (
    <>
      <div
        className="hidden items-center gap-1.5 sm:flex [@media(max-width:932px)_and_(max-height:536px)]:!hidden"
        data-workbench-secondary-actions="expanded"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          onClick={onRefresh}
          title={t('simulation2.toolbar.refresh')}
          aria-label={t('simulation2.toolbar.refresh')}
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
        {onOpenFeedback && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] px-2.5 text-xs text-[var(--pfm-text-muted,#5d6b7c)] [@media(pointer:coarse)]:h-11"
            onClick={onOpenFeedback}
            title={t('simulation2.toolbar.openFeedback')}
          >
            <MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t('simulation2.toolbar.feedback')}
          </Button>
        )}
        {onOpenExperimentBoard && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] px-2.5 text-xs text-[var(--pfm-text-muted,#5d6b7c)] [@media(pointer:coarse)]:h-11"
            onClick={onOpenExperimentBoard}
          >
            <Archive className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t('nav.experimentBoard')}
          </Button>
        )}
      </div>

      <div
        className="sm:hidden [@media(max-width:932px)_and_(max-height:536px)]:!block"
        data-workbench-secondary-actions="compact"
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 min-h-11 w-11 min-w-11 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary"
              title={menuLabel}
              aria-label={menuLabel}
            >
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={() => {
              const open = openAfterMenuRef.current;
              if (!open) return;
              openAfterMenuRef.current = null;
              // 메뉴 포커스가 실행 버튼으로 돌아온 뒤 모달을 열어 닫기 시 복귀점을 보존한다.
              requestAnimationFrame(open);
            }}
            className="min-w-48 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-1.5 shadow-[var(--pfm-shadow-overlay)]"
          >
            <DropdownMenuItem
              className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
              onSelect={onRefresh}
            >
              <RefreshCw className="h-4 w-4" />
              {t('simulation2.toolbar.refresh')}
            </DropdownMenuItem>
            {onOpenFeedback && (
              <DropdownMenuItem
                className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
                onSelect={() => { openAfterMenuRef.current = onOpenFeedback; }}
              >
                <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                {t('simulation2.toolbar.feedback')}
              </DropdownMenuItem>
            )}
            {onOpenExperimentBoard && (
              <DropdownMenuItem
                className="min-h-11 gap-2 rounded-[var(--pfm-radius-control,8px)] text-sm"
                onSelect={() => { openAfterMenuRef.current = onOpenExperimentBoard; }}
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
                {t('nav.experimentBoard')}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}
