'use client';

import { useEffect, useState } from 'react';

import { ApiError, getAccessToken, getMe, type AuthUser } from '@/lib/auth';

const CMS_ADMIN_AUTH_TIMEOUT_MS = 8_000;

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
    let authTimeoutId: number | null = null;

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
        const user = await Promise.race([
          getMe(),
          new Promise<never>((_, reject) => {
            authTimeoutId = window.setTimeout(
              () => reject(new Error('CMS admin authorization timed out')),
              CMS_ADMIN_AUTH_TIMEOUT_MS,
            );
          }),
        ]);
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
        if (authTimeoutId !== null) window.clearTimeout(authTimeoutId);
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void loadAdminUser();

    return () => {
      isMounted = false;
      if (authTimeoutId !== null) window.clearTimeout(authTimeoutId);
    };
  }, []);

  return { adminUser, loading, accessState };
}
