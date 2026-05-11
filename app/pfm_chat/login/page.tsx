'use client';

import { useEffect } from 'react';
import { clearTokens, getAccessToken, getMe } from '@/lib/auth';
import { LoginPage } from '@/components/pages/LoginPage';

export default function Admin() {
  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (!token) return;

    getMe()
      .then(() => {
        if (!cancelled) window.location.href = '/simulation2';
      })
      .catch(() => {
        clearTokens();
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <LoginPage />;
}
