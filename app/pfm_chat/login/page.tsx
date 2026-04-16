'use client';

import { useEffect, useState } from 'react';
import { getAccessToken, getMe } from '@/lib/auth';
import { LoginPage } from '@/components/pages/LoginPage';

export default function Login() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setLoading(false);
      return;
    }

    getMe()
      .then(() => {
        window.location.href = '/simulation2';
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-[80vh] w-full flex items-center justify-center">Loading...</div>;
  }

  return <LoginPage />;
}
