import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { getResearchInput, importResearchInput, listResearchInputs, type ResearchInputDetail } from '@/lib/api/researchInputs';
import { getResearchEvidence, type ResearchEvidenceResponse } from '@/lib/api/researchEvidence';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { useResearchInputs } from '@/components/simulation/evidence/useResearchInputs';
import { useResearchEvidence } from '@/components/simulation/evidence/useResearchEvidence';
import { useReviewedReferenceSelection, ReviewedReferenceContext } from '@/components/simulation/evidence/useReviewedReferenceSelection';
import { ReviewedReferenceControl } from '@/components/simulation/evidence/ReviewedReferenceControl';
import { ResearchEvidenceEntry } from '@/components/simulation/evidence/ResearchEvidenceEntry';
import { ALFE_REVIEWED_REFERENCE } from '@/components/simulation/evidence/reviewedReferences';
import packet from './fixtures/researchInputAlfe.json';
import review from './fixtures/researchEvidenceReview.json';

vi.mock('next/navigation', () => ({ usePathname: () => '/simulation2' }));
vi.mock('@/lib/api/researchInputs', async original => ({ ...await original<object>(), getResearchInput: vi.fn(), importResearchInput: vi.fn(), listResearchInputs: vi.fn() }));
vi.mock('@/lib/api/researchEvidence', async original => ({ ...await original<object>(), getResearchEvidence: vi.fn() }));
const summary = { analysisId: packet.analysis_id, contentSha256: 'a'.repeat(64), analysisVersion: '1', sourcesCount: 1, casesCount: 1, claimsCount: 2, createdAt: '2026-11-15T01:00:00Z' };
const detail = { summary, package: packet } as ResearchInputDetail;
const selection = { analysisId: summary.analysisId, contentSha256: summary.contentSha256, caseId: 'case-1', claimIds: ['composition'] };
beforeEach(() => {
  localStorage.setItem('app-language', 'en');
  vi.mocked(listResearchInputs).mockResolvedValue([summary]);
  vi.mocked(getResearchInput).mockResolvedValue(detail);
  vi.mocked(importResearchInput).mockResolvedValue(summary);
  vi.mocked(getResearchEvidence).mockResolvedValue({ status: 'available', review } as ResearchEvidenceResponse);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); localStorage.clear(); });

it('loads session sources on demand, requires case and claim selection, and keeps explicit source types separate', async () => {
  function Surface() {
    const reference = useReviewedReferenceSelection('session', true);
    return <LanguageProvider><ReviewedReferenceContext.Provider value={reference}><ReviewedReferenceControl />
      <output data-testid="selection">{JSON.stringify(reference.research.selection)}</output>
    </ReviewedReferenceContext.Provider></LanguageProvider>;
  }
  render(<Surface />);
  expect(listResearchInputs).not.toHaveBeenCalled();
  fireEvent.click(screen.getByTestId('reviewed-reference-control').querySelector('summary')!);
  await waitFor(() => expect(listResearchInputs).toHaveBeenCalledTimes(1));
  await screen.findByRole('option', { name: /Imported analysis/ });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'research:fixture-alfe' } });
  await screen.findByText('Imported claims and user selections are not independent scientific verification. Remaining settings are resolved separately from the current template and declared assumptions.');
  expect(screen.getByTestId('selection').textContent).toBe('null');
  fireEvent.change(screen.getByLabelText('Source condition'), { target: { value: 'case-1' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /Composition/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Use selected values for the next message' }));
  expect(JSON.parse(screen.getByTestId('selection').textContent!)).toEqual(selection);
  expect(screen.getAllByText(/Reported in imported source · Not reviewed/)).toHaveLength(2);
  fireEvent.click(screen.getByRole('checkbox', { name: /Cooling rate/ }));
  expect(screen.getByTestId('selection').textContent).toBe('null');
  fireEvent.change(screen.getByLabelText('Reference context (optional)'), { target: { value: ALFE_REVIEWED_REFERENCE.referenceId } });
  expect(screen.getByTestId('selection').textContent).toBe('null');
});

it('consumes only the sent selection and isolates session/account/result-tab changes', () => {
  const hook = renderHook(({ session, enabled }) => useReviewedReferenceSelection(session, enabled), { initialProps: { session: 's', enabled: true } });
  act(() => hook.result.current.selectResearch(selection));
  const sent = hook.result.current.research.selection;
  act(() => hook.result.current.selectResearch({ ...selection, claimIds: ['cooling'] }));
  act(() => hook.result.current.research.accepted(sent));
  expect(hook.result.current.research.selection?.claimIds).toEqual(['cooling']);
  act(() => hook.result.current.research.accepted(hook.result.current.research.selection));
  expect(hook.result.current.research.selection).toBeNull();
  act(() => hook.result.current.selectResearch(selection));
  hook.rerender({ session: 'other', enabled: true }); expect(hook.result.current.research.selection).toBeNull();
  act(() => hook.result.current.selectResearch(selection));
  act(() => notifyAuthSessionChanged()); expect(hook.result.current.research.selection).toBeNull();
  act(() => hook.result.current.selectResearch(selection));
  hook.rerender({ session: 'other', enabled: false }); expect(hook.result.current.research.selection).toBeNull();
});

it.each(['session', 'account', 'newer'] as const)('discards late imported source detail after %s change', async change => {
  let resolve!: (value: ResearchInputDetail) => void;
  vi.mocked(getResearchInput).mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const hook = renderHook(({ session }) => useResearchInputs(session, true), { initialProps: { session: 's' } });
  act(() => hook.result.current.inspect('fixture-alfe'));
  if (change === 'session') hook.rerender({ session: 'other' });
  else if (change === 'account') act(() => notifyAuthSessionChanged());
  else act(() => hook.result.current.inspect(null));
  await act(async () => resolve(detail));
  expect(hook.result.current.detail).toBeNull();
});

it('allows retry of the same immutable import and does not duplicate its list entry', async () => {
  const hook = renderHook(() => useResearchInputs('s', true));
  vi.mocked(importResearchInput).mockRejectedValueOnce(new Error('temporary'));
  const file = new File(['{}'], 'analysis.json');
  await act(async () => hook.result.current.importFile(file)); expect(hook.result.current.error).toBe(true);
  await act(async () => hook.result.current.importFile(file));
  await act(async () => hook.result.current.importFile(file));
  expect(hook.result.current.items).toEqual([summary]);
  expect(hook.result.current.detail).toEqual(detail);
});

it('fetches review only on open, preserves draft wording and renders exact source/provenance', async () => {
  render(<LanguageProvider><ResearchEvidenceEntry sessionId="s" messageId="m" /></LanguageProvider>);
  expect(getResearchEvidence).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('View imported-source review'));
  await screen.findByText('Draft mapping checked · Selected case');
  expect(screen.getByText(/WF2 = 0.016/)).toBeTruthy();
  expect(screen.getByText(/Imported source claim/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /apply|run/i })).toBeNull();
});

it('cancels review reads when the account changes', async () => {
  let resolve!: (value: ResearchEvidenceResponse) => void;
  vi.mocked(getResearchEvidence).mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const hook = renderHook(() => useResearchEvidence('s', 'm'));
  act(() => { void hook.result.current.load(); });
  act(() => notifyAuthSessionChanged());
  await act(async () => resolve({ status: 'available', review } as ResearchEvidenceResponse));
  expect(hook.result.current.data).toBeNull();
});

it('refreshes an open evidence envelope after authoritative input changes and leaves a closed panel lazy', async () => {
  const hook = renderHook(({ key }) => useResearchEvidence('s', 'm', key), { initialProps: { key: 'before' } });
  expect(getResearchEvidence).not.toHaveBeenCalled();
  await act(async () => hook.result.current.load());
  expect(hook.result.current.data?.status).toBe('available');
  vi.mocked(getResearchEvidence).mockResolvedValue({ status: 'stale', review } as ResearchEvidenceResponse);
  hook.rerender({ key: 'edited' });
  await waitFor(() => expect(hook.result.current.data?.status).toBe('stale'));
  expect(getResearchEvidence).toHaveBeenCalledTimes(2);
  act(() => hook.result.current.close());
  hook.rerender({ key: 'another-edit' });
  expect(getResearchEvidence).toHaveBeenCalledTimes(2);
});

it('discards old detail after a rejected import and distinguishes invalid evidence from a connection failure', async () => {
  const hook = renderHook(() => useResearchInputs('s', true));
  await act(async () => hook.result.current.inspect(summary.analysisId));
  expect(hook.result.current.detail).toEqual(detail);
  vi.mocked(importResearchInput).mockRejectedValueOnce(Object.assign(new Error('Invalid package'), { code: 'RESEARCH_INPUT_INVALID' }));
  await act(async () => hook.result.current.importFile(new File(['{}'], 'analysis.json')));
  expect(hook.result.current.detail).toBeNull();
  expect(hook.result.current.errorKind).toBe('format');
});

it('withholds readback if the import receipt and fetched detail have different content hashes', async () => {
  vi.mocked(getResearchInput).mockResolvedValueOnce({ ...detail, summary: { ...summary, contentSha256: 'b'.repeat(64) } });
  const hook = renderHook(() => useResearchInputs('s', true));
  await act(async () => hook.result.current.importFile(new File(['{}'], 'analysis.json')));
  expect(hook.result.current.detail).toBeNull();
  expect(hook.result.current.error).toBe(true);
});
