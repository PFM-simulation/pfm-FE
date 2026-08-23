'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { usePfmDraftStore } from '@/components/simulation/sessions/usePfmDraftStore';
import { usePfmParameterDraftStore } from '@/components/simulation/sessions/usePfmParameterDraftStore';
import {
  ApiError,
  clearTokens,
  getAccessToken,
  getMe,
  type AuthUser,
} from '@/lib/auth';
import { isRetryableApiError } from '@/lib/apiClient';
import { buildCmsQueryKeys } from '@/lib/api/cms';
import {
  notifyAuthSessionLost,
  subscribeAuthSessionLost,
} from '@/lib/authSessionEvents';

export type AuthSessionStatus =
  | 'loading'
  | 'anonymous'
  | 'authenticated'
  | 'error';

interface AuthSessionState {
  status: AuthSessionStatus;
  user: AuthUser | null;
}

interface AuthSessionContextValue extends AuthSessionState {
  retry: () => void;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

function isPublicCmsQueryKey(queryKey: readonly unknown[]): boolean {
  const cmsRoot = buildCmsQueryKeys.root;
  return cmsRoot.every((part, index) => queryKey[index] === part)
    && (queryKey[3] === 'pages' || queryKey[3] === 'records');
}

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<AuthSessionState>({
    status: 'loading',
    user: null,
  });
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const requestGenerationRef = useRef(0);
  const requestRef = useRef<Promise<void> | null>(null);
  const requestControllerRef = useRef<AbortController | null>(null);
  const hasObservedCredentialsRef = useRef(false);

  const clearUserBoundState = useCallback(() => {
    requestGenerationRef.current += 1;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    requestRef.current = null;
    clearTokens();
    usePfmDraftStore.getState().resetPfmDraftStore();
    usePfmParameterDraftStore.getState().resetPfmParameterDraftStore();
    const isUserBoundQuery = (query: { queryKey: readonly unknown[] }) => (
      !isPublicCmsQueryKey(query.queryKey)
    );
    void queryClient.cancelQueries({ predicate: isUserBoundQuery });
    queryClient.removeQueries({ predicate: isUserBoundQuery });
    setSession({ status: 'anonymous', user: null });
  }, [queryClient]);

  const loadSession = useCallback((background = false) => {
    if (!getAccessToken()) {
      // On the first anonymous boot, public CMS queries may already be mounted
      // below this provider. Do not clear the entire QueryClient and cancel
      // those public requests when there has never been an authenticated
      // session in this provider instance.
      if (!hasObservedCredentialsRef.current) {
        // Do not persist a reset from a newly opened anonymous tab. Another tab
        // may still be authenticated and own these localStorage-backed drafts.
        // A later authenticated bootstrap validates the owner id before any
        // protected surface can consume them.
        if (sessionRef.current.status !== 'anonymous') {
          setSession({ status: 'anonymous', user: null });
        }
        return Promise.resolve();
      }

      if (sessionRef.current.status !== 'anonymous') {
        clearUserBoundState();
      }
      return Promise.resolve();
    }

    hasObservedCredentialsRef.current = true;
    if (requestRef.current) return requestRef.current;

    const controller = new AbortController();
    requestControllerRef.current = controller;
    const generation = requestGenerationRef.current + 1;
    requestGenerationRef.current = generation;
    if (!background) {
      setSession((current) => (
        current.status === 'authenticated'
          ? current
          : { status: 'loading', user: null }
      ));
    }

    const request = getMe({ signal: controller.signal, timeoutMs: 10_000 })
      .then((user) => {
        if (requestGenerationRef.current !== generation) return;

        usePfmDraftStore.getState().activatePfmDraftOwner(user.userId);
        usePfmParameterDraftStore.getState().activatePfmParameterDraftOwner(user.userId);
        setSession({ status: 'authenticated', user });
      })
      .catch((error: unknown) => {
        if (requestGenerationRef.current !== generation) return;

        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          clearTokens();
          notifyAuthSessionLost(error.status === 403 ? 'access-revoked' : 'unauthorized-after-refresh');
          return;
        }

        setSession((current) => (
          current.status === 'authenticated' && isRetryableApiError(error)
            ? current
            : { status: 'error', user: null }
        ));
      })
      .finally(() => {
        if (requestRef.current === request) {
          requestRef.current = null;
          requestControllerRef.current = null;
        }
      });

    requestRef.current = request;
    return request;
  }, [clearUserBoundState]);

  const retry = useCallback(() => {
    void loadSession(false);
  }, [loadSession]);

  useEffect(() => {
    const unsubscribe = subscribeAuthSessionLost(() => {
      clearUserBoundState();
      // Route-level guards own protected-route redirects. Public CMS pages stay
      // mounted and continue with their anonymous, token-free query contract.
    });

    void loadSession(false);

    const revalidate = () => {
      if (document.visibilityState === 'visible') {
        void loadSession(true);
      }
    };

    window.addEventListener('focus', revalidate);
    document.addEventListener('visibilitychange', revalidate);
    return () => {
      requestGenerationRef.current += 1;
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
      requestRef.current = null;
      unsubscribe();
      window.removeEventListener('focus', revalidate);
      document.removeEventListener('visibilitychange', revalidate);
    };
  }, [clearUserBoundState, loadSession]);

  useEffect(() => {
    if (session.status !== 'error') return;

    const retryTimer = window.setTimeout(() => {
      void loadSession(false);
    }, 5_000);
    return () => window.clearTimeout(retryTimer);
  }, [loadSession, session.status]);

  const contextValue = useMemo<AuthSessionContextValue>(() => ({
    ...session,
    retry,
  }), [retry, session]);

  return (
    <AuthSessionContext.Provider value={contextValue}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionContextValue {
  const context = useContext(AuthSessionContext);
  if (!context) {
    throw new Error('useAuthSession must be used inside AuthSessionProvider');
  }
  return context;
}
