'use client';

import { Suspense } from 'react';

import { FeedbackBoardPage } from '@/components/pages/simulation/feedback/FeedbackBoardPage';
import { PfmAuthFallback, ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

function FeedbackSheetInner() {

  return (
    <ProtectedPfmRoute>
      {(user) => (
        <FeedbackBoardPage
          user={user}
        />
      )}
    </ProtectedPfmRoute>
  );
}

export default function FeedbackSheetRoute() {
  return (
    <Suspense fallback={<PfmAuthFallback />}>
      <FeedbackSheetInner />
    </Suspense>
  );
}
