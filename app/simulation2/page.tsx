'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Simulation2Page } from '@/components/pages/simulation/Simulation2Page';
import { PfmAuthFallback, ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';
import { ChatSessionEntryGate } from '@/components/simulation/sessions/ChatSessionEntryGate';

function Simulation2Inner() {
  const params = useSearchParams();
  const sessionId = params.get('session');

  return (
    <ProtectedPfmRoute>
      {(user) => (
        sessionId ? (
          <Simulation2Page
            initialSessionId={sessionId}
            nickname={user.name || user.loginId || null}
            userRole={user.role}
            userId={user.userId}
          />
        ) : (
          <ChatSessionEntryGate />
        )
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
