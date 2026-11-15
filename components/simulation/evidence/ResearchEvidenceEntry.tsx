'use client';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { researchInputCopy, researchParameterLabel } from './researchInputCopy';
import { useResearchEvidence } from './useResearchEvidence';
import { useContext } from 'react';
import { ResearchDraftActions, ResearchDraftActionsContext } from './ResearchDraftActions';

/** Message-bound evidence with separate explicit draft actions. */
export function ResearchEvidenceEntry({ sessionId, messageId }: { sessionId: string; messageId: string }) {
  const { language } = useOptionalLanguage();
  const copy = researchInputCopy[language];
  const actions = useContext(ResearchDraftActionsContext);
  const controller = useResearchEvidence(sessionId, messageId, actions?.currentStateKey);
  const review = controller.data?.review;
  return <details className="mt-3 max-w-full rounded-lg border text-xs [overflow-wrap:anywhere]" data-testid="research-evidence-entry" onToggle={event => { if (event.target !== event.currentTarget) return; if (event.currentTarget.open) void controller.load(); else controller.close(); }}>
    <summary className="min-h-11 cursor-pointer px-3 py-3 font-medium">{copy.review}</summary>
    <div className="max-h-[65dvh] space-y-3 overflow-y-auto overscroll-contain px-3 pb-3" data-testid="research-evidence-content">
      {controller.loading && <p role="status">{copy.reviewLoading}</p>}
      {controller.error && <div role="alert"><p>{copy.reviewError}</p><Button type="button" size="sm" variant="outline" className="relative mt-2 min-h-11 text-xs" onClick={() => void controller.load()}>{copy.retry}</Button></div>}
      {controller.data?.status === 'not_available' && <p>{copy.unavailable}</p>}
      {controller.data?.status === 'stale' && <p className="rounded bg-amber-50 p-2 text-amber-950">{copy.stale}</p>}
      {review && <>
        <p className="font-medium">{copy[review.status]} · {review.case.label}</p>
        <p className="leading-5 text-muted-foreground">{copy.importedDetail}</p>
        <section className="space-y-2" aria-label={copy.source}>
          {review.sources.map(source => <article key={source.source_id} className="rounded border p-2"><p>{source.title}</p>{source.doi && <p>DOI: {source.doi}</p>}{source.url && <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">{copy.source}</a>}</article>)}
        </section>
        <section className="space-y-2" aria-label={copy.mapping}><h4 className="font-medium">{copy.mapping}</h4>
          {review.claims.map(claim => <details key={claim.claim_id} className="rounded border p-2"><summary className="min-h-9 cursor-pointer">{researchParameterLabel(claim.parameter_id, language)} · {claim.raw_value} {claim.raw_unit} · {copy[claim.status]}</summary>
            <p className="font-mono text-muted-foreground">{claim.parameter_id}</p>
            <p>{copy[claim.value_kind]} · {copy[claim.review_status]}</p>
            {claim.normalized_value !== undefined && <p>{claim.normalized_value} {claim.normalized_unit}</p>}
            <p>{copy.page} {claim.evidence.page}{claim.evidence.figure ? ` · ${copy.figure} ${claim.evidence.figure}` : ''}{claim.evidence.table ? ` · ${copy.table} ${claim.evidence.table}` : ''}</p>
            <blockquote className="my-1 border-l-2 pl-2 leading-5">{claim.evidence.quote}</blockquote>
            {claim.reason && <p>{claim.reason}</p>}
          </details>)}
        </section>
        <section className="space-y-2" aria-label={copy.parameters}><h4 className="font-medium">{copy.parameters}</h4>
          {review.parameters.map(parameter => <details key={parameter.input_name} className="rounded border p-2"><summary className="min-h-9 cursor-pointer"><span className="font-mono">{parameter.input_name} = {parameter.value}{parameter.unit && parameter.unit !== '1' ? ` ${parameter.unit}` : ''}</span> · {copy[parameter.provenance_kind]}</summary><p className="leading-5">{parameter.mapping_note}</p>{parameter.source_ids.map(id => <p key={id}>{review.sources.find(source => source.source_id === id)?.title}</p>)}</details>)}
        </section>
        <section><h4 className="font-medium">{copy.limitations}</h4><ul className="mt-1 list-disc space-y-1 pl-4 leading-5">{review.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></section>
        <ResearchDraftActions messageId={messageId} review={review} />
      </>}
    </div>
  </details>;
}
