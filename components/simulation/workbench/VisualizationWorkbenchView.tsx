'use client';

import type { ReactNode } from 'react';
import { Eye, Loader2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';

interface VisualizationWorkbenchViewProps {
  showVisualization: boolean;
  canOpenVisualization: boolean;
  openVisualizationTitle: string;
  visualizationPending: boolean;
  onOpenVisualization: () => void | Promise<void>;
  children: ReactNode;
}

export function VisualizationWorkbenchView({
  showVisualization,
  canOpenVisualization,
  openVisualizationTitle,
  visualizationPending,
  onOpenVisualization,
  children,
}: VisualizationWorkbenchViewProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className="h-full min-h-0 overflow-hidden p-1.5">
      {showVisualization ? (
        <div className="h-full min-h-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          {children}
        </div>
      ) : (
        <div className="flex h-full min-h-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-4 text-center">
          <div className="space-y-3">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-primary">
              <Eye className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-950">{t('simulation2.visualization.emptyTitle')}</p>
              <p className="text-xs text-slate-500">{t('simulation2.visualization.emptyDescription')}</p>
            </div>
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs"
              disabled={!canOpenVisualization || visualizationPending}
              title={openVisualizationTitle}
              onClick={() => void onOpenVisualization()}
            >
              {visualizationPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
              {t('simulation2.openVisualization')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
