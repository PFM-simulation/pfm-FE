import { describe, expect, it } from 'vitest';

import type { JobSummary } from '@/lib/api/admin';
import {
  ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS,
  getAdminActiveJobRefetchInterval,
  isActiveJobStatus,
} from './adminPolling';

function job(status: JobSummary['status']): JobSummary {
  return {
    jobId: `job-${status}`,
    status,
    title: `job-${status}`,
    description: null,
    mpiNodes: [],
    mpiProcesses: null,
    submittedAt: '2026-06-11T00:00:00.000Z',
    startedAt: null,
    finishedAt: null,
  };
}

describe('admin polling helpers', () => {
  it('returns an interval when a job list contains an active job', () => {
    expect(getAdminActiveJobRefetchInterval([
      job('completed'),
      job('running'),
    ])).toBe(ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS);
  });

  it('stops polling when every job in the list is terminal', () => {
    expect(getAdminActiveJobRefetchInterval([
      job('completed'),
      job('failed'),
      job('cancelled'),
    ])).toBe(false);
  });

  it('uses the same active status policy for selected job detail and events', () => {
    expect(isActiveJobStatus('submitted')).toBe(true);
    expect(isActiveJobStatus('pending')).toBe(true);
    expect(isActiveJobStatus('running')).toBe(true);
    expect(getAdminActiveJobRefetchInterval('running')).toBe(ADMIN_ACTIVE_JOB_REFETCH_INTERVAL_MS);
    expect(getAdminActiveJobRefetchInterval('completed')).toBe(false);
    expect(getAdminActiveJobRefetchInterval(null)).toBe(false);
  });
});
