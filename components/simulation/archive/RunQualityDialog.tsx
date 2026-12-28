'use client';
import { useState, useSyncExternalStore } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import type { Assessment, QualityTarget } from '@/lib/api/resultQualityAssessments';
import type { FrameSelection } from './RunQualityFrames';
import { RunQualityPanel } from '../run-quality/RunQualityPanel';

type Props = QualityTarget & { sessionTitle?: string; getFrames?: () => ResultRenderedFrame[]; openViewer?: () => void;
  frameSelection?: FrameSelection; prepareDraft?: (item: Assessment) => boolean; compact?: boolean };

/** PC·모바일의 명시적 버튼으로 평가를 요청하거나 저장된 보고서를 연다. */
export function RunQualityDialog(props: Props) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [opened, setOpened] = useState<string | null>(null);
  const key = `${epoch}:${props.sessionId}:${props.resultId}`;
  const open = opened === key;
  return <Dialog open={open} onOpenChange={value => setOpened(value ? key : null)}>
    <DialogTrigger asChild><Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5 max-sm:min-h-11" aria-label="실행 품질 평가">
      <ClipboardCheck className="h-4 w-4" aria-hidden="true" /><span className={props.compact ? 'max-sm:sr-only' : ''}>실행 품질 평가</span>
    </Button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto p-4 sm:p-6">
      <DialogHeader><DialogTitle>실행 품질 평가</DialogTitle><DialogDescription>저장된 보고서가 없으면 평가를 시작합니다. A1 계산 품질과 A2·A5 응고 결과를 확인합니다.</DialogDescription></DialogHeader>
      {open && <RunQualityPanel key={key} resultId={props.resultId} sessionTitle={props.sessionTitle} />}
    </DialogContent>
  </Dialog>;
}
