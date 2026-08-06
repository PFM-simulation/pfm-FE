import { describe, expect, it } from 'vitest';

import type { ResultDetail } from '@/lib/api/results';
import { ELECTRIC_POTENTIAL_FIELD } from './electricPotentialSource';
import { getResultVisualizationFields } from './visualizationFields';

function buildResultDetail(summary: ResultDetail['summary']): ResultDetail {
  return { summary } as ResultDetail;
}

describe('result visualization fields', () => {
  it('adds ElectricPotential as a regular field option after backend fields', () => {
    const fields = getResultVisualizationFields(buildResultDetail({
      fields: ['phase', 'TEMP'],
      fieldSummaries: [{ fieldName: 'phase' }],
    }));

    expect(fields).toEqual(['phase', 'TEMP', ELECTRIC_POTENTIAL_FIELD]);
  });

  it('does not expose ElectricPotential when no source field can provide timestep labels', () => {
    expect(getResultVisualizationFields(buildResultDetail({ fields: [] }))).toEqual([]);
  });
});
