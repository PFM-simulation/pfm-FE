// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { listResultFieldTimestepLabels } from '@/lib/api/results';
vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));

it('complete catalog refresh reads files even if the count reports zero', async () => {
  vi.mocked(apiRequest).mockResolvedValue({ items: [{ timestep: 160 }], hasNext: false });
  const files = vi.fn();
  expect(await listResultFieldTimestepLabels('r', 'SI', 0, { onCompleteFiles: files })).toEqual([160]);
  expect(files).toHaveBeenCalledWith([{ timestep: 160 }]);
  expect(apiRequest).toHaveBeenCalledTimes(1);
});
