import { useEvidenceFrameSelection } from '@/components/simulation/evidence/useEvidenceFrameSelection';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getAnalysisEvidence, type AnalysisEvidence, type AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';
import { useAnalysisEvidence } from '@/components/simulation/evidence/useAnalysisEvidence';
import { AnalysisEvidenceContext } from '@/components/simulation/evidence/AnalysisEvidenceContext';
import { AnalysisEvidenceEntry, AnalysisEvidenceReferences } from '@/components/simulation/evidence/AnalysisEvidenceEntry';
import { AnalysisEvidenceDesktopHost, AnalysisEvidenceMobileHost } from '@/components/simulation/evidence/AnalysisEvidencePanel';
import { EvidenceFrameNotice } from '@/components/simulation/evidence/EvidenceFrameNotice';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { matchesEvidenceFrame } from '@/components/simulation/evidence/analysisEvidencePresentation';
import { mapApiChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';

vi.mock('@/lib/api/analysisEvidence', () => ({ getAnalysisEvidence: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const source: AnalysisEvidenceSource = { simulationId: 'sim', jobId: 'job', resultId: 'result', fieldName: 'SI', outputTimestep: 0,
  arrayAssociation: 'point', component: 'scalar', contentVersion: 'a'.repeat(64), sourceBytesSha256: 'b'.repeat(64), physicalTime: 0.777678780236661,
  physicalTimeUnit: null, fieldUnit: null, coordinateUnit: null, semanticAuthority: 'declared_only', scope: 'whole_domain', bounds: [0,10,0,0,0,10], dimension: 2,
  statistics: { minimum: 0.007371, maximum: 0.06824, mean: 0.067436519416, spatialMean: null },
  coverage: { expectedCount: 500000, selectedCount: 500000, validCount: 500000, nonfiniteCount: 0, hiddenCount: 0, duplicateCount: 49000, ghostCountsScope: 'whole_grid' },
  files: [{ filename: 'SI_00000000.pvtr', file_role: 'pvtr', offset_bytes: 0, size_bytes: 500, content_encoding: 'raw', media_type: 'application/xml' }],
  guideVersion: '2026-10-18.1', admittedClaims: ['stored_value_range'], claimEvidence: { stored_value_range: ['/statistics/minimum'] },
  restrictedClaims: [{ id: 'phase_label_occupancy', reason: 'PRODUCER_PHASE_SEMANTICS_UNVERIFIED' }], limitations: [], qualifiers: [] };
const record = (): AnalysisEvidence => ({ schemaVersion: 'pfm.analysis_evidence.v1', readOnly: true, status: 'current', messageId: 'message', evidenceId: 'c'.repeat(64), recordedAt: '2026-10-19T10:00:00Z', sources: [source], message: '원본 연결 확인 완료' });
beforeEach(() => vi.mocked(getAnalysisEvidence).mockResolvedValue(record()));
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { resolve, promise }; }
const frame = { resultId: 'result', fieldName: 'SI', outputTimestep: 0, arrayAssociation: 'point' as const, component: 0, contentVersion: source.contentVersion, physicalTime: source.physicalTime, sourceKind: 'original' as const };
function Surface({ mobile = false, navigate = vi.fn(async () => {}) }) {
  const evidence = useAnalysisEvidence('session', navigate, vi.fn());
  return <AnalysisEvidenceContext.Provider value={evidence}><AnalysisEvidenceReferences messageId="message" /><AnalysisEvidenceEntry messageId="message" receipt={{ status: 'recorded' }} /><AnalysisEvidenceDesktopHost mobile={mobile}><input aria-label="편집 중 파라미터" defaultValue="unsaved" /></AnalysisEvidenceDesktopHost><AnalysisEvidenceMobileHost mobile={mobile} /><EvidenceFrameNotice frame={frame} /></AnalysisEvidenceContext.Provider>;
}
it.each([false, true])('opens source/method/references and restores editor/focus for mobile=%s with only a metadata read', async mobile => {
  render(<Surface mobile={mobile} />);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'edited' } });
  const entry = screen.getByRole('button', { name: /분석 근거 보기/ }); entry.focus(); fireEvent.click(entry);
  await screen.findAllByText('SI_00000000.pvtr');
  expect(screen.getAllByText(/0.067436519416/).length).toBeGreaterThan(0);
  expect(screen.getByText(/시간 단위 확인 필요/)).toBeTruthy();
  fireEvent.mouseDown(screen.getByRole('tab', { name: '계산 · 해석' }), { button: 0, ctrlKey: false });
  await screen.findByText('출력 변수의 상 정의 확인이 필요합니다.');
  fireEvent.mouseDown(screen.getByRole('tab', { name: '참고자료' }), { button: 0, ctrlKey: false });
  expect((await screen.findByRole('link', { name: /공식 문서 열기/ })).getAttribute('href')).toBe('https://docs.vtk.org/en/latest/vtk_file_formats/vtkxml_file_format.html');
  fireEvent.click(screen.getByRole('button', { name: '분석 근거 닫기' }));
  await waitFor(() => expect(screen.queryByTestId('analysis-evidence-panel')).toBeNull());
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('edited');
  expect(getAnalysisEvidence).toHaveBeenCalledTimes(1);
});
it.each(['stale','unavailable','legacy'] as const)('keeps %s state explicit and prevents current-source navigation', async status => {
  vi.mocked(getAnalysisEvidence).mockResolvedValue({ ...record(), status, sources: status === 'stale' ? [source] : [] });
  render(<Surface />); fireEvent.click(screen.getByRole('button', { name: /분석 근거 보기/ }));
  await screen.findByText('원본 연결 확인 완료');
  const open = screen.queryByRole('button', { name: '이 출력 보기' });
  if (status === 'stale') { expect((open as HTMLButtonElement).disabled).toBe(true); expect(screen.getByText('작성 당시 기록')).toBeTruthy(); }
  else { expect(open).toBeNull(); expect(screen.queryByText('SI_00000000.pvtr')).toBeNull(); }
});
it('revalidates before navigation and checks the completed original without applying parameters', async () => {
  const navigate = vi.fn(async () => {}); render(<Surface navigate={navigate} />);
  fireEvent.click(screen.getByRole('button', { name: /분석 근거 보기/ }));
  fireEvent.click(await screen.findByRole('button', { name: '이 출력 보기' }));
  await waitFor(() => expect(navigate).toHaveBeenCalledOnce());
  expect(navigate).toHaveBeenCalledWith(source, expect.any(Function));
  expect(getAnalysisEvidence).toHaveBeenCalledTimes(2);
  expect(screen.getByTestId('evidence-frame-status').getAttribute('data-matches')).toBe('true');
});
it('blocks navigation if a source changed between opening the panel and clicking the action', async () => {
  const navigate = vi.fn(async () => {}); render(<Surface navigate={navigate} />);
  fireEvent.click(screen.getByRole('button', { name: /분석 근거 보기/ }));
  const action = await screen.findByRole('button', { name: '이 출력 보기' });
  vi.mocked(getAnalysisEvidence).mockResolvedValue({ ...record(), status: 'stale' }); fireEvent.click(action);
  await screen.findByText('작성 당시 기록'); expect(navigate).not.toHaveBeenCalled();
});
it.each(['session','account','close','message'] as const)('discards late metadata after %s changes', async change => {
  const pending = deferred<AnalysisEvidence>(); vi.mocked(getAnalysisEvidence).mockReturnValueOnce(pending.promise);
  const hook = renderHook(({ session }) => useAnalysisEvidence(session, vi.fn(async () => {}), vi.fn()), { initialProps: { session: 'session' } });
  act(() => hook.result.current.open('message'));
  if (change === 'session') hook.rerender({ session: 'other' });
  else if (change === 'account') act(() => notifyAuthSessionChanged());
  else if (change === 'close') act(() => hook.result.current.close());
  else await act(async () => hook.result.current.open('other-message'));
  await act(async () => pending.resolve(record()));
  expect(hook.result.current.request?.messageId).not.toBe('message');
  if (change !== 'message') expect(hook.result.current.data).toBeNull();
});
it.each([{ contentVersion: 'c'.repeat(64) }, { outputTimestep: 1 }, { fieldName: 'TEMP' }, { physicalTime: 4 }, { arrayAssociation: 'cell' as const }, { component: 1 }, { resultId: 'other' }])('refuses a mismatching completed render %j', change => {
  expect(matchesEvidenceFrame(source, frame)).toBe(true); expect(matchesEvidenceFrame(source, { ...frame, ...change })).toBe(false);
});
it('preserves server evidence receipt when refreshing chat while legacy text remains unannotated', () => {
  const message = { messageId: 'm', role: 'assistant' as const, status: 'completed' as const, content: 'mean 99', createdAt: '2026-10-19', analysisEvidence: { status: 'recorded' as const } };
  expect(mapApiChatMessages([message])[0].analysisEvidence).toEqual({ status: 'recorded' });
  expect(mapApiChatMessages([{ ...message, analysisEvidence: undefined }])[0].analysisEvidence).toBeUndefined();
});

it('hides previously shown source data when navigation revalidation loses access', async () => {
  const navigate = vi.fn(async () => {}); render(<Surface navigate={navigate} />);
  fireEvent.click(screen.getByRole('button', { name: /분석 근거 보기/ }));
  const action = await screen.findByRole('button', { name: '이 출력 보기' });
  vi.mocked(getAnalysisEvidence).mockRejectedValue(new Error('접근 권한을 확인해 주세요.')); fireEvent.click(action);
  await screen.findByRole('alert'); expect(screen.queryAllByText('SI_00000000.pvtr')).toHaveLength(0);
  expect(navigate).not.toHaveBeenCalled();
});

it('selects an already mounted viewer once when the exact source catalog becomes ready', () => {
  const select = vi.fn();
  const hook = renderHook(({ target, field, labels }) => useEvidenceFrameSelection(target, 'result', field, labels, select), { initialProps: { target: source, field: 'other', labels: [] as number[] } });
  hook.rerender({ target: source, field: 'SI', labels: [1] }); expect(select).not.toHaveBeenCalled();
  hook.rerender({ target: source, field: 'SI', labels: [0,1] }); expect(select).toHaveBeenCalledWith(0);
  hook.rerender({ target: source, field: 'SI', labels: [0,1,2] }); expect(select).toHaveBeenCalledTimes(1);
  hook.rerender({ target: { ...source }, field: 'SI', labels: [0,1,2] }); expect(select).toHaveBeenCalledTimes(2);
});
