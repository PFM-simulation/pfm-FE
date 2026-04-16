'use client';

import { useEffect, useState } from 'react';
import { getAccessToken, getMe, type AuthUser } from '@/lib/auth';
import { AdminPage } from '@/components/pages/AdminPage';
import { LoginPage } from '@/components/pages/LoginPage';

export default function Admin() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setLoading(false);
      return;
    }

    getMe()
      .then((me) => setUser(me))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-[80vh] w-full flex items-center justify-center">Loading...</div>;
  }

  return user ? <AdminPage /> : <LoginPage />;
}
