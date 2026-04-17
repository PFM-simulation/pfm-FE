'use client';

import { useEffect } from 'react';
import { getAccessToken } from '@/lib/auth';
import { LoginPage } from '@/components/pages/LoginPage';

export default function Admin() {
  useEffect(() => {
    if (getAccessToken()) {
      window.location.href = '/simulation2';
    }
  }, []);

  return <LoginPage />;
}
