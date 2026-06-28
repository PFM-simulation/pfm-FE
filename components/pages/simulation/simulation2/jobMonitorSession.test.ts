import { describe, expect, it } from 'vitest';

import {
  createJobMonitorToken,
  invalidateJobMonitorToken,
  isCurrentJobMonitorToken,
  type JobMonitorTokenRefs,
} from './jobMonitorSession';

function refs(): JobMonitorTokenRefs {
  return {
    generationRef: { current: 0 },
    tokenRef: { current: null },
  };
}

describe('job monitor session token helpers', () => {
  it('marks only the latest job monitor token as current', () => {
    const state = refs();
    const first = createJobMonitorToken(state, 'job-1', 'simulation-1');
    const second = createJobMonitorToken(state, 'job-2', 'simulation-2');

    expect(isCurrentJobMonitorToken(state, first)).toBe(false);
    expect(isCurrentJobMonitorToken(state, second)).toBe(true);
  });

  it('invalidates the active token and ignores stale invalidation requests', () => {
    const state = refs();
    const first = createJobMonitorToken(state, 'job-1', 'simulation-1');
    const second = createJobMonitorToken(state, 'job-2', 'simulation-2');

    invalidateJobMonitorToken(state, first);
    expect(isCurrentJobMonitorToken(state, second)).toBe(true);

    invalidateJobMonitorToken(state, second);
    expect(state.tokenRef.current).toBeNull();
    expect(isCurrentJobMonitorToken(state, second)).toBe(false);
  });
});
