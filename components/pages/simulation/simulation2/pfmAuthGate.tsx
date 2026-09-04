'use client';

import React, { useEffect } from 'react';

import { buildLoginPathWithNext } from '@/lib/authRedirect';
import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import type { AuthUser } from '@/lib/auth';

export const PFM_LOGIN_PATH = '/pfm_chat/login';
export const PFM_SIMULATION_PATH = '/simulation2';

interface PfmAuthGateState {
  authenticated: boolean;
  loading: boolean;
  error: boolean;
  user: AuthUser | null;
  retry: () => void;
}

interface PfmAuthGateOptions {
  redirectTo?: string;
}

interface RedirectAuthenticatedOptions {
  redirectTo?: string;
}

interface ProtectedPfmRouteProps extends PfmAuthGateOptions {
  fallback?: React.ReactNode;
  children: React.ReactNode | ((user: AuthUser) => React.ReactNode);
}

interface RedirectIfAuthenticatedProps extends RedirectAuthenticatedOptions {
  children: React.ReactNode;
}

function redirectToPath(path: string) {
  window.location.href = path;
}

function resolveProtectedRouteRedirect(redirectTo: string): string {
  if (redirectTo !== PFM_LOGIN_PATH) return redirectTo;

  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  return buildLoginPathWithNext(currentPath, window.location.origin);
}

export function PfmAuthFallback() {
  const { t } = useOptionalLanguage();

  return <div className="flex h-[80vh] w-full items-center justify-center">{t('simulation2.auth.loading')}</div>;
}

function PfmAuthErrorFallback({ retry }: { retry: () => void }) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex h-[80vh] w-full flex-col items-center justify-center gap-4 px-4 text-center">
      <p>{t('simulation2.auth.error')}</p>
      <button
        type="button"
        className="rounded-md border px-4 py-2 text-sm font-medium"
        onClick={retry}
      >
        {t('simulation2.auth.retry')}
      </button>
    </div>
  );
}

export function usePfmAuthGate({
  redirectTo = PFM_LOGIN_PATH,
}: PfmAuthGateOptions = {}): PfmAuthGateState {
  const { status, user, retry } = useAuthSession();

  useEffect(() => {
    if (status === 'anonymous') {
      redirectToPath(resolveProtectedRouteRedirect(redirectTo));
      return;
    }

    if (status === 'authenticated' && user && !user.emailVerified) {
      redirectToPath(resolveProtectedRouteRedirect(redirectTo));
    }
  }, [redirectTo, status, user]);

  return {
    authenticated: status === 'authenticated' && !!user?.emailVerified,
    loading: status === 'loading',
    error: status === 'error',
    user,
    retry,
  };
}

export function useRedirectAuthenticatedPfmUser({
  redirectTo = PFM_SIMULATION_PATH,
}: RedirectAuthenticatedOptions = {}) {
  const { status, user } = useAuthSession();

  useEffect(() => {
    if (status === 'authenticated' && user?.emailVerified) {
      redirectToPath(redirectTo);
    }
  }, [redirectTo, status, user]);
}

export function ProtectedPfmRoute({
  children,
  fallback = <PfmAuthFallback />,
  redirectTo,
}: ProtectedPfmRouteProps) {
  const { authenticated, loading, error, user, retry } = usePfmAuthGate({ redirectTo });

  if (error) return <PfmAuthErrorFallback retry={retry} />;

  if (loading || !authenticated || !user) {
    return <>{fallback}</>;
  }

  return <>{typeof children === 'function' ? children(user) : children}</>;
}

export function RedirectIfAuthenticated({
  children,
  redirectTo,
}: RedirectIfAuthenticatedProps) {
  useRedirectAuthenticatedPfmUser({ redirectTo });
  return <>{children}</>;
}
