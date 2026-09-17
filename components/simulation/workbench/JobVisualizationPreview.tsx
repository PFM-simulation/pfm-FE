'use client';

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { InputFileCodeViewer } from '@/components/simulation/InputFileCodeViewer';
import { useAnchoredPanelPosition } from '@/hooks/useAnchoredPanelPosition';
import { normalizeApiError } from '@/lib/api/errors';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { useJobInputPreview } from './useJobInputPreview';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import { useJobVisualizationPreview } from './useJobVisualizationPreview';
import type { JobNode } from './types';

function VisualizationPreviewContent({ simulationId, jobId }: { simulationId: string; jobId: string }): ReactElement {
  const { frame, message } = useJobVisualizationPreview(simulationId, jobId);
  return <section aria-label="마지막으로 확인한 시각화">
    <h4 className="px-3 pt-2 text-[11px] font-semibold text-[var(--pfm-text-muted,#64748b)]">마지막으로 확인한 시각화</h4>
    <p className="px-3 pb-2 text-xs" role="status">{message ?? (frame ? `${frame.fieldName} · timestep ${frame.timestep}` : '저장된 시각화를 불러오는 중…')}</p>
    <div className="relative h-40 min-h-0 pointer-events-none">
      {/* A bounded authenticated PNG data URL needs no image optimizer or Lab request. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {frame && <img src={frame.imageDataUrl} alt={`${frame.fieldName} · timestep ${frame.timestep} 마지막으로 본 시각화`}
        className="h-full w-full object-contain" />}
    </div>
  </section>;
}

function JobInputPreviewContent({ jobId }: { jobId: string }): ReactElement {
  const { t } = useOptionalLanguage();
  const preview = useJobInputPreview(jobId);
  const content = preview.file?.content ?? null;

  return <section className="border-t border-[var(--pfm-border,#d9e2ec)]" aria-label="AA_PFM_Input Preview">
    <div className="flex min-w-0 items-center justify-between gap-2 px-3 py-2">
      <h4 className="shrink-0 text-[11px] font-semibold text-[var(--pfm-text-muted,#64748b)]">AA_PFM_Input Preview</h4>
      {preview.file && <span className="min-w-0 truncate text-[11px] text-[var(--pfm-text-muted,#64748b)]">{preview.file.filename}</span>}
    </div>
    {preview.status === 'loading' ? (
      <p className="px-3 pb-3 text-xs" role="status">{t('simulation2.jobInputPreview.loading')}</p>
    ) : preview.status === 'error' ? (
      <p className="px-3 pb-3 text-xs text-[var(--pfm-status-danger,#b23b47)]" role="alert">
        {normalizeApiError(preview.error).userMessage}
      </p>
    ) : preview.file && content !== null ? (
      <>
        <InputFileCodeViewer content={content} ariaLabel={t('simulation2.inputPreview.contentLabel')}
          isFocusable={false} className="max-h-32 py-2 text-[11px] leading-4" />
        {content.length === 0 && <p className="px-3 py-2 text-xs" role="status">{t('simulation2.jobInputPreview.empty')}</p>}
      </>
    ) : null}
  </section>;
}

/** Desktop-only image/input hover preview escapes the tree's overflow and drawer backdrop via a portal. */
export function JobVisualizationPreview({ job, simulationId, children }: { job: JobNode; simulationId: string; children: ReactNode }): ReactElement {
  const isMobile = useMobileWorkbenchPresentation();
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<Element | null>(null);
  const visible = open && isMobile === false;
  const position = useAnchoredPanelPosition(visible, anchor, panel, 'right', 'top');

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
    {visible && host && createPortal(<section ref={panel} role="tooltip" aria-label={`${job.title} 시각화 및 입력 미리보기`}
      data-job-hover-preview="true"
      className="pointer-events-none fixed z-[90] overflow-hidden rounded-lg border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] shadow-xl"
      style={position}>
      <h3 className="truncate border-b px-3 py-2 text-sm font-semibold">{job.title}</h3>
      <VisualizationPreviewContent key={`visualization:${simulationId}:${job.id}`} simulationId={simulationId} jobId={job.id} />
      <JobInputPreviewContent key={`input:${job.id}`} jobId={job.id} />
    </section>, host)}
  </div>;
}
