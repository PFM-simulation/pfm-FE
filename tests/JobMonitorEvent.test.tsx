import { describe, expect, it } from 'vitest';
import { parseJobMonitorEvent } from '@/lib/api/jobMonitor';

const logEvent = {
  type: 'log',
  jobId: 'job-1',
  simulationId: 'simulation-1',
  lines: ['running'],
  total_lines: 1,
};

describe('Job monitor log event contract', () => {
  it('accepts an omitted optional is_initial flag', () => {
    expect(parseJobMonitorEvent(logEvent, 'job-1', 'simulation-1')).toEqual(logEvent);
  });

  it('preserves a present boolean is_initial flag', () => {
    const event = { ...logEvent, is_initial: true };
    expect(parseJobMonitorEvent(event, 'job-1', 'simulation-1')).toEqual(event);
  });

  it('rejects a present non-boolean is_initial flag', () => {
    expect(() => parseJobMonitorEvent(
      { ...logEvent, is_initial: 'true' },
      'job-1',
      'simulation-1',
    )).toThrow('is_initial must be a boolean.');
  });
});
