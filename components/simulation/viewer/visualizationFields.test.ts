import { describe, expect, it } from 'vitest';

import type { ResultDetail } from '@/lib/api/results';
import { getResultVisualizationFields } from './visualizationFields';

function buildResultDetail(summary: ResultDetail['summary']): ResultDetail {
  return { summary } as ResultDetail;
}

describe('result visualization fields', () => {
  it('keeps the field selector limited to backend result fields', () => {
    const fields = getResultVisualizationFields(buildResultDetail({
      fields: ['phase', 'TEMP'],
      fieldSummaries: [{ fieldName: 'phase' }],
    }));

    expect(fields).toEqual(['phase', 'TEMP']);
  });

  it('returns no field options when the result has no backend fields', () => {
    expect(getResultVisualizationFields(buildResultDetail({ fields: [] }))).toEqual([]);
  });
});
