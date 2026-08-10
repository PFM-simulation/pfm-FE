import type { ResultDetail } from '@/lib/api/results';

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
