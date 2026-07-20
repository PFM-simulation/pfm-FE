'use client';

import { ExperimentDashboardPage } from '@/components/pages/simulation/experiments/ExperimentDashboardPage';
import { ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

export default function ExperimentDashboardRoute() {
  return (
    <ProtectedPfmRoute>
      {user => <ExperimentDashboardPage user={user} />}
    </ProtectedPfmRoute>
  );
}
