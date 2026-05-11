'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { clearTokens, getAccessToken, getMe } from '@/lib/auth';
import { Simulation2Page } from '@/components/pages/Simulation2Page';

function Simulation2Inner() {
  const params = useSearchParams();
  const sessionId = params.get('session');

  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      window.location.href = '/pfm_chat/login';
      return;
    }
    getMe()
      .then(() => setAuthenticated(true))
      .catch(() => {
        clearTokens();
        window.location.href = '/pfm_chat/login';
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !authenticated) {
    return <div className="flex h-[80vh] w-full items-center justify-center">Loading...</div>;
  }

  return <Simulation2Page initialSessionId={sessionId} />;
}

export default function Simulation2() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[80vh] w-full items-center justify-center">Loading...</div>
      }
    >
      <Simulation2Inner />
    </Suspense>
  );
}
