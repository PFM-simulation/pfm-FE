'use client';

import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createIntegratedDataSource } from './integratedDataSource';
import { SidebarDownloadDialog } from './SidebarDownloadDialog';
import { useSidebarDownload } from './useSidebarDownload';

/** Job-only entry remains available before any Result or VTK model exists. */
export function IntegratedDataDownloadButton({ jobId, jobLabel }: { jobId: string; jobLabel: string }) {
  const controller = useSidebarDownload(jobId, () => [createIntegratedDataSource(jobId)]);
  return <>
    <Button type="button" variant="outline" className="min-h-11 w-full text-xs" onClick={() => controller.show()}><Download size={16} className="mr-2" />Integrated CSV 다운로드</Button>
    <SidebarDownloadDialog controller={controller} contextLabel={jobLabel} />
  </>;
}
