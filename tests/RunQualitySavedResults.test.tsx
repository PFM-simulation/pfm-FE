import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  RunQualitySavedResults,
  savedResultViewerJobId,
} from '@/components/simulation/archive/RunQualitySavedResults';
import { listSimulationResults } from '@/lib/api/results';

vi.mock('@/lib/api/results', () => ({ listSimulationResults: vi.fn() }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useOptionalLanguage: () => ({ language: 'ko' }) }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it('opens the independently authenticated result list with sync disabled when the editable snapshot is unavailable', async () => {
  const r = {
    resultId: 'original-A',
    jobId: 'job',
    status: 'completed' as const,
    createdAt: '2026-12-08T01:00:00Z',
  };
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [r] });
  const open = vi.fn();
  render(
    <RunQualitySavedResults sessionId="legacy-session" simulationId="linked-simulation" openResult={open} />
  );
  expect(await screen.findByRole('button', { name: '실행 품질 평가' })).toBeTruthy();
  expect(listSimulationResults).toHaveBeenCalledWith('linked-simulation', {
    sync: false,
    signal: expect.any(AbortSignal),
  });
  fireEvent.click(screen.getByRole('button', { name: '원본 프레임 열기' }));
  expect(open).toHaveBeenCalledWith(r);
});

it('allows the read-only viewer only for the authorized linked simulation and selected run', () => {
  const session = { sessionId: 's', linkedSimulationId: 'sim' };
  const summary = {
    resultId: 'r',
    jobId: 'job',
    status: 'completed' as const,
    createdAt: '2026-12-08T00:00:00Z',
  };
  const detail = { ...summary, simulationId: 'sim', completedAt: summary.createdAt, files: [], summary: {} };
  expect(savedResultViewerJobId('s', null, session, 'r', summary, detail)).toBe('job');
  expect(savedResultViewerJobId('another', null, session, 'r', summary, detail)).toBeNull();
  expect(
    savedResultViewerJobId('s', null, session, 'r', summary, { ...detail, simulationId: 'other' })
  ).toBeNull();
  expect(savedResultViewerJobId('s', null, session, 'r', summary, { ...detail, jobId: 'other' })).toBeNull();
  expect(savedResultViewerJobId('s', 'editable', session, 'r', summary, detail)).toBeNull();
});
