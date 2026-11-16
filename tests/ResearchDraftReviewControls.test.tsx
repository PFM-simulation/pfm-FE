import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { ResearchDraftReviewControls } from '@/components/simulation/evidence/ResearchDraftReviewControls';
import { ResearchDraftReviewEntry } from '@/components/simulation/evidence/ResearchDraftReviewEntry';
import { getResearchDraftReview, type ResearchDraftReviewResponse } from '@/lib/api/researchDraftReview';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
vi.mock('next/navigation', () => ({ usePathname: () => '/simulation2' }));
vi.mock('@/lib/api/researchDraftReview', async original => ({ ...await original<object>(), getResearchDraftReview: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); localStorage.clear(); });

it('submits only explicitly chosen review conditions, labels defaults and validates before requesting', async () => {
  localStorage.setItem('app-language', 'en'); const onReview = vi.fn().mockResolvedValue(undefined);
  render(<LanguageProvider><ResearchDraftReviewControls messageId="draft" snapshot={'a'.repeat(64)} blocked={false} onReview={onReview} /></LanguageProvider>);
  fireEvent.click(screen.getByText('Review phase fractions for this draft'));
  expect(onReview).not.toHaveBeenCalled();
  expect(screen.getByText(/editable review defaults, not values extracted/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Minimum (K)'), { target: { value: '700' } });
  fireEvent.change(screen.getByLabelText('Maximum (K)'), { target: { value: '1000' } });
  fireEvent.change(screen.getByLabelText('Points (2–121)'), { target: { value: '122' } });
  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true);
  fireEvent.change(screen.getByLabelText('Points (2–121)'), { target: { value: '31' } });
  fireEvent.click(screen.getByRole('button'));
  await waitFor(() => expect(onReview).toHaveBeenCalledExactlyOnceWith({ messageId: 'draft', parameterSnapshotSha256: 'a'.repeat(64), temperatureMinK: 700, temperatureMaxK: 1000, temperaturePoints: 31, pressurePa: 101325 }));
});

it('discards a late historical-review read after account change', async () => {
  let resolve!: (value: ResearchDraftReviewResponse) => void;
  vi.mocked(getResearchDraftReview).mockReturnValue(new Promise(done => { resolve = done; }));
  localStorage.setItem('app-language', 'en');
  render(<LanguageProvider><ResearchDraftReviewEntry sessionId="session" messageId="review" /></LanguageProvider>);
  fireEvent.click(screen.getByText('Thermodynamic evidence for the original draft'));
  await waitFor(() => expect(getResearchDraftReview).toHaveBeenCalledTimes(1));
  act(() => notifyAuthSessionChanged());
  await act(async () => resolve({ status: 'available', review: { input_summary: { cooling_rate_K_per_s: -12345 } } } as unknown as ResearchDraftReviewResponse));
  expect(screen.queryByText(/12345/)).toBeNull();
});

it('keeps a completed calculation distinct from an unresolved input finding', async () => {
  localStorage.setItem('app-language', 'en');
  vi.mocked(getResearchDraftReview).mockResolvedValue({ status: 'available', review: {
    status: 'completed', input_summary: {}, runtime: {}, thermodynamic_result: {},
    binding: { message_id: 'original', analysis_id: 'analysis', parameter_snapshot_sha256: 'a'.repeat(64), runtime_release_id: 'b'.repeat(64) },
    findings: [{ severity: 'error', message: 'Selected phase is absent from the compatible TDB candidates.', input_names: ['PH3'] }], limitations: [],
  } } as unknown as ResearchDraftReviewResponse);
  render(<LanguageProvider><ResearchDraftReviewEntry sessionId="session" messageId="review" /></LanguageProvider>);
  fireEvent.click(screen.getByText('Thermodynamic evidence for the original draft'));
  expect(await screen.findByText('Calculation status: completed')).toBeTruthy();
  expect((await screen.findByRole('alert')).textContent).toContain('Input needs attention: Selected phase is absent');
});
