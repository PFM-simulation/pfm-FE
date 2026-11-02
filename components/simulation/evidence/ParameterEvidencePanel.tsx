'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpen, ChevronRight, ExternalLink, Loader2, X } from 'lucide-react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import type { ParameterEvidenceReceipt } from '@/lib/api/parameterEvidence';
import { useParameterEvidenceContext } from './useParameterEvidence';
import { parameterEvidenceCopy } from './parameterEvidenceCopy';

export function ParameterEvidenceEntry({ messageId, receipt }: { messageId: string; receipt: ParameterEvidenceReceipt }) {
  const controller = useParameterEvidenceContext();
  const { language } = useOptionalLanguage();
  if (!controller || receipt.status !== 'recorded') return null;
  return <Button type="button" variant="outline" size="sm" className="relative mt-3 min-h-10 max-w-full text-xs [@media(pointer:coarse)]:min-h-11" onClick={() => controller.open(messageId)}>
    <BookOpen className="mr-1.5 h-4 w-4 shrink-0" aria-hidden="true" /><span className="whitespace-normal text-left">{parameterEvidenceCopy[language].open}</span><ChevronRight className="ml-1 h-4 w-4 shrink-0" aria-hidden="true" />
  </Button>;
}

/** Metadata only: this panel has no apply, execution or model-call actions. */
export function ParameterEvidencePanel({ mobile = false }: { mobile?: boolean }) {
  const controller = useParameterEvidenceContext();
  const { language } = useOptionalLanguage();
  const copy = parameterEvidenceCopy[language];
  const [query, setQuery] = useState('');
  const focus = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!mobile) focus.current?.focus(); }, [mobile]);
  useEffect(() => { setQuery(''); }, [controller?.request?.messageId]);
  if (!controller?.isOpen) return null;
  const { data, loading, error } = controller;
  const evidence = data?.evidence;
  const sourceLabels = new Map(evidence?.sources.map(source => [source.id, source.label]));
  const search = query.trim().toLowerCase();
  const rows = evidence?.parameters.filter(row => !search || [row.inputName, row.value, row.mappingNote,
    ...row.sourceIds.map(id => sourceLabels.get(id) ?? id)].some(text => text.toLowerCase().includes(search))) ?? [];
  return <section aria-label={copy.title} className="flex h-full min-h-0 min-w-0 flex-col bg-background" data-testid="parameter-evidence-panel" onKeyDown={event => { if (event.key === 'Escape') controller.close(); }}>
    <header className="flex shrink-0 items-start gap-2 border-b p-4">
      <BookOpen className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      <div className="min-w-0 flex-1"><h2 className="font-semibold">{copy.title}</h2><p className="mt-1 text-xs text-muted-foreground">{copy.subtitle}</p></div>
      <Button ref={focus} variant="ghost" size="icon" className="relative shrink-0" aria-label={copy.close} onClick={controller.close}><X className="h-4 w-4" /></Button>
    </header>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 [overflow-wrap:anywhere]">
      {loading && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />{copy.loading}</p>}
      {error && <div role="alert" className="rounded border p-3 text-sm">{copy.error}<Button variant="outline" size="sm" className="relative mt-2 block" onClick={controller.refresh}>{copy.retry}</Button></div>}
      {data && <>
        <div role="status" className={`rounded-lg p-3 text-xs leading-5 ${data.status === 'current' ? 'bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100' : 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100'}`}>
          <strong className="mb-1 block">{copy[data.status]}</strong>{copy[`${data.status}Detail`]}
        </div>
        {data.applicationStatus && <p className="text-xs"><strong>{copy[data.applicationStatus]}</strong><span className="mt-1 block text-muted-foreground">{copy.noRun}</span></p>}
        {evidence && <>
          <section aria-label={copy.sources} className="space-y-2"><h3 className="text-sm font-semibold">{copy.sources}</h3>
            {evidence.sources.map(source => <article key={source.id} className="space-y-1 rounded-lg border p-3 text-xs" data-source-kind={source.kind}>
              <p className="font-medium text-primary">{copy[source.kind]}</p><p className="font-medium leading-5">{source.label}</p>
              {source.doi && <p>{copy.doi}: {source.doi}</p>}{source.page != null && <p>{copy.page}: {source.page}</p>}
              {source.url && <a className="inline-flex min-h-9 items-center gap-1 text-primary underline [@media(pointer:coarse)]:min-h-11" href={source.url} target="_blank" rel="noopener noreferrer">{copy.viewSource}<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
            </article>)}
          </section>
          <section aria-label={copy.parameters} className="space-y-2"><h3 className="text-sm font-semibold">{copy.parameters}</h3>
            <p className="text-xs text-muted-foreground" data-testid="evidence-coverage">{evidence.parameters.length} {copy.coverage}</p>
            <Input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={copy.search} placeholder={copy.search} className="min-h-10 text-xs" />
            <div className="space-y-2" data-testid="evidence-parameters">
              {rows.map(row => <details key={row.inputName} className="rounded border p-2 text-xs">
                <summary className="min-h-7 cursor-pointer"><strong className="font-mono">{row.inputName}</strong><span className="ml-3 font-mono">{row.value}</span>{row.unit && row.unit !== '1' && <span className="ml-1 text-muted-foreground">{row.unit}</span>}</summary>
                <ul className="mt-2 space-y-1">{row.sourceIds.map(id => <li key={id} className="text-primary">{sourceLabels.get(id)}</li>)}</ul>
                {row.mappingNote && <p className="mt-2 leading-5"><strong>{copy.mapping}: </strong>{row.mappingNote}</p>}
              </details>)}
              {!rows.length && <p className="p-2 text-xs text-muted-foreground">{copy.empty}</p>}
            </div>
          </section>
          <section aria-label={copy.limits}><h3 className="text-sm font-semibold">{copy.limits}</h3><ul className="mt-2 list-disc space-y-2 pl-4 text-xs leading-5">{evidence.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></section>
          <details className="rounded border p-3 text-xs"><summary className="cursor-pointer font-medium">{copy.versions}</summary><dl className="mt-2 space-y-2 break-all">
            {data.recordedAt && <div><dt>{copy.recorded}</dt><dd>{new Date(data.recordedAt).toLocaleString(language)}</dd></div>}
            <div><dt>{copy.reference}</dt><dd>{evidence.selection.referenceId}</dd></div>
            <div><dt>{copy.inputHash}</dt><dd>{evidence.selection.inputSha256}</dd></div>
            <div><dt>{copy.snapshotHash}</dt><dd>{evidence.parameterSnapshotSha256}</dd></div>
          </dl></details>
        </>}
      </>}
    </div>
  </section>;
}

/** Preserve the editor and its unsaved local state beneath the evidence panel. */
export function ParameterEvidenceDesktopHost({ children, mobile }: { children: ReactNode; mobile: boolean }) {
  const controller = useParameterEvidenceContext();
  const shown = !!controller?.isOpen && !mobile;
  return <div className="h-full min-h-0 min-w-0"><div className="h-full min-h-0" hidden={shown}>{children}</div>{shown && <ParameterEvidencePanel />}</div>;
}

export function ParameterEvidenceMobileHost({ mobile }: { mobile: boolean }) {
  const controller = useParameterEvidenceContext();
  const { language } = useOptionalLanguage();
  const copy = parameterEvidenceCopy[language];
  return <Sheet open={mobile && !!controller?.isOpen} onOpenChange={open => { if (!open) controller?.close(); }}>
    <SheetContent side="bottom" className="h-[88dvh] min-h-0 rounded-t-2xl p-0 [&>.ui-sheet-close]:!hidden" onCloseAutoFocus={event => { event.preventDefault(); controller?.restoreFocus(); }}>
      <SheetTitle className="sr-only">{copy.title}</SheetTitle><SheetDescription className="sr-only">{copy.subtitle}</SheetDescription><ParameterEvidencePanel mobile />
    </SheetContent>
  </Sheet>;
}
