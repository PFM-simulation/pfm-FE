'use client';

import { useEffect, useState } from 'react';

import { ApiError, getAccessToken, getMe, type AuthUser } from '@/lib/auth';

export type CmsAdminAccessState =
  | 'loading'
  | 'anonymous'
  | 'forbidden'
  | 'authorized'
  | 'error';

export interface CmsAdminUserState {
  adminUser: AuthUser | null;
  loading: boolean;
  accessState: CmsAdminAccessState;
}

export function useCmsAdminUser(): CmsAdminUserState {
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessState, setAccessState] = useState<CmsAdminAccessState>('loading');

  useEffect(() => {
    let isMounted = true;

    async function loadAdminUser() {
      if (!getAccessToken()) {
        if (isMounted) {
          setAdminUser(null);
          setAccessState('anonymous');
          setLoading(false);
        }
        return;
      }

      try {
        const user = await getMe();
        if (isMounted) {
          const isAdmin = user.role === 'admin';
          setAdminUser(isAdmin ? user : null);
          setAccessState(isAdmin ? 'authorized' : 'forbidden');
        }
      } catch (error) {
        if (isMounted) {
          setAdminUser(null);
          setAccessState(
            error instanceof ApiError && error.status === 401 ? 'anonymous' : 'error',
          );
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

  return { adminUser, loading, accessState };
}
