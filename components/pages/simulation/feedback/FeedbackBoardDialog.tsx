'use client';

import type { FeedbackBoardKind } from '@/lib/api/feedbackForms';
import { useRef } from 'react';
import { Move, MoveDiagonal2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { FeedbackBoardPage } from './FeedbackBoardPage';
import type { FeedbackBoardUser } from './feedbackBoardModel';
import { useFeedbackDialogPosition } from './useFeedbackDialogPosition';

interface FeedbackBoardDialogProps {
  user: FeedbackBoardUser;
  boardKind?: FeedbackBoardKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** 현재 작업 화면을 유지하면서 같은 피드백 게시판을 PC·모바일 모달로 연다. */
export function FeedbackBoardDialog({ user, open, onOpenChange, boardKind = 'feedback' }: FeedbackBoardDialogProps) {
  const label = boardKind === 'experiment' ? '실험 게시판' : '피드백';
  const title = boardKind === 'experiment' ? '실험 게시판' : '연구자 피드백 게시판';
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const drag = useFeedbackDialogPosition(open, boardKind === 'experiment' ? {
    defaultWidth: 'min(64rem, calc(100vw - 24px))',
    defaultMaxHeight: 'min(56rem, calc(var(--ui-viewport-height, 100dvh) - 24px))',
  } : {});

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent
      ref={drag.contentRef}
      // Keep Radix's scroll lock on the active board when opened over another modal.
      showOverlay="transparent"
      data-feedback-dialog="true"
      data-board-kind={boardKind}
      className="flex min-h-0 max-w-none flex-col overflow-hidden rounded-lg bg-white p-0 text-slate-900 shadow-sm [&_.ui-button]:relative"
      style={{ ...drag.positionStyle, ...drag.sizeStyle,
        padding: 0, gap: 0, overflow: 'hidden', animation: 'none', transition: 'none' }}
      onInteractOutside={event => event.preventDefault()}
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
      <DialogTitle className="sr-only">{title}</DialogTitle>
      <DialogDescription className="sr-only">{boardKind === 'experiment' ? '실험 기록과 첨부파일을 직접 작성하고 공유합니다.' : '연구 이슈와 개선 의견을 확인하고 작성합니다.'} 상단을 드래그하거나 이동 버튼에서 방향키로 창을 이동하고 Home 키로 중앙에 배치합니다. 오른쪽 아래 크기 조절 버튼을 드래그하거나 방향키로 크기를 바꾸고 Home 키로 기본 크기를 복원합니다.</DialogDescription>
      <button
        type="button"
        aria-label={`${label} 창 이동`}
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home"
        title="드래그 또는 방향키로 이동 · Home으로 중앙 배치"
        className={`flex min-h-11 shrink-0 touch-none select-none items-center gap-2 border-b bg-slate-50 px-3 pr-14 text-left text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 ${drag.isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        {...drag.moveHandleProps}
      >
        <Move className="h-4 w-4" aria-hidden="true" />
        <span>{label}</span>
        <span className="text-xs font-normal text-slate-500">드래그하여 이동</span>
      </button>
      <div data-feedback-scroll data-lenis-prevent
        className="min-h-0 flex-auto touch-pan-y overflow-y-auto overscroll-y-contain px-3 py-3 sm:px-4"
        style={{ WebkitOverflowScrolling: 'touch' }}>
        <FeedbackBoardPage user={user} embedded navigationMode="local" boardKind={boardKind} />
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1 border-t bg-slate-50 pl-3">
        <span className="text-xs text-slate-500">크기 조절</span>
        <button
          type="button"
          aria-label={`${label} 창 크기 조절`}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home"
          title="드래그 또는 방향키로 크기 조절 · Home으로 기본 크기 복원"
          data-resizing={drag.isResizing}
          className="flex h-11 w-11 shrink-0 cursor-nwse-resize touch-none select-none items-center justify-center rounded-br-lg hover:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
          {...drag.resizeHandleProps}
        >
          <MoveDiagonal2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </DialogContent>
  </Dialog>;
}
