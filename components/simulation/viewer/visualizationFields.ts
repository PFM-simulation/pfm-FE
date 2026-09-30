import { listResultFields, type ResultDetail, type ResultSummary } from '@/lib/api/results';

/** Failed runs may have a stale summary; use the live catalog without changing their status. */
export async function resolveResultVisualizationFields(
  result: ResultDetail,
  onAvailable?: (fields: string[]) => void,
  forceRefresh = false,
): Promise<string[]> {
  const summaryFields = getResultVisualizationFields(result);
  // Confirmed summary fields remain usable during live reconciliation, including failed runs.
  if (summaryFields.length > 0) onAvailable?.(summaryFields);
  if (!forceRefresh && result.status !== 'failed' && summaryFields.length > 0) return summaryFields;

  const catalog = await listResultFields(result.resultId);
  return getResultVisualizationFields({
    ...result,
    summary: { ...result.summary, fields: catalog.fields, fieldSummaries: catalog.items },
  });
}

/** Failed runs can retain output; field/content reads determine renderability. */
export function pickLatestVisualizationCandidateResult(
  results: readonly ResultSummary[],
  expectedJobId: string | null = null,
): ResultSummary | null {
  return results.reduce<ResultSummary | null>((latest, result) => {
    if (expectedJobId && result.jobId !== expectedJobId) return latest;
    return !latest || new Date(result.createdAt).getTime() > new Date(latest.createdAt).getTime()
      ? result
      : latest;
  }, null);
}

/** Use the same status-independent selection for desktop and mobile Job options. */
export function getLatestVisualizationResultsByJobId(
  results: readonly ResultSummary[],
): Map<string, ResultSummary> {
  const latestResults = new Map<string, ResultSummary>();
  results.forEach(result => {
    const current = latestResults.get(result.jobId);
    if (!current || new Date(result.createdAt).getTime() > new Date(current.createdAt).getTime()) {
      latestResults.set(result.jobId, result);
    }
  });
  return latestResults;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function getResultVisualizationFields(result: ResultDetail): string[] {
  const candidates: string[] = [];
  const summaryFields = result.summary?.fields;
  if (Array.isArray(summaryFields)) {
    candidates.push(...summaryFields.filter(isNonEmptyString));
  }

  const fieldSummaries = result.summary?.fieldSummaries;
  if (Array.isArray(fieldSummaries)) {
    candidates.push(
      ...fieldSummaries
        .map(field => field.fieldName)
        .filter(isNonEmptyString),
    );
  }

  return Array.from(new Set(candidates.map(field => field.trim()).filter(Boolean)));
}
