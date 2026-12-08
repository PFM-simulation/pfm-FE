import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { RunQualityFrames, useQualityFrameSelection } from '@/components/simulation/archive/RunQualityFrames';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { createQualityAssessment } from '@/lib/api/resultQualityAssessments';

const source: ResultRenderedFrame = {
  sourceKind: 'original',
  resultId: 'r',
  fieldName: 'phi',
  arrayAssociation: 'point',
  component: 'scalar',
  outputTimestep: 0,
  physicalTime: 0,
  contentVersion: 'a'.repeat(64),
};
afterEach(cleanup);
describe('collecting evidence across displayed timesteps', () => {
  it('keeps up to sixteen distinct rendered output identities, verifies replacement and clears the previous account/result/session', () => {
    const { result, rerender } = renderHook(
      ({ sessionId, resultId }) => useQualityFrameSelection(sessionId, resultId),
      { initialProps: { sessionId: 's', resultId: 'r' } }
    );
    act(() => {
      for (let i = 16; i >= 0; i--)
        result.current.add({ ...source, outputTimestep: i, physicalTime: i * 0.25 });
    });
    expect(result.current.frames).toHaveLength(16);
    expect(result.current.frames[0]).toMatchObject({ outputTimestep: 1, physicalTime: 0.25 });
    act(() =>
      result.current.add({ ...source, outputTimestep: 2, physicalTime: 0.5, contentVersion: 'b'.repeat(64) })
    );
    expect(result.current.frames.find((f) => f.outputTimestep === 2).contentVersion).toBe('b'.repeat(64));
    act(() => result.current.add({ ...source, resultId: 'another-result' }));
    expect(result.current.frames).toHaveLength(16);
    rerender({ sessionId: 's', resultId: 'other' });
    expect(result.current.frames).toBeNull();
    rerender({ sessionId: 's', resultId: 'r' });
    expect(result.current.frames).toBeNull();
    act(() => result.current.add(source));
    rerender({ sessionId: 's2', resultId: 'r' });
    expect(result.current.frames).toBeNull();
    act(() => result.current.add(source));
    act(() => notifyAuthSessionChanged());
    expect(result.current.frames).toBeNull();
  });
  it('shows newly displayed time without dropping the pinned selection and permits explicit removal', () => {
    function Surface({ frame, open }: { frame: ResultRenderedFrame; open: boolean }) {
      const selection = useQualityFrameSelection('s', 'r');
      return open ? (
        <RunQualityFrames opened={[frame]} selection={selection} en={false} disabled={false} />
      ) : null;
    }
    const page = render(<Surface frame={source} open />);
    fireEvent.click(screen.getByRole('button', { name: '표시된 출력 담기' }));
    page.rerender(<Surface frame={source} open={false} />);
    page.rerender(<Surface frame={{ ...source, outputTimestep: 6, physicalTime: 2.25 }} open />);
    fireEvent.click(screen.getByRole('button', { name: '표시된 출력 담기' }));
    expect(screen.getByText('담은 프레임 (2/16)')).toBeTruthy();
    expect(screen.getAllByText(/#6 · 2.25 s/).length).toBe(2);
    fireEvent.click(screen.getAllByRole('button', { name: '목록에서 제거' })[0]);
    expect(screen.getByText('담은 프레임 (1/16)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '담은 프레임 모두 지우기' }));
    expect(screen.getByText('담은 프레임 (0/16)')).toBeTruthy();
  });
  it('rejects excessive frame input before sending the request', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const frames = Array.from({ length: 17 }, (_, i) => ({ ...source, outputTimestep: i }));
    await expect(
      createQualityAssessment(
        { sessionId: 's', resultId: 'r' },
        'review',
        null,
        new AbortController().signal,
        frames
      )
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockRestore();
  });
});
