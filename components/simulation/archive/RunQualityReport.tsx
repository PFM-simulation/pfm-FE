import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import type { Assessment, QualityStatus } from '@/lib/api/resultQualityAssessments';

const codes: Record<string, [string, string]> = {
  A1: ['계면 두께', 'Interface width'],
  A2: ['기대 상', 'Expected phases'],
  A3: ['상 성장률', 'Growth rate'],
  A4: ['상 생성 순서', 'Phase sequence'],
  A5: ['응고 완료', 'Solidification endpoint'],
  A6: ['결정립 형상', 'Grain shape'],
  A7: ['결정립 크기', 'Grain size'],
  A9: ['평균 조성', 'Mean composition'],
  A10: ['수치 일관성', 'Numerical integrity'],
};
const statusLabels: Record<QualityStatus, [string, string]> = {
  normal: ['정상', 'Normal'],
  transient: ['일시적 변화', 'Transient'],
  suspect: ['검토 필요', 'Suspect'],
  failed: ['실패', 'Failed'],
  unable_to_evaluate: ['판단 보류', 'Unable to evaluate'],
};
export function qualityStatusLabel(status: string, en: boolean) {
  return statusLabels[status]?.[en ? 1 : 0] ?? status;
}

function EvidenceValues({ record }: { record: Record<string, unknown> }) {
  return (
    <dl className="grid min-w-0 gap-x-3 gap-y-1 text-xs sm:grid-cols-[minmax(6rem,auto)_1fr]">
      {Object.entries(record).map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="break-all text-muted-foreground">{name}</dt>
          <dd className="min-w-0 whitespace-pre-wrap break-all">
            {typeof value === 'string' ? value : JSON.stringify(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function RunQualityReport({ report }: { report: Assessment }) {
  const en = useOptionalLanguage().language === 'en';
  const { comparison, localReview } = report;
  const focus =
    localReview?.status === 'selected'
      ? report.findings.find((f) => f.code === localReview.finding_code && f.evidence.length > 0)
      : undefined;
  return (
    <section className="min-w-0 space-y-3">
      <div className="rounded-md border p-3">
        <h3 className="font-semibold">{qualityStatusLabel(report.status, en)}</h3>
        <p className="whitespace-pre-line break-words text-sm">{report.summaryText}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {en ? 'Policy' : '평가 기준'} {report.policyVersion} ·{' '}
          {report.assessedCodes.map((c) => codes[c]?.[en ? 1 : 0] ?? c).join(', ')}
        </p>
      </div>
      {report.sourceLimit && (
        <p className="rounded border p-2 text-sm">
          {['CSV_ANALYSIS_LIMIT', 'CSV_BYTES_LIMIT'].includes(report.sourceLimit)
            ? en
              ? 'The integrated CSV exceeded the analysis limit. Its rows were excluded from this assessment.'
              : '통합 CSV가 분석 한도를 넘어 해당 행은 이번 판정에서 제외되었습니다.'
            : report.sourceLimit}
          {report.unassessedCsvSha256 && (
            <code className="mt-1 block break-all text-xs">{report.unassessedCsvSha256}</code>
          )}
        </p>
      )}
      {report.sourceGap && (
        <details className="rounded border p-2 text-sm">
          <summary className="cursor-pointer">
            {en ? 'Source unavailable for some checks' : '일부 항목의 원본 자료 제한'}
          </summary>
          <EvidenceValues record={report.sourceGap} />
        </details>
      )}
      {Object.keys(report.criteria).length > 0 && (
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer">{en ? 'Applied targets' : '적용한 정량 목표'}</summary>
          <div className="mt-2">
            <EvidenceValues record={report.criteria} />
          </div>
        </details>
      )}
      {report.findings.map((f) => (
        <details className="rounded-md border px-3 py-2" key={f.code}>
          <summary className="cursor-pointer text-sm">
            <strong>
              {f.code} {codes[f.code]?.[en ? 1 : 0]}
            </strong>{' '}
            · {qualityStatusLabel(f.status, en)} — {f.summary}
          </summary>
          <div className="mt-2 space-y-3">
            {f.evidence.length ? (
              f.evidence.map((pointer) => {
                const match = /^\/evidence\/(0|[1-9]\d*)$/.exec(pointer);
                const record = match && report.evidence[Number(match[1])];
                return record ? (
                  <EvidenceValues key={pointer} record={record} />
                ) : (
                  <span key={pointer}>{pointer}</span>
                );
              })
            ) : (
              <p className="text-xs text-muted-foreground">
                {en ? 'No linked measurement' : '연결된 측정값 없음'}
              </p>
            )}
          </div>
        </details>
      ))}
      {comparison && (
        <section className="rounded-md border p-3 text-sm">
          <h4 className="font-semibold">{en ? 'Baseline comparison' : '기준 평가와 비교'}</h4>
          <p>
            {comparison.relationship === 'approved_input_match'
              ? en
                ? 'Approved input matches this run.'
                : '승인한 입력과 이번 실행 입력이 일치합니다.'
              : en
                ? 'Researcher-selected baseline'
                : '연구자가 선택한 비교 기준'}
          </p>
          <p className="text-xs text-muted-foreground">{comparison.baselineAssessmentId}</p>
          {!comparison.samePolicyAndGoal ? (
            <p>
              {en
                ? 'The goals, criteria or policy versions differ. Compare the source assessments.'
                : '목표·정량 기준 또는 정책 버전이 달라 원본 평가를 각각 검토해야 합니다.'}
            </p>
          ) : comparison.changes.length ? (
            <ul>
              {comparison.changes.map((c) => (
                <li key={c.code}>
                  {c.code} · {qualityStatusLabel(c.before, en)} → {qualityStatusLabel(c.after, en)}
                </li>
              ))}
            </ul>
          ) : (
            <p>{en ? 'No finding changed status.' : '판정이 바뀐 항목 없음'}</p>
          )}
          {comparison.samePolicyAndGoal && !!comparison.measurements?.length && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="pb-1 text-left font-semibold">
                  {en ? 'Measurements at matching times' : '같은 시점의 측정값'}
                </caption>
                <thead>
                  <tr>
                    {(en
                      ? ['Quantity', 'Time (s)', 'Before', 'After', 'Change']
                      : ['측정량', '시간 (s)', '기준', '후속', '차이']
                    ).map((v) => (
                      <th key={v} className="pr-2">
                        {v}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparison.measurements.map((m, i) => (
                    <tr key={i} className="border-t">
                      <th scope="row" className="py-2 pr-2">
                        {m.phase} · {m.metric} ({m.unit})
                      </th>
                      <td className="pr-2">
                        {Array.isArray(m.timeSeconds) ? m.timeSeconds.join('–') : m.timeSeconds}
                      </td>
                      <td className="pr-2">{m.before}</td>
                      <td className="pr-2">{m.after}</td>
                      <td>{m.delta}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer">
          {en ? 'Source and measurements' : '원본 및 측정 근거'} ({report.evidence.length})
        </summary>
        <div className="mt-3 space-y-3">
          <EvidenceValues record={report.source} />
          <EvidenceValues record={report.coverage} />
          {report.inputBinding && (
            <>
              <h4 className="font-semibold">{en ? 'Submitted inputs' : '실제 제출 입력'}</h4>
              <EvidenceValues record={report.inputBinding} />
            </>
          )}
          {report.termination && (
            <>
              <h4 className="font-semibold">{en ? 'Termination record' : '종료 제어값과 기록'}</h4>
              <EvidenceValues record={report.termination} />
            </>
          )}
          {report.evidence.map((e, i) => (
            <div key={i} className="border-t pt-2">
              <EvidenceValues record={e} />
            </div>
          ))}
        </div>
      </details>
      {localReview && (
        <section className="rounded-md border p-3 text-sm">
          <h4 className="font-semibold">{en ? 'Local model review' : '로컬 모델 검토'}</h4>
          {focus ? (
            <>
              <p>
                {focus.code} · {codes[focus.code]?.[en ? 1 : 0]} · {qualityStatusLabel(focus.status, en)}
              </p>
              {typeof localReview.next_check === 'string' && <p className="mt-1">{localReview.next_check}</p>}
              <details className="mt-2">
                <summary className="cursor-pointer">
                  {en ? 'Evidence selected for review' : '검토에 사용한 근거'}
                </summary>
                {focus.evidence.map((pointer) => (
                  <EvidenceValues key={pointer} record={report.evidence[Number(pointer.split('/').at(-1))]} />
                ))}
              </details>
            </>
          ) : (
            <p>
              {localReview.status === 'no_findings'
                ? en
                  ? 'No measured finding available for model review.'
                  : '모델이 검토할 수 있는 근거 항목이 없습니다.'
                : en
                  ? 'Model review unavailable. The numerical findings are available above.'
                  : '모델 검토를 얻지 못했습니다. 위 항목에서 수치 판정을 확인할 수 있습니다.'}
            </p>
          )}
        </section>
      )}
    </section>
  );
}
