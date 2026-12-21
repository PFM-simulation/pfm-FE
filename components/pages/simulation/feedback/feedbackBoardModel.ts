import type { FeedbackForm, FeedbackFormRow, FeedbackFormColumn } from '@/lib/api/feedbackForms';

export interface FeedbackBoardUser { userId: string; role: string }

export function boardPostNoun(boardKind: FeedbackForm['boardKind']): string {
  return boardKind === 'experiment' ? '실험' : '이슈';
}

export function newPostLabel(boardKind: FeedbackForm['boardKind']): string {
  return boardKind === 'experiment' ? '새 실험' : '새 이슈';
}

/** Older cached responses may lack a name; never expose an ID as a display name. */
export function feedbackAuthorName(author: { authorUserName?: string | null }): string {
  return typeof author.authorUserName === 'string' && author.authorUserName.trim()
    ? author.authorUserName : '이름 미제공';
}

export function orderedBoardColumns(form: FeedbackForm): FeedbackFormColumn[] {
  return [...form.columns].sort((a, b) => a.displayOrder - b.displayOrder || a.columnId.localeCompare(b.columnId));
}

/** The upstream row contract stores post fields by column ID, so resolve the two standard fields from the board schema. */
export function boardPostFields(form: FeedbackForm): { title?: FeedbackFormColumn; content?: FeedbackFormColumn } {
  const columns = orderedBoardColumns(form).filter(column => column.dataType === 'text');
  return {
    title: columns.find(column => /^(제목|title)$/i.test(column.name.trim())),
    content: columns.find(column => /^(내용|content)$/i.test(column.name.trim())),
  };
}

/** File cells retain the server's columnId -> string contract. Never coerce malformed references. */
export function parseFeedbackFileIds(value: string | undefined): string[] {
  if (!value?.trim()) return [];
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || parsed.length > 10 || parsed.some(id => typeof id !== 'string' || !id.trim()) || new Set(parsed).size !== parsed.length) {
    throw new Error('첨부파일 목록 형식이 올바르지 않습니다.');
  }
  return parsed;
}

export function boardPostTitle(form: FeedbackForm, row: FeedbackFormRow): string {
  const { title } = boardPostFields(form);
  return (title && row.values[title.columnId]?.trim()) || '제목 없음';
}

/** Non-file types are display metadata; keep free-form string values exactly as entered. */
export function validateBoardValues(form: FeedbackForm, values: Record<string, string>, requireCodeVersion = false): Record<string, string> {
  const { title, content } = boardPostFields(form);
  if (!title || !content) throw new Error('게시글의 제목과 내용 항목을 준비해 주세요.');
  if (!values[title.columnId]?.trim()) throw new Error('제목을 입력해 주세요.');
  if (!values[content.columnId]?.trim()) throw new Error('내용을 입력해 주세요.');
  if (form.boardKind === 'experiment' && requireCodeVersion) {
    const version = form.columns.find(column => column.name.trim() === '코드 버전' && column.dataType === 'text');
    if (!version) throw new Error('게시판의 코드 버전 항목을 준비하지 못했습니다. 게시판을 새로고침해 주세요.');
    if (!values[version.columnId]?.trim()) throw new Error('해당 실행의 코드 버전을 입력하거나 버전 파일에서 가져와 주세요. 확인할 수 없다면 그 사유를 기록해 주세요.');
  }
  const result: Record<string, string> = {};
  for (const column of form.columns) {
    const value = values[column.columnId] ?? '';
    const hasValue = column.dataType === 'file' ? parseFeedbackFileIds(value).length > 0 : Boolean(value.trim());
    if (column.isRequired && !hasValue) throw new Error(`${column.name} 항목을 입력해 주세요.`);
    result[column.columnId] = value;
  }
  return result;
}
