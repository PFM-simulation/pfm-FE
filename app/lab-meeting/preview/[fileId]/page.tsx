import { LabMeetingPreviewPage } from '@/components/pages/lab-meeting/LabMeetingPreviewPage';
import { ProtectedPfmRoute } from '@/components/pages/simulation/simulation2/pfmAuthGate';

/** A reloadable, authenticated presentation surface independent of the folder explorer. */
export default async function Page({ params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  return <ProtectedPfmRoute><LabMeetingPreviewPage fileId={fileId} /></ProtectedPfmRoute>;
}
