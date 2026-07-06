import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  clampPageSize,
  formatBytes,
  formatDate,
  formatMpiNodes,
  formatNullableNumber,
  formatUnknown,
  parseOptionalInteger,
  parseOptionalNumber,
  saveBlobDownload,
} from './adminFormatters';

describe('adminFormatters', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('preserves fallback formatting behavior', () => {
    expect(formatDate(null)).toBe('-');
    expect(formatDate('not-a-date')).toBe('not-a-date');
    expect(formatNullableNumber(null)).toBe('-');
    expect(formatNullableNumber(42, '%')).toBe('42%');
    expect(formatUnknown(null)).toBe('-');
    expect(formatUnknown(['node-a', 'node-b'])).toBe('node-a, node-b');
    expect(formatUnknown({ status: 'ready' })).toBe('{"status":"ready"}');
    expect(formatBytes(null)).toBe('-');
    expect(formatBytes(2048)).toBe('2,048 B');
    expect(formatMpiNodes([])).toBe('-');
    expect(formatMpiNodes(['node-a', 'node-b'])).toBe('node-a, node-b');
  });

  it('parses optional numeric form values without changing admin semantics', () => {
    expect(parseOptionalInteger('')).toBeUndefined();
    expect(parseOptionalInteger('12.9')).toBe(12);
    expect(parseOptionalInteger('abc')).toBeUndefined();
    expect(parseOptionalNumber('')).toBeUndefined();
    expect(parseOptionalNumber('12.9')).toBe(12.9);
    expect(parseOptionalNumber('abc')).toBeUndefined();
    expect(clampPageSize('')).toBe(100);
    expect(clampPageSize('0')).toBe(1);
    expect(clampPageSize('500')).toBe(100);
  });

  it('downloads blobs through the browser anchor flow', () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:admin-download');
    const revokeObjectURL = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    saveBlobDownload(new Blob(['content']), 'result.txt');

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:admin-download');
  });
});
