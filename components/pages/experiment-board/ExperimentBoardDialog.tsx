'use client';

import { useRef } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ExperimentBoardPage } from './ExperimentBoardPage';

interface ExperimentBoardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSaveId?: string | null;
}

/** 시뮬레이션 작업을 유지하며 공동 실험 게시판을 PC·모바일 창으로 연다. */
export function ExperimentBoardDialog({ open, onOpenChange, initialSaveId = null }: ExperimentBoardDialogProps) {
  const { t } = useOptionalLanguage();
  const returnFocusRef = useRef<HTMLElement | null>(null);

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent
      className="flex max-w-6xl flex-col rounded-lg [&_.ui-button]:relative"
      style={{ width: 'calc(100vw - 24px)', height: 'min(90dvh, 900px)', padding: 0, gap: 0, overflow: 'hidden' }}
      onOpenAutoFocus={() => {
        returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }}
      onCloseAutoFocus={event => {
        if (returnFocusRef.current?.isConnected) {
          event.preventDefault();
          returnFocusRef.current.focus();
        }
      }}
    >
      <div className="flex min-h-14 shrink-0 items-center border-b px-4 pr-16">
        <DialogTitle>{t('nav.experimentBoard')}</DialogTitle>
        <DialogDescription className="sr-only">저장된 실험의 결과와 파라미터를 확인합니다.</DialogDescription>
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
        <ExperimentBoardPage embedded initialSaveId={initialSaveId} />
      </div>
    </DialogContent>
  </Dialog>;
}
