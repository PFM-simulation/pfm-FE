'use client';

import { useEffect, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import { Folder, FileCode2, LogOut, Save, TerminalSquare } from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useIdeConnection } from './useIdeConnection';
import { useIdeWorkspace } from './useIdeWorkspace';
import type { IdeConnectionSettingsDto } from '@/lib/api/pfmIde';

const IdeCodeEditor = dynamic(() => import('./IdeCodeEditor').then((module) => module.IdeCodeEditor), { ssr: false });

export function PfmIdePage() {
  const { t } = useLanguage();
  const connection = useIdeConnection();
  const workspace = useIdeWorkspace();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<IdeConnectionSettingsDto | null>(null);
  const [password, setPassword] = useState('');
  const [command, setCommand] = useState('');
  const [mobilePane, setMobilePane] = useState<'files' | 'editor' | 'terminal'>('files');

  useEffect(() => {
    if (!connection.profile) return;
    const { revision, targetHost, targetUsername, startDirectory } = connection.profile;
    setDraft({ revision, targetHost, targetUsername, startDirectory });
    setEditing(!connection.profile.configured);
  }, [connection.profile]);

  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft) void connection.save(draft);
  };

  const logIn = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submittedPassword = password;
    setPassword('');
    void workspace.enter(submittedPassword);
  };

  const runCommand = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (command.trim()) void workspace.run(command.trim());
  };

  const editConnection = () => {
    if (connection.profile) {
      const { revision, targetHost, targetUsername, startDirectory } = connection.profile;
      setDraft({ revision, targetHost, targetUsername, startDirectory });
    }
    setEditing((value) => !value);
  };

  if (workspace.session) {
    const parent = workspace.directory.split('/').slice(0, -1).join('/');
    return (
      <main className="flex min-h-[calc(100dvh-64px)] flex-col bg-[#1e1e1e] text-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3b3b3b] bg-[#252526] px-3 py-2 sm:px-5">
          <div className="min-w-0"><h1 className="text-sm font-semibold">PFM IDE</h1><p className="truncate text-xs text-slate-400">{workspace.session.rootDirectory}</p></div>
          <div className="flex items-center gap-2">
            {workspace.file && <button type="button" onClick={() => void workspace.save()} disabled={!workspace.dirty || workspace.pending} className="flex min-h-10 items-center gap-2 rounded bg-blue-700 px-3 text-sm disabled:opacity-50"><Save size={16} />{t('pfmIde.saveFile')}</button>}
            <button type="button" onClick={() => { if (!workspace.dirty || window.confirm(t('pfmIde.discardChanges'))) void workspace.leave(); }} className="flex min-h-10 items-center gap-2 rounded border border-slate-600 px-3 text-sm"><LogOut size={16} />{t('pfmIde.disconnect')}</button>
          </div>
        </div>
        {(workspace.error || workspace.pending) && <p role={workspace.error ? 'alert' : 'status'} className={`px-4 py-2 text-sm ${workspace.error ? 'bg-red-900 text-red-100' : 'bg-blue-950 text-blue-100'}`}>{workspace.error || t('pfmIde.loading')}</p>}
        <div className="flex border-b border-[#3b3b3b] bg-[#252526] lg:hidden">
          {(['files', 'editor', 'terminal'] as const).map((pane) => <button key={pane} type="button" onClick={() => setMobilePane(pane)} className={`min-h-11 flex-1 text-sm ${mobilePane === pane ? 'border-b-2 border-blue-500 text-white' : 'text-slate-400'}`}>{t(`pfmIde.${pane}`)}</button>)}
        </div>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className={`${mobilePane === 'files' ? 'flex' : 'hidden'} min-h-[50dvh] flex-col border-r border-[#3b3b3b] bg-[#252526] lg:flex lg:min-h-0 lg:w-64 lg:shrink-0`}>
            <div className="flex items-center justify-between gap-2 border-b border-[#3b3b3b] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400"><span>{t('pfmIde.files')}</span><label className="cursor-pointer rounded border border-slate-600 px-2 py-2 text-xs font-normal normal-case text-slate-100 hover:bg-[#3b3b3b]">{t('pfmIde.upload')}<input type="file" className="sr-only" onChange={(event) => { const selected = event.target.files?.[0]; if (selected) { void workspace.upload(selected); setMobilePane('editor'); } event.target.value = ''; }} /></label></div>
            <div className="flex items-center gap-2 border-b border-[#3b3b3b] px-2 py-2 text-xs">
              <button type="button" disabled={!workspace.directory || workspace.pending} onClick={() => void workspace.browse(parent)} className="min-h-9 rounded px-2 hover:bg-[#3b3b3b] disabled:opacity-40">..</button>
              <span className="min-w-0 truncate">/{workspace.directory}</span>
              <button type="button" onClick={() => void workspace.browse(workspace.directory)} className="ml-auto min-h-9 rounded px-2 hover:bg-[#3b3b3b]">↻</button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto py-2">
              {workspace.entries.map((entry) => <button key={entry.path} type="button" onClick={() => { if (entry.isDirectory) void workspace.browse(entry.path); else { void workspace.open(entry.path); setMobilePane('editor'); } }} className={`flex min-h-10 w-full items-center gap-2 px-4 text-left text-sm hover:bg-[#37373d] ${workspace.file?.path === entry.path ? 'bg-[#37373d]' : ''}`}><span className="shrink-0 text-blue-400">{entry.isDirectory ? <Folder size={16} /> : <FileCode2 size={16} />}</span><span className="truncate">{entry.name}</span></button>)}
              {workspace.entries.length === 0 && <p className="px-4 py-3 text-xs text-slate-400">{t('pfmIde.emptyDirectory')}</p>}
            </div>
          </aside>
          <section className={`${mobilePane === 'editor' ? 'flex' : 'hidden'} min-h-[55dvh] min-w-0 flex-1 flex-col bg-[#1e1e1e] lg:flex lg:min-h-0`}>
            <div className="flex min-h-10 items-center border-b border-[#3b3b3b] bg-[#252526] px-4 text-sm">{workspace.file ? <><span className="truncate">{workspace.file.path}</span>{workspace.dirty && <span className="ml-2 text-blue-400">●</span>}</> : t('pfmIde.selectFile')}</div>
            {workspace.file ? <div className="min-h-0 flex-1"><IdeCodeEditor path={workspace.file.path} value={workspace.draft} onChange={workspace.setDraft} onSave={() => void workspace.save()} /></div> : <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-slate-500">{t('pfmIde.selectFile')}</div>}
          </section>
          <section className={`${mobilePane === 'terminal' ? 'flex' : 'hidden'} min-h-[45dvh] flex-col border-l border-[#3b3b3b] bg-[#181818] lg:flex lg:min-h-0 lg:w-[36%]`}>
            <div className="flex min-h-10 items-center gap-2 border-b border-[#3b3b3b] px-4 text-sm"><TerminalSquare size={16} />{t('pfmIde.terminal')}</div>
            <form onSubmit={runCommand} className="flex gap-2 p-3"><input aria-label={t('pfmIde.command')} value={command} onChange={(event) => setCommand(event.target.value)} placeholder={t('pfmIde.commandHint')} className="min-h-11 min-w-0 flex-1 rounded border border-slate-600 bg-[#222] px-3 font-mono text-sm outline-none focus:border-blue-500" /><button type="submit" disabled={!command.trim() || workspace.pending} className="min-h-11 rounded bg-blue-700 px-3 text-sm disabled:opacity-50">{t('pfmIde.run')}</button></form>
            <div className="min-h-0 flex-1 overflow-auto px-4 pb-4 font-mono text-xs leading-5"><p className="mb-3 text-slate-500">{t('pfmIde.commandNotice')}</p>{workspace.commandResult && <><p className="text-slate-400">exit {workspace.commandResult.exitCode}</p><pre className="whitespace-pre-wrap break-all text-slate-100">{workspace.commandResult.stdout}</pre><pre className="whitespace-pre-wrap break-all text-red-300">{workspace.commandResult.stderr}</pre>{workspace.commandResult.truncated && <p className="text-amber-300">{t('pfmIde.outputTruncated')}</p>}</>}</div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-64px)] bg-slate-50 px-3 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-2xl rounded-xl border bg-white p-5 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-blue-700">PFM Tools</p><h1 className="mt-1 text-3xl font-bold">PFM IDE</h1>
        <p className="mt-2 text-sm text-slate-600">{t('pfmIde.description')}</p>
        {(connection.error || workspace.error) && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{connection.error || workspace.error}</p>}
        {connection.loading && <p role="status" className="mt-5 text-sm">{t('pfmIde.loading')}</p>}
        {!connection.loading && !connection.profile && <button type="button" className="mt-4 min-h-11 rounded-md border px-4" onClick={() => window.location.reload()}>{t('pfmIde.retry')}</button>}
        {!connection.loading && connection.profile && draft && <>
          <div className="mt-6 flex items-center justify-between gap-3"><h2 className="font-semibold">{t('pfmIde.connection')}</h2>{connection.profile.configured && <button type="button" className="min-h-11 rounded-md border px-3 text-sm" onClick={editConnection}>{editing ? t('pfmIde.cancelEdit') : t('pfmIde.editConnection')}</button>}</div>
          {editing ? <form onSubmit={saveProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">{t('pfmIde.targetHost')}<input required autoComplete="off" className="mt-1 min-h-11 w-full rounded-md border px-3" value={draft.targetHost} onChange={(event) => setDraft({ ...draft, targetHost: event.target.value })} /></label>
            <label className="text-sm">{t('pfmIde.targetUsername')}<input required autoComplete="username" className="mt-1 min-h-11 w-full rounded-md border px-3" value={draft.targetUsername} onChange={(event) => setDraft({ ...draft, targetUsername: event.target.value })} /></label>
            <label className="text-sm sm:col-span-2">{t('pfmIde.startDirectory')}<input required className="mt-1 min-h-11 w-full rounded-md border px-3" value={draft.startDirectory} onChange={(event) => setDraft({ ...draft, startDirectory: event.target.value })} /></label>
            <button type="submit" disabled={connection.pending} className="min-h-11 rounded-md bg-blue-700 px-4 text-sm font-medium text-white disabled:opacity-50 sm:col-span-2">{t('pfmIde.saveConnection')}</button>
          </form> : <><p className="mt-2 break-all text-sm text-slate-600">{connection.profile.targetUsername}@{connection.profile.targetHost} · {connection.profile.startDirectory}</p>
            {connection.profile.trustedHostFingerprint && <p className="mt-2 break-all text-xs text-slate-500">{t('pfmIde.trustedFingerprint')}: {connection.profile.trustedHostFingerprint}</p>}
            <button type="button" disabled={connection.pending} onClick={() => void connection.inspectHostKey()} className="mt-4 min-h-11 rounded-md border px-4 text-sm disabled:opacity-50">{t('pfmIde.inspectHostKey')}</button>
            {connection.hostKey && <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm">
              <p className="font-medium">{t('pfmIde.hostKeyCandidate')}: {connection.hostKey.host}</p>
              <p className="mt-1 break-all font-mono text-xs">{connection.hostKey.fingerprint}</p>
              <p className="mt-2 text-xs text-amber-950">{t(connection.profile.trustedHostFingerprint && !connection.hostKey.trusted ? 'pfmIde.hostKeyChanged' : 'pfmIde.hostKeyNotice')}</p>
              {!connection.hostKey.trusted && <button type="button" disabled={connection.pending} onClick={() => void connection.trustHostKey()} className="mt-3 min-h-11 rounded bg-blue-700 px-4 text-white disabled:opacity-50">{t('pfmIde.trustHostKey')}</button>}
            </div>}
            {connection.profile.trustedHostFingerprint && <form onSubmit={logIn} autoComplete="off" className="mt-5 grid gap-3"><label className="text-sm">{t('pfmIde.targetPassword')}<input type="password" required autoComplete="new-password" className="mt-1 min-h-11 w-full rounded-md border px-3" value={password} onChange={(event) => setPassword(event.target.value)} /></label><p className="text-xs text-slate-500">{t('pfmIde.passwordHint')}</p><button type="submit" disabled={workspace.pending} className="min-h-11 rounded bg-blue-700 px-4 text-sm font-medium text-white disabled:opacity-50">{workspace.pending ? t('pfmIde.loading') : t('pfmIde.connect')}</button></form>}
          </>}
        </>}
      </div>
    </main>
  );
}
