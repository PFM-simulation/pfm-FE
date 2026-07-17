import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useVtkSupplementalFieldCache } from './useVtkSupplementalFieldCache';

const requestCacheMocks = vi.hoisted(() => ({
  getContent: vi.fn(),
}));

vi.mock('./VtkRequestCache', () => ({
  useVtkRequestCache: () => requestCacheMocks,
}));

describe('useVtkSupplementalFieldCache', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps failed requests cached until an explicit reset retries them', async () => {
    requestCacheMocks.getContent.mockRejectedValue(new Error('supplemental field unavailable'));

    const { result, rerender } = renderHook(() => useVtkSupplementalFieldCache({
      resultId: 'result-1',
      fieldNames: ['temperature'],
      timesteps: [0],
      currentTimestep: 0,
    }));

    await waitFor(() => expect(result.current.contentError).toBeInstanceOf(Error));
    rerender();
    await act(async () => Promise.resolve());
    expect(requestCacheMocks.getContent).toHaveBeenCalledTimes(1);

    act(() => result.current.resetCache());
    await waitFor(() => expect(requestCacheMocks.getContent).toHaveBeenCalledTimes(2));
  });
});
