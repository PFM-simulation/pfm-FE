import { useEffect, useMemo, useState } from 'react';
import { getHistoricalJobInputPayload } from '@/lib/api/jobs';
import { parseWeightFractionDraft } from './parameterNumericDraft';

type Input = { inputName: string; value: string | null };

/** Keep non-element slots and equal-weight ordering exactly as the result catalog supplied them. */
export function orderCompositionFields(fields: string[], parameters: readonly Input[]): string[] {
  const values = new Map(parameters.map(({ inputName, value }) => [inputName, value?.trim()]));
  const count = Number(values.get('NABT'));
  if (!Number.isInteger(count) || count < 2 || count > parameters.length) return fields;
  const weights = new Map<string, number>();
  let balance = 1;
  for (let index = 2; index <= count; index++) {
    const symbol = values.get(`AB${index}`)?.replace(/^['"]|['"]$/g, '').toUpperCase();
    const fraction = parseWeightFractionDraft(values.get(`WF${index}`) ?? '');
    if (!symbol || fraction === null || weights.has(symbol)) return fields;
    weights.set(symbol, fraction);
    balance -= fraction;
  }
  if (balance <= 0) return fields;
  const solvent = values.get('AB1')?.replace(/^['"]|['"]$/g, '').toUpperCase();
  if (solvent && !weights.has(solvent)) weights.set(solvent, balance);
  const weight = (field: string) => weights.get(field.trim().toUpperCase());
  const sorted = fields.filter(field => weight(field) !== undefined).sort((a, b) => weight(b)! - weight(a)!);
  let index = 0;
  return fields.map(field => weight(field) === undefined ? field : sorted[index++]);
}

/** Only the job's saved Input describes the result when a session's draft changes. */
export function useCompositionFields(fields: string[], jobId: string | null) {
  const [source, setSource] = useState<{ jobId: string; parameters: Input[] } | null>(null);
  const needsOrder = fields.length > 1;
  useEffect(() => {
    if (!jobId || !needsOrder) return;
    const controller = new AbortController();
    void getHistoricalJobInputPayload(jobId, { signal: controller.signal }).then(payload => {
      if (!controller.signal.aborted && payload.jobId === jobId) setSource({ jobId, parameters: payload.requestPayload.parameters });
    }).catch(() => { if (!controller.signal.aborted) setSource(null); });
    return () => controller.abort();
  }, [jobId, needsOrder]);
  return useMemo(() => source?.jobId === jobId ? orderCompositionFields(fields, source.parameters) : fields, [fields, source, jobId]);
}
