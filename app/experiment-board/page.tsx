'use client';

import { ExperimentBoardPage } from '@/components/pages/experiment-board/ExperimentBoardPage';
import { ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

/** 로그인한 사용자의 공동 실험 게시판 라우트다. */
export default function Page() {
  return <ProtectedPfmRoute>{user => <ExperimentBoardPage user={user} />}</ProtectedPfmRoute>;
}
