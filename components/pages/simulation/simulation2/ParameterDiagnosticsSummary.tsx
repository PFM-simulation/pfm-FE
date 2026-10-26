import type { ParameterDiagnosticSource } from '@/lib/api/parameterDiagnostics';
import type {
  ActionableParameterDiagnosticStatus,
  ParameterDiagnosticsSummaryViewModel,
} from './parameterDiagnostics';

const groupLabels: Record<ActionableParameterDiagnosticStatus, { ko: string; en: string }> = {
  REQUIRED_MISSING: { ko: '추가 입력 필요', en: 'Input needed' },
  REVIEW_REQUIRED: { ko: '값 검토 필요', en: 'Review suggested values' },
  INVALID: { ko: '수정 필요', en: 'Correction needed' },
};
const sourceLabels: Record<ParameterDiagnosticSource, { ko: string; en: string }> = {
  USER: { ko: '사용자 설정', en: 'User setting' },
  AI: { ko: 'AI 제안', en: 'AI suggestion' },
  REFERENCE: { ko: '참고값', en: 'Reference value' },
  THERMODYNAMIC: { ko: '열역학 자료', en: 'Thermodynamic data' },
  UNKNOWN: { ko: '출처 정보 없음', en: 'Source not provided' },
};

/** Presentation only: all classification and counts come from the feature model. */
export function ParameterDiagnosticsSummary({ summary, hasUnsavedChanges, language }: {
  summary: ParameterDiagnosticsSummaryViewModel;
  hasUnsavedChanges: boolean;
  language: string;
}) {
  const locale = language === 'ko' ? 'ko' : 'en';
  const actionableGroups = summary.groups.filter(group => group.rows.length > 0);
  return (
    <section aria-label={locale === 'ko' ? '파라미터 상태' : 'Parameter status'}
      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
      <h4 className="font-semibold text-slate-900">{locale === 'ko' ? '파라미터 상태' : 'Parameter status'}</h4>
      <p className="mt-1 text-xs leading-5 text-slate-600">
        {locale === 'ko'
          ? `전체 항목 ${summary.totalCount}개 · 값 설정 ${summary.setValueCount}개`
          : `${summary.totalCount} total fields · ${summary.setValueCount} values set`}
      </p>
      <p className="text-xs leading-5 text-slate-600">
        {locale === 'ko'
          ? '전체 항목은 입력 양식의 항목 수입니다. 값이 설정되어 있어도 아래 검토나 수정이 필요할 수 있습니다.'
          : 'Total fields describes the input form, not generated values. Populated values may still need review or correction.'}
      </p>
      {hasUnsavedChanges && <p className="mt-2 text-xs leading-5 text-amber-800">
        {locale === 'ko'
          ? '아래 안내는 저장된 값을 기준으로 합니다. 편집한 값을 먼저 저장하면 최신 상태를 확인하고 검토를 완료할 수 있습니다.'
          : 'The assessment below refers to saved values. Save your edits before checking the latest status and confirming review.'}
      </p>}
      <div className="mt-3 space-y-2">
        {actionableGroups.map(group => (
          <details key={group.status} open className="rounded-md border border-slate-200 bg-white p-3">
            <summary className="cursor-pointer font-medium text-slate-900">
              {groupLabels[group.status][locale]} ({group.rows.length})
            </summary>
            <ul className="mt-2 max-h-64 space-y-3 overflow-y-auto">
              {group.rows.map(row => (
                <li key={row.inputName} className="min-w-0 break-words border-t border-slate-100 pt-2 first:border-0 first:pt-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="font-medium">{row.label}</span>
                    <code className="text-xs text-slate-500">{row.inputName}</code>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{sourceLabels[row.source][locale]}</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-700">
                    {row.value?.trim() ? row.value : (locale === 'ko' ? '미입력' : 'Not entered')}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                    {row.reason || (locale === 'ko'
                      ? '저장된 제안값이 원하는 시뮬레이션 조건에 맞는지 검토해 주세요.'
                      : 'Review whether this saved proposal matches your simulation.')}
                  </p>
                </li>
              ))}
            </ul>
          </details>
        ))}
        {actionableGroups.length === 0 && <p className="text-xs text-slate-600">
          {locale === 'ko' ? '현재 표시할 추가 확인 항목이 없습니다.' : 'No additional action is listed in the current assessment.'}
        </p>}
      </div>
      {(summary.inactiveCount > 0 || summary.optionalUnsetCount > 0) && <p className="mt-2 text-xs leading-5 text-slate-600">
        {locale === 'ko'
          ? `현재 조건에 사용하지 않는 항목 ${summary.inactiveCount}개 · 비워 둘 수 있는 선택 항목 ${summary.optionalUnsetCount}개 — 추가 입력 대상으로 보지 않습니다.`
          : `${summary.inactiveCount} inactive fields · ${summary.optionalUnsetCount} optional empty fields — no additional input requested.`}
      </p>}
      {summary.unknownCount > 0 && <p className="mt-1 text-xs leading-5 text-slate-600">
        {locale === 'ko'
          ? `상태 정보가 없는 항목 ${summary.unknownCount}개는 누락이나 오류로 판단하지 않습니다.`
          : `${summary.unknownCount} fields have no assessment; they are not classified as missing or invalid.`}
      </p>}
    </section>
  );
}
