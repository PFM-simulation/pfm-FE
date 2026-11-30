'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useIdeConnection } from './useIdeConnection';
import type { IdeConnectionDto } from '@/lib/api/pfmIde';

export function PfmIdePage() {
  const { t } = useLanguage();
  const connection = useIdeConnection();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Omit<IdeConnectionDto, 'configured'> | null>(null);
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (!connection.profile) return;
    const { configured: _configured, ...values } = connection.profile;
    void _configured;
    setDraft(values);
    setEditing(!connection.profile.configured);
  }, [connection.profile]);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft) void connection.save(draft);
  };

  const connect = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submittedPassword = password;
    setPassword('');
    void connection.connect(submittedPassword);
  };

  const toggleEdit = () => {
    if (connection.profile) {
      const { configured: _configured, ...values } = connection.profile;
      void _configured;
      setDraft(values);
    }
    setEditing((value) => !value);
  };

  return (
    <main className="min-h-[calc(100vh-64px)] bg-slate-50 px-3 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-2xl rounded-xl border bg-white p-5 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-blue-700">PFM Tools</p>
        <h1 className="mt-1 text-3xl font-bold">PFM IDE</h1>
        <p className="mt-2 text-sm text-slate-600">{t('pfmIde.description')}</p>
        {connection.error && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{connection.error}</p>}
        {connection.attempt?.connected && <p role="status" className="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-800">{t('pfmIde.success')}</p>}
        {connection.loading && <p role="status" className="mt-5 text-sm">{t('pfmIde.loading')}</p>}
        {!connection.loading && !connection.profile && <button type="button" className="mt-4 min-h-11 rounded-md border px-4" onClick={() => window.location.reload()}>{t('pfmIde.retry')}</button>}
        {!connection.loading && connection.profile && draft && (
          <>
            <div className="mt-6 flex items-center justify-between gap-3">
              <h2 className="font-semibold">{t('pfmIde.connection')}</h2>
              {connection.profile.configured && <button type="button" className="min-h-11 rounded-md border px-3 text-sm" onClick={toggleEdit}>{editing ? t('pfmIde.cancelEdit') : t('pfmIde.editConnection')}</button>}
            </div>
            {editing ? (
              <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-sm">{t('pfmIde.targetHost')}<input required readOnly className="mt-1 min-h-11 w-full rounded-md border bg-slate-50 px-3" value={draft.targetHost} /></label>
                <label className="text-sm">{t('pfmIde.targetUsername')}<input required autoComplete="username" className="mt-1 min-h-11 w-full rounded-md border px-3" value={draft.targetUsername} onChange={(event) => setDraft({ ...draft, targetUsername: event.target.value })} /></label>
                <label className="text-sm sm:col-span-2">{t('pfmIde.startDirectory')}<input required className="mt-1 min-h-11 w-full rounded-md border px-3" value={draft.startDirectory} onChange={(event) => setDraft({ ...draft, startDirectory: event.target.value })} /></label>
                <button type="submit" disabled={connection.pending} className="min-h-11 rounded-md bg-blue-700 px-4 text-sm font-medium text-white disabled:opacity-50 sm:col-span-2">{t('pfmIde.saveConnection')}</button>
              </form>
            ) : (
              <>
                <p className="mt-2 break-all text-sm text-slate-600">{connection.profile.targetUsername}@{connection.profile.targetHost} · {connection.profile.startDirectory}</p>
                <form onSubmit={connect} autoComplete="off" className="mt-5 grid gap-3">
                  <label className="text-sm">{t('pfmIde.targetPassword')}<input type="password" required autoComplete="new-password" className="mt-1 min-h-11 w-full rounded-md border px-3" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                  <p className="text-xs text-slate-500">{t('pfmIde.passwordHint')}</p>
                  <button type="submit" disabled={connection.pending} className="min-h-11 rounded-md bg-blue-700 px-4 text-sm font-medium text-white disabled:opacity-50">{connection.pending ? t('pfmIde.loading') : t('pfmIde.connect')}</button>
                </form>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
