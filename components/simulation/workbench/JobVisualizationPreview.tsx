'use client';

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { TextCopyButton } from '@/components/common/TextCopyButton';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { useAnchoredPanelPosition } from '@/hooks/useAnchoredPanelPosition';
import type { JobVisualizationPreview as JobVisualizationPreviewDto } from '@/lib/api/visualizationPreview';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import { useJobParameterPreview, type JobParameterPreviewModel } from './useJobParameterPreview';
import { useJobVisualizationPreview } from './useJobVisualizationPreview';
import type { JobNode } from './types';

function VisualizationPreviewContent({ frame, message }: { frame: JobVisualizationPreviewDto | null; message: string | null }): ReactElement {
  const { t } = useOptionalLanguage();

  return <section className="flex min-h-0 min-w-0 flex-col"
    aria-label={t('simulation2.jobHover.lastVisualization')}>
    <h4 className="shrink-0 px-3 pt-2 text-[11px] font-semibold text-[var(--pfm-text-muted,#64748b)]">
      {t('simulation2.jobHover.lastVisualization')}
    </h4>
    <p className="shrink-0 px-3 pb-2 text-xs" role="status">
      {message ?? (frame ? `${frame.fieldName} · timestep ${frame.timestep}` : t('simulation2.jobHover.loading'))}
    </p>
    <div className="relative min-h-0 flex-1 pointer-events-none">
      {/* A bounded authenticated PNG data URL needs no image optimizer or Lab request. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {frame && <img src={frame.imageDataUrl} alt={`${frame.fieldName} · timestep ${frame.timestep} 마지막으로 본 시각화`}
        className="absolute inset-0 h-full w-full object-contain" />}
    </div>
  </section>;
}

function InputParameterPreviewContent({
  preview,
  message,
  isLoading,
}: {
  preview: JobParameterPreviewModel | null;
  message: string | null;
  isLoading: boolean;
}): ReactElement {
  const { t } = useOptionalLanguage();

  return <section className="flex min-h-0 min-w-0 flex-col overflow-hidden border-l border-[var(--pfm-border,#d9e2ec)]"
    aria-label={t('simulation2.jobHover.inputParameters')}>
    <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 px-3 py-2">
      <h4 className="shrink-0 text-[11px] font-semibold text-[var(--pfm-text-muted,#64748b)]">
        {t('simulation2.jobHover.inputParameters')}
      </h4>
      {preview && (
        <span className="min-w-0 truncate text-right font-mono text-[10px] text-[var(--pfm-text-muted,#64748b)]"
          title={preview.inputTemplate}>
          {preview.inputTemplate}
        </span>
      )}
    </div>
    <p className="mx-3 mb-2 shrink-0 rounded bg-[var(--pfm-surface-inset,#eef3f8)] px-2 py-1 text-[10px] text-[var(--pfm-text-muted,#64748b)]">
      {t('simulation2.jobHover.parameterSource')}
    </p>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-job-parameter-scroll="true">
      {isLoading ? (
        <p className="px-3 pb-3 text-xs" role="status">{t('simulation2.jobHover.parameterLoading')}</p>
      ) : message ? (
        <p className="px-3 pb-3 text-xs text-[var(--pfm-status-danger,#b23b47)]" role="alert">{message}</p>
      ) : preview ? (
        <div aria-label={t('simulation2.jobHover.inputParametersContent')}
          className="px-3 pb-3 text-[11px] leading-4 text-[var(--pfm-text,#132238)] [overflow-wrap:anywhere]">
          <dl className="mb-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 rounded border border-[var(--pfm-border,#d9e2ec)] p-2">
            <dt className="font-semibold">{t('simulation2.jobHover.alloyType')}</dt>
            <dd className="min-w-0 break-all font-mono">{preview.alloyType}</dd>
            <dt className="font-semibold">{t('simulation2.jobHover.tdbFile')}</dt>
            <dd className="min-w-0 break-all font-mono">{preview.tdbFile}</dd>
            <dt className="font-semibold">{t('simulation2.jobHover.dictionaryVersion')}</dt>
            <dd className="min-w-0 break-all font-mono text-[10px]">{preview.dictionaryVersion}</dd>
          </dl>
          <h5 className="mb-1 font-semibold">
            {t('simulation2.jobHover.parameterValues')} · {preview.parameters.length}/{preview.parameterCount}
          </h5>
          {preview.parameters.length === 0 ? (
            <p role="status">{t('simulation2.jobHover.parameterEmpty')}</p>
          ) : (
            <dl className="columns-2 gap-5">
              {preview.parameters.map(parameter => (
                <div key={parameter.inputName} className="mb-1 break-inside-avoid-column rounded bg-[var(--pfm-surface-inset,#eef3f8)] px-2 py-1">
                  <dt className="font-semibold">
                    {parameter.parameterLabel ?? parameter.inputName}
                    {parameter.parameterLabel && (
                      <span className="ml-1 font-mono text-[10px] text-[var(--pfm-text-muted,#64748b)]">
                        {parameter.inputName}
                      </span>
                    )}
                  </dt>
                  <dd className="break-all font-mono">{parameter.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {preview.unmappedInputNames.length > 0 && (
            <p className="mt-2 text-[var(--pfm-status-warning,#a15c07)]">
              {t('simulation2.jobHover.unmappedInputNames')}: {preview.unmappedInputNames.join(', ')}
            </p>
          )}
        </div>
      ) : null}
    </div>
  </section>;
}

function JobHoverPreviewContent({ simulationId, jobId, jobTitle }: { simulationId: string; jobId: string; jobTitle: string }): ReactElement {
  const { t } = useOptionalLanguage();
  const { frame, message } = useJobVisualizationPreview(simulationId, jobId);
  const parameterPreview = useJobParameterPreview(simulationId, jobId);
  const parameterText = parameterPreview.preview?.parameters.map(parameter => `${parameter.inputName} = ${parameter.value}`).join('\n') ?? null;

  return <>
    <div className="flex min-w-0 shrink-0 items-center justify-between gap-3 border-b px-3 py-2">
      <h3 className="min-w-0 truncate text-sm font-semibold">{jobTitle}</h3>
      <TextCopyButton
        content={parameterText}
        idleLabel={t('simulation2.jobHover.copyParameters')}
        copiedLabel={t('simulation2.jobHover.copyParametersSuccess')}
        failedLabel={t('simulation2.jobHover.copyParametersFailed')}
        showLabel
      />
    </div>
    <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-stretch">
      <VisualizationPreviewContent frame={frame} message={message} />
      <InputParameterPreviewContent {...parameterPreview} />
    </div>
  </>;
}

/** Desktop-only image/input hover preview escapes the tree's overflow and drawer backdrop via a portal. */
export function JobVisualizationPreview({ job, simulationId, children }: { job: JobNode; simulationId: string; children: ReactNode }): ReactElement {
  const { t } = useOptionalLanguage();
  const isMobile = useMobileWorkbenchPresentation();
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<Element | null>(null);
  const visible = open && isMobile === false;
  const position = useAnchoredPanelPosition(visible, anchor, panel, 'right', 'top', 960, 640);

  const close = (): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    timer.current = null;
    closeTimer.current = null;
    setOpen(false);
  };
  const cancelClose = (): void => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const scheduleClose = (): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    if (!open) return;
    cancelClose();
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setOpen(false);
    }, 450);
  };
  const show = (): void => {
    if (isMobile !== false || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    cancelClose();
    if (open) return;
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
      if (closeTimer.current !== null) clearTimeout(closeTimer.current);
      unsubscribe();
      document.removeEventListener('fullscreenchange', close);
    };
  }, []);

  return <div ref={anchor} className="min-w-0"
    onMouseEnter={show} onMouseLeave={event => {
      if (!(event.relatedTarget instanceof Node && panel.current?.contains(event.relatedTarget))) scheduleClose();
    }}
    onFocus={show} onBlur={event => {
      if (!(event.relatedTarget instanceof Node && panel.current?.contains(event.relatedTarget))) scheduleClose();
    }}
    onClickCapture={event => { if (!panel.current?.contains(event.target as Node)) close(); }}
    onKeyDown={event => { if (event.key === 'Escape') close(); }}>
    {children}
    {visible && host && createPortal(<div ref={panel}
      className="pointer-events-none fixed z-[90] h-[40rem] w-[60rem] max-w-[calc(100vw-1rem)]"
      onMouseEnter={cancelClose} onMouseLeave={event => {
        if (!(event.relatedTarget instanceof Node && anchor.current?.contains(event.relatedTarget))) scheduleClose();
      }}
      onFocus={cancelClose} onBlur={event => {
        if (!(event.relatedTarget instanceof Node && anchor.current?.contains(event.relatedTarget))) scheduleClose();
      }}
      style={position}>
      <div aria-hidden="true" className="pointer-events-auto absolute -left-3 inset-y-0 w-3" />
      <section role="dialog" aria-label={`${job.title} ${t('simulation2.jobHover.previewLabel')}`}
        data-job-hover-preview="true"
        className="pointer-events-auto relative flex h-full w-full min-h-0 flex-col select-text overflow-hidden rounded-lg border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] shadow-xl">
        <JobHoverPreviewContent key={`preview:${simulationId}:${job.id}`} simulationId={simulationId} jobId={job.id} jobTitle={job.title} />
      </section>
    </div>, host)}
  </div>;
}
