'use client';

import { useEffect, useState } from 'react';
import { getAccessToken, getMe } from '@/lib/auth';
import { Simulation2Page } from '@/components/pages/Simulation2Page';

export default function Simulation2() {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      window.location.href = '/cmsl2004';
      return;
    }

    getMe()
      .then(() => setAuthenticated(true))
      .catch(() => {
        window.location.href = '/cmsl2004';
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !authenticated) {
    return <div className="flex h-[80vh] w-full items-center justify-center">Loading...</div>;
  }

  return <Simulation2Page />;
}
