import type { FeedbackForm, FeedbackFormColumn } from '@/lib/api/feedbackForms';
import { boardPostFields, orderedBoardColumns } from './feedbackBoardModel';

/** 실험 게시판 표준 항목 이름(API 9.1.0 계약)을 탭으로 묶는다. 이름이 곧 분류 기준이다. */
export const EXPERIMENT_BOARD_TABS = [
  { id: 'attachment', label: '첨부파일', items: [{ name: '첨부파일', label: '결과 PPT' }] },
  { id: 'input', label: 'Input', items: [{ name: 'Input 파일', label: 'Input 파일' }] },
  { id: 'csv', label: 'CSV', items: [{ name: 'CSV 파일', label: 'CSV 파일' }] },
  { id: 'path', label: '경로·링크', items: [{ name: '디렉터리 경로', label: '디렉터리 경로' }, { name: '웹사이트 주소', label: '웹사이트 주소' }] },
  { id: 'paper', label: '논문', items: [{ name: '논문 PDF', label: '논문 PDF' }] },
  { id: 'quality', label: '품질 평가', items: [{ name: '품질 평가 보고서', label: 'Quality_Report.txt' }] },
  { id: 'version', label: '버전 정보', items: [{ name: '코드 버전', label: '코드 버전' }] },
] as const;

export type ExperimentBoardTabId = typeof EXPERIMENT_BOARD_TABS[number]['id'];

export interface ExperimentTabItem { label: string; column: FeedbackFormColumn | null }
export interface ExperimentTabGroup { id: ExperimentBoardTabId; label: string; items: ExperimentTabItem[] }

export function isExperimentBoard(form: FeedbackForm): boolean {
  return form.boardKind === 'experiment';
}

/**
 * 제목·내용을 뺀 항목을 7개 탭으로 나눈다. 아직 서버에 없는 항목은 column=null로 남겨 빈 상태를 보여 주고,
 * 표준 이름이 아닌 항목(관리자가 추가한 항목 등)은 `others`로 돌려 기존 방식으로 표시한다.
 */
export function groupExperimentColumns(form: FeedbackForm): { tabs: ExperimentTabGroup[]; others: FeedbackFormColumn[] } {
  const { title, content } = boardPostFields(form);
  const columns = orderedBoardColumns(form).filter(column => column.columnId !== title?.columnId && column.columnId !== content?.columnId);
  const byName = new Map<string, FeedbackFormColumn>();
  for (const column of columns) if (!byName.has(column.name.trim())) byName.set(column.name.trim(), column);
  const used = new Set<string>();
  const tabs = EXPERIMENT_BOARD_TABS.map(tab => ({
    id: tab.id,
    label: tab.label,
    items: tab.items.map(item => {
      const column = byName.get(item.name) ?? null;
      if (column) used.add(column.columnId);
      return { label: item.label, column };
    }),
  }));
  return { tabs, others: columns.filter(column => !used.has(column.columnId)) };
}

/** 웹사이트 주소는 http(s) 주소일 때만 링크로 연다. 다른 형식은 글자 그대로 보여 준다. */
export function safeExternalUrl(value: string | undefined): string | null {
  const text = value?.trim();
  if (!text || !/^https?:\/\//i.test(text)) return null;
  try { return new URL(text).toString(); } catch { return null; }
}
