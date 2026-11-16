'use client';

import { createContext, useContext } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import type { SimulationDetail } from '@/lib/api/simulations';
import type { ResearchEvidenceReview } from '@/lib/api/researchEvidence';
import { useResearchDraftApplication } from './useResearchDraftApplication';
import { ResearchDraftReviewControls } from './ResearchDraftReviewControls';
import type { ResearchDraftReviewRequest } from '@/lib/api/researchDraftReview';

export interface ResearchDraftActionContext {
  sessionId: string | null;
  currentStateKey: string;
  currentSnapshotFingerprint: string | null;
  blocked: boolean;
  applyingMessageId: string | null;
  acquireLock: (messageId: string) => (() => void) | null;
  onApplied: (detail: SimulationDetail, messageId: string) => void;
  onViewParameters: () => void;
  onPrepare: () => void;
  canPrepare: boolean;
  reviewBlocked: boolean;
  onReview: (request: ResearchDraftReviewRequest) => Promise<void>;
}
export const ResearchDraftActionsContext = createContext<ResearchDraftActionContext | null>(null);

/** Actions use the message's immutable source review and the existing separate preparation workflow. */
export function ResearchDraftActions({ messageId, review }: { messageId: string; review: ResearchEvidenceReview }) {
  const context = useContext(ResearchDraftActionsContext);
  if (!context?.sessionId) return null;
  return <ResearchDraftControls context={context} sessionId={context.sessionId} messageId={messageId} review={review} />;
}

function ResearchDraftControls({ context, sessionId, messageId, review }: {
  context: ResearchDraftActionContext; sessionId: string; messageId: string; review: ResearchEvidenceReview;
}) {
  const { language } = useOptionalLanguage();
  const ko = language === 'ko';
  const blocked = context.blocked || (!!context.applyingMessageId && context.applyingMessageId !== messageId);
  const action = useResearchDraftApplication({ sessionId, messageId,
    sourceSnapshotSha256: review.parameter_snapshot_sha256 ?? null, currentStateKey: context.currentStateKey,
    currentSnapshotFingerprint: context.currentSnapshotFingerprint, blocked, acquireLock: context.acquireLock, onApplied: context.onApplied });
  const draft = action.draft;
  return <section className="space-y-2 border-t pt-3" data-testid="research-draft-actions">
    <p className="font-medium">{ko ? '이 답변의 입력 초안' : 'Input draft from this answer'}</p>
    {action.loading && <p role="status">{ko ? '저장된 초안과 현재 입력 연결 확인 중…' : 'Checking the stored draft and current input…'}</p>}
    {draft?.inputTemplate && <p>{ko ? '템플릿' : 'Template'}: {draft.inputTemplate}</p>}
    {draft?.tdbFile && <p>TDB: {draft.tdbFile}</p>}
    {draft?.status === 'stale' && <p role="status">{ko ? '초안을 만든 이후 입력이나 실행 자산이 바뀌었습니다. 현재 조건으로 새 초안을 생성해 주세요.' : 'Input or runtime assets changed after this draft. Generate a new draft from the current conditions.'}</p>}
    {(draft?.status === 'not_available' || !review.parameter_snapshot_sha256) && <p>{ko ? '적용할 입력과 실행 자산의 연결을 확인한 새 초안이 필요합니다.' : 'A new draft with a verified input and runtime binding is needed for application.'}</p>}
    {draft?.status === 'applied' && <p role="status">{ko ? '이 초안이 저장된 파라미터와 일치합니다. 실행 준비와 시작은 별도 단계입니다.' : 'This draft matches the saved parameters. Preparation and Start remain separate actions.'}</p>}
    {draft?.status === 'available' && <>
      <p>{ko ? '이 답변에 연결된 원본 초안을 파라미터에 반영합니다. 시뮬레이션은 시작하지 않습니다.' : 'Apply the original draft linked to this answer to the parameters. This does not start a simulation.'}</p>
      <Button type="button" size="sm" className="relative min-h-11 w-full whitespace-normal text-xs" disabled={blocked || action.applying} onClick={() => void action.apply()}>{action.applying ? (ko ? '초안 적용 중…' : 'Applying draft…') : (ko ? '파라미터 적용 (실행은 별도)' : 'Apply parameters (Start is separate)')}</Button>
    </>}
    {blocked && draft?.status === 'available' && <p>{ko ? '진행 중인 작업을 마치고 편집 내용을 저장하거나 취소한 뒤 적용할 수 있습니다.' : 'Finish the current operation and save or cancel edits before applying.'}</p>}
    {action.error && <p role="alert">{ko ? '현재 저장 상태를 다시 확인해 주세요. 적용 요청을 자동으로 반복하지 않았습니다.' : 'Check the current saved state again. The application request was not repeated automatically.'}</p>}
    {(action.error || draft?.status === 'stale') && <Button type="button" variant="outline" size="sm" className="relative min-h-11 text-xs" disabled={action.applying || action.loading} onClick={() => void action.load()}>{ko ? '초안 상태 다시 확인' : 'Refresh draft status'}</Button>}
    {draft?.status === 'applied' && <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" className="relative min-h-11 text-xs" onClick={context.onViewParameters}>{ko ? '파라미터 보기' : 'View parameters'}</Button>
      <Button type="button" variant="outline" size="sm" className="relative min-h-11 text-xs" disabled={blocked || !context.canPrepare} onClick={context.onPrepare}>{ko ? '실행 준비 검토' : 'Review execution preparation'}</Button>
    </div>}
    {draft && draft.status !== 'not_available' && review.parameter_snapshot_sha256 && <ResearchDraftReviewControls messageId={messageId} snapshot={review.parameter_snapshot_sha256}
      blocked={context.reviewBlocked || action.applying} onReview={context.onReview} />}
  </section>;
}
