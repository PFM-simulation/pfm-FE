import type { PropsWithChildren } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useLabHealthCheck } from './useLabHealthCheck';

const mocks = vi.hoisted(() => ({
  getLabHealth: vi.fn(),
}));

vi.mock('@/lib/api/health', () => ({
  getLabHealth: mocks.getLabHealth,
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

describe('useLabHealthCheck', () => {
  beforeEach(() => {
    mocks.getLabHealth.mockReset();
  });

  it('starts unchecked without calling health, then marks a JSON response healthy', async () => {
    mocks.getLabHealth.mockResolvedValue({ status: 'healthy' });
    const { result } = renderHook(() => useLabHealthCheck(), { wrapper: createWrapper() });

    expect(result.current.status).toBe('unchecked');
    expect(mocks.getLabHealth).not.toHaveBeenCalled();

    act(() => result.current.check());

    await waitFor(() => expect(result.current.status).toBe('healthy'));
    expect(mocks.getLabHealth).toHaveBeenCalledTimes(1);
  });

  it('marks the service as needing attention when a later check fails', async () => {
    mocks.getLabHealth
      .mockResolvedValueOnce({ status: 'healthy' })
      .mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useLabHealthCheck(), { wrapper: createWrapper() });

    act(() => result.current.check());
    await waitFor(() => expect(result.current.status).toBe('healthy'));

    act(() => result.current.check());
    await waitFor(() => expect(result.current.status).toBe('needs-attention'));
    expect(mocks.getLabHealth).toHaveBeenCalledTimes(2);
  });
});
