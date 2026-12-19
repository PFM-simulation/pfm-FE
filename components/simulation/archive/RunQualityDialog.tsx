'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { saveBlobDownload } from '@/components/pages/simulation/simulation2/workflowHelpers';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import {
  QUALITY_PAGE_SIZE,
  createQualityAssessment,
  downloadQualityText,
  getQualityAssessment,
  listQualityAssessments,
  type Assessment,
  type AssessmentSummary,
  type QualityTarget,
  type QualityGoal,
} from '@/lib/api/resultQualityAssessments';
import { calculateQualityReference, type QualityReference } from '@/lib/api/qualityThermodynamics';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { RunQualityCriteria, readCriteria, type CriteriaInputs } from './RunQualityCriteria';
import { RunQualityFrames, type FrameSelection } from './RunQualityFrames';
import { ResultArchiveDialog } from './ResultArchiveDialog';
import { RunQualityReport, qualityStatusLabel } from './RunQualityReport';

// A baseline is an explicit selection, usable across result/session navigation in this tab.
let pinned: { epoch: number; item: AssessmentSummary } | null = null;
type Props = QualityTarget & {
  getFrames?: () => ResultRenderedFrame[];
  openViewer?: () => void;
  frameSelection?: FrameSelection;
  prepareDraft?: (item: Assessment) => boolean;
  compact?: boolean;
};

export function RunQualityDialog(props: Props) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [openFor, setOpenFor] = useState<{
    epoch: number;
    sessionId: string;
    resultId: string;
    frames: ResultRenderedFrame[];
  } | null>(null);
  const open =
    !!openFor &&
    openFor.epoch === epoch &&
    openFor.resultId === props.resultId &&
    openFor.sessionId === props.sessionId;
  const en = useOptionalLanguage().language === 'en';
  const title = en ? 'Run quality assessment' : '실행 품질 평가';
  return (
    <Dialog
      open={open}
      onOpenChange={(v) =>
        setOpenFor(
          v
            ? {
                epoch,
                sessionId: props.sessionId,
                resultId: props.resultId,
                frames:
                  props
                    .getFrames?.()
                    .filter((f) => f.resultId === props.resultId && f.sourceKind === 'original') ?? [],
              }
            : null
        )
      }
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5 max-sm:min-h-11"
          aria-label={title}
          title={title}
        >
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <span className={props.compact ? 'max-sm:sr-only' : ''}>{title}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {en
              ? 'Review the selected run’s measurements and saved assessments.'
              : '선택한 실행의 원본 측정값과 저장된 평가를 검토합니다.'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <QualityPanel {...props} frames={openFor.frames} epoch={epoch} onClose={() => setOpenFor(null)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function QualityPanel({
  sessionId,
  resultId,
  frames,
  epoch,
  onClose,
  prepareDraft,
  getFrames,
  openViewer,
  frameSelection,
}: Props & { frames: ResultRenderedFrame[]; epoch: number; onClose(): void }) {
  const en = useOptionalLanguage().language === 'en';
  const [items, setItems] = useState<AssessmentSummary[]>([]);
  const [archived, setArchived] = useState<Assessment | null>(null);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [report, setReport] = useState<Assessment | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [criteria, setCriteria] = useState<CriteriaInputs>({});
  const [automaticReference, setAutomaticReference] = useState(true);
  const [reference, setReference] = useState<QualityReference | null>(null);
  const [goal, setGoal] = useState<QualityGoal>('review');
  const [baseline, setBaseline] = useState<AssessmentSummary | null>(() =>
    pinned?.epoch === epoch ? pinned.item : null
  );
  const selectedFrames = frameSelection?.frames ?? frames;
  const [includeFrames, setIncludeFrames] = useState(!!selectedFrames.length);
  const request = useRef<AbortController | null>(null);
  const target = { sessionId, resultId };
  const paired = baseline && baseline.resultId !== resultId ? baseline : null;

  async function perform(task: (signal: AbortSignal, current: () => boolean) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const current = () =>
      request.current === controller && !controller.signal.aborted && getAuthSessionEpoch() === epoch;
    setPending(true);
    setError('');
    try {
      await task(controller.signal, current);
    } catch (cause) {
      if (current())
        setError(cause instanceof Error ? cause.message : en ? 'Please retry.' : '다시 시도해 주세요.');
    } finally {
      if (current()) {
        request.current = null;
        setPending(false);
      }
    }
  }
  async function load() {
    await perform(async (signal, current) => {
      const { items: history, archivedAssessment } = await listQualityAssessments(target, signal);
      if (!current()) return;
      setItems(history);
      setArchived(archivedAssessment);
      setNextPage(history.length === QUALITY_PAGE_SIZE ? history.length : null);
      setReport(null);
      if (history.length) {
        const latest = await getQualityAssessment(history[0], signal);
        if (current()) setReport(latest);
      }
    });
  }
  useEffect(() => {
    void load();
    return () => {
      request.current?.abort();
      request.current = null;
    };
    // The parent mounts a fresh panel for each authorized target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, resultId, epoch]);
  function select(assessmentId: string) {
    const selected = items.find((item) => item.assessmentId === assessmentId);
    if (!selected) return;
    setReport(null);
    void perform(async (signal, current) => {
      const detail = await getQualityAssessment(selected, signal);
      if (current()) setReport(detail);
    });
  }
  function create() {
    void perform(async (signal, current) => {
      const manualInputs = automaticReference
        ? Object.fromEntries(Object.entries(criteria).filter(([key]) => !['expected_phases.value', 'phase_order.value'].includes(key)))
        : criteria;
      const targets = readCriteria(manualInputs, goal, en);
      if (automaticReference) {
        setReference(null);
        const calculation = await calculateQualityReference(target, signal);
        if (!current()) return;
        setReference(calculation);
        if (calculation.scheil.converged) targets.expected_phases = calculation.scheil.expectedPhases;
        else delete targets.expected_phases;
        if (calculation.scheil.phaseOrder) targets.phase_order = calculation.scheil.phaseOrder;
        else delete targets.phase_order;
        setCriteria(previous => ({ ...previous,
          'expected_phases.value': calculation.scheil.expectedPhases.join(', '),
          'phase_order.value': calculation.scheil.phaseOrder?.join(', ') ?? '',
        }));
      }
      const detail = await createQualityAssessment(
        target,
        goal,
        paired,
        signal,
        includeFrames ? selectedFrames : [],
        targets
      );
      if (current()) {
        setReport(detail);
        setItems((history) => [detail, ...history.filter((item) => item.assessmentId !== detail.assessmentId)]);
      }
    });
  }
  function pin(item: AssessmentSummary | null) {
    pinned = item
      ? {
          epoch,
          item: {
            sessionId: item.sessionId,
            resultId: item.resultId,
            assessmentId: item.assessmentId,
            policyVersion: item.policyVersion,
            status: item.status,
            goal: item.goal,
            createdAt: item.createdAt,
          },
        }
      : null;
    setBaseline(pinned?.item ?? null);
  }
  function queueDraft() {
    if (!report || !prepareDraft) return;
    if (prepareDraft(report)) onClose();
    else
      setError(
        en
          ? 'Open the original frame and finish your current chat draft first.'
          : '원본 프레임을 연 뒤 작성 중인 채팅을 정리해 주세요.'
      );
  }
  return (
    <div className="min-w-0 space-y-4" aria-busy={pending}>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">
          {en ? 'Assessment goal' : '평가 목표'}
          <select
            value={goal}
            disabled={pending}
            onChange={(e) => setGoal(e.target.value as QualityGoal)}
            className="min-h-10 rounded border bg-background px-2"
          >
            <option value="review">{en ? 'General review' : '기본 검토'}</option>
            <option value="complete_solidification">{en ? 'Complete solidification' : '완전 응고'}</option>
          </select>
        </label>
        <Button type="button" disabled={pending} onClick={create}>
          {en ? 'Assess this run' : '새 평가 저장'}
        </Button>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={automaticReference} disabled={pending} onChange={event => { setAutomaticReference(event.target.checked); setReference(null); }} />
        {en ? 'Calculate A2/A4 references automatically with PyCalphad and Scheil' : 'PyCalphad 평형·Scheil로 A2·A4 참조 목표 자동 계산'}
      </label>
      <p className="text-xs text-muted-foreground">{en ? 'Saving an assessment first calculates a separate thermodynamic reference from the run input and the currently available selected TDB. This is not proof of PFM physical validity. Calculation failure stops automatic assessment.' : '새 평가 저장 시 실행 입력과 현재 제공되는 선택 TDB로 별도 참조 계산을 합니다. PFM의 물리적 타당성을 보증하지 않으며 계산 실패 시 자동 평가를 중단합니다.'}</p>
      <RunQualityCriteria en={en} goal={goal} value={criteria} onChange={setCriteria} disabled={pending} automated={automaticReference} />
      {reference && <section className="min-w-0 space-y-1 rounded border p-3 text-sm" aria-label="평형·Scheil 참조">
        <p className="break-words">TDB: {reference.database} · {reference.compositionBasis}: {JSON.stringify(reference.compositionPercent)}</p>
        <p className="break-words">{en ? 'Equilibrium phases' : '평형 상'}: {reference.equilibriumPhases.join(', ')}</p>
        <p className="break-words">Scheil: {reference.scheil.converged ? reference.scheil.expectedPhases.join(', ') : (en ? 'Stopping criterion not met — A2/A4 targets withheld' : '종료 기준 미수렴 — A2·A4 자동 목표 보류')}</p>
        <p>{reference.scheil.startTemperatureK} → {reference.scheil.endTemperatureK} K · 초기 ΔT {reference.scheil.stepK} K (적응형) · liquid &lt; {reference.scheil.liquidStopFraction}</p>
        {reference.scheil.converged && !reference.scheil.phaseOrder && <p role="status">{en ? 'Some phases appear at the same temperature step. A4 has no automatic strict order.' : '같은 온도 단계에서 여러 상이 나타났습니다. A4의 엄격한 생성 순서는 자동 지정하지 않습니다.'}</p>}
        <p className="text-xs text-muted-foreground">{en ? 'Assumptions: perfectly mixed liquid, local equilibrium, no solid diffusion.' : '가정: 액상 완전 혼합·고액 계면 국소 평형·고상 확산 없음.'}</p>
        <details><summary>{en ? 'Reference source hashes' : '참조 원문 지문'}</summary><p className="break-all text-xs">Input SHA-256: {reference.inputSha256}<br />TDB SHA-256: {reference.tdbSha256}</p></details>
      </section>}
      {frameSelection && (frames.length > 0 || frameSelection.frames !== null) && (
        <RunQualityFrames opened={frames} selection={frameSelection} en={en} disabled={pending} />
      )}
      {selectedFrames.length > 0 && (
        <label className="flex items-start gap-2 break-words text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={includeFrames}
            disabled={pending}
            onChange={(e) => setIncludeFrames(e.target.checked)}
          />
          {en ? 'Include selected original frames' : '선택한 원본 프레임 포함'} · {selectedFrames.length}
        </label>
      )}
      {baseline && (
        <div className="break-words rounded border p-2 text-sm">
          <p>
            {en ? 'Selected baseline' : '선택한 비교 기준'} · {baseline.resultId} ·{' '}
            {new Date(baseline.createdAt).toLocaleString()}
          </p>
          <p className="text-muted-foreground">
            {paired
              ? en
                ? 'The new assessment will include this comparison.'
                : '새 평가에 이 결과와의 비교가 포함됩니다.'
              : en
                ? 'Open another run in this tab to compare.'
                : '이 탭에서 다른 실행 결과를 열어 비교할 수 있습니다.'}
          </p>
          <button type="button" className="min-h-9 underline" disabled={pending} onClick={() => pin(null)}>
            {en ? 'Clear baseline' : '기준 선택 해제'}
          </button>
        </div>
      )}
      {pending && (
        <p role="status" className="text-sm">
          {en ? 'Loading assessment / calculating reference…' : '평가 조회·평형/Scheil 계산 중…'}
        </p>
      )}
      {error && (
        <div role="alert" className="text-sm text-destructive">
          {error}{' '}
          <button type="button" className="underline" disabled={pending} onClick={() => void load()}>
            {en ? 'Reload history' : '기록 다시 읽기'}
          </button>
        </div>
      )}
      {items.length > 0 && (
        <label className="grid gap-1 text-sm">
          {en ? 'Saved assessments' : '저장된 평가 이력'}
          <select
            value={report?.assessmentId ?? ''}
            disabled={pending}
            onChange={(e) => select(e.target.value)}
            className="min-h-10 w-full rounded border bg-background px-2"
          >
            <option value="" disabled>
              {en ? 'Select assessment' : '평가 선택'}
            </option>
            {items.map((i) => (
              <option key={i.assessmentId} value={i.assessmentId}>
                {new Date(i.createdAt).toLocaleString()} · {qualityStatusLabel(i.status, en)} ·{' '}
                {i.assessmentId.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
      )}
      {nextPage !== null && (
        <button
          className="min-h-10 text-sm underline"
          type="button"
          disabled={pending}
          onClick={() =>
            void perform(async (signal, current) => {
              const page = await listQualityAssessments(target, signal, nextPage);
              if (current()) {
                setItems((rows) => [
                  ...rows,
                  ...page.items.filter((item) => !rows.some((row) => row.assessmentId === item.assessmentId)),
                ]);
                setNextPage(page.items.length === QUALITY_PAGE_SIZE ? nextPage + page.items.length : null);
              }
            })
          }
        >
          {en ? 'Load earlier assessments' : '이전 평가 더 보기'}
        </button>
      )}
      {archived && (
        <details className="rounded border p-3">
          <summary className="cursor-pointer">
            {en ? 'Original assessment from the archive' : '복원한 아카이브의 원본 평가'}
          </summary>
          <p className="my-2 text-xs text-muted-foreground">
            {en ? 'Historical record from the exported simulation' : '내보낼 당시 원본 시뮬레이션의 기록'} ·{' '}
            {archived.resultId}
          </p>
          <RunQualityReport report={archived} />
        </details>
      )}
      {!items.length && !pending && !error && (
        <p className="text-sm text-muted-foreground">
          {en ? 'No assessments saved for this result yet.' : '아직 이 결과에 저장된 평가가 없습니다.'}
        </p>
      )}
      {report && (
        <>
          <RunQualityReport report={report} />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() =>
                void perform(async (signal, current) => {
                  const data = await downloadQualityText(report, signal);
                  if (current()) saveBlobDownload(data, `quality-${report.assessmentId}.txt`);
                })
              }
            >
              {en ? 'Download TXT' : '평가 TXT 받기'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending || baseline?.assessmentId === report.assessmentId}
              onClick={() => pin(report)}
            >
              {en ? 'Use as baseline' : '비교 기준으로 선택'}
            </Button>
            {getFrames && frames.length > 0 && (
              <ResultArchiveDialog
                sessionId={sessionId}
                scopeKey={resultId}
                assessmentId={report.assessmentId}
                getFrame={() => getFrames().find((f) => f.resultId === resultId) ?? null}
              />
            )}
            {openViewer && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => {
                  onClose();
                  openViewer();
                }}
              >
                {en ? 'Open original fields' : '원본 프레임 열기'}
              </Button>
            )}
            {prepareDraft && frames.length > 0 && (
              <Button size="sm" type="button" disabled={pending} onClick={queueDraft}>
                {en ? 'Prepare a follow-up in chat' : '다음 조건 초안 요청 준비'}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
