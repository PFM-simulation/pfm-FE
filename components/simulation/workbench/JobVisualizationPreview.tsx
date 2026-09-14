'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAnchoredPanelPosition } from '@/hooks/useAnchoredPanelPosition';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import { useJobVisualizationPreview } from './useJobVisualizationPreview';
import type { JobNode } from './types';

const PreviewViewer = dynamic(() => import('../viewer/VtkResultViewer').then(module => module.VtkResultViewer), { ssr: false });

function PreviewContent({ simulationId, jobId }: { simulationId: string; jobId: string }): ReactElement {
  const { frame, message } = useJobVisualizationPreview(simulationId, jobId);
  const [renderFailed, setRenderFailed] = useState(false);
  const [rendered, setRendered] = useState(false);
  return <>
    <p className="px-3 py-2 text-xs" role="status">{message ?? (frame ? `${frame.fieldName} · timestep ${frame.timestep}` : '최근 타임스텝을 불러오는 중…')}</p>
    <div className="relative h-64 min-h-0 pointer-events-none">
      {frame && <PreviewViewer resultId={frame.resultId} jobStatus={null} fieldName={frame.fieldName}
        fieldsAvailable={frame.fields} initialTimestep={frame.timestep} requestedTimestep={frame.timestep}
        onFieldChange={() => undefined} showViewerChrome={false} showAnalysisShortcuts={false}
        keyboardShortcutsEnabled={false} isViewerUiVisible={false} prefetchTimesteps={false} fillContainer
        onCurrentTimestepRendered={() => setRendered(true)}
        onCurrentTimestepLoadError={() => setRenderFailed(true)} />}
      {frame && !rendered && !renderFailed && <p role="status" className="absolute inset-0 flex items-center justify-center text-xs">시각화를 불러오는 중…</p>}
      {renderFailed && <p role="alert" className="absolute inset-0 flex items-center justify-center px-3 text-xs">시각화 파일을 표시하지 못했습니다. 다시 호버하여 재시도해 주세요.</p>}
    </div>
  </>;
}

/** Desktop-only hover preview escapes the tree's overflow and drawer backdrop via a portal. */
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
    {visible && host && createPortal(<section ref={panel} role="tooltip" aria-label={`${job.title} 시각화 미리보기`}
      className="pointer-events-none fixed z-[90] overflow-hidden rounded-lg border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] shadow-xl"
      style={position}>
      <h3 className="truncate border-b px-3 py-2 text-sm font-semibold">{job.title}</h3>
      <PreviewContent key={`${simulationId}:${job.id}`} simulationId={simulationId} jobId={job.id} />
    </section>, host)}
  </div>;
}
