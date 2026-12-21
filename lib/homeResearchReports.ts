import type { PublicationPopupViewModel } from '@/lib/cmsPublicationPopups';

export interface HomeResearchPopup extends Omit<PublicationPopupViewModel, 'id'> {
  id: number | string;
  kind: 'publication' | 'report';
}

/** Local reports use a separate identity namespace from numeric CMS record IDs. */
export const HOME_RESEARCH_REPORTS: HomeResearchPopup[] = [{
  id: 'local-research:qwen4-subagent-20261220',
  title: '로컬 Qwen4 서브에이전트 시험',
  imageUrl: '/research/qwen4-local-subagent/first-screen.png',
  linkUrl: '/research/qwen4-local-subagent/index.html',
  createdAt: '2026-12-20',
  revision: '2026-12-22-v1',
  journal: null,
  year: 2026,
  summary: 'M5 Max 128GB 맥북프로에서 Qwen4-35B-A3B를 Claude의 서브에이전트로 시험한 결과입니다. 코딩·연구 계산·문서 추출 성능을 비교합니다.',
  kind: 'report',
}];

/** Keep the supplied report first without changing CMS order, links, or metadata. */
export function prependHomeResearchReports(publications: PublicationPopupViewModel[]): HomeResearchPopup[] {
  return [...HOME_RESEARCH_REPORTS, ...publications.map(publication => ({ ...publication, kind: 'publication' as const }))];
}
