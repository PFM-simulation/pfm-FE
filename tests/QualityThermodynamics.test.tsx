import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RunQualityDialog } from '@/components/simulation/archive/RunQualityDialog';
import { calculateQualityReference, validateQualityReference, type QualityReference } from '@/lib/api/qualityThermodynamics';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { apiRequest } from '@/lib/apiClient';

vi.mock('@/lib/apiClient', async original => ({ ...(await original<typeof import('@/lib/apiClient')>()), apiRequest: vi.fn() }));
vi.mock('@/lib/api/qualityThermodynamics', async original => ({ ...(await original<typeof import('@/lib/api/qualityThermodynamics')>()), calculateQualityReference: vi.fn() }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useOptionalLanguage: () => ({ language: 'ko' }) }));
const reference: QualityReference = {
  engine: 'pycalphad+scheil', database: 'example.TDB', inputSha256: 'a'.repeat(64), tdbSha256: 'b'.repeat(64), compositionPercent: { AL: 93, SI: 7 }, compositionBasis: 'weight_percent',
  equilibriumPhases: ['LIQUID:L', 'FCC_A1:A', 'DIAMOND_A4:A'], temperatureRange: {}, databaseRepairs: [],
  scheil: { expectedPhases: ['LIQUID:L', 'FCC_A1:A', 'DIAMOND_A4:A'], phaseOrder: ['LIQUID:L', 'FCC_A1:A', 'DIAMOND_A4:A'],
    onsetGroups: [{ temperatureK: 900, phases: ['FCC_A1:A'] }, { temperatureK: 850, phases: ['DIAMOND_A4:A'] }], adaptive: true, converged: true, stepK: 5, liquidStopFraction: .0001, phaseDetectionFraction: .000001, startTemperatureK: 1000, endTemperatureK: 849 },
};
const target = { sessionId: 'session', resultId: 'result' };
const report = { ...target, assessmentId: 'assessment', policyVersion: '1', createdAt: '2026-12-19T00:00:00Z', status: 'unable_to_evaluate', goal: 'review', criteria: {}, summaryText: '원본 측정 조건이 부족해 일부 판정을 보류합니다.', findings: [], evidence: [], comparison: null, source: { result_id: 'result', job_id: 'job' }, coverage: {}, assessedCodes: [] };
beforeEach(() => {
  vi.resetAllMocks(); notifyAuthSessionChanged();
  vi.mocked(apiRequest).mockImplementation(async (_path, options) => options?.method === 'POST' ? report : { items: [] });
  vi.mocked(calculateQualityReference).mockResolvedValue(reference);
});
afterEach(cleanup);
async function open() {
  render(<RunQualityDialog {...target} />);
  fireEvent.click(screen.getByRole('button', { name: '실행 품질 평가' }));
  await screen.findByText('아직 이 결과에 저장된 평가가 없습니다.');
}

it('calculates both references only after explicit assessment and sends the computed A2/A4 targets', async () => {
  await open(); expect(calculateQualityReference).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '새 평가 저장' }));
  await screen.findByText(report.summaryText);
  expect(calculateQualityReference).toHaveBeenCalledWith(target, expect.any(AbortSignal));
  const options = vi.mocked(apiRequest).mock.calls.find(call => call[1]?.method === 'POST')[1];
  expect(JSON.parse(options.body as string).criteria).toEqual({ expected_phases: reference.scheil.expectedPhases, phase_order: reference.scheil.phaseOrder });
  expect(screen.getByLabelText('평형·Scheil 참조').textContent).toContain('ΔT 5 K');
});

it('keeps simultaneous phase onsets unordered and excludes an invented A4 target', async () => {
  vi.mocked(calculateQualityReference).mockResolvedValue({ ...reference, scheil: { ...reference.scheil, phaseOrder: null, onsetGroups: [{ temperatureK: 900, phases: ['FCC_A1:A', 'DIAMOND_A4:A'] }] } });
  await open(); fireEvent.click(screen.getByRole('button', { name: '새 평가 저장' }));
  await screen.findByText(report.summaryText);
  expect(screen.getByText(/엄격한 생성 순서는 자동 지정하지/)).toBeTruthy();
  const options = vi.mocked(apiRequest).mock.calls.find(call => call[1]?.method === 'POST')[1];
  expect(JSON.parse(options.body as string).criteria).toEqual({ expected_phases: reference.scheil.expectedPhases });
});

it('shows calculation failure and does not submit a fallback assessment', async () => {
  vi.mocked(calculateQualityReference).mockRejectedValue(new Error('Scheil 수렴 실패'));
  await open(); fireEvent.click(screen.getByRole('button', { name: '새 평가 저장' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Scheil 수렴 실패'));
  expect(vi.mocked(apiRequest).mock.calls.some(call => call[1]?.method === 'POST')).toBe(false);
});

it('withholds only A2/A4 after an explicitly non-converged Scheil path and keeps other targets', async () => {
  vi.mocked(calculateQualityReference).mockResolvedValue({ ...reference, scheil: { ...reference.scheil,
    converged: false, reason: 'SCHEIL_STOP_NOT_CONVERGED', expectedPhases: [], phaseOrder: null, onsetGroups: [],
  } });
  await open();
  fireEvent.change(screen.getByLabelText('연속 행 간 최대 변화 (0–1)'), { target: { value: '0.25' } });
  fireEvent.click(screen.getByRole('button', { name: '새 평가 저장' }));
  await screen.findByText(report.summaryText);
  expect(screen.getByText(/종료 기준 미수렴/)).toBeTruthy();
  const options = vi.mocked(apiRequest).mock.calls.find(call => call[1]?.method === 'POST')[1];
  expect(JSON.parse(options.body as string).criteria).toEqual({ max_step_change: .25 });
});

it('rejects altered input hashes, inconsistent ordering and non-converged responses', () => {
  const validate = (value: unknown) => validateQualityReference(value, reference.database, reference.inputSha256, reference.tdbSha256);
  expect(validate(reference)).toEqual(reference);
  expect(() => validate({ ...reference, inputSha256: 'bad' })).toThrow();
  expect(() => validate({ ...reference, scheil: { ...reference.scheil, converged: false } })).toThrow();
  expect(() => validate({ ...reference, scheil: { ...reference.scheil, phaseOrder: [...reference.scheil.phaseOrder].reverse() } })).toThrow();
});
