import { listAllFeedbackFormRows, type FeedbackForm, type FeedbackFormRow } from '@/lib/api/feedbackForms';

/** A UI issue retains its owning form because row, attachment and comment APIs are form-scoped. */
export interface FeedbackIssue {
  form: FeedbackForm;
  row: FeedbackFormRow;
}

export async function listUnifiedFeedbackIssues(forms: FeedbackForm[]): Promise<FeedbackIssue[]> {
  const groups: FeedbackIssue[][] = [];
  // Bound concurrent collectors when an account can access many forms.
  for (let start = 0; start < forms.length; start += 3) {
    const batch = forms.slice(start, start + 3);
    const rows = await Promise.all(batch.map(form => listAllFeedbackFormRows(form.formId)));
    groups.push(...batch.map((form, index) => rows[index].map(row => {
      if (row.formId !== form.formId) throw new Error('게시글의 게시판 정보가 일치하지 않습니다.');
      return { form, row };
    })));
  }
  return groups.flat().sort((left, right) =>
    Number(right.row.status === 'emergency_error') - Number(left.row.status === 'emergency_error')
    || Date.parse(right.row.createdAt) - Date.parse(left.row.createdAt)
    || left.form.formId.localeCompare(right.form.formId)
    || left.row.rowId.localeCompare(right.row.rowId));
}
