'use client';

import { useEffect, useId, useState } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import type { ResearchInputDetail, ResearchSelection } from '@/lib/api/researchInputs';
import { researchInputCopy, researchParameterLabel } from './researchInputCopy';

/** Displays exact imported literals; choosing a claim does not certify its scientific truth. */
export function ResearchInputReview({ detail, disabled, onSelect, onEdit }: {
  detail: ResearchInputDetail;
  disabled: boolean;
  onSelect: (selection: ResearchSelection) => void;
  onEdit: () => void;
}) {
  const { language } = useOptionalLanguage();
  const copy = researchInputCopy[language];
  const id = useId();
  const [caseId, setCaseId] = useState('');
  const [claimIds, setClaimIds] = useState<string[]>([]);
  useEffect(() => { setCaseId(''); setClaimIds([]); }, [detail]);
  const selectedCase = detail.package.cases.find(item => item.case_id === caseId);
  const claims = detail.package.claims.filter(claim => claim.case_id === caseId);
  return <section className="space-y-2" data-testid="research-input-review">
    <p className="leading-5 text-muted-foreground">{copy.importedDetail}</p>
    <label className="block font-medium" htmlFor={id}>{copy.case}</label>
    <select id={id} value={caseId} disabled={disabled} className="min-h-11 w-full min-w-0 rounded border bg-background px-2" onChange={event => { onEdit(); setCaseId(event.target.value); setClaimIds([]); }}>
      <option value="">{copy.chooseCase}</option>
      {detail.package.cases.map(item => <option key={item.case_id} value={item.case_id}>{item.label} · {item.material_system}</option>)}
    </select>
    {selectedCase && <p className="leading-5">{selectedCase.condition_summary}</p>}
    <div className="max-h-44 space-y-2 overflow-y-auto overscroll-contain" aria-label={copy.claims}>
      {claims.map(claim => {
        const source = detail.package.sources.find(item => item.source_id === claim.source_id)!;
        return <article key={claim.claim_id} className="rounded border p-2" data-claim-id={claim.claim_id}>
          <label className="flex min-h-11 cursor-pointer items-start gap-2 py-2">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" disabled={disabled} checked={claimIds.includes(claim.claim_id)}
              onChange={event => { onEdit(); setClaimIds(previous => event.target.checked ? [...previous, claim.claim_id] : previous.filter(item => item !== claim.claim_id)); }} />
            <span><strong>{researchParameterLabel(claim.parameter_id, language)}{claim.component ? ` (${claim.component})` : ''}</strong><br />{claim.raw_value} {claim.raw_unit}</span>
          </label>
          <p>{copy[claim.value_kind]} · {copy[claim.review_status]}</p>
          <details className="mt-1"><summary className="min-h-8 cursor-pointer">{copy.source}: {source.title}</summary>
            <p className="font-mono text-muted-foreground">{claim.parameter_id}</p>
            {source.url && <a href={source.url} target="_blank" rel="noopener noreferrer" className="block min-h-9 text-primary underline">{source.doi ?? source.title}</a>}
            {!source.url && source.doi && <p>DOI: {source.doi}</p>}
            <p>{copy.page} {claim.evidence.page}{claim.evidence.section ? ` · ${copy.section} ${claim.evidence.section}` : ''}{claim.evidence.table ? ` · ${copy.table} ${claim.evidence.table}` : ''}{claim.evidence.figure ? ` · ${copy.figure} ${claim.evidence.figure}` : ''}</p>
            <blockquote className="mt-1 border-l-2 pl-2 leading-5">{claim.evidence.quote}</blockquote>
          </details>
        </article>;
      })}
    </div>
    <Button type="button" size="sm" variant="outline" disabled={disabled || !caseId || !claimIds.length} className="relative min-h-11 w-full whitespace-normal text-xs" onClick={() => onSelect({ analysisId: detail.summary.analysisId, contentSha256: detail.summary.contentSha256, caseId, claimIds })}>{copy.use}</Button>
  </section>;
}
