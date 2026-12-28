'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Simulation2Page } from '@/components/pages/simulation/Simulation2Page';
import { ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';
import { ChatSessionEntryGate } from '@/components/simulation/sessions/ChatSessionEntryGate';

function Simulation2Inner() {
  const params = useSearchParams();
  const sessionId = params.get('session');
  const snapshotId = params.get('workspaceSnapshot');
  // The entry gate also sets ?session= after choosing the first session.
  // Only a session already present in the incoming URL requests a saved view.
  const [entrySessionId] = useState(sessionId);

  return (
    <ProtectedPfmRoute>
      {(user) => (
        sessionId ? (
          <Simulation2Page
            entrySessionId={entrySessionId === sessionId ? entrySessionId : null}
            initialSnapshotId={snapshotId}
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
    <Suspense fallback={null}>
      <Simulation2Inner />
    </Suspense>
  );
}
