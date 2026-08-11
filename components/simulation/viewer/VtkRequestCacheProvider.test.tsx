import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';

import {
  useVtkRequestCache,
  VtkRequestCacheProvider,
} from './VtkRequestCache';
import type { VtkResultDataSource } from './vtkResultDataSource';

function buildContent(): ResultFieldTimestepContentResponse {
  return {
    field: 'phase',
    timestep: 240,
    physical_time: 0.24,
    filename: 'phase_000240.vtr',
    content: '<VTKFile />',
    content_encoding: 'utf-8',
    media_type: 'application/xml',
    size_bytes: 11,
    piece_files: [],
    total_piece_files: 0,
  };
}

describe('VtkRequestCacheProvider', () => {
  it('provides the explicitly injected data source to viewer cache consumers', async () => {
    const content = buildContent();
    const dataSource: VtkResultDataSource = {
      listTimesteps: vi.fn().mockResolvedValue({ total_timesteps: 1 }),
      listTimestepLabels: vi.fn().mockResolvedValue([240]),
      getContent: vi.fn().mockResolvedValue(content),
    };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <VtkRequestCacheProvider dataSource={dataSource}>
        {children}
      </VtkRequestCacheProvider>
    );
    const { result, unmount } = renderHook(() => useVtkRequestCache(), { wrapper });

    await act(async () => {
      await expect(result.current.getTimesteps('mock-result', 'phase')).resolves.toEqual({
        total_timesteps: 1,
        timesteps: [240],
      });
      await expect(result.current.getContent('mock-result', 'phase', 240)).resolves.toBe(content);
    });

    expect(dataSource.listTimesteps).toHaveBeenCalledTimes(1);
    expect(dataSource.listTimestepLabels).toHaveBeenCalledTimes(1);
    expect(dataSource.getContent).toHaveBeenCalledTimes(1);

    unmount();
  });

  it('clears the previous cache when the injected data source changes', async () => {
    const firstSource: VtkResultDataSource = {
      listTimesteps: vi.fn().mockResolvedValue({ total_timesteps: 1 }),
      listTimestepLabels: vi.fn().mockResolvedValue([240]),
      getContent: vi.fn().mockResolvedValue(buildContent()),
    };
    const secondSource: VtkResultDataSource = {
      listTimesteps: vi.fn().mockResolvedValue({ total_timesteps: 1 }),
      listTimestepLabels: vi.fn().mockResolvedValue([240]),
      getContent: vi.fn().mockResolvedValue(buildContent()),
    };
    let activeSource = firstSource;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <VtkRequestCacheProvider dataSource={activeSource}>
        {children}
      </VtkRequestCacheProvider>
    );
    const { result, rerender } = renderHook(() => useVtkRequestCache(), { wrapper });
    const firstCache = result.current;
    const clearSpy = vi.spyOn(firstCache, 'clear');

    activeSource = secondSource;
    rerender();

    expect(result.current).not.toBe(firstCache);
    await waitFor(() => expect(clearSpy).toHaveBeenCalledTimes(1));
  });
});
