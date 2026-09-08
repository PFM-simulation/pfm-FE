'use client';

import { Settings } from 'lucide-react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { WorkbenchSettingsDialog } from '../workbench/WorkbenchSettingsDialog';
import { VtkOptimizationSettingsFields } from './VtkOptimizationSettingsFields';
import type { ComponentProps } from 'react';
export type { VtkOptimizationSettings } from './VtkOptimizationSettingsFields';

/** Toolbar entry opens the same preferences workspace, directly at visualization. */
export function VtkOptimizationSettingsPanel(props: ComponentProps<typeof VtkOptimizationSettingsFields>) {
  const { t } = useOptionalLanguage();
  return <WorkbenchSettingsDialog initialCategory="visualization" visualizationContent={<VtkOptimizationSettingsFields {...props} />}
    trigger={<Button type="button" variant="outline" size="sm"
      className="h-9 shrink-0 gap-1.5 rounded-[var(--pfm-radius-control,8px)] px-2.5 text-xs max-md:w-9 max-md:px-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:max-md:w-11"
      title={t('simulation2.vtk.optimizationSettings')} aria-label={t('simulation2.vtk.optimizationSettings')}
      data-vtk-optimization-settings-trigger="true">
      <Settings className="h-4 w-4" aria-hidden="true" />
      <span className="max-md:sr-only">{t('simulation2.vtk.optimizationSettingsShort')}</span>
    </Button>} />;
}
