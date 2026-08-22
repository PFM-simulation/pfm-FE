'use client';

import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import type { AuthUser } from '@/lib/auth';

export type CmsAdminAccessState =
  | 'loading'
  | 'anonymous'
  | 'forbidden'
  | 'inactive'
  | 'unverified'
  | 'authorized'
  | 'error';

export interface CmsAdminUserState {
  adminUser: AuthUser | null;
  loading: boolean;
  accessState: CmsAdminAccessState;
  retry: () => void;
}

export function useCmsAdminUser(): CmsAdminUserState {
  const { status, user, retry } = useAuthSession();

  if (status === 'loading') {
    return { adminUser: null, loading: true, accessState: 'loading', retry };
  }
  if (status === 'error') {
    return { adminUser: null, loading: false, accessState: 'error', retry };
  }
  if (status === 'anonymous' || !user) {
    return { adminUser: null, loading: false, accessState: 'anonymous', retry };
  }
  if (user.role !== 'admin') {
    return { adminUser: null, loading: false, accessState: 'forbidden', retry };
  }
  if (user.status !== 'active') {
    return { adminUser: null, loading: false, accessState: 'inactive', retry };
  }
  if (!user.emailVerified) {
    return { adminUser: null, loading: false, accessState: 'unverified', retry };
  }

  return { adminUser: user, loading: false, accessState: 'authorized', retry };
}
