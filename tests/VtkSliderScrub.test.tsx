import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useVtkSliderScrub } from '@/components/simulation/viewer/useVtkSliderScrub';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });
it('previews during a drag and coalesces rapid moves to the latest position', () => {
  const commit = vi.fn();
  const { result } = renderHook(() => useVtkSliderScrub(0, commit));
  act(() => { result.current.start(); for (let step = 1; step <= 100; step++) result.current.change(step); });
  expect(result.current.value).toBe(100);
  expect(commit.mock.calls).toEqual([[1]]);
  act(() => vi.advanceTimersByTime(100));
  expect(commit.mock.calls).toEqual([[1], [100]]);
  act(() => { result.current.finish(); result.current.commit(100); });
  expect(commit).toHaveBeenCalledTimes(2);
});
it('release flushes the latest position immediately and removes the pending preview', () => {
  const commit = vi.fn();
  const { result } = renderHook(() => useVtkSliderScrub(0, commit));
  act(() => { result.current.start(); result.current.change(10); result.current.change(90); result.current.finish(); result.current.commit(90); });
  expect(commit.mock.calls).toEqual([[10], [90]]);
  act(() => vi.advanceTimersByTime(1000));
  expect(commit).toHaveBeenCalledTimes(2);
});
it('cancels pending touch moves without reverting the last published preview', () => {
  const commit = vi.fn();
  const { result, rerender } = renderHook(({ value }) => useVtkSliderScrub(value, commit), { initialProps: { value: 0 } });
  act(() => { result.current.start(); result.current.change(10); result.current.change(20); result.current.cancel(); result.current.finish(); });
  act(() => vi.advanceTimersByTime(100));
  expect(result.current.value).toBe(10);
  expect(commit).toHaveBeenCalledExactlyOnceWith(10);
  rerender({ value: 30 });
  expect(result.current.value).toBe(30);
});
it('commits keyboard changes immediately and deduplicates Radix commit', () => {
  const commit = vi.fn();
  const { result } = renderHook(() => useVtkSliderScrub(0, commit));
  act(() => { result.current.change(10); result.current.commit(10); });
  expect(commit).toHaveBeenCalledExactlyOnceWith(10);
});
it('uses the latest callback and discards pending work on unmount', () => {
  const first = vi.fn(), latest = vi.fn();
  const { result, rerender, unmount } = renderHook(({ callback }) => useVtkSliderScrub(0, callback), { initialProps: { callback: first } });
  act(() => { result.current.start(); result.current.change(10); result.current.change(20); });
  rerender({ callback: latest });
  act(() => vi.advanceTimersByTime(100));
  expect(latest).toHaveBeenCalledExactlyOnceWith(20);
  act(() => result.current.change(30));
  unmount();
  act(() => vi.advanceTimersByTime(100));
  expect(latest).toHaveBeenCalledTimes(1);
});
