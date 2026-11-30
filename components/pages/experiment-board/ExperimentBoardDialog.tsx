'use client';

import { FeedbackBoardDialog } from '@/components/pages/simulation/feedback/FeedbackBoardDialog';
import type { FeedbackBoardUser } from '@/components/pages/simulation/feedback/feedbackBoardModel';

/** 로그인 사용자 공동 실험 게시판을 현재 시뮬레이션 화면 위 모달로 연다. */
export function ExperimentBoardDialog({ user, open, onOpenChange }: {
  user: FeedbackBoardUser; open: boolean; onOpenChange: (open: boolean) => void;
}) {
  return <FeedbackBoardDialog user={user} open={open} onOpenChange={onOpenChange} boardKind="experiment" />;
}
