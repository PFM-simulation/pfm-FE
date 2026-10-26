'use client';

import { useId } from 'react';
import { BookOpen, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { useReviewedReferenceContext } from './useReviewedReferenceSelection';
import { ALFE_REVIEWED_REFERENCE, ALFE_REVIEWED_PAPER_URL } from './reviewedReferences';
import { parameterEvidenceCopy } from './parameterEvidenceCopy';

export function ReviewedReferenceControl({ disabled = false }: { disabled?: boolean }) {
  const reference = useReviewedReferenceContext();
  const { language } = useOptionalLanguage();
  const copy = parameterEvidenceCopy[language];
  const id = useId();
  if (!reference?.enabled) return null;
  return <details className="rounded-lg border px-3 py-2 text-xs [overflow-wrap:anywhere]" data-testid="reviewed-reference-control">
    <summary className="min-h-6 cursor-pointer font-medium">
      <BookOpen aria-hidden="true" className="mr-1.5 inline h-3.5 w-3.5" />
      {reference.selection ? `${copy.selected} · Al–1.6 wt%Fe` : copy.context}
    </summary>
    <div className="mt-2 space-y-2">
      <label className="sr-only" htmlFor={id}>{copy.context}</label>
      <select id={id} disabled={disabled} className="min-h-11 w-full min-w-0 rounded border bg-background px-2 py-1 text-xs" value={reference.selection?.referenceId ?? ''}
        onChange={event => reference.select(event.target.value === ALFE_REVIEWED_REFERENCE.referenceId ? ALFE_REVIEWED_REFERENCE : null)}>
        <option value="">{copy.none}</option><option value={ALFE_REVIEWED_REFERENCE.referenceId}>{copy.option}</option>
      </select>
      {reference.selection && <>
        <a href={ALFE_REVIEWED_PAPER_URL} target="_blank" rel="noopener noreferrer" className="block text-primary underline">{copy.paperTitle}</a>
        <p>{copy.selectionDetail}</p><p className="text-muted-foreground">{copy.selectionScope}</p>
        <Button type="button" variant="ghost" size="sm" disabled={disabled} className="relative min-h-9 px-2 text-xs [@media(pointer:coarse)]:min-h-11" onClick={() => reference.select(null)}><X className="mr-1 h-3 w-3" />{copy.clear}</Button>
      </>}
    </div>
  </details>;
}
