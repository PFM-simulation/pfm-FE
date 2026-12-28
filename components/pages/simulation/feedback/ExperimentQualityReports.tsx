'use client';

import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { RunQualityReportDetails } from '@/components/simulation/run-quality/RunQualityReportDetails';
import { qualityLabels, unsupportedGridMessage } from '@/components/simulation/run-quality/presentation';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { useExperimentQuality } from './useExperimentQuality';

interface ReportProps {formId: string; rowId: string; sessionTitle?: string}

export function ExperimentQualityReports({formId, rowId, sessionTitle}: ReportProps) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  return <Reports key={`${epoch}:${formId}:${rowId}`} formId={formId} rowId={rowId} sessionTitle={sessionTitle} />;
}

function Reports({formId, rowId, sessionTitle}: ReportProps) {
  const [page, setPage] = useState(1);
  const model = useExperimentQuality(formId, rowId, page, sessionTitle);
  const labels = {waiting: '실행 완료 대기', evaluating: '평가 중', completed: '평가 완료', failed: '평가 실패', skipped: '자동 평가 대상 아님'};
  return <section aria-label="연결된 실행의 품질 보고서" className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">연결된 실행의 품질 보고서</h4>
      <Button variant="outline" className="min-h-11" disabled={model.loading} onClick={model.refresh}>보고서 새로고침</Button></div>
    <p className="text-xs text-muted-foreground">실행 완료 후 서버에서 평가한 보고서가 자동으로 반영됩니다. 원본 세션·결과의 접근 권한은 별도로 유지됩니다.</p>
    {model.loading && <p role="status">보고서 확인 중…</p>}
    {model.supported === false && <p role="status">자동 보고서 연동은 API 서버 업데이트 후 사용할 수 있습니다.</p>}
    {model.error != null && <ApiErrorNotice error={model.error} compact />}
    {model.data?.items.length === 0 && <p>아직 연결된 실행 보고서가 없습니다. 자동 연동을 지원하는 서버에서 세션과 함께 생성한 게시글에 반영됩니다.</p>}
    {model.data?.items.map(item => {
      const gridMessage = unsupportedGridMessage(item.analysis);
      const currentGridFailure = item.status === 'failed' && gridMessage;
      return <article key={item.jobId} className="min-w-0 space-y-2 rounded border p-3">
      <h5 className="break-words font-medium">{item.title}</h5>
      <p role="status" className="text-sm">{currentGridFailure ? 'A1 평가 불가 · 2D 전용' : labels[item.status]}{item.status === 'completed' && item.analysis?.report ? ` · ${qualityLabels[item.analysis.report.a1.label]}` : ''}</p>
      {item.filesPublished != null && item.status !== 'skipped' && <p className="text-xs text-muted-foreground">
        {item.filesPublished ? 'Input 파일 · 통합 CSV · 코드 버전 게시 완료' : 'Input 파일 · 통합 CSV · 코드 버전 게시 대기 중'}
      </p>}
      {currentGridFailure ? <p className="text-sm">{gridMessage}</p> : item.message && <p className="text-sm">{item.message}</p>}
      {item.analysis && <details><summary className="min-h-11 cursor-pointer py-3 text-sm">판정 근거와 응고 결과</summary>
        {item.status === 'evaluating' && <p className="mb-2 text-sm">재평가 중입니다. 아래는 이전에 게시된 보고서입니다.</p>}
        {item.analysis.status === 'failed' && !gridMessage && <p className="text-sm">{item.analysis.errorMessage ?? '분석 자료를 확인할 수 없습니다.'}</p>}
        <RunQualityReportDetails state={item.analysis} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" className="min-h-11" disabled={model.downloading !== null} onClick={() => void model.download(item, false)}>공유 보고서 JSON</Button>
          {item.hasGraph && <Button variant="outline" className="min-h-11" disabled={model.downloading !== null} onClick={() => void model.download(item, true)}>계면 두께 그래프 PNG</Button>}
        </div>
      </details>}
    </article>;})}
    {model.data && model.data.total > model.data.size && <nav aria-label="품질 보고서 페이지" className="flex items-center gap-3">
      <Button variant="outline" className="min-h-11" disabled={page === 1 || model.loading} onClick={() => setPage(value => value - 1)}>이전</Button>
      <span>{page} / {Math.ceil(model.data.total / model.data.size)}</span>
      <Button variant="outline" className="min-h-11" disabled={page * model.data.size >= model.data.total || model.loading} onClick={() => setPage(value => value + 1)}>다음</Button>
    </nav>}
  </section>;
}
