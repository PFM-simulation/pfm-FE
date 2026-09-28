'use client';

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { useAnchoredPanelPosition } from '@/hooks/useAnchoredPanelPosition';
import type { JobVisualizationPreview as JobVisualizationPreviewDto, VisualizationPreviewInputParameters } from '@/lib/api/visualizationPreview';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import { useJobVisualizationPreview } from './useJobVisualizationPreview';
import type { JobNode } from './types';

function VisualizationPreviewContent({ frame, message }: { frame: JobVisualizationPreviewDto | null; message: string | null }): ReactElement {
  const { t } = useOptionalLanguage();

  return <section className={`flex min-h-0 flex-col${frame ? '' : ' col-span-2'}`}
    aria-label={t('simulation2.jobHover.lastVisualization')}>
    <h4 className="px-3 pt-2 text-[11px] font-semibold text-[var(--pfm-text-muted,#64748b)]">
      {t('simulation2.jobHover.lastVisualization')}
    </h4>
    <p className="px-3 pb-2 text-xs" role="status">
      {message ?? (frame ? `${frame.fieldName} · timestep ${frame.timestep}` : t('simulation2.jobHover.loading'))}
    </p>
    <div className="relative min-h-64 flex-1 pointer-events-none">
      {/* A bounded authenticated PNG data URL needs no image optimizer or Lab request. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {frame && <img src={frame.imageDataUrl} alt={`${frame.fieldName} · timestep ${frame.timestep} 마지막으로 본 시각화`}
        className="h-full w-full object-contain" />}
    </div>
  </section>;
}

function InputParameterTemplateContent({ parameters }: { parameters: VisualizationPreviewInputParameters }): ReactElement {
  const { t } = useOptionalLanguage();

  return <section className="min-w-0 border-l border-[var(--pfm-border,#d9e2ec)]"
    aria-label={t('simulation2.jobHover.inputParameters')}>
    <div className="flex min-w-0 items-center justify-between gap-2 px-3 py-2">
      <h4 className="shrink-0 text-[11px] font-semibold text-[var(--pfm-text-muted,#64748b)]">
        {t('simulation2.jobHover.inputParameters')}
      </h4>
      <span className="min-w-0 break-all text-right font-mono text-[10px] text-[var(--pfm-text-muted,#64748b)]">
        {parameters.templateId}
      </span>
    </div>
    <p className="mx-3 mb-2 rounded bg-[var(--pfm-surface-inset,#eef3f8)] px-2 py-1 text-[10px] text-[var(--pfm-text-muted,#64748b)]">
      {t('simulation2.jobHover.temporaryStatic')}
    </p>
    <div aria-label={t('simulation2.jobHover.inputParametersContent')}
      className="columns-2 gap-5 px-3 pb-3 text-[11px] leading-4 text-[var(--pfm-text,#132238)] [overflow-wrap:anywhere]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
        h1: ({ node, ...props }) => {
          void node;
          return <h1 {...props} className="mb-2 text-xs font-semibold [break-after:avoid-column]" />;
        },
        h2: ({ node, ...props }) => {
          void node;
          return <h2 {...props} className="mb-1 mt-2 border-b border-[var(--pfm-border,#d9e2ec)] pb-0.5 text-[11px] font-semibold first:mt-0 [break-after:avoid-column]" />;
        },
        p: ({ node, ...props }) => {
          void node;
          return <p {...props} className="mb-1 break-inside-avoid-column" />;
        },
      }}>{parameters.content}</ReactMarkdown>
    </div>
  </section>;
}

function JobHoverPreviewContent({ simulationId, jobId }: { simulationId: string; jobId: string }): ReactElement {
  const { frame, message } = useJobVisualizationPreview(simulationId, jobId);

  return <div className="grid min-w-0 grid-cols-[minmax(18rem,5fr)_minmax(0,7fr)] items-stretch">
    <VisualizationPreviewContent frame={frame} message={message} />
    {frame && <InputParameterTemplateContent parameters={frame.inputParameters} />}
  </div>;
}

/** Desktop-only image/input hover preview escapes the tree's overflow and drawer backdrop via a portal. */
export function JobVisualizationPreview({ job, simulationId, children }: { job: JobNode; simulationId: string; children: ReactNode }): ReactElement {
  const { t } = useOptionalLanguage();
  const isMobile = useMobileWorkbenchPresentation();
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<Element | null>(null);
  const visible = open && isMobile === false;
  const position = useAnchoredPanelPosition(visible, anchor, panel, 'right', 'top', 960, 640);

  const close = (): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    setOpen(false);
  };
  const show = (): void => {
    if (isMobile !== false || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHost(document.fullscreenElement ?? document.body);
      setOpen(true);
    }, 300);
  };
  useEffect(() => {
    const unsubscribe = subscribeAuthSessionChanged(close);
    document.addEventListener('fullscreenchange', close);
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
      unsubscribe();
      document.removeEventListener('fullscreenchange', close);
    };
  }, []);

  return <div ref={anchor} className="min-w-0" onMouseEnter={show} onMouseLeave={close}
    onFocus={show} onBlur={close} onClickCapture={close}
    onKeyDown={event => { if (event.key === 'Escape') close(); }}>
    {children}
    {visible && host && createPortal(<section ref={panel} role="tooltip" aria-label={`${job.title} ${t('simulation2.jobHover.previewLabel')}`}
      data-job-hover-preview="true"
      className="pointer-events-none fixed z-[90] w-[60rem] max-w-[calc(100vw-1rem)] overflow-auto rounded-lg border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] shadow-xl"
      style={position}>
      <h3 className="truncate border-b px-3 py-2 text-sm font-semibold">{job.title}</h3>
      <JobHoverPreviewContent key={`preview:${simulationId}:${job.id}`} simulationId={simulationId} jobId={job.id} />
    </section>, host)}
  </div>;
}
