import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatRelativeTime } from './utils';

describe('formatRelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-12T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the existing Korean locale as the default', () => {
    expect(formatRelativeTime('2026-06-12T11:55:00.000Z')).toBe('5분 전');
  });

  it('formats relative time with an explicit English locale', () => {
    expect(formatRelativeTime('2026-06-12T11:55:00.000Z', 'en')).toBe('5 minutes ago');
    expect(formatRelativeTime('2026-06-12T11:59:30.000Z', 'en')).toBe('just now');
  });

  it('normalizes UTC-less timestamps and falls back to a date after one week', () => {
    expect(formatRelativeTime('2026-06-12T10:00:00')).toBe('2시간 전');
    expect(formatRelativeTime('2026-06-01T00:00:00.000Z', 'en')).toBe('2026-06-01');
  });

  it('returns an empty string for missing or invalid timestamps', () => {
    expect(formatRelativeTime(null)).toBe('');
    expect(formatRelativeTime(undefined)).toBe('');
    expect(formatRelativeTime('not-a-date')).toBe('');
  });
});
