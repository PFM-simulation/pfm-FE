'use client';

import { useEffect, useState } from 'react';

import { getAccessToken, getMe, type AuthUser } from '@/lib/auth';

export interface CmsAdminUserState {
  adminUser: AuthUser | null;
  loading: boolean;
}

export function useCmsAdminUser(): CmsAdminUserState {
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadAdminUser() {
      if (!getAccessToken()) {
        if (isMounted) {
          setAdminUser(null);
          setLoading(false);
        }
        return;
      }

      try {
        const user = await getMe();
        if (isMounted) {
          setAdminUser(user.role === 'admin' ? user : null);
        }
      } catch {
        if (isMounted) {
          setAdminUser(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void loadAdminUser();

    return () => {
      isMounted = false;
    };
  }, []);

  return { adminUser, loading };
}
