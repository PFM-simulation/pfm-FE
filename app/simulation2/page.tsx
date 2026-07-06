'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Simulation2Page } from '@/components/pages/simulation/Simulation2Page';
import { PfmAuthFallback, ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

function Simulation2Inner() {
  const params = useSearchParams();
  const sessionId = params.get('session');

  return (
    <ProtectedPfmRoute>
      {(user) => (
        <Simulation2Page
          initialSessionId={sessionId}
          nickname={user.name || user.loginId || null}
          userRole={user.role}
        />
      )}
    </ProtectedPfmRoute>
  );
}

export default function Simulation2() {
  return (
    <Suspense
      fallback={
        <PfmAuthFallback />
      }
    >
      <Simulation2Inner />
    </Suspense>
  );
}
