import { describe, expect, it } from 'vitest';

import { LabserverApiError } from './labserverTrameClient';
import { describeLabserverError } from './labserverErrors';

describe('describeLabserverError', () => {
  it('maps 400 user_input to a user-fixable message (preserves detail)', () => {
    const p = describeLabserverError(
      new LabserverApiError('unsupported colormap', 'user_input', 400, null),
    );
    expect(p.kind).toBe('user_input');
    expect(p.logOnly).toBe(false);
    expect(p.retriable).toBe(false);
    expect(p.message).toBe('unsupported colormap');
  });

  it('maps 404 missing to expired/deleted message', () => {
    const p = describeLabserverError(new LabserverApiError('not found', 'missing', 404, null));
    expect(p.kind).toBe('missing');
    expect(p.retriable).toBe(false);
  });

  it('marks 422 schema_bug as logOnly and does not leak the raw detail', () => {
    const p = describeLabserverError(new LabserverApiError('extra field x', 'schema_bug', 422, null));
    expect(p.kind).toBe('schema_bug');
    expect(p.logOnly).toBe(true);
    expect(p.message).not.toContain('extra field x');
  });

  it('maps 503 feature_unavailable as non-retriable feature gate', () => {
    const p = describeLabserverError(
      new LabserverApiError('ParaView runtime not available', 'feature_unavailable', 503, null),
    );
    expect(p.kind).toBe('feature_unavailable');
    expect(p.retriable).toBe(false);
  });

  it('maps 502/504 proxy errors as retriable', () => {
    const p = describeLabserverError(new LabserverApiError('timeout', 'proxy', 504, null));
    expect(p.kind).toBe('proxy');
    expect(p.retriable).toBe(true);
  });

  it('maps plain Error to retriable network error', () => {
    const p = describeLabserverError(new Error('fetch failed'));
    expect(p.kind).toBe('network');
    expect(p.retriable).toBe(true);
    expect(p.status).toBeNull();
  });

  it('maps unknown thrown value to network error', () => {
    const p = describeLabserverError('boom');
    expect(p.kind).toBe('network');
  });
});
