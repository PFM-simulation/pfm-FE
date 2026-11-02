import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { getParameterEvidence, type ParameterEvidenceResponse } from '@/lib/api/parameterEvidence';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { useParameterEvidence, ParameterEvidenceContext } from '@/components/simulation/evidence/useParameterEvidence';
import { ParameterEvidenceEntry, ParameterEvidenceDesktopHost, ParameterEvidenceMobileHost } from '@/components/simulation/evidence/ParameterEvidencePanel';
import { useReviewedReferenceSelection, ReviewedReferenceContext } from '@/components/simulation/evidence/useReviewedReferenceSelection';
import { ReviewedReferenceControl } from '@/components/simulation/evidence/ReviewedReferenceControl';
import { ALFE_REVIEWED_REFERENCE } from '@/components/simulation/evidence/reviewedReferences';
import fixture from './fixtures/parameterEvidence.json';

vi.mock('next/navigation', () => ({ usePathname: () => '/simulation2' }));
vi.mock('@/lib/api/parameterEvidence', async original => ({ ...await original<object>(), getParameterEvidence: vi.fn() }));
const record = () => structuredClone(fixture) as ParameterEvidenceResponse;
beforeEach(() => { localStorage.setItem('pfm-simulation-language', 'en'); vi.mocked(getParameterEvidence).mockResolvedValue(record()); });
afterEach(() => { cleanup(); vi.resetAllMocks(); localStorage.clear(); });

function Surface({ mobile = false }) {
  const controller = useParameterEvidence('session', vi.fn());
  return <LanguageProvider><ParameterEvidenceContext.Provider value={controller}>
    <ParameterEvidenceEntry messageId="message" receipt={{ status: 'recorded' }} />
    <ParameterEvidenceDesktopHost mobile={mobile}><input aria-label="Unsaved editor" defaultValue="before" /></ParameterEvidenceDesktopHost>
    <ParameterEvidenceMobileHost mobile={mobile} />
  </ParameterEvidenceContext.Provider></LanguageProvider>;
}

it.each([false, true])('opens genuine source rows and WF2 mapping, preserves editor and focus on mobile=%s', async mobile => {
  render(<Surface mobile={mobile} />);
  fireEvent.change(screen.getByLabelText('Unsaved editor'), { target: { value: 'unsaved' } });
  const opener = screen.getByRole('button', { name: 'View Parameter Evidence' }); opener.focus(); fireEvent.click(opener);
  await screen.findByText('Matches the saved input state');
  expect(screen.getByTestId('evidence-parameters').querySelectorAll('details')).toHaveLength(103);
  expect(screen.getByText('Archived reference input')).toBeTruthy();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'WF2' } });
  expect(screen.getByTestId('evidence-parameters').querySelectorAll('details')).toHaveLength(1);
  const row = screen.getByText('WF2').closest('details')!; fireEvent.click(row.querySelector('summary')!);
  expect(row.textContent).toContain('0.016');
  expect(row.textContent).toContain('1.6 mass% / 100 = 0.016 mass fraction');
  expect(screen.getByRole('link', { name: 'Open publication' }).getAttribute('href')).toContain('jstage.jst.go.jp');
  expect(screen.getByText('Input draft saved')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close Parameter Evidence' }));
  await waitFor(() => expect(screen.queryByTestId('parameter-evidence-panel')).toBeNull());
  expect((screen.getByLabelText('Unsaved editor') as HTMLInputElement).value).toBe('unsaved');
  expect(getParameterEvidence).toHaveBeenCalledTimes(1);
});

it.each(['stale', 'unavailable', 'legacy'] as const)('shows %s honestly without deriving missing provenance', async status => {
  vi.mocked(getParameterEvidence).mockResolvedValue({ ...record(), status, evidence: status === 'stale' ? record().evidence : null, applicationStatus: null });
  render(<Surface />); fireEvent.click(screen.getByRole('button', { name: 'View Parameter Evidence' }));
  await waitFor(() => expect(screen.queryByText('Checking the saved evidence…')).toBeNull());
  expect(screen.queryByTestId('evidence-parameters') !== null).toBe(status === 'stale');
  expect(screen.queryByRole('button', { name: /apply|run simulation/i })).toBeNull();
});

it('retries a failed read, then rechecks metadata on reopening without an LLM call', async () => {
  vi.mocked(getParameterEvidence).mockRejectedValueOnce(new Error('403'));
  render(<Surface />); fireEvent.click(screen.getByRole('button', { name: 'View Parameter Evidence' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  await screen.findByText('Input draft saved');
  fireEvent.click(screen.getByRole('button', { name: 'Close Parameter Evidence' }));
  fireEvent.click(screen.getByRole('button', { name: 'View Parameter Evidence' }));
  await screen.findByText('Input draft saved'); expect(getParameterEvidence).toHaveBeenCalledTimes(3);
});

it.each(['session', 'account', 'message', 'close'] as const)('discards late evidence after %s changes', async change => {
  let resolve!: (value: ParameterEvidenceResponse) => void;
  vi.mocked(getParameterEvidence).mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const hook = renderHook(({ session }) => useParameterEvidence(session, vi.fn()), { initialProps: { session: 's' } });
  act(() => hook.result.current.open('message'));
  if (change === 'session') hook.rerender({ session: 'other' });
  else if (change === 'account') act(() => notifyAuthSessionChanged());
  else if (change === 'close') act(() => hook.result.current.close());
  else await act(async () => hook.result.current.open('new-message'));
  await act(async () => resolve(record()));
  expect(hook.result.current.request?.messageId).not.toBe('message');
  if (change !== 'message') expect(hook.result.current.data).toBeNull();
});

it('requires explicit selection and clears accepted context without clearing a newer selection', () => {
  const hook = renderHook(({ session, enabled }) => useReviewedReferenceSelection(session, enabled), { initialProps: { session: 's', enabled: true } });
  expect(hook.result.current.selection).toBeNull();
  act(() => hook.result.current.select(ALFE_REVIEWED_REFERENCE));
  const sent = hook.result.current.selection;
  act(() => hook.result.current.accepted(sent)); expect(hook.result.current.selection).toBeNull();
  act(() => hook.result.current.select(ALFE_REVIEWED_REFERENCE));
  act(() => hook.result.current.accepted(sent)); expect(hook.result.current.selection).toEqual(ALFE_REVIEWED_REFERENCE);
  hook.rerender({ session: 'other', enabled: true }); expect(hook.result.current.selection).toBeNull();
  act(() => hook.result.current.select(ALFE_REVIEWED_REFERENCE));
  act(() => notifyAuthSessionChanged()); expect(hook.result.current.selection).toBeNull();
  act(() => hook.result.current.select(ALFE_REVIEWED_REFERENCE));
  hook.rerender({ session: 'other', enabled: false }); expect(hook.result.current.selection).toBeNull();
});

it('offers one declared reviewed catalog context with a dismiss control and Korean fallback', () => {
  function Selector() {
    const reference = useReviewedReferenceSelection('s', true);
    return <ReviewedReferenceContext.Provider value={reference}><ReviewedReferenceControl /></ReviewedReferenceContext.Provider>;
  }
  render(<Selector />);
  fireEvent.click(screen.getByTestId('reviewed-reference-control').querySelector('summary')!);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: ALFE_REVIEWED_REFERENCE.referenceId } });
  expect(screen.getByText(/논문에서는 1.6 wt%Fe/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '자료 선택 해제' }));
  expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('');
});
