import { apiRequest } from '@/lib/apiClient';
import type { FeedbackForm, FeedbackFormRow, PaginatedFeedbackResponse } from './feedbackForms';
import type { ViewerSnapshot, ViewerWorkspaceSelection } from './workbenchState';

/** 사용자 클릭으로 만든 개인 보기의 링크와 출처만 실험 게시판에 게시한다. */
export async function publishWorkspaceExperiment(
  snapshot: ViewerSnapshot, selection: ViewerWorkspaceSelection, origin: string, signal: AbortSignal,
): Promise<FeedbackFormRow> {
  let form: FeedbackForm | undefined;
  for (let page = 1; page <= 100; page++) {
    const result = await apiRequest<PaginatedFeedbackResponse<FeedbackForm>>(
      `/api/v1/feedback-forms?boardKind=experiment&page=${page}&size=100`, { signal });
    form = result.items.find(item => item.boardKind === 'experiment' && item.name === '저장한 작업');
    if (form || page * result.size >= result.total) break;
    if (page === 100) throw new Error('실험 게시판 목록이 너무 큽니다. 게시판에서 저장 위치를 확인해 주세요.');
  }
  if (!form) form = await apiRequest<FeedbackForm>('/api/v1/feedback-forms', {
    method: 'POST', signal, body: JSON.stringify({ boardKind: 'experiment', name: '저장한 작업' }),
  });
  const column = (name: string) => {
    const matches = form.columns.filter(item => item.name === name && item.dataType === 'text');
    if (matches.length !== 1) throw new Error(`실험 게시판의 ${name} 항목을 확인해 주세요.`);
    return matches[0].columnId;
  };
  const url = new URL('/simulation2', origin);
  url.searchParams.set('session', selection.sessionId);
  url.searchParams.set('workspaceSnapshot', snapshot.snapshotId);
  // 공개 게시글에는 개인 보기의 링크만 기록한다. 결과 접근 권한을 확대하지 않는다.
  const values = {
    [column('제목')]: snapshot.name,
    [column('내용')]: `저장한 결과 화면과 분석 설정\n세션: ${selection.sessionId}\n실행: ${selection.jobId}\n결과: ${selection.frame.resultId}\n필드: ${selection.frame.fieldName}\n출력: ${selection.frame.outputTimestep}\n저장 시각: ${snapshot.updatedAt}\n\n웹사이트 주소에서 저장한 작업을 열 수 있습니다. 원본 결과의 접근 권한이 필요합니다.`,
    [column('웹사이트 주소')]: url.toString(),
  };
  return apiRequest<FeedbackFormRow>(`/api/v1/feedback-forms/${encodeURIComponent(form.formId)}/rows`, {
    method: 'POST', signal, body: JSON.stringify({ values }),
  });
}
