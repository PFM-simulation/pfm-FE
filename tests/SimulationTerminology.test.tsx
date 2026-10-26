import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { HistoricalExperimentImportDialog } from '@/components/pages/simulation/simulation2/HistoricalExperimentImportDialog';
import { ParameterDiagnosticsSummary } from '@/components/pages/simulation/simulation2/ParameterDiagnosticsSummary';
import { buildAnnotationByJobId, buildExperimentCsv } from '@/components/pages/simulation/experiments/experimentDashboardHelpers';
import { listHistoricalJobInputs } from '@/lib/api/jobs';
import type { FeedbackForm, FeedbackFormRow } from '@/lib/api/feedbackForms';

vi.mock('next/navigation', () => ({ usePathname: () => '/simulation2' }));
vi.mock('@/lib/api/jobs', () => ({ listHistoricalJobInputs: vi.fn(), getHistoricalJobInputFile: vi.fn(), getHistoricalJobInputPayload: vi.fn() }));
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it.each([
  ['ko', '과거 시뮬레이션 데이터 불러오기'], ['en', 'Load past simulation'],
])('names the %s history dialog without rewriting saved titles or importing on open', async (language, title) => {
  localStorage.setItem('pfm-simulation-language', language);
  vi.mocked(listHistoricalJobInputs).mockResolvedValue({ items: [{ jobId: 'saved-job', title: '기연의 실험 기록 · Experiment A' }], page: 1, pageSize: 100, total: 1 });
  const onImport = vi.fn();
  render(<LanguageProvider><HistoricalExperimentImportDialog open onOpenChange={vi.fn()} onImport={onImport} onSelectFallbackTemplate={vi.fn()} /></LanguageProvider>);
  expect(await screen.findByRole('dialog', { name: title })).toBeTruthy();
  expect(await screen.findByText('기연의 실험 기록 · Experiment A')).toBeTruthy();
  expect(onImport).not.toHaveBeenCalled();
});

it.each([
  ['ko', '저장된 제안값이 원하는 시뮬레이션 조건에 맞는지 검토해 주세요.'],
  ['en', 'Review whether this saved proposal matches your simulation.'],
])('uses %s simulation fallback while preserving a saved diagnostic verbatim', (language, fallback) => {
  render(<ParameterDiagnosticsSummary language={language} hasUnsavedChanges={false} summary={{
    totalCount: 2, setValueCount: 2, inactiveCount: 0, optionalUnsetCount: 0, unknownCount: 0,
    groups: [{ status: 'REVIEW_REQUIRED', rows: [
      { inputName: 'IM', label: 'IM', value: '32', source: 'AI', reason: '' },
      { inputName: 'COOLRATE', label: 'COOLRATE', value: '-10', source: 'REFERENCE', reason: '이전 실험 기록에서 확인한 조건입니다.' },
    ] }],
  }} />);
  expect(screen.getByText(fallback)).toBeTruthy();
  expect(screen.getByText('이전 실험 기록에서 확인한 조건입니다.')).toBeTruthy();
});

it.each(['실험 목적', 'experiment purpose', '시뮬레이션 목적', 'simulation purpose'])('continues reading %s annotation columns without rewriting the content', name => {
  const form: FeedbackForm = { formId: 'form', folderId: 'folder', name: '과거 실험', description: null, createdBy: 'user', updatedBy: 'user', createdAt: '', updatedAt: '', allowedRoles: ['USER'], columns: [
    { columnId: 'job', name: 'jobId', dataType: 'text', description: null, isRequired: false, displayOrder: 0, createdAt: '', updatedAt: '' },
    { columnId: 'purpose', name, dataType: 'text', description: null, isRequired: false, displayOrder: 1, createdAt: '', updatedAt: '' },
  ] };
  const row: FeedbackFormRow = { rowId: 'row', formId: 'form', authorUserId: 'user', authorUserName: 'User', values: { job: 'job-a', purpose: '실험과 수치해석 결과 비교' }, status: 'open', createdAt: '', updatedAt: '' };
  expect(buildAnnotationByJobId([{ form, rows: [row] }]).get('job-a')?.purpose).toBe('실험과 수치해석 결과 비교');
  expect(form.columns[1].name).toBe(name);
});

it('uses simulation CSV headings while retaining column order and stable identifier headings', () => {
  expect(buildExperimentCsv([]).split(',')).toEqual([
    '"시뮬레이션 일시"', '"사용자"', '"합금"', '"조성"', '"시뮬레이션 종류"', '"테스트 목적"', '"성공 여부"',
    '"버그 리포트"', '"실패 예상 원인"', '"상태"', '"Simulation ID"', '"Job ID"', '"생성 파라미터"',
  ]);
});
