import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { StrictMode, type ReactNode } from 'react';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { getResultFieldTimestepContentManifest } from '@/lib/api/results';
import { useVtkPhysicalTimeCatalog } from '@/components/simulation/viewer/useVtkPhysicalTimeCatalog';

vi.mock('@/lib/api/results', () => ({ getResultFieldTimestepContentManifest: vi.fn() }));
afterEach(() => { cleanup(); notifyAuthSessionChanged(); vi.resetAllMocks(); });

it('keeps a shared request alive across StrictMode effect reacquisition', async () => {
  const request = vi.mocked(getResultFieldTimestepContentManifest);
  let finish!: () => void;
  request.mockImplementation(async (_r, _f, _step, options) => {
    await new Promise<void>(resolve => { finish = resolve; });
    expect(options?.signal?.aborted).toBe(false);
    return { physicalTime: 1, physicalTimeUnit: 's' } as Awaited<ReturnType<typeof getResultFieldTimestepContentManifest>>;
  });
  const hook = renderHook(() => useVtkPhysicalTimeCatalog({ resultId: 'strict', fieldName: 'SI', timesteps: [160], enabled: true }),
    { wrapper: ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode> });
  finish();
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  expect(request).toHaveBeenCalledTimes(1);
});

it('does not reload all manifests when an equivalent timestep array is rendered', async () => {
  const request = vi.mocked(getResultFieldTimestepContentManifest);
  request.mockResolvedValue({ physicalTime: 1, physicalTimeUnit: 's' } as Awaited<ReturnType<typeof getResultFieldTimestepContentManifest>>);
  const hook = renderHook(({ timesteps }) => useVtkPhysicalTimeCatalog({ resultId: 'one', fieldName: 'field', timesteps, enabled: true }),
    { initialProps: { timesteps: [0, 1, 2] } });
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  expect(request).toHaveBeenCalledTimes(3);
  hook.rerender({ timesteps: [0, 1, 2] });
  expect(request).toHaveBeenCalledTimes(3);
});

it('stops the optional catalog on its first failure and exits loading', async () => {
  const request = vi.mocked(getResultFieldTimestepContentManifest);
  request.mockRejectedValue(new Error('busy'));
  const hook = renderHook(() => useVtkPhysicalTimeCatalog({ resultId: 'one', fieldName: 'field', timesteps: [0, 1, 2], enabled: true }));
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  expect(hook.result.current.unavailableTimesteps).toBe(3);
  expect(request).toHaveBeenCalledTimes(1);
});
