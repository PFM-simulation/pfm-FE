import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useVtkSliderScrub } from '@/components/simulation/viewer/useVtkSliderScrub';

afterEach(cleanup);
it('keeps pointer moves local and commits the final position once, including lost capture', () => {
  const commit = vi.fn();
  const { result } = renderHook(() => useVtkSliderScrub(0, commit));
  act(() => { result.current.start(); for (let step = 1; step <= 100; step++) result.current.change(step); });
  expect(result.current.value).toBe(100);
  expect(commit).not.toHaveBeenCalled();
  act(() => { result.current.finish(); result.current.commit(100); });
  expect(commit).toHaveBeenCalledExactlyOnceWith(100);
});
it('cancels touch gestures and follows external changes without an accidental seek', () => {
  const commit = vi.fn();
  const { result, rerender } = renderHook(({ value }) => useVtkSliderScrub(value, commit), { initialProps: { value: 0 } });
  act(() => { result.current.start(); result.current.change(10); result.current.cancel(); result.current.finish(); });
  expect(result.current.value).toBe(0);
  expect(commit).not.toHaveBeenCalled();
  rerender({ value: 30 });
  expect(result.current.value).toBe(30);
});
it('commits keyboard changes immediately and deduplicates Radix commit', () => {
  const commit = vi.fn();
  const { result } = renderHook(() => useVtkSliderScrub(0, commit));
  act(() => { result.current.change(10); result.current.commit(10); });
  expect(commit).toHaveBeenCalledExactlyOnceWith(10);
});
