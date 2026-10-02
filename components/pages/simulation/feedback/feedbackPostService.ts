import { createFeedbackFormColumn, getFeedbackForm, type FeedbackForm } from '@/lib/api/feedbackForms';
import { boardPostFields } from './feedbackBoardModel';

/** Prepare the two required post fields only after an explicit create or edit intent. */
export async function prepareFeedbackPostForm(formId: string): Promise<FeedbackForm> {
  let form = await getFeedbackForm(formId);

  if (!boardPostFields(form).title) {
    form = await createFeedbackFormColumn(formId, { name: '제목', dataType: 'text', isRequired: true, displayOrder: -2 });
  }

  if (!boardPostFields(form).content) {
    form = await createFeedbackFormColumn(formId, { name: '내용', dataType: 'text', isRequired: true, displayOrder: -1 });
  }

  return form;
}
