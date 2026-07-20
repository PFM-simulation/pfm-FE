'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';

import { FeedbackSheetPage } from '@/components/pages/simulation/feedback/FeedbackSheetPage';
import { PfmAuthFallback, ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

function FeedbackSheetInner() {
  const params = useSearchParams();
  const jobId = params.get('jobId');

  return (
    <ProtectedPfmRoute>
      {(user) => (
        <FeedbackSheetPage
          user={user}
          initialJobId={jobId}
          mode="experimenter"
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
