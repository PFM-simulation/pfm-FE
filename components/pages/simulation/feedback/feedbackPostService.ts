import { createFeedbackFormColumn, getFeedbackForm, type FeedbackForm } from '@/lib/api/feedbackForms';
import { boardPostFields } from './feedbackBoardModel';

/** Prepare standard post fields only after an explicit create or edit intent. */
export async function prepareFeedbackPostForm(formId: string): Promise<FeedbackForm> {
  let form = await getFeedbackForm(formId);

  if (!boardPostFields(form).title) {
    form = await createFeedbackFormColumn(formId, { name: '제목', dataType: 'text', isRequired: true, displayOrder: 0 });
  }

  if (!boardPostFields(form).content) {
    form = await createFeedbackFormColumn(formId, { name: '내용', dataType: 'text', isRequired: true, displayOrder: 1 });
  }

  if (!form.columns.some(column => column.dataType === 'file')) {
    const displayOrder = Math.max(1, ...form.columns.map(column => column.displayOrder)) + 1;
    form = await createFeedbackFormColumn(formId, { name: '첨부파일', dataType: 'file', isRequired: false, displayOrder });
  }

  return form;
}
