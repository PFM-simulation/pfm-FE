'use client';

import {
  PfmAuthFallback,
  ProtectedPfmRoute,
} from '@/components/pages/simulation/simulation2/pfmAuthGate';
import { CmslClusterGenerator } from './CmslClusterGenerator';

const CMSL_CLUSTER_LOGIN_PATH = '/pfm_chat/login?next=%2Fcmsl-cluster';

export function CmslClusterRoute() {
  return (
    <ProtectedPfmRoute
      redirectTo={CMSL_CLUSTER_LOGIN_PATH}
      fallback={<PfmAuthFallback />}
    >
      {(user) => <CmslClusterGenerator user={user} />}
    </ProtectedPfmRoute>
  );
}
