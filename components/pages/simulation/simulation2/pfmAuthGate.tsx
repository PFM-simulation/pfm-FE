'use client';

import React, { useEffect, useRef, useState } from 'react';

import { clearTokens, getAccessToken, getMe, type AuthUser } from '@/lib/auth';

export const PFM_LOGIN_PATH = '/pfm_chat/login';
export const PFM_SIMULATION_PATH = '/simulation2';

interface PfmAuthGateState {
  authenticated: boolean;
  loading: boolean;
  user: AuthUser | null;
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

export function PfmAuthFallback() {
  return <div className="flex h-[80vh] w-full items-center justify-center">Loading...</div>;
}

export function usePfmAuthGate({
  redirectTo = PFM_LOGIN_PATH,
}: PfmAuthGateOptions = {}): PfmAuthGateState {
  const getMeRequestRef = useRef<ReturnType<typeof getMe> | null>(null);
  const [state, setState] = useState<PfmAuthGateState>({
    authenticated: false,
    loading: true,
    user: null,
  });

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();

    if (!token) {
      redirectToPath(redirectTo);
      return () => {
        cancelled = true;
      };
    }

    let request = getMeRequestRef.current;
    if (!request) {
      request = getMe();
      getMeRequestRef.current = request;
      const clearRequest = () => {
        if (getMeRequestRef.current === request) {
          getMeRequestRef.current = null;
        }
      };
      void request.then(clearRequest, clearRequest);
    }

    request
      .then((me) => {
        if (cancelled) return;

        if (!me.emailVerified) {
          redirectToPath(redirectTo);
          return;
        }

        setState({
          authenticated: true,
          loading: false,
          user: me,
        });
      })
      .catch(() => {
        if (cancelled) return;
        clearTokens();
        redirectToPath(redirectTo);
      });

    return () => {
      cancelled = true;
    };
  }, [redirectTo]);

  return state;
}

export function useRedirectAuthenticatedPfmUser({
  redirectTo = PFM_SIMULATION_PATH,
}: RedirectAuthenticatedOptions = {}) {
  const getMeRequestRef = useRef<ReturnType<typeof getMe> | null>(null);

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (!token) return () => {
      cancelled = true;
    };

    let request = getMeRequestRef.current;
    if (!request) {
      request = getMe();
      getMeRequestRef.current = request;
      const clearRequest = () => {
        if (getMeRequestRef.current === request) {
          getMeRequestRef.current = null;
        }
      };
      void request.then(clearRequest, clearRequest);
    }

    request
      .then((me) => {
        if (!cancelled && me.emailVerified) redirectToPath(redirectTo);
      })
      .catch(() => {
        if (cancelled) return;
        clearTokens();
      });

    return () => {
      cancelled = true;
    };
  }, [redirectTo]);
}

export function ProtectedPfmRoute({
  children,
  fallback = <PfmAuthFallback />,
  redirectTo,
}: ProtectedPfmRouteProps) {
  const { authenticated, loading, user } = usePfmAuthGate({ redirectTo });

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
