import type { FeedbackForm, FeedbackFormRow, FeedbackFormColumn } from '@/lib/api/feedbackForms';

export interface FeedbackBoardUser { userId: string; role: string }

/** Older cached responses may lack a name; never expose an ID as a display name. */
export function feedbackAuthorName(author: { authorUserName?: string | null }): string {
  return typeof author.authorUserName === 'string' && author.authorUserName.trim()
    ? author.authorUserName : '이름 미제공';
}

export function orderedBoardColumns(form: FeedbackForm): FeedbackFormColumn[] {
  return [...form.columns].sort((a, b) => a.displayOrder - b.displayOrder || a.columnId.localeCompare(b.columnId));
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
  const columns = orderedBoardColumns(form).filter(column => column.dataType !== 'file');
  const titleColumn = columns.find(column => /^(제목|title)$/i.test(column.name.trim()));
  return (titleColumn && row.values[titleColumn.columnId]?.trim())
    || columns.map(column => row.values[column.columnId]?.trim()).find(Boolean)
    || '첨부된 연구 기록';
}

/** Non-file types are display metadata; keep free-form string values exactly as entered. */
export function validateBoardValues(form: FeedbackForm, values: Record<string, string>): Record<string, string> {
  if (!form.columns.length) throw new Error('관리자가 먼저 게시글 입력 항목을 추가해야 합니다.');
  const result: Record<string, string> = {};
  for (const column of form.columns) {
    const value = values[column.columnId] ?? '';
    const hasValue = column.dataType === 'file' ? parseFeedbackFileIds(value).length > 0 : Boolean(value.trim());
    if (column.isRequired && !hasValue) throw new Error(`${column.name} 항목을 입력해 주세요.`);
    result[column.columnId] = value;
  }
  return result;
}
