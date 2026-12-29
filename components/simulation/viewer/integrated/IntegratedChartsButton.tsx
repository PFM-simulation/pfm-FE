'use client';

import { ChartNoAxesCombined } from 'lucide-react';
import type { ReactElement } from 'react';
import { useIntegratedDataNotice } from '../downloads/IntegratedDataAvailability';
import { Button } from '@/components/ui/button';
import { useIntegratedCharts } from './useIntegratedCharts';
import { IntegratedChartsDialog } from './IntegratedChartsDialog';

/** Available with a Job alone, including before the first VTK Result. */
export function IntegratedChartsButton({ jobId, jobLabel, ownerKey = jobId }: { jobId: string; jobLabel: string; ownerKey?: string }): ReactElement {
  const notice = useIntegratedDataNotice(jobId);
  const controller = useIntegratedCharts(jobId, ownerKey);
  return <>
    <Button disabled={!!notice} title={notice ?? undefined} type="button" variant="outline" className="mb-3 min-h-11 w-full text-xs" onClick={controller.show}><ChartNoAxesCombined size={16} className="mr-2" />Integrated CSV 그래프</Button>
    {notice && <p role="status" className="text-xs md:hidden">{notice}</p>}
    <IntegratedChartsDialog controller={controller} jobLabel={jobLabel} />
  </>;
}
