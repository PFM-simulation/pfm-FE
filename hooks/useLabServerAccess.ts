'use client';

import { useEffect, useState } from 'react';

import { getAccessToken, getMe, type AuthUser } from '@/lib/auth';
import { canAccessLabServerWorkspace } from '@/lib/permissions/labServerAccess';

export interface LabServerAccessState {
  user: AuthUser | null;
  isChecking: boolean;
  isVisible: boolean;
}

export function useLabServerAccess(): LabServerAccessState {
  const [state, setState] = useState<LabServerAccessState>({
    user: null,
    isChecking: true,
    isVisible: false,
  });

  useEffect(() => {
    let isMounted = true;

    if (!getAccessToken()) {
      setState({ user: null, isChecking: false, isVisible: false });
      return () => {
        isMounted = false;
      };
    }

    getMe()
      .then((user) => {
        if (!isMounted) return;
        const isVisible = canAccessLabServerWorkspace(user);

        setState({
          user: isVisible ? user : null,
          isChecking: false,
          isVisible,
        });
      })
      .catch(() => {
        if (!isMounted) return;
        setState({ user: null, isChecking: false, isVisible: false });
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return state;
}
