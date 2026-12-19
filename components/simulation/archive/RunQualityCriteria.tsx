import type { QualityGoal } from '@/lib/api/resultQualityAssessments';

type Field = {
  key: string;
  labels: [string, string];
  type: 'text' | 'list' | 'number' | 'choice';
  choices?: string[];
  min?: number;
  max?: number;
};
type Group = { key: string; labels: [string, string]; fields: Field[] };
const label = (
  key: string,
  ko: string,
  en: string,
  type: Field['type'] = 'text',
  options: Partial<Field> = {}
): Field => ({ key, labels: [ko, en], type, ...options });
const ranges = [label('min', '최소', 'Minimum', 'number'), label('max', '최대', 'Maximum', 'number')];
const groups: Group[] = [
  {
    key: 'expected_phases',
    labels: ['A2 · 기대 상', 'A2 · Expected phases'],
    fields: [label('value', '상 이름 (쉼표 구분)', 'Phase names (comma-separated)', 'list')],
  },
  {
    key: 'growth',
    labels: ['A3 · 상 성장률', 'A3 · Phase growth rate'],
    fields: [
      label('phase', '상 이름', 'Phase'),
      label('min_rate_per_s', '최소 성장률 (1/s)', 'Minimum growth rate (1/s)', 'number', { min: 0 }),
      label('start_s', '시작 (s)', 'Start (s)', 'number', { min: 0 }),
      label('end_s', '끝 (s)', 'End (s)', 'number', { min: 0 }),
    ],
  },
  {
    key: 'phase_order',
    labels: ['A4 · 상 생성 순서', 'A4 · Phase sequence'],
    fields: [
      label('value', '생성 순서대로 상 이름 (쉼표 구분)', 'Ordered phase names (comma-separated)', 'list'),
    ],
  },
  {
    key: 'liquid_max',
    labels: ['A5 · 잔류 액상', 'A5 · Residual liquid'],
    fields: [
      label('value', '최대 액상 분율 (0–1)', 'Maximum liquid fraction (0–1)', 'number', { min: 0, max: 1 }),
    ],
  },
  {
    key: 'interface',
    labels: ['A1 · 계면 두께', 'A1 · Interface width'],
    fields: [
      label('axis', '측정축', 'Axis', 'choice', { choices: ['x', 'y', 'z'] }),
      label('max_width', '최대 폭', 'Maximum width', 'number', { min: 0 }),
      label('unit', '원본 좌표 단위', 'Source coordinate unit'),
    ],
  },
  {
    key: 'morphology',
    labels: ['A6 · 결정립 형상비', 'A6 · Grain aspect ratio'],
    fields: [
      label('min_aspect_ratio', '최소 형상비', 'Minimum aspect ratio', 'number', { min: 1 }),
      label('max_aspect_ratio', '최대 형상비', 'Maximum aspect ratio', 'number', { min: 1 }),
    ],
  },
  {
    key: 'grain_size',
    labels: ['A7 · 결정립 크기', 'A7 · Grain size'],
    fields: [
      label('definition', '측정 정의', 'Diameter definition', 'choice', {
        choices: ['equivalent_circle_diameter', 'equivalent_sphere_diameter'],
      }),
      label('unit', '원본 길이 단위', 'Source length unit'),
      ...ranges,
    ],
  },
  {
    key: 'composition',
    labels: ['A9 · 평균 조성', 'A9 · Mean composition'],
    fields: [label('column', '원본 조성 열 이름', 'Source composition column'), ...ranges],
  },
  {
    key: 'max_step_change',
    labels: ['A10 · 상분율 변화', 'A10 · Fraction change'],
    fields: [
      label('value', '연속 행 간 최대 변화 (0–1)', 'Maximum adjacent-row change (0–1)', 'number', {
        min: 0,
        max: 1,
      }),
    ],
  },
];

export type CriteriaInputs = Record<string, string>;
export function readCriteria(inputs: CriteriaInputs, goal: QualityGoal, en: boolean) {
  const criteria: Record<string, unknown> = {};
  for (const group of groups) {
    if (group.key === 'liquid_max' && goal !== 'complete_solidification') continue;
    const values = group.fields.map((f) => (inputs[group.key + '.' + f.key] ?? '').trim());
    if (values.every((v) => !v)) continue;
    const error = () =>
      new Error(
        group.labels[en ? 1 : 0] +
          (en ? ' — enter a complete, valid target.' : ' 항목의 값과 범위를 확인해 주세요.')
      );
    const row: Record<string, string | number | string[]> = {};
    group.fields.forEach((f, i) => {
      const raw = values[i];
      if (!raw) throw error();
      if (f.type === 'number') {
        const n = Number(raw);
        if (!Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max))
          throw error();
        row[f.key] = n;
      } else if (f.type === 'list') {
        const names = raw.split(',').map((p) => p.trim());
        if (
          names.some((v) => !v) ||
          names.length > 8 ||
          new Set(names).size !== names.length ||
          (group.key === 'phase_order' && names.length < 2)
        )
          throw error();
        row[f.key] = names;
      } else {
        if (f.choices && !f.choices.includes(raw)) throw error();
        row[f.key] = raw;
      }
    });
    if (
      row.max < row.min ||
      row.max_aspect_ratio < row.min_aspect_ratio ||
      row.end_s <= row.start_s ||
      row.max_width === 0
    )
      throw error();
    criteria[group.key] = group.fields.length === 1 ? row.value : row;
  }
  return criteria;
}

export function RunQualityCriteria({
  en,
  goal,
  value,
  onChange,
  disabled,
  automated = false,
}: {
  en: boolean;
  goal: QualityGoal;
  value: CriteriaInputs;
  onChange(v: CriteriaInputs): void;
  disabled: boolean;
  automated?: boolean;
}) {
  return (
    <details className="rounded-md border p-3 text-sm">
      <summary className="cursor-pointer">
        {en ? 'Set quantitative targets (optional)' : '정량 목표 지정 (선택)'}
      </summary>
      <p className="my-2 text-xs text-muted-foreground">
        {en
          ? 'Enter the source phase names, measurement units and target values for the checks you need.'
          : '검토할 항목에 원본의 상 이름·측정 단위와 목표값을 입력하세요.'}
      </p>
      <div className="space-y-1">
        {groups
          .filter((g) => g.key !== 'liquid_max' || goal === 'complete_solidification')
          .map((g) => (
            <details key={g.key} className="border-t py-1">
              <summary className="cursor-pointer py-1">{g.labels[en ? 1 : 0]}</summary>
              <div className="grid gap-2 py-2 sm:grid-cols-2">
                {g.fields.map((f) => {
                  const id = g.key + '.' + f.key;
                  const fieldProps = {
                    className: 'min-h-10 min-w-0 rounded border bg-background px-2',
                    value: value[id] ?? '',
                    disabled: disabled || (automated && ['expected_phases', 'phase_order'].includes(g.key)),
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
                      onChange({ ...value, [id]: e.target.value }),
                  };
                  return (
                    <label className="grid min-w-0 gap-1 text-xs" key={id}>
                      {f.labels[en ? 1 : 0]}
                      {f.choices ? (
                        <select {...fieldProps}>
                          <option value="">—</option>
                          {f.choices.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          {...fieldProps}
                          type={f.type === 'number' ? 'number' : 'text'}
                          min={f.min}
                          max={f.max}
                          step={f.type === 'number' ? 'any' : undefined}
                          maxLength={500}
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            </details>
          ))}
      </div>
    </details>
  );
}
