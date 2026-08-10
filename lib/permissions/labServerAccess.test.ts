import { describe, expect, it } from 'vitest';

import { canAccessLabServerWorkspace, isLabServerAccessRole } from './labServerAccess';

describe('labServerAccess', () => {
  it.each(['admin', 'kmu_cmsl'])('allows the %s role', (role) => {
    expect(isLabServerAccessRole(role)).toBe(true);
    expect(canAccessLabServerWorkspace({ email: 'lab@example.com', emailVerified: true, role })).toBe(true);
  });

  it.each(['user', 'guest', '', null, undefined])('hides the feature from %s', (role) => {
    expect(isLabServerAccessRole(role)).toBe(false);
    expect(canAccessLabServerWorkspace({ email: 'lab@example.com', emailVerified: true, role: role ?? '' })).toBe(false);
  });

  it('requires a verified platform email', () => {
    expect(canAccessLabServerWorkspace({ email: 'lab@example.com', emailVerified: false, role: 'admin' })).toBe(false);
    expect(canAccessLabServerWorkspace({ email: null, emailVerified: true, role: 'admin' })).toBe(false);
  });
});
