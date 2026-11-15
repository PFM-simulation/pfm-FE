'use client';

import { useState, useSyncExternalStore } from 'react';
import { BookImage } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { safeLiteratureUrl, type ComparisonImageUpload } from '@/lib/api/literatureComparison';
import { useLiteratureComparison } from './useLiteratureComparison';
import { LiteratureImageView } from './LiteratureImageView';
import { LiteratureImageUpload } from './LiteratureImageUpload';
import { ORIGINAL_IMAGE_TRANSFORM } from './literatureImageTransform';

export type SimulationAppearanceCapture = () => Promise<Extract<ComparisonImageUpload, { kind: 'simulation' }>>;

interface LiteratureComparisonProps {
  resultId: string;
  canCapture: boolean;
  capture: SimulationAppearanceCapture;
  compact?: boolean | null;
}

function LiteratureComparisonPanel({ resultId, canCapture, capture }: LiteratureComparisonProps) {
  const { language } = useOptionalLanguage();
  const english = language === 'en';
  const model = useLiteratureComparison(resultId);
  const simulation = model.images.find(image => image.assetId === model.selection.simulationImageId);
  const literature = model.images.find(image => image.assetId === model.selection.literatureImageId);
  const sourceLink = safeLiteratureUrl(literature?.source?.url);
  const simulationLabel = english ? 'Simulation appearance' : '시뮬레이션 화면';
  const literatureLabel = english ? 'Literature image' : '문헌 이미지';

  return <div className="min-w-0 space-y-4" data-testid="literature-comparison-panel">
    <p className="rounded bg-muted p-3 text-sm">{english
      ? 'Qualitative image comparison. Material, process, observation stage and scale may differ. Alignment alone does not validate a simulation or measure a phase fraction.'
      : '정성적 이미지 비교입니다. 재료·공정·관찰 단계·축척이 다를 수 있으며, 모양 정렬만으로 시뮬레이션의 타당성이나 상분율을 판정하지 않습니다.'}</p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={!canCapture || model.busy || !model.workspace} onClick={() => void model.upload(async () => capture())}>{english ? 'Capture current simulation view' : '현재 시뮬레이션 화면 저장'}</Button>
      <Button variant="outline" disabled={model.busy} onClick={() => void model.reload()}>{english ? 'Reload saved comparison' : '저장한 비교 다시 확인'}</Button>
    </div>
    {!canCapture && <p className="text-xs text-muted-foreground">{english ? 'Load a complete original field or supported rP2 overlay to capture a new view. Saved comparisons remain available.' : '원본 필드 또는 지원하는 rP2 표시를 완전히 불러온 뒤 새 화면을 저장할 수 있습니다. 저장한 비교는 계속 열람할 수 있습니다.'}</p>}
    {model.busy && <p role="status" className="text-sm">{english ? 'Checking comparison data…' : '비교 자료 확인 중…'}</p>}
    {model.error && <p role="alert" className="break-words rounded border p-3 text-sm">{model.error}</p>}
    <LiteratureImageUpload disabled={model.busy || !model.workspace} upload={model.upload} />
    <div className="grid min-w-0 gap-3 md:grid-cols-2">
      {(['simulation', 'literature'] as const).map(kind => <label key={kind} className="min-w-0 text-sm">{kind === 'simulation' ? simulationLabel : literatureLabel}
        <select aria-label={`${kind === 'simulation' ? simulationLabel : literatureLabel} ${english ? 'selection' : '선택'}`} className="mt-1 h-10 w-full min-w-0 rounded border px-2" disabled={model.busy}
          value={kind === 'simulation' ? model.selection.simulationImageId : model.selection.literatureImageId}
          onChange={event => model.edit(selection => ({ ...selection, ...(kind === 'simulation'
            ? { simulationImageId: event.target.value, simulationView: structuredClone(ORIGINAL_IMAGE_TRANSFORM) }
            : { literatureImageId: event.target.value, literatureView: structuredClone(ORIGINAL_IMAGE_TRANSFORM) }) }))}>
          <option value="">{english ? 'Select a saved original' : '저장된 원본 선택'}</option>
          {model.images.filter(image => image.kind === kind).map(image => <option key={image.assetId} value={image.assetId}>{image.source?.title ?? `${image.capture?.frame.fieldName} · ${image.capture?.frame.outputTimestep}`} · {image.createdAt.slice(0, 16)}</option>)}
        </select>
      </label>)}
    </div>
    {model.workspace && ['stale', 'unavailable'].includes(model.workspace.status) && <p role="status" className="rounded border p-3 text-sm">{model.workspace.message || (english ? 'The saved source requires rechecking. Historical images remain display evidence; capture the current source to update the comparison.' : '저장된 출력 연결 확인이 필요합니다. 이전 이미지는 화면 기록이며, 현재 출력을 다시 저장해 비교를 갱신할 수 있습니다.')}</p>}
    {simulation?.capture && <p className="break-words text-xs">{english ? 'Captured output' : '저장한 출력'}: {simulation.capture.frame.fieldName} · {simulation.capture.frame.outputTimestep}
      {simulation.capture.overlay && <> · {english ? 'Black rP2 display mask' : '검정 rP2 표시 마스크'} &gt; {simulation.capture.overlay.threshold}. {english ? 'The mask is not a compound fraction.' : '표시 마스크는 화합물 분율을 뜻하지 않습니다.'}</>}
    </p>}
    <div className="grid min-w-0 items-start gap-3 md:grid-cols-2">
      {simulation && <LiteratureImageView image={simulation} label={simulationLabel} view={model.selection.simulationView} disabled={model.busy} onChange={view => model.edit(selection => ({ ...selection, simulationView: view }))} />}
      {literature && <LiteratureImageView image={literature} label={literatureLabel} view={model.selection.literatureView} disabled={model.busy} onChange={view => model.edit(selection => ({ ...selection, literatureView: view }))} />}
    </div>
    {literature?.source && <section className="space-y-2 rounded border p-3 text-sm" aria-label={english ? 'Literature source' : '문헌 출처'}>
      <h3 className="break-words font-semibold">{literature.source.title}</h3>
      {sourceLink && <a className="block break-all underline" href={sourceLink} target="_blank" rel="noopener noreferrer">{sourceLink}</a>}
      {literature.source.doi && <p className="break-all">DOI: {literature.source.doi}</p>}
      {literature.source.figure && <p>{english ? 'Figure' : '그림'}: {literature.source.figure}</p>}
      {literature.source.conditions && <p className="break-words">{literature.source.conditions}</p>}
      {literature.source.scaleBar && <p>{english ? 'User-recorded scale bar' : '사용자가 기록한 축척 막대'}: {literature.source.scaleBar.length} {literature.source.scaleBar.unit}
        {literature.source.scaleBar.pixels != null ? ` / ${literature.source.scaleBar.pixels} px` : ''}</p>}
      <p className="text-xs text-muted-foreground">{english ? 'Attribution and scale were supplied by the user. These are not independently verified measurements.' : '출처와 축척은 사용자가 기록한 자료이며 독립 검증된 측정값은 아닙니다.'}</p>
    </section>}
    {(simulation || literature) && <details className="text-xs"><summary className="cursor-pointer">{english ? 'Saved image and output identities' : '저장 이미지와 출력 식별 정보'}</summary>
      <div className="mt-2 space-y-3 break-all">{[simulation, literature].filter(image => !!image).map(image => <dl key={image.assetId} className="space-y-1 rounded border p-3">
        <dt>{image.kind === 'simulation' ? simulationLabel : literatureLabel} · SHA-256</dt><dd>{image.sha256}</dd>
        <dt>Result / Image</dt><dd>{image.resultId} / {image.assetId}</dd>
        {image.capture && <><dt>{english ? 'Original field version' : '원본 필드 버전'}</dt><dd>{image.capture.frame.expectedContentVersion}</dd>
          {image.capture.overlay && <><dt>rP2 {english ? 'version' : '버전'}</dt><dd>{image.capture.overlay.contentVersion}</dd></>}
        </>}
      </dl>)}</div>
    </details>}
    <label className="block text-sm">{english ? 'Comparison scope and condition differences' : '비교 범위와 조건 차이'}
      <textarea aria-label={english ? 'Comparison scope and condition differences' : '비교 범위와 조건 차이'} value={model.selection.conditionNote ?? ''} maxLength={2000} rows={3} disabled={model.busy} className="mt-1 block w-full rounded border p-2"
        onChange={event => model.edit(selection => ({ ...selection, conditionNote: event.target.value }))} />
    </label>
    <div className="flex flex-wrap items-center gap-3"><Button disabled={model.busy || !model.workspace || !simulation || !literature} onClick={() => void model.save()}>{english ? 'Save comparison alignment' : '비교 정렬 저장'}</Button>
      {model.saved && <p role="status" className="text-sm">{english ? 'Comparison saved. Reopening restores the originals and alignment.' : '비교를 저장했습니다. 다시 열면 원본과 정렬 상태를 복원합니다.'}</p>}
    </div>
  </div>;
}

/** Open/close and account boundaries mount fresh state, keeping private image blobs scoped to this dialog. */
export function LiteratureComparisonDialog(props: LiteratureComparisonProps) {
  const { language } = useOptionalLanguage();
  const english = language === 'en';
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [opened, setOpened] = useState<{ epoch: number; resultId: string } | null>(null);
  const open = opened?.epoch === epoch && opened.resultId === props.resultId;
  const title = english ? 'Literature image comparison' : '문헌 이미지 비교';

  return <Dialog open={open} onOpenChange={value => setOpened(value ? { epoch, resultId: props.resultId } : null)}>
    <Button aria-label={title} title={title} variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => setOpened({ epoch, resultId: props.resultId })}>
      <BookImage aria-hidden="true" className="h-4 w-4" />{!props.compact && <span>{title}</span>}
    </Button>
    <DialogContent className="max-h-[94dvh] w-[calc(100%-1rem)] max-w-6xl overflow-y-auto p-3 sm:p-6">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{english ? 'Keep original images and compare selected regions with explicit source and conditions.' : '원본을 보존하며 출처와 조건을 함께 기록하고 선택한 영역을 비교합니다.'}</DialogDescription></DialogHeader>
      {open && <LiteratureComparisonPanel {...props} />}
    </DialogContent>
  </Dialog>;
}
