'use client';

import { useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { FeedbackBoardPage } from './FeedbackBoardPage';
import type { FeedbackBoardUser } from './feedbackBoardModel';

interface FeedbackBoardDialogProps {
  user: FeedbackBoardUser;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** 현재 작업 화면을 유지하면서 같은 피드백 게시판을 PC·모바일 모달로 연다. */
export function FeedbackBoardDialog({ user, open, onOpenChange }: FeedbackBoardDialogProps) {
  const returnFocusRef = useRef<HTMLElement | null>(null);

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent
      className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-6xl flex-col overflow-hidden bg-white p-0 text-slate-900"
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
      <DialogTitle className="sr-only">연구자 피드백 게시판</DialogTitle>
      <DialogDescription className="sr-only">연구 이슈와 개선 의견을 확인하고 작성합니다.</DialogDescription>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-4 pt-10 sm:px-6 sm:pb-6">
        <FeedbackBoardPage user={user} embedded navigationMode="local" />
      </div>
    </DialogContent>
  </Dialog>;
}
