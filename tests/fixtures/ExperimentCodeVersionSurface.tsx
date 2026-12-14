import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FeedbackEditor } from '@/components/pages/simulation/feedback/FeedbackEditor';
import { ExperimentPostTabs } from '@/components/pages/simulation/feedback/ExperimentPostTabs';
import { getFeedbackForm, listAllFeedbackFormRows, type FeedbackForm, type FeedbackFormRow } from '@/lib/api/feedbackForms';

/** 실제 작성기·API 어댑터·상세 탭을 사용하는 격리 브라우저 검증 화면이다. */
function Surface() {
  const [form, setForm] = useState<FeedbackForm | null>(null);
  const [row, setRow] = useState<FeedbackFormRow | null>(null);
  const [editing, setEditing] = useState(true);
  useEffect(() => { void getFeedbackForm('version-board').then(setForm); }, []);
  if (!form) return <p>불러오는 중</p>;
  return <main className="min-w-0 p-3">
    {editing ? <FeedbackEditor form={form} target={{ kind: 'post', ...(row ? { row } : {}) }}
      onSaved={() => { void listAllFeedbackFormRows(form.formId).then(rows => { setRow(rows[0]); setEditing(false); }); }}
      onClose={() => setEditing(false)} /> : row && <>
      <button type="button" onClick={() => setEditing(true)}>기록 수정</button>
      <ExperimentPostTabs form={form} row={row} renderFiles={() => null} />
    </>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<Surface />);
