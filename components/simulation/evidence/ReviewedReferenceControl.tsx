'use client';

import { useId } from 'react';
import { BookOpen, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { useReviewedReferenceContext } from './useReviewedReferenceSelection';
import { ALFE_REVIEWED_REFERENCE, ALFE_REVIEWED_PAPER_URL } from './reviewedReferences';
import { parameterEvidenceCopy } from './parameterEvidenceCopy';
import { researchInputCopy } from './researchInputCopy';
import { ResearchInputReview } from './ResearchInputReview';

export function ReviewedReferenceControl({ disabled = false }: { disabled?: boolean }) {
  const reference = useReviewedReferenceContext();
  const { language } = useOptionalLanguage();
  const copy = parameterEvidenceCopy[language];
  const researchCopy = researchInputCopy[language];
  const id = useId();
  if (!reference?.enabled) return null;
  const research = reference.research;
  const selectedId = reference.selection?.referenceId ?? (research.selection ? `research:${research.selection.analysisId}` : research.detail ? `research:${research.detail.summary.analysisId}` : '');
  return <details className="rounded-lg border px-3 py-2 text-xs [overflow-wrap:anywhere]" data-testid="reviewed-reference-control" onToggle={event => { if (event.target === event.currentTarget && event.currentTarget.open && !research.loaded && !research.loading) void research.load(); }}>
    <summary className="min-h-6 cursor-pointer font-medium">
      <BookOpen aria-hidden="true" className="mr-1.5 inline h-3.5 w-3.5" />
      {reference.selection ? `${copy.selected} · Al–1.6 wt%Fe` : research.selection ? `${copy.selected} · ${research.selection.analysisId}` : copy.context}
    </summary>
    <div className="mt-2 max-h-[42dvh] space-y-2 overflow-y-auto overscroll-contain">
      <label className="sr-only" htmlFor={id}>{copy.context}</label>
      <select id={id} disabled={disabled || research.loading} className="min-h-11 w-full min-w-0 rounded border bg-background px-2 py-1 text-xs" value={selectedId}
        onChange={event => {
          reference.selectResearch(null);
          reference.select(event.target.value === ALFE_REVIEWED_REFERENCE.referenceId ? ALFE_REVIEWED_REFERENCE : null);
          research.inspect(event.target.value.startsWith('research:') ? event.target.value.slice(9) : null);
        }}>
        <option value="">{copy.none}</option><option value={ALFE_REVIEWED_REFERENCE.referenceId}>{copy.option}</option>
        {research.items.map(item => <option key={item.analysisId} value={`research:${item.analysisId}`}>{researchCopy.imported} · {item.analysisId} · v{item.analysisVersion}</option>)}
      </select>
      {research.hasSession ? <>
        <label className="block font-medium" htmlFor={`${id}-import`}>{researchCopy.import}</label>
        <input id={`${id}-import`} type="file" accept="application/json,.json" disabled={disabled || research.loading} className="block min-h-11 w-full min-w-0 max-w-full text-xs file:mr-2 file:min-h-10 file:max-w-full" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) { reference.select(null); reference.selectResearch(null); void research.importFile(file); } }} />
        <p className="text-muted-foreground">{researchCopy.limit}</p>
      </> : <p>{researchCopy.session}</p>}
      {research.loading && <p role="status">{researchCopy.loading}</p>}
      {research.error && <div role="alert"><p>{research.errorKind === 'format' ? researchCopy.formatError : research.errorKind === 'size' ? researchCopy.sizeError : researchCopy.error}</p>{research.errorKind === 'request' && <Button className="relative min-h-11 text-xs" size="sm" variant="ghost" disabled={disabled || research.loading} onClick={() => void research.load()}>{researchCopy.retry}</Button>}</div>}
      {research.detail && !reference.selection && <ResearchInputReview detail={research.detail} disabled={disabled || research.loading} onSelect={reference.selectResearch} onEdit={() => reference.selectResearch(null)} />}
      {research.selection && <><p className="text-muted-foreground">{copy.selectionScope}</p><Button type="button" className="relative min-h-11 text-xs" size="sm" variant="ghost" disabled={disabled} onClick={() => { reference.selectResearch(null); research.inspect(null); }}>{researchCopy.clear}</Button></>}
      {reference.selection && <>
        <a href={ALFE_REVIEWED_PAPER_URL} target="_blank" rel="noopener noreferrer" className="block text-primary underline">{copy.paperTitle}</a>
        <p>{copy.selectionDetail}</p><p className="text-muted-foreground">{copy.selectionScope}</p>
        <Button type="button" variant="ghost" size="sm" disabled={disabled} className="relative min-h-9 px-2 text-xs [@media(pointer:coarse)]:min-h-11" onClick={() => reference.select(null)}><X className="mr-1 h-3 w-3" />{copy.clear}</Button>
      </>}
    </div>
  </details>;
}
