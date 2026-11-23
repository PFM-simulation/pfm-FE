import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useVtkPlaybackBuffer } from '@/components/simulation/viewer/useVtkPlaybackBuffer';
import { VtkModelPreparation } from '@/components/simulation/viewer/vtkModelPreparation';

const { getContent, requestCache } = vi.hoisted(() => {
  const getContent = vi.fn();
  return { getContent, requestCache: { getContent } };
});
vi.mock('@/components/simulation/viewer/VtkRequestCache', () => ({ useVtkRequestCache: () => requestCache }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('reports ready only after model preparation and bounds lookahead to eight frames', async () => {
  getContent.mockImplementation(async (_result, _field, timestep) => ({ timestep }));
  let release!: () => void;
  const modelPreparation = new VtkModelPreparation();
  const prepare = vi.spyOn(modelPreparation, 'prepare').mockImplementationOnce(() => new Promise(resolve => { release = () => resolve({} as never); }))
    .mockResolvedValue({} as never);
  const { result } = renderHook(() => useVtkPlaybackBuffer({ resultId: 'r', fieldName: 'SI',
    timesteps: Array.from({ length: 100 }, (_, index) => index), currentTimestep: 40, enabled: true, modelPreparation }));
  await waitFor(() => expect(prepare).toHaveBeenCalledOnce());
  expect(result.current.readyTimesteps.size).toBe(0);
  await act(async () => release());
  await waitFor(() => expect(result.current.isComplete).toBe(true));
  expect([...result.current.readyTimesteps]).toEqual([40, 41, 42, 43, 44, 45, 46, 47]);
  expect(getContent.mock.calls.map(call => call[2])).toEqual([40, 41, 42, 43, 44, 45, 46, 47]);
});

it('discards old-sequence completion on seek and resumes from the selected position', async () => {
  getContent.mockClear().mockImplementation(async (_result, _field, timestep) => ({ timestep }));
  let release!: () => void;
  const modelPreparation = new VtkModelPreparation();
  vi.spyOn(modelPreparation, 'prepare').mockImplementationOnce(() => new Promise(resolve => { release = () => resolve({} as never); }))
    .mockResolvedValue({} as never);
  const { result, rerender } = renderHook(({ currentTimestep }) => useVtkPlaybackBuffer({ resultId: 'r', fieldName: 'SI',
    timesteps: [0, 10, 20, 30], currentTimestep, enabled: true, modelPreparation }), { initialProps: { currentTimestep: 0 } });
  await waitFor(() => expect(release).toBeDefined());
  rerender({ currentTimestep: 20 });
  await waitFor(() => expect(result.current.isComplete).toBe(true));
  await act(async () => release());
  expect([...result.current.readyTimesteps]).toEqual([20, 30]);
});
