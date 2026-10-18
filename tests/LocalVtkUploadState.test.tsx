import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLocalVtkUpload } from '@/components/simulation/workbench/useLocalVtkUpload';
import { readLocalVtkFrame } from '@/components/simulation/viewer/localVtkSeries';
import { parseLegacyVtkText } from '@/components/simulation/viewer/localVtkFiles';

vi.mock('@/components/simulation/viewer/localVtkSeries', async original => ({
  ...await original<object>(), readLocalVtkFrame: vi.fn(),
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.useRealTimers(); });
const geometry = (name: string) => [parseLegacyVtkText(name, '# vtk DataFile Version 3.0\nframe\nASCII\nDATASET STRUCTURED_POINTS\nDIMENSIONS 2 1 2\nPOINT_DATA 4\nVECTORS flow float\n1 2 3 4 5 6 7 8 9 10 11 12\n')];
const files = [new File([''], 'frame1.vtk'), new File([''], 'frame2.vtk')];

describe('local VTK frame lifecycle', () => {
  it('preserves the previous frame and metadata after a parsing failure', async () => {
    vi.mocked(readLocalVtkFrame).mockResolvedValueOnce(geometry('first')).mockRejectedValueOnce(new Error('broken frame'));
    const { result } = renderHook(() => useLocalVtkUpload());
    await act(async () => { await result.current.selectFiles(files); });
    await act(async () => { await result.current.selectFrame(1); });
    expect(result.current.frameIndex).toBe(0);
    expect(result.current.geometry[0].name).toBe('first');
    expect(result.current.error).toBe('broken frame');
    expect(result.current.isPlaying).toBe(false);
  });

  it('ignores a stale file response and aborts the prior decoder', async () => {
    let resolveOld: (value: ReturnType<typeof geometry>) => void;
    vi.mocked(readLocalVtkFrame).mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; })).mockResolvedValueOnce(geometry('new'));
    const { result } = renderHook(() => useLocalVtkUpload());
    let first: Promise<void>;
    act(() => { first = result.current.selectFiles([files[0]]); });
    await waitFor(() => expect(readLocalVtkFrame).toHaveBeenCalledTimes(1));
    const signal = vi.mocked(readLocalVtkFrame).mock.calls[0][1];
    await act(async () => { await result.current.selectFiles([files[1]]); });
    expect(signal?.aborted).toBe(true);
    await act(async () => { resolveOld(geometry('old')); await first; });
    expect(result.current.geometry[0].name).toBe('new');
    expect(result.current.series.frames[0].name).toBe('frame2.vtk');
  });

  it('waits for rendering before playback, preserves the vector component, and stops when hidden', async () => {
    vi.mocked(readLocalVtkFrame).mockResolvedValue(geometry('frame'));
    const { result, rerender } = renderHook(({ active }) => useLocalVtkUpload(active), { initialProps: { active: true } });
    await act(async () => { await result.current.selectFiles(files); });
    vi.useFakeTimers();
    act(() => { result.current.selectComponent(2); result.current.togglePlayback(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(result.current.frameIndex).toBe(0);
    act(() => result.current.sceneReady());
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(result.current.frameIndex).toBe(1);
    expect(result.current.component).toBe(2);
    expect(result.current.range).toEqual([3, 12]);
    rerender({ active: false });
    expect(result.current.isPlaying).toBe(false);
  });
});
