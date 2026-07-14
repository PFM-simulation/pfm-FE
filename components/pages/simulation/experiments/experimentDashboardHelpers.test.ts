import { describe, expect, it } from 'vitest';

import type { FeedbackForm, FeedbackFormRow } from '@/lib/api/feedbackForms';
import type { AdminSimulationSummary, JobSummary, SimulationDetail } from '@/lib/api/admin';
import {
  buildAnnotationByJobId,
  buildExperimentCsv,
  filterAndSortExperimentRows,
  formatComposition,
  getExperimentOutcome,
  type ExperimentDashboardRow,
} from './experimentDashboardHelpers';

const summary: AdminSimulationSummary = {
  simulationId: 'simulation-1',
  title: 'Al-Cu cooling test',
  owner: { userId: 'user-1', name: 'Grace Hopper' },
  status: 'completed',
  createdAt: '2026-07-01T00:00:00.000Z',
  lastExecutedAt: '2026-07-02T00:00:00.000Z',
};

const detail: SimulationDetail = {
  simulationId: 'simulation-1',
  title: summary.title,
  status: 'completed',
  chatSessionId: 'session-1',
  simulationType: 'dendrite-growth',
  alloySystem: 'Al-Cu',
  composition: { solvent: 'Al', solutes: { Cu: 4 } },
  parameters: { coolingRate: 10, gridSize: [100, 1, 100] },
  isExecutable: true,
  missingFields: [],
  createdAt: summary.createdAt,
  updatedAt: summary.lastExecutedAt!,
};

const completedJob: JobSummary = {
  jobId: 'job-1',
  status: 'completed',
  mpiNodes: ['node-1'],
  mpiProcesses: 4,
  submittedAt: '2026-07-02T00:00:00.000Z',
  startedAt: '2026-07-02T00:01:00.000Z',
  finishedAt: '2026-07-02T00:10:00.000Z',
};

const form: FeedbackForm = {
  formId: 'form-1',
  name: 'PFM 실험 기록',
  description: null,
  createdBy: 'admin-1',
  updatedBy: 'admin-1',
  createdAt: '2026-07-01T00:00:00.000Z',
  updatedAt: '2026-07-01T00:00:00.000Z',
  columns: [
    { columnId: 'purpose', name: '테스트 목적', dataType: 'text', description: null, isRequired: false, displayOrder: 1, createdAt: '2026-07-01T00:00:00.000Z', updatedAt: '2026-07-01T00:00:00.000Z' },
    { columnId: 'bug', name: '버그 리포트', dataType: 'text', description: null, isRequired: false, displayOrder: 2, createdAt: '2026-07-01T00:00:00.000Z', updatedAt: '2026-07-01T00:00:00.000Z' },
    { columnId: 'failure', name: '실패 예상 원인', dataType: 'text', description: null, isRequired: false, displayOrder: 3, createdAt: '2026-07-01T00:00:00.000Z', updatedAt: '2026-07-01T00:00:00.000Z' },
  ],
};

const feedbackRow: FeedbackFormRow = {
  rowId: 'row-1',
  formId: form.formId,
  authorUserId: 'admin-1',
  jobId: completedJob.jobId,
  values: {
    purpose: '조성 변화 테스트',
    bug: '입력 파일 줄바꿈 오류',
    failure: 'MPI partition 불일치',
  },
  createdAt: '2026-07-02T00:00:00.000Z',
  updatedAt: '2026-07-02T00:00:00.000Z',
};

function createDashboardRow(): ExperimentDashboardRow {
  return {
    summary,
    detail,
    jobs: [completedJob],
    latestJob: completedJob,
    annotation: {
      purpose: feedbackRow.values.purpose,
      bugReport: feedbackRow.values.bug,
      failureReason: feedbackRow.values.failure,
    },
  };
}

describe('experiment dashboard helpers', () => {
  it('joins human-authored feedback columns to an automatically recorded job', () => {
    const annotations = buildAnnotationByJobId([{ form, rows: [feedbackRow] }]);

    expect(annotations.get('job-1')).toEqual({
      purpose: '조성 변화 테스트',
      bugReport: '입력 파일 줄바꿈 오류',
      failureReason: 'MPI partition 불일치',
    });
  });

  it('formats normalized composition and classifies job outcomes', () => {
    const row = createDashboardRow();

    expect(formatComposition(detail)).toBe('Al base · Cu 4%');
    expect(getExperimentOutcome(row)).toBe('success');
    expect(getExperimentOutcome({
      ...row,
      latestJob: { ...completedJob, status: 'cancelled' },
    })).toBe('failed');
  });

  it('filters across automatic and manual fields and sorts by alloy', () => {
    const alCuRow = createDashboardRow();
    const feCRow: ExperimentDashboardRow = {
      ...alCuRow,
      summary: {
        ...summary,
        simulationId: 'simulation-2',
        title: 'Steel test',
        owner: { userId: 'user-2', name: 'Ada Lovelace' },
      },
      detail: {
        ...detail,
        simulationId: 'simulation-2',
        alloySystem: 'Fe-C',
      },
      annotation: { purpose: '철강 기본계 인식', bugReport: '', failureReason: '' },
    };

    const filtered = filterAndSortExperimentRows([feCRow, alCuRow], {
      query: '조성 변화',
      outcome: 'success',
      simulationType: 'all',
      alloySystem: 'all',
      dateFrom: '',
      dateTo: '',
      sort: 'alloy-asc',
    });

    expect(filtered.map(row => row.summary.simulationId)).toEqual(['simulation-1']);
  });

  it('exports the sheet reference fields and generated parameters as CSV', () => {
    const csv = buildExperimentCsv([createDashboardRow()]);

    expect(csv).toContain('"합금","조성","실험 종류","테스트 목적","성공 여부"');
    expect(csv).toContain('"Al-Cu"');
    expect(csv).toContain('"조성 변화 테스트"');
    expect(csv).toContain('"{\"\"coolingRate\"\":10,\"\"gridSize\"\":[100,1,100]}"');
  });
});
