'use client';

import { ChartNoAxesCombined } from 'lucide-react';
import type { ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { useIntegratedCharts } from './useIntegratedCharts';
import { IntegratedChartsDialog } from './IntegratedChartsDialog';

/** Available with a Job alone, including before the first VTK Result. */
export function IntegratedChartsButton({ jobId, jobLabel, ownerKey = jobId }: { jobId: string; jobLabel: string; ownerKey?: string }): ReactElement {
  const controller = useIntegratedCharts(jobId, ownerKey);
  return <>
    <Button type="button" variant="outline" className="mb-3 min-h-11 w-full text-xs" onClick={controller.show}><ChartNoAxesCombined size={16} className="mr-2" />Integrated CSV 그래프</Button>
    <IntegratedChartsDialog controller={controller} jobLabel={jobLabel} />
  </>;
}
