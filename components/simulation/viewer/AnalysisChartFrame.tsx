'use client';

import { Content as DialogContent } from '@radix-ui/react-dialog';
import { Download, Loader2, Maximize2, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import { downloadAnalysisChartPng, type AnalysisChartLegendEntry } from './analysisChartPng';
import { useVisualizationDownloadAvailability } from './downloads/VisualizationDownloadAvailability';

interface AnalysisChartFrameProps {
  children: ReactNode | ((showDots: boolean) => ReactNode);
  showDotToggle?: boolean;
  xAxisLabel: string;
  yAxisLabel: string;
  series?: readonly AnalysisChartLegendEntry[];
}

/** Shares the current chart between inline and modal views without recreating the VTK scene. */
export function AnalysisChartFrame({ children, xAxisLabel, yAxisLabel, series, showDotToggle = false }: AnalysisChartFrameProps): ReactElement {
  const { t } = useOptionalLanguage();
  const downloadsEnabled = useVisualizationDownloadAvailability();
  const inlineRef = useRef<HTMLDivElement>(null);
  const expandedRef = useRef<HTMLDivElement>(null);
  const downloadPendingRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [portalContainer, setPortalContainer] = useState<Element | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [showDots, setShowDots] = useState(true);
  const chartContent = typeof children === 'function' ? children(showDots) : children;
  const title = `${yAxisLabel} / ${xAxisLabel}`;

  useEffect(() => {
    if (!isOpen) return;
    const updateContainer = () => setPortalContainer(document.fullscreenElement ?? document.body);
    document.addEventListener('fullscreenchange', updateContainer);
    return () => document.removeEventListener('fullscreenchange', updateContainer);
  }, [isOpen]);

  const download = async (container: HTMLDivElement | null) => {
    if (downloadPendingRef.current) return;
    const svg = container?.querySelector<SVGSVGElement>('svg[role="img"]');
    if (!svg) return;

    downloadPendingRef.current = true;
    setIsDownloading(true);
    setExportFailed(false);
    try {
      await downloadAnalysisChartPng(svg, { title, xAxisLabel, yAxisLabel, series });
    } catch {
      setExportFailed(true);
    } finally {
      downloadPendingRef.current = false;
      setIsDownloading(false);
    }
  };

  const downloadButton = (expanded: boolean) => (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="shrink-0 gap-1.5 px-2 text-xs [@media(pointer:coarse)]:min-h-11"
      aria-label={t('simulation2.vtk.chart.download')}
      title={t('simulation2.vtk.chart.download')}
      disabled={isDownloading}
      aria-busy={isDownloading}
      onClick={() => void download(expanded ? expandedRef.current : inlineRef.current)}
    >
      {isDownloading ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
      PNG
    </Button>
  );

  const dotToggle = showDotToggle ? (
    <Button
      type="button"
      variant={showDots ? 'secondary' : 'outline'}
      size="sm"
      className="shrink-0 px-2 text-xs [@media(pointer:coarse)]:min-h-11"
      aria-label={t('simulation2.vtk.chart.showDots')}
      aria-pressed={showDots}
      onClick={() => setShowDots(current => !current)}
    >
      {t('simulation2.vtk.chart.showDots')}: {showDots ? t('simulation2.vtk.chart.dotsOn') : t('simulation2.vtk.chart.dotsOff')}
    </Button>
  ) : null;

  const errorNotice = exportFailed ? (
    <p role="alert" className="text-xs text-destructive">{t('simulation2.vtk.chart.exportFailed')}</p>
  ) : null;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={open => {
        if (open) setPortalContainer(document.fullscreenElement ?? document.body);
        setIsOpen(open);
      }}
    >
      <div className="min-w-0 shrink-0 space-y-1.5">
        <div className="flex flex-wrap justify-end gap-1.5">
          {dotToggle}
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 px-2 text-xs [@media(pointer:coarse)]:min-h-11"
              aria-label={t('simulation2.vtk.chart.expandLabel')}
            >
              <Maximize2 aria-hidden="true" />
              {t('simulation2.vtk.chart.expand')}
            </Button>
          </DialogTrigger>
          {downloadsEnabled ? downloadButton(false) : null}
        </div>
        {downloadsEnabled && !isOpen ? errorNotice : null}
        <div ref={inlineRef}>{chartContent}</div>
      </div>
      <DialogPortal container={portalContainer}>
        <DialogOverlay className="z-[80]" />
        <DialogContent className="fixed inset-2 z-[80] flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border bg-background text-foreground shadow-xl outline-none sm:inset-6">
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b p-3 sm:px-5">
            <DialogTitle className="min-w-0 flex-1 break-words text-sm leading-snug sm:text-base">
              {title}
            </DialogTitle>
            {dotToggle}
            {downloadsEnabled ? downloadButton(true) : null}
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
                aria-label={t('simulation2.close')}
              >
                <X aria-hidden="true" />
              </Button>
            </DialogClose>
          </div>
          <DialogDescription className="sr-only">{t('simulation2.vtk.chart.expandedDescription')}</DialogDescription>
          <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-5">
            <div className="mx-auto w-full max-w-[1280px] space-y-2">
              {errorNotice}
              <div ref={expandedRef}>{chartContent}</div>
            </div>
          </div>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}
