import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { getResultFieldTimestepContentManifest } from '@/lib/api/results';
import { useVtkPhysicalTimeCatalog } from '@/components/simulation/viewer/useVtkPhysicalTimeCatalog';
vi.mock('@/lib/api/results', () => ({ getResultFieldTimestepContentManifest: vi.fn() }));
afterEach(() => { cleanup(); notifyAuthSessionChanged(); vi.resetAllMocks(); });
it('retains timestep 160 across catalog growth and reactivation', async () => {
  const request = vi.mocked(getResultFieldTimestepContentManifest);
  request.mockResolvedValue({ physicalTime: 1, physicalTimeUnit: 's' } as Awaited<ReturnType<typeof getResultFieldTimestepContentManifest>>);
  const hook = renderHook(({ timesteps, enabled }) => useVtkPhysicalTimeCatalog({ resultId: 'fixture', fieldName: 'SI', timesteps, enabled }),
    { initialProps: { timesteps: [0, 160], enabled: true } });
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  expect(request).toHaveBeenCalledTimes(2);
  hook.rerender({ timesteps: [0, 160, 320], enabled: true });
  await waitFor(() => expect(hook.result.current.entries).toHaveLength(3));
  expect(request).toHaveBeenCalledTimes(3);
  expect(request.mock.calls.filter(call => call[2] === 160)).toHaveLength(1);
  hook.rerender({ timesteps: [0, 160, 320], enabled: false });
  hook.rerender({ timesteps: [0, 160, 320], enabled: true });
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  expect(request.mock.calls.filter(call => call[2] === 160)).toHaveLength(1);
});
