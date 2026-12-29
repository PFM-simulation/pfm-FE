'use client';

import { Download } from 'lucide-react';
import { useIntegratedDataNotice } from './IntegratedDataAvailability';
import { Button } from '@/components/ui/button';
import { createIntegratedDataSource } from './integratedDataSource';
import { SidebarDownloadDialog } from './SidebarDownloadDialog';
import { useSidebarDownload } from './useSidebarDownload';

/** Job-only entry remains available before any Result or VTK model exists. */
export function IntegratedDataDownloadButton({ jobId, jobLabel }: { jobId: string; jobLabel: string }) {
  const notice = useIntegratedDataNotice(jobId);
  const controller = useSidebarDownload(jobId, () => [createIntegratedDataSource(jobId)]);
  return <>
    <Button disabled={!!notice} type="button" variant="outline" className="min-h-11 w-full text-xs" onClick={() => controller.show()}><Download size={16} className="mr-2" />Integrated CSV 다운로드</Button>
    {notice && <p role="status" className="text-xs">{notice}</p>}
    <SidebarDownloadDialog controller={controller} contextLabel={jobLabel} />
  </>;
}
