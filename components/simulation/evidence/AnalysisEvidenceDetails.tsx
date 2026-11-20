'use client';

import { FileText, ExternalLink } from 'lucide-react';
import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';
import { claimLabels, restrictionLabels, evidenceCount, evidenceNumber, evidenceRegion } from './analysisEvidencePresentation';
import type { EvidenceTab } from './useAnalysisEvidence';
import { researchMetricsForTarget } from '@/lib/api/researchMetrics';
import { ResultQualityDetails } from './ResultQualityDetails';
import { ResearchMetricsDetails } from './ResearchMetricsDetails';

/** Displays only API-authored facts and guide statements; no numerical inference in the view. */
export function AnalysisEvidenceDetails({ source, tab, historical }: { source: AnalysisEvidenceSource; tab: EvidenceTab; historical: boolean }) {
  const mainFile = source.files.find(file => file.file_role.startsWith('p')) ?? source.files[0];
  const guide = source.guideVersion;
  const researchMetrics = researchMetricsForTarget(source.researchMetrics, { result_id: source.resultId, job_id: source.jobId, output_timestep: source.outputTimestep });
  const hasBoundPhaseMetrics = researchMetrics?.status === 'available'
    && source.scope === 'whole_domain' && source.arrayAssociation === 'point'
    && (source.component === 'scalar' || source.component === 0)
    && researchMetrics.data_sources.some(item => item.field_name === source.fieldName
      && item.association === source.arrayAssociation && item.content_version === source.contentVersion
      && item.source_bytes_sha256 === source.sourceBytesSha256);
  return <div className="space-y-4 text-sm" data-testid="analysis-evidence-details">
    {tab === 'source' && <>
      <ResultQualityDetails source={source} />
      {researchMetrics ? <ResearchMetricsDetails label="선택 출력" metrics={researchMetrics} /> : <p className="text-xs text-muted-foreground">이 기록에는 연구 지표가 연결되어 있지 않습니다. 원본 수치의 확인 범위를 참고해 주세요.</p>}
      {hasBoundPhaseMetrics && <div className="space-y-2 border-t pt-4"><h3 className="font-semibold">일반 원본 배열 통계</h3><p className="text-xs leading-5 text-muted-foreground">{researchMetrics?.basis === 'dominant_phase_label_occupancy' ? '위 점유율은 검토된 상 식별번호와 전체 격자 위치를 기준으로 계산했습니다. 위상장 값의 평균과 구분합니다.' : '위 상별 연구 지표는 검토된 솔버 정의와 같은 출력의 전체 상 배열로 별도 검증했습니다.'} 아래는 선택 배열의 원본 통계이며 단위·분류는 기존 메타데이터 기준입니다.</p></div>}
      <section className="overflow-hidden rounded-lg border"><div className="flex gap-2 border-b bg-muted/40 p-3"><FileText className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" /><div className="min-w-0"><strong className="block break-all text-sm">{mainFile?.filename ?? '원본 파일'}</strong><span className="text-xs text-muted-foreground">{historical ? '작성 당시 파일 목록' : '분석한 원본'} · 총 {source.files.length}개</span></div></div>
        <dl className="grid grid-cols-2 gap-4 p-3 text-xs"><div><dt className="text-muted-foreground">필드 / 배열</dt><dd className="mt-1 break-all">{source.fieldName} / {source.arrayAssociation === 'point' ? '격자점 값' : '셀 값'}</dd></div><div><dt className="text-muted-foreground">출력 번호</dt><dd className="mt-1">{source.outputTimestep}</dd></div><div><dt className="text-muted-foreground">선택 성분</dt><dd className="mt-1">{source.component === 'scalar' ? '단일 성분' : source.component === 'magnitude' ? '벡터 크기' : `${source.component} (0부터 시작)`}</dd></div><div><dt className="text-muted-foreground">분석 영역</dt><dd className="mt-1">{evidenceRegion(source)} · {source.dimension}차원</dd></div><div className="col-span-2"><dt className="text-muted-foreground">원본 시간값</dt><dd className="mt-1">{source.physicalTime === null ? '미확인' : evidenceNumber(source.physicalTime)} <span className="text-muted-foreground">· {source.physicalTimeUnit ?? '시간 단위 확인 필요'}</span></dd></div></dl>
      </section>
      <div><p className="mb-2 text-xs text-muted-foreground">원본 값 · {source.fieldUnit ?? '물리 단위 확인 필요'}</p><div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-3">{([['최솟값', source.statistics.minimum], ['최댓값', source.statistics.maximum], ['표본 평균', source.statistics.mean]] as const).map(([label, value]) => <div key={label} className="min-w-0 rounded-lg bg-muted/50 p-2.5"><span className="block text-[11px] text-muted-foreground">{label}</span><strong className="mt-1 block break-all text-xs tabular-nums">{evidenceNumber(value)}</strong></div>)}</div></div>
      <p className="text-xs leading-5 text-muted-foreground">표시용 축소 데이터가 아닌 원본의 선택 영역에서 계산한 수치입니다.</p>
      <dl className="space-y-2 text-xs">{([['선택한 표본',source.coverage.selectedCount],['계산에 사용한 유효 표본',source.coverage.validCount],['유한하지 않은 값',source.coverage.nonfiniteCount]] as const).map(([label,value])=><div key={label} className="flex flex-wrap justify-between gap-2"><dt>{label}</dt><dd className="font-medium">{evidenceCount(value)}개</dd></div>)}</dl>
      <div className="border-l-2 border-amber-500 bg-amber-50/70 p-3 text-xs leading-5 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100"><strong className="block">물리적 해석의 확인 범위</strong>{hasBoundPhaseMetrics ? '일반 배열 메타데이터의 해석 범위를 안내합니다. 상별 연구 지표의 계산 기준과 검증 근거는 위에서 확인하고, 결정립 크기·응고 방향 등의 해석 조건은 계산·해석 탭을 참고해 주세요.' : source.semanticAuthority === 'producer_verified' ? '등록된 변수 정의와 아래 계산 조건을 함께 확인해 주세요.' : '출력 변수의 물리 의미가 검증된 상태는 아닙니다. 상분율·결정립 크기·응고 방향을 해석하려면 계산·해석 탭의 조건을 확인해 주세요.'}{!source.fieldUnit && ' wt%·at%로 환산하지 않은 원본 값입니다.'}</div>
      <details className="border-t pt-3 text-xs"><summary className="cursor-pointer text-muted-foreground">원본 식별 정보와 범위</summary><dl className="mt-3 space-y-2 break-all"><dt>Result</dt><dd>{source.resultId}</dd><dt>Job</dt><dd>{source.jobId}</dd><dt>원본 버전</dt><dd>{source.contentVersion}</dd><dt>계산 원본 SHA-256</dt><dd>{source.sourceBytesSha256}</dd><dt>좌표 범위 · {source.coordinateUnit ?? '단위 미확인'}</dt><dd>{source.bounds.map(evidenceNumber).join(', ')}</dd><dt>중복 / 숨긴 표본 ({source.coverage.ghostCountsScope === 'whole_grid' ? '전체 격자 기준' : source.coverage.ghostCountsScope})</dt><dd>{evidenceCount(source.coverage.duplicateCount)} / {evidenceCount(source.coverage.hiddenCount)}개</dd></dl></details>
    </>}
    {tab === 'method' && <>
      <section className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">E1 · 수치 계산 기준</h3><p className="rounded bg-muted/50 p-3 text-center text-sm">표본 평균이 계산된 경우: 유효 표본 값 합 ÷ 유효 표본 수</p><p className="text-xs leading-6">유효 표본 {evidenceCount(source.coverage.validCount)}개 · 표본 평균 {evidenceNumber(source.statistics.mean)}<br />{source.arrayAssociation === 'point' ? '격자점의 산술 평균입니다. 면적·체적 가중 평균과 구분합니다.' : '셀 표본의 산술 평균입니다. 셀 크기를 반영한 공간 평균과 구분합니다.'}</p>{source.statistics.spatialMean !== null && <p className="text-xs">별도로 계산된 공간 가중 평균: {evidenceNumber(source.statistics.spatialMean)}</p>}</section>
      <section className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">E2 · 근거로 확인할 수 있는 범위</h3>{source.admittedClaims.length ? <ul className="space-y-2 text-xs">{source.admittedClaims.map(claim=><li key={claim}>{claimLabels[claim] ?? claim}</li>)}</ul> : <p className="text-xs text-muted-foreground">이 기록에는 세부 주장별 가이드 연결이 없습니다. 원본 수치와 단위 확인 범위를 참고해 주세요.</p>}</section>
      {!!source.restrictedClaims.length && <section className="rounded-lg border p-4"><h3 className="mb-3 font-semibold">추가 확인이 필요한 해석</h3><ul className="divide-y">{source.restrictedClaims.map(item=><li className="py-3 text-xs" key={item.id}><strong className="block">{claimLabels[item.id] ?? item.id}</strong><p className="mt-1 leading-5 text-muted-foreground">{restrictionLabels[item.reason] ?? item.reason}</p></li>)}</ul></section>}
      <details className="text-xs"><summary className="cursor-pointer text-muted-foreground">가이드 원문 코드와 근거 연결</summary><pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded border p-3">{JSON.stringify({ guideVersion: guide, claimEvidence: source.claimEvidence, limitations: source.limitations, qualifiers: source.qualifiers }, null, 2)}</pre></details>
    </>}
    {tab === 'reference' && <>
      <section className="rounded-lg border p-4"><span className="text-xs text-muted-foreground">파일·배열 형식 참고</span><h3 className="my-2 font-semibold">VTK XML 파일 형식</h3><p className="mb-3 text-xs leading-6 text-muted-foreground">PVTR/VTR 파일과 격자점·셀 배열의 구조를 설명하는 공식 문서입니다.</p><a href="https://docs.vtk.org/en/latest/vtk_file_formats/vtkxml_file_format.html" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary underline">공식 문서 열기 <ExternalLink className="h-3 w-3" aria-hidden="true" /></a></section>
      <p className="border-l-2 border-amber-500 bg-amber-50/60 p-3 text-xs leading-6 dark:bg-amber-950/30">이 문서는 파일 형식의 근거입니다. 특정 합금의 물성·상분율·응고 방향을 검증하는 실험 근거와는 용도가 다릅니다.</p>
      <section className="rounded-lg border p-4"><h3 className="font-semibold">선택 프레임 분석 가이드</h3><p className="mt-2 text-xs text-muted-foreground">{guide ? `버전 ${guide}` : '이 기록에는 가이드 버전이 연결되지 않았습니다.'}</p><p className="mt-2 text-xs leading-6">이 답변에 적용된 해석 범위와 추가 확인 조건은 계산·해석 탭에서 확인할 수 있습니다.</p></section>
    </>}
  </div>;
}
