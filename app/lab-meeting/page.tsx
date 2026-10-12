import { LabMeetingPage } from '@/components/pages/lab-meeting/LabMeetingPage';
import { ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

export default function Page() {
  return (
    <ProtectedPfmRoute>
      <LabMeetingPage />
    </ProtectedPfmRoute>
  );
}
