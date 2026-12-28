import { createChatSession, type ChatSessionDetail } from '@/lib/api/chatSessions';
import { createFeedbackForm, createFeedbackFormRow, getFeedbackForm, listAllFeedbackForms } from '@/lib/api/feedbackForms';
import { getAuthSessionEpoch } from '@/lib/authSessionEvents';
import { isExperimentFolder } from '@/components/pages/simulation/feedback/experimentFolders';
import { validateBoardValues } from '@/components/pages/simulation/feedback/feedbackBoardModel';
import { getExperimentCapabilities } from '@/lib/api/experimentQuality';

export interface SessionCreationResult {
  session: ChatSessionDetail;
  publication: 'skipped' | 'created' | 'unconfirmed' | 'legacy';
}

/** The session survives a publication failure. Retrying the whole operation would duplicate it. */
export async function createNamedChatSession(
  title: string,
  publishExperiment: boolean,
  origin: string,
  isActive: () => boolean,
): Promise<SessionCreationResult | null> {
  const epoch = getAuthSessionEpoch();
  const current = () => isActive() && getAuthSessionEpoch() === epoch;
  if (!current()) return null;
  const session = await createChatSession({ title });
  if (!current()) return null;
  if (!publishExperiment) return { session, publication: 'skipped' };

  try {
    const {automatic, files} = await getExperimentCapabilities();
    if (!current()) return null;
    const forms = await listAllFeedbackForms('experiment');
    if (!current()) return null;
    const existing = forms.find(form => form.name === '실험 게시판' && !isExperimentFolder(form));
    const form = existing ? await getFeedbackForm(existing.formId) : await createFeedbackForm({
      boardKind: 'experiment', name: '실험 게시판', description: '실험 기록과 의견을 공유합니다.',
      allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'],
    });
    if (!current()) return null;
    if (form.boardKind !== 'experiment') throw new Error('실험 게시판을 확인할 수 없습니다.');
    const field = (name: string) => {
      const columns = form.columns.filter(column => column.name.trim() === name && column.dataType === 'text');
      if (columns.length !== 1) throw new Error(`실험 게시판의 ${name} 항목을 확인해 주세요.`);
      return columns[0].columnId;
    };
    const url = new URL('/simulation2', origin);
    url.searchParams.set('session', session.sessionId);
    const values = validateBoardValues(form, {
      [field('제목')]: session.title,
      [field('내용')]: '세션에서 진행하는 실험 기록입니다.\n웹사이트 주소에서 연결된 세션을 열 수 있습니다. 세션과 원본 결과를 보려면 원본 접근 권한이 필요합니다.' +
        (automatic ? '\n이후 완료되는 실행의 품질 평가 보고서와 계면 두께 그래프가 이 게시글에 공유됩니다.' : '') +
        (files ? '\n실행 Input 파일, 통합 CSV와 코드 버전도 자동으로 공유됩니다.' : ''),
      [field('웹사이트 주소')]: url.toString(),
    });
    await createFeedbackFormRow(form.formId, {
      values, ...(automatic ? { linkedSessionId: session.sessionId } : {}), ...(files ? { shareExecutionFiles: true } : {}),
    });
    return current() ? { session, publication: files ? 'created' : 'legacy' } : null;
  } catch {
    // A lost POST response does not prove the post was not stored. Never retry it automatically.
    return current() ? { session, publication: 'unconfirmed' } : null;
  }
}
