'use client';

import { useRef, useState } from 'react';
import { updateFeedbackForm, createFeedbackFormColumn, updateFeedbackFormColumn, deleteFeedbackFormColumn,
  type FeedbackForm, type FeedbackAllowedRole, type CreateFeedbackFormColumnBody } from '@/lib/api/feedbackForms';
import { createFeedbackFolderForm } from '@/lib/api/feedbackFolders';
import type { FeedbackBoardUser } from './feedbackBoardModel';

/** Board settings only save requested fields; the first post write prepares standard title/content columns. */
export function useFeedbackBoardManager(initial: FeedbackForm | null, user: FeedbackBoardUser, onSaved: (id: string) => void, folderId: string) {
  const [form, setForm] = useState(initial);
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [roles, setRoles] = useState<FeedbackAllowedRole[]>(initial?.allowedRoles.filter(role => role !== 'USER') ?? ['ADMIN', 'KMU_CMSL']);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const run = async (action: () => Promise<void>): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true; setPending(true); setError(null);
    try { await action(); return true; }
    catch (failure) { setError(failure); return false; }
    finally { busy.current = false; setPending(false); }
  };
  const save = () => run(async () => {
    if (!name.trim() || !roles.includes(user.role.toUpperCase() as FeedbackAllowedRole)) throw new Error('게시판 이름과 본인 역할을 포함한 접근 권한을 선택해 주세요.');
    const body = { name: name.trim(), description: description.trim() || null, allowedRoles: roles };
    if (!form && !folderId) throw new Error('게시판을 추가할 폴더를 선택해 주세요.');
    const saved = form ? await updateFeedbackForm(form.formId, body) : await createFeedbackFolderForm(folderId, body);
    setForm(saved); onSaved(saved.formId);
  });
  const saveColumn = (id: string | null, body: CreateFeedbackFormColumnBody) => run(async () => {
    if (!form || !body.name.trim()) throw new Error('입력 항목 이름을 입력해 주세요.');
    setForm(id ? await updateFeedbackFormColumn(form.formId, id, body) : await createFeedbackFormColumn(form.formId, body));
  });
  const deleteColumn = (id: string) => run(async () => {
    if (!form) return;
    await deleteFeedbackFormColumn(form.formId, id);
    setForm({ ...form, columns: form.columns.filter(column => column.columnId !== id) });
  });
  return { form, name, setName, description, setDescription, roles, setRoles, pending, error, save, saveColumn, deleteColumn };
}
