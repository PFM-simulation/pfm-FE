import type { FeedbackForm, FeedbackFormRow } from '@/lib/api/feedbackForms';
import type { AdminSimulationSummary, JobSummary, SimulationDetail } from '@/lib/api/admin';

export type ExperimentOutcomeFilter = 'all' | 'success' | 'failed' | 'in-progress' | 'not-started';
export type ExperimentSortKey = 'date-desc' | 'date-asc' | 'type-asc' | 'alloy-asc' | 'owner-asc' | 'status-asc';

export interface ExperimentAnnotation {
  purpose: string;
  bugReport: string;
  failureReason: string;
}

export interface ExperimentDashboardRow {
  summary: AdminSimulationSummary;
  detail?: SimulationDetail;
  jobs: JobSummary[];
  latestJob?: JobSummary;
  annotation: ExperimentAnnotation;
}

const EMPTY_ANNOTATION: ExperimentAnnotation = {
  purpose: '',
  bugReport: '',
  failureReason: '',
};

const ANNOTATION_PATTERNS = {
  purpose: [/실험\s*(사유|목적)/i, /테스트\s*목적/i, /experiment\s*(reason|purpose)/i, /test\s*purpose/i],
  bugReport: [/버그\s*(리포트|보고)?/i, /bug\s*report/i],
  failureReason: [/실패\s*(예상\s*)?(원인|사유)/i, /failure\s*(reason|cause)/i],
} satisfies Record<keyof ExperimentAnnotation, RegExp[]>;

function valueForColumnNames(
  form: FeedbackForm,
  row: FeedbackFormRow,
  patterns: RegExp[],
): string {
  const values = form.columns
    .filter(column => patterns.some(pattern => pattern.test(column.name)))
    .map(column => row.values[column.columnId]?.trim())
    .filter((value): value is string => Boolean(value));

  return values.join(' · ');
}

export function buildAnnotationByJobId(
  formRows: Array<{ form: FeedbackForm; rows: FeedbackFormRow[] }>,
): Map<string, ExperimentAnnotation> {
  const annotations = new Map<string, ExperimentAnnotation>();

  formRows.forEach(({ form, rows }) => {
    rows.forEach(row => {
      const current = annotations.get(row.jobId) ?? EMPTY_ANNOTATION;
      const next = Object.fromEntries(
        (Object.keys(ANNOTATION_PATTERNS) as Array<keyof ExperimentAnnotation>).map(key => {
          const value = valueForColumnNames(form, row, ANNOTATION_PATTERNS[key]);
          return [key, [current[key], value].filter(Boolean).join(' · ')];
        }),
      ) as unknown as ExperimentAnnotation;
      annotations.set(row.jobId, next);
    });
  });

  return annotations;
}

export function getLatestJob(jobs: JobSummary[]): JobSummary | undefined {
  return [...jobs].sort((a, b) => (
    new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
  ))[0];
}

export function getExperimentOutcome(row: ExperimentDashboardRow): ExperimentOutcomeFilter {
  const status = row.latestJob?.status ?? row.summary.status;
  if (status === 'completed') return 'success';
  if (status === 'failed' || status === 'cancelled') return 'failed';
  if (status === 'submitted' || status === 'pending' || status === 'queued' || status === 'running') {
    return 'in-progress';
  }
  return 'not-started';
}

export function formatComposition(detail?: SimulationDetail): string {
  if (!detail?.composition || typeof detail.composition !== 'object') return '-';

  const composition = detail.composition as Record<string, unknown>;
  const solvent = typeof composition.solvent === 'string' ? composition.solvent : '';
  const soluteSource = composition.solutes && typeof composition.solutes === 'object'
    ? composition.solutes as Record<string, unknown>
    : composition;
  const solutes = Object.entries(soluteSource)
    .filter(([key, value]) => key !== 'solvent' && typeof value === 'number')
    .map(([element, value]) => `${element} ${value}%`);

  return [solvent ? `${solvent} base` : '', ...solutes].filter(Boolean).join(' · ') || '-';
}

export function getExperimentDate(row: ExperimentDashboardRow): string {
  return row.latestJob?.submittedAt
    ?? row.summary.lastExecutedAt
    ?? row.summary.createdAt;
}

export function filterAndSortExperimentRows(
  rows: ExperimentDashboardRow[],
  filters: {
    query: string;
    outcome: ExperimentOutcomeFilter;
    simulationType: string;
    alloySystem: string;
    dateFrom: string;
    dateTo: string;
    sort: ExperimentSortKey;
  },
): ExperimentDashboardRow[] {
  const query = filters.query.trim().toLocaleLowerCase();
  const fromTime = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`).getTime() : null;
  const toTime = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`).getTime() : null;

  const filtered = rows.filter(row => {
    const experimentTime = new Date(getExperimentDate(row)).getTime();
    const searchText = [
      row.summary.title,
      row.summary.owner.name,
      row.summary.owner.userId,
      row.detail?.alloySystem,
      row.detail?.simulationType,
      formatComposition(row.detail),
      row.annotation.purpose,
      row.annotation.bugReport,
      row.annotation.failureReason,
    ].filter(Boolean).join(' ').toLocaleLowerCase();

    return (!query || searchText.includes(query))
      && (filters.outcome === 'all' || getExperimentOutcome(row) === filters.outcome)
      && (filters.simulationType === 'all' || row.detail?.simulationType === filters.simulationType)
      && (filters.alloySystem === 'all' || row.detail?.alloySystem === filters.alloySystem)
      && (fromTime === null || experimentTime >= fromTime)
      && (toTime === null || experimentTime <= toTime);
  });

  return filtered.sort((a, b) => {
    if (filters.sort === 'date-asc') {
      return new Date(getExperimentDate(a)).getTime() - new Date(getExperimentDate(b)).getTime();
    }
    if (filters.sort === 'alloy-asc') {
      return (a.detail?.alloySystem ?? '').localeCompare(b.detail?.alloySystem ?? '', 'ko');
    }
    if (filters.sort === 'type-asc') {
      return (a.detail?.simulationType ?? '').localeCompare(b.detail?.simulationType ?? '', 'ko');
    }
    if (filters.sort === 'owner-asc') {
      return a.summary.owner.name.localeCompare(b.summary.owner.name, 'ko');
    }
    if (filters.sort === 'status-asc') {
      return getExperimentOutcome(a).localeCompare(getExperimentOutcome(b));
    }
    return new Date(getExperimentDate(b)).getTime() - new Date(getExperimentDate(a)).getTime();
  });
}

export function escapeCsvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildExperimentCsv(rows: ExperimentDashboardRow[]): string {
  const header = [
    '실험 일시', '사용자', '합금', '조성', '실험 종류', '테스트 목적', '성공 여부',
    '버그 리포트', '실패 예상 원인', '상태', 'Simulation ID', 'Job ID', '생성 파라미터',
  ];
  const body = rows.map(row => [
    getExperimentDate(row),
    row.summary.owner.name,
    row.detail?.alloySystem ?? '',
    formatComposition(row.detail),
    row.detail?.simulationType ?? '',
    row.annotation.purpose,
    getExperimentOutcome(row),
    row.annotation.bugReport,
    row.annotation.failureReason,
    row.latestJob?.status ?? row.summary.status,
    row.summary.simulationId,
    row.latestJob?.jobId ?? '',
    JSON.stringify(row.detail?.parameters ?? {}),
  ]);

  return [header, ...body].map(line => line.map(escapeCsvCell).join(',')).join('\n');
}
