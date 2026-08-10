'use client';

import { useEffect } from 'react';

import {
  PfmAuthFallback,
  ProtectedPfmRoute,
} from '@/components/pages/simulation/simulation2/pfmAuthGate';
import { canAccessLabServerWorkspace } from '@/lib/permissions/labServerAccess';
import { CmslClusterLabWorkspace } from './CmslClusterLabWorkspace';

function HiddenLabRoute() {
  useEffect(() => {
    window.location.replace('/cmsl-cluster');
  }, []);

  return <PfmAuthFallback />;
}

export function CmslClusterLabRoute() {
  return (
    <ProtectedPfmRoute>
      {(user) => (
        canAccessLabServerWorkspace(user)
          ? <CmslClusterLabWorkspace user={user} />
          : <HiddenLabRoute />
      )}
    </ProtectedPfmRoute>
  );
}
