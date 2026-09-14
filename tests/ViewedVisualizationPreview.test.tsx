import { act, renderHook, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useViewedVisualizationPreview } from '@/components/simulation/viewer/useViewedVisualizationPreview';
import { isViewedPreviewVisible, resizeViewedPreview } from '@/components/simulation/viewer/viewedPreviewCapture';
import { saveVisualizationPreview } from '@/lib/api/visualizationPreview';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

vi.mock('@/lib/api/visualizationPreview', () => ({ saveVisualizationPreview: vi.fn() }));
vi.mock('@/components/simulation/viewer/viewedPreviewCapture', async importOriginal => ({
  ...await importOriginal<object>(), resizeViewedPreview: vi.fn(async () => 'data:image/png;base64,small'),
}));
const frame = { resultId: 'result', fieldName: 'phase', timestep: 10000, viewedAt: '2026-09-15T01:00:00Z' };

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(0), 16));
  vi.mocked(saveVisualizationPreview).mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('waits for paint, batches writes and saves the last seen lower timestep', async () => {
  const { result } = renderHook(() => useViewedVisualizationPreview());
  const capture = vi.fn(async () => 'image');
  act(() => result.current(frame, capture));
  expect(capture).not.toHaveBeenCalled();
  await act(async () => { vi.advanceTimersByTime(40); });
  expect(capture).toHaveBeenCalledOnce();
  expect(saveVisualizationPreview).not.toHaveBeenCalled();
  const latest = { ...frame, timestep: 0, viewedAt: '2026-09-15T01:00:01Z' };
  act(() => result.current(latest, capture));
  await act(async () => { vi.advanceTimersByTime(40); });
  await act(async () => { vi.advanceTimersByTime(600); });
  expect(saveVisualizationPreview).toHaveBeenCalledExactlyOnceWith({ ...latest, imageDataUrl: 'data:image/png;base64,small' }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
});

it('drops obsolete captures and flushes a painted image when the viewer closes', async () => {
  const { result, unmount } = renderHook(() => useViewedVisualizationPreview());
  let resolve!: (value: string) => void;
  act(() => result.current(frame, () => new Promise(done => { resolve = done; })));
  await act(async () => { vi.advanceTimersByTime(40); });
  const latest = { ...frame, timestep: 0 };
  act(() => result.current(latest, async () => 'new'));
  await act(async () => { vi.advanceTimersByTime(40); });
  await act(async () => { resolve('old'); });
  unmount();
  expect(saveVisualizationPreview).toHaveBeenCalledOnce();
  expect(vi.mocked(saveVisualizationPreview).mock.calls[0][0].timestep).toBe(0);
});

it('cancels unsaved images when authentication changes and ignores late captures', async () => {
  const { result, unmount } = renderHook(() => useViewedVisualizationPreview());
  act(() => result.current(frame, async () => 'image'));
  await act(async () => { vi.advanceTimersByTime(40); });
  act(() => notifyAuthSessionChanged());
  await act(async () => { vi.advanceTimersByTime(1000); });
  unmount();
  expect(saveVisualizationPreview).not.toHaveBeenCalled();
});

it('does not upload failed or unavailable captures', async () => {
  const { result } = renderHook(() => useViewedVisualizationPreview());
  act(() => result.current(frame, async () => null));
  await act(async () => { vi.advanceTimersByTime(40); });
  act(() => result.current(frame, async () => { throw new Error('canvas'); }));
  await act(async () => { vi.advanceTimersByTime(1000); });
  expect(resizeViewedPreview).not.toHaveBeenCalled();
  expect(saveVisualizationPreview).not.toHaveBeenCalled();
});

it('accepts visible mobile canvases but excludes hidden tabs and offscreen canvases', () => {
  const container = document.createElement('div');
  document.body.append(container);
  vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({ width: 320, height: 200, top: 0, left: 0, right: 320, bottom: 200 } as DOMRect);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  expect(isViewedPreviewVisible(container)).toBe(true);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  expect(isViewedPreviewVisible(container)).toBe(false);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({ width: 320, height: 200, top: -250, left: 0, right: 320, bottom: -50 } as DOMRect);
  expect(isViewedPreviewVisible(container)).toBe(false);
  container.remove();
  vi.restoreAllMocks();
});
