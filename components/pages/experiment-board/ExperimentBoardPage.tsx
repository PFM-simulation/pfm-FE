'use client';

import { FeedbackBoardPage } from '@/components/pages/simulation/feedback/FeedbackBoardPage';
import type { FeedbackBoardUser } from '@/components/pages/simulation/feedback/feedbackBoardModel';

/** 직접 접근해도 인증 사용자와 같은 수동 실험 게시판을 제공한다. */
export function ExperimentBoardPage({ user }: { user: FeedbackBoardUser }) {
  return <main className="pb-16 pt-24"><FeedbackBoardPage user={user} boardKind="experiment" /></main>;
}
