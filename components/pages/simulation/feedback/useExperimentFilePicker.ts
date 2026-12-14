'use client';

import { useState } from 'react';
import type { FeedbackForm } from '@/lib/api/feedbackForms';
import { FEEDBACK_ATTACHMENT_LIMIT, FEEDBACK_FILE_MAX_BYTES } from '@/lib/api/feedbackDiscussion';
import { boardPostFields, parseFeedbackFileIds } from './feedbackBoardModel';
import { groupExperimentColumns } from './experimentBoardTabs';
import type { useFeedbackEditor } from './useFeedbackEditor';

export function useExperimentFilePicker(form: FeedbackForm, editor: ReturnType<typeof useFeedbackEditor>) {
  const fields = groupExperimentColumns(form).tabs.flatMap(tab => tab.items.flatMap(item =>
    item.column?.dataType === 'file' ? [{ id: item.column.columnId, name: tab.label }] : []));
  const [selected, setSelected] = useState(fields[0]?.id ?? '');
  const [error, setError] = useState('');
  const count = parseFeedbackFileIds(editor.values[selected]).length;
  async function add(files: File[]) {
    if (!files.length || editor.pending || !selected) return;
    const ids = parseFeedbackFileIds(editor.values[selected]);
    if (files.length + count > FEEDBACK_ATTACHMENT_LIMIT) {
      setError(`이 항목에는 최대 ${FEEDBACK_ATTACHMENT_LIMIT - count}개를 더 첨부할 수 있습니다. 선택한 파일 ${files.length}개는 전송하지 않았습니다.`);
      return;
    }
    const invalid = files.find(file => !file.size || file.size > FEEDBACK_FILE_MAX_BYTES);
    if (invalid) {
      setError(`${invalid.name} 파일의 크기를 확인해 주세요. 파일당 1바이트부터 50MiB까지 첨부할 수 있습니다.`);
      return;
    }
    setError('');
    const added = await editor.attachments.upload(files, ids.length);
    if (!added.length) return;
    const { title, content } = boardPostFields(form);
    editor.setValues(current => {
      const values = { ...current, [selected]: JSON.stringify([...ids, ...added]) };
      if (title && !values[title.columnId]) values[title.columnId] = files[0].webkitRelativePath?.split('/')[0] || files[0].name;
      if (content && !values[content.columnId]) values[content.columnId] = files.slice(0, added.length).map(file => file.name).join('\n');
      return values;
    });
  }

  return { fields, selected, error, count, add, select: (id: string) => { setSelected(id); setError(''); } };
}
