import { PfmIdePage } from '@/components/pages/pfm-ide/PfmIdePage';
import { ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

export default function Page() {
  return (
    <ProtectedPfmRoute>
      <PfmIdePage />
    </ProtectedPfmRoute>
  );
}
