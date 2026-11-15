import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '@/lib/api/literatureComparison';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { useLiteratureComparison } from '@/components/simulation/comparison/useLiteratureComparison';
import { resultId, literatureWorkspace, simulationImage, literatureImage } from './fixtures/literatureComparison';
import image from './fixtures/literatureImage.json';

vi.mock('@/lib/api/literatureComparison', () => ({ getLiteratureComparison: vi.fn(), listComparisonImages: vi.fn(), saveLiteratureComparison: vi.fn(), uploadComparisonImage: vi.fn() }));
function deferred<T>() {
  let resolve!: (value: T) => void;
  return { promise: new Promise<T>(done => { resolve = done; }), resolve: (value: T) => resolve(value) };
}
beforeEach(() => {
  vi.mocked(api.getLiteratureComparison).mockResolvedValue(structuredClone(literatureWorkspace));
  vi.mocked(api.listComparisonImages).mockResolvedValue([simulationImage, literatureImage]);
  vi.mocked(api.saveLiteratureComparison).mockResolvedValue({ ...literatureWorkspace, revision: 3 });
  vi.mocked(api.uploadComparisonImage).mockResolvedValue(literatureImage);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('restores images and exact original-coordinate transforms with no automatic upload/save', async () => {
  const hook = renderHook(() => useLiteratureComparison(resultId));
  await act(async () => {});
  expect(hook.result.current.selection).toEqual(literatureWorkspace.selection);
  expect(hook.result.current.images).toEqual([simulationImage, literatureImage]);
  expect(api.saveLiteratureComparison).not.toHaveBeenCalled();
  expect(api.uploadComparisonImage).not.toHaveBeenCalled();
});

it('uses the loaded revision, prevents duplicate saves and retains edits after conflict', async () => {
  const hook = renderHook(() => useLiteratureComparison(resultId));
  await act(async () => {});
  act(() => hook.result.current.edit(selection => ({ ...selection, conditionNote: 'new scope' })));
  const response = deferred<api.LiteratureComparisonWorkspace>();
  vi.mocked(api.saveLiteratureComparison).mockReturnValue(response.promise);
  let request!: Promise<void>;
  act(() => { request = hook.result.current.save(); void hook.result.current.save(); });
  expect(api.saveLiteratureComparison).toHaveBeenCalledOnce();
  expect(api.saveLiteratureComparison).toHaveBeenCalledWith(resultId, 2, expect.objectContaining({ conditionNote: 'new scope' }), expect.any(AbortSignal));
  await act(async () => { response.resolve({ ...literatureWorkspace, revision: 3, selection: { ...literatureWorkspace.selection!, conditionNote: 'new scope' } }); await request; });
  expect(hook.result.current.saved).toBe(true);
  act(() => hook.result.current.edit(selection => ({ ...selection, conditionNote: 'retain unsaved note' })));
  vi.mocked(api.saveLiteratureComparison).mockRejectedValue(new Error('Revision conflict. Reload saved state.'));
  await act(async () => { await hook.result.current.save(); });
  expect(hook.result.current.selection.conditionNote).toBe('retain unsaved note');
  expect(hook.result.current.workspace?.revision).toBe(3);
  expect(hook.result.current.error).toMatch(/Revision conflict/);
  expect(api.getLiteratureComparison).toHaveBeenCalledOnce();
});

it.each(['account', 'close', 'result'])('discards a pending upload when the %s changes', async boundary => {
  const hook = renderHook(({ id }) => useLiteratureComparison(id), { initialProps: { id: resultId } });
  await act(async () => {});
  const response = deferred<api.ComparisonImage>();
  vi.mocked(api.uploadComparisonImage).mockReturnValue(response.promise);
  let request!: Promise<void>;
  await act(async () => { request = hook.result.current.upload(async () => ({ kind: 'literature', imageDataUrl: image.dataUrl, source: { title: 'late source' } })); });
  if (boundary === 'account') act(() => notifyAuthSessionChanged());
  if (boundary === 'close') hook.unmount();
  if (boundary === 'result') hook.rerender({ id: 'another-result' });
  await act(async () => { response.resolve({ ...literatureImage, assetId: 'late-asset' }); await request; });
  if (boundary !== 'close') expect(hook.result.current.images.some(item => item.assetId === 'late-asset')).toBe(false);
  expect(api.saveLiteratureComparison).not.toHaveBeenCalled();
});

it('does not upload a capture that finishes after the panel closes', async () => {
  const hook = renderHook(() => useLiteratureComparison(resultId));
  await act(async () => {});
  const capture = deferred<api.ComparisonImageUpload>();
  let request!: Promise<void>;
  act(() => { request = hook.result.current.upload(() => capture.promise); });
  hook.unmount();
  await act(async () => { capture.resolve({ kind: 'simulation', imageDataUrl: image.dataUrl, capture: simulationImage.capture! }); await request; });
  expect(api.uploadComparisonImage).not.toHaveBeenCalled();
});
