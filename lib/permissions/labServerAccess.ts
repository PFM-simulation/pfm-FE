import type { AuthUser } from '@/lib/auth';

export type LabServerAccessRole = 'admin' | 'kmu_cmsl';

export function isLabServerAccessRole(
  role: string | null | undefined,
): role is LabServerAccessRole {
  return role === 'admin' || role === 'kmu_cmsl';
}

export function canAccessLabServerWorkspace(
  user: Pick<AuthUser, 'email' | 'emailVerified' | 'role'> | null | undefined,
): boolean {
  return Boolean(
    user?.emailVerified
      && user.email?.trim()
      && isLabServerAccessRole(user.role),
  );
}
