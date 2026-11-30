'use client';

import { useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { IdeCodeEditor } from './IdeCodeEditor';
import { usePythonIdeWorkspace } from './usePythonIdeWorkspace';
import { usePythonIdeExecution } from './usePythonIdeExecution';

const button = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50';

/** 프로젝트 탐색·소스 편집·실행 상태를 PC와 모바일에 제공한다. */
export function PythonIdeWorkspaceView() {
  const { t } = useLanguage();
  const ide = usePythonIdeWorkspace();
  const execution = usePythonIdeExecution(ide.workspaceId, ide.selectedFile, ide.dirty, ide.saveFile);
  const [projectName, setProjectName] = useState('');
  const [filePath, setFilePath] = useState('');
  const allowDiscard = () => !ide.dirty || window.confirm(t('pfmIde.discardChanges'));

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    if (projectName.trim() && allowDiscard() && await ide.createWorkspace(projectName)) setProjectName('');
  };
  const createFile = async (event: FormEvent) => {
    event.preventDefault();
    if (filePath.trim() && allowDiscard() && await ide.createFile(filePath)) setFilePath('');
  };

  return <main className="min-h-[calc(100dvh-64px)] bg-slate-100 p-3 text-slate-900 sm:p-5">
    <div className="mx-auto flex max-w-[1600px] flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-blue-700">PFM Tools</p><h1 className="text-xl font-bold">PFM IDE</h1></div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">{ide.dirty ? t('pfmIde.unsaved') : ide.notice === 'saved' ? t('pfmIde.saved') : ''}</span>
          <button className={button} disabled={!ide.dirty || ide.busy} onClick={() => void ide.saveFile()} type="button">{t('pfmIde.save')}</button>
          <button className={button} disabled={!ide.selectedFile?.path.endsWith('.py') || ide.busy || execution.pending || execution.checking || execution.active} onClick={() => void execution.run('compile')} type="button">{t('pfmIde.compile')}</button>
          <button className={button} disabled={!ide.selectedFile?.path.endsWith('.py') || ide.busy || execution.pending || execution.checking || execution.active} onClick={() => void execution.run('run')} type="button">{t('pfmIde.run')}</button>
          <button className={button} disabled={!execution.active || execution.pending} onClick={() => void execution.stop()} type="button">{t('pfmIde.stop')}</button>
        </div>
      </header>
      {ide.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{ide.error}</p>}
      {execution.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{execution.error}</p>}
      <p className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-900">{t('pfmIde.executionProfile')}</p>
      <div className="grid gap-3 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold">{t('pfmIde.projects')}</h2><button className="text-xs text-blue-700 hover:underline" onClick={() => { if (allowDiscard()) void ide.refresh(); }} type="button">{t('pfmIde.refresh')}</button></div>
            <form className="flex gap-1" onSubmit={(event) => void createProject(event)}><input aria-label={t('pfmIde.projectName')} className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" maxLength={100} onChange={(event) => setProjectName(event.target.value)} placeholder={t('pfmIde.projectName')} value={projectName} /><button className={button} disabled={ide.busy} type="submit">+</button></form>
            <div className="mt-2 max-h-40 space-y-1 overflow-auto lg:max-h-52">
              {ide.loading && <p className="text-xs text-slate-500">{t('pfmIde.loading')}</p>}
              {ide.workspaces.map((workspace) => <button aria-current={ide.workspaceId === workspace.workspaceId ? 'page' : undefined} className={`block w-full rounded-md px-2 py-2 text-left text-sm ${ide.workspaceId === workspace.workspaceId ? 'bg-blue-100 text-blue-900' : 'hover:bg-slate-100'}`} key={workspace.workspaceId} onClick={() => { if (allowDiscard()) void ide.openWorkspace(workspace.workspaceId); }} type="button">{workspace.name}</button>)}
              {!ide.loading && ide.workspaces.length === 0 && <p className="text-xs text-slate-500">{t('pfmIde.noProjects')}</p>}
            </div>
            {ide.workspaceId && <button className="mt-2 text-xs text-red-700 hover:underline" disabled={ide.busy || execution.active || execution.pending || execution.checking} onClick={() => { if (window.confirm(t('pfmIde.confirmProjectDelete'))) void ide.deleteWorkspace(); }} type="button">{t('pfmIde.deleteProject')}</button>}
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="mb-2 text-sm font-bold">{t('pfmIde.files')}</h2>
            <form className="flex gap-1" onSubmit={(event) => void createFile(event)}><input aria-label={t('pfmIde.filePath')} className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" disabled={!ide.workspaceId} maxLength={255} onChange={(event) => setFilePath(event.target.value)} placeholder={t('pfmIde.filePath')} value={filePath} /><button className={button} disabled={!ide.workspaceId || ide.busy} type="submit">+</button></form>
            <div className="mt-2 max-h-48 space-y-1 overflow-auto lg:max-h-[45vh]">{ide.files.map((file) => <button aria-current={ide.selectedFile?.fileId === file.fileId ? 'page' : undefined} className={`block w-full truncate rounded-md px-2 py-2 text-left font-mono text-xs ${ide.selectedFile?.fileId === file.fileId ? 'bg-blue-100 text-blue-900' : 'hover:bg-slate-100'}`} key={file.fileId} onClick={() => { if (allowDiscard()) ide.openFile(file); }} title={file.path} type="button">{file.path}</button>)}</div>
            {ide.selectedFile && <button className="mt-2 text-xs text-red-700 hover:underline" disabled={ide.busy} onClick={() => { if (window.confirm(t('pfmIde.confirmFileDelete'))) void ide.deleteFile(); }} type="button">{t('pfmIde.deleteFile')}</button>}
          </section>
        </aside>
        <div className="min-w-0 space-y-3">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-4 py-2 font-mono text-xs text-slate-600">{ide.selectedFile?.path ?? t('pfmIde.selectFile')}</div>
            <div className="h-[45vh] min-h-72 sm:h-[55vh]">{ide.selectedFile ? <IdeCodeEditor path={ide.selectedFile.path} value={ide.draft} onChange={ide.setDraft} onSave={() => void ide.saveFile()} /> : <div className="flex h-full items-center justify-center text-sm text-slate-500">{t('pfmIde.selectFile')}</div>}</div>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold">{t('pfmIde.console')}</h2><span className="text-xs text-slate-500">{t('pfmIde.executionTime')}: {execution.job?.elapsedSeconds != null ? `${execution.job.elapsedSeconds}s` : '—'}</span><button type="button" className="text-xs text-blue-700 hover:underline" disabled={!ide.workspaceId || execution.pending || execution.checking} onClick={execution.refresh}>{t('pfmIde.refresh')}</button></div>
            <p role="status" className="mt-2 text-xs text-slate-600">{execution.job ? `${t(`pfmIde.state.${execution.job.state}`)}${execution.job.node ? ` · ${execution.job.node}` : ''}` : t('pfmIde.noExecution')}</p>
            <pre aria-label={t('pfmIde.console')} className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-slate-950 p-3 font-mono text-xs text-slate-100">{execution.job?.output || ''}</pre>
            {execution.job?.outputTruncated && <p className="mt-2 text-xs text-amber-800">{t('pfmIde.outputTruncated')}</p>}
            {execution.job?.message && <p className="mt-2 text-xs text-amber-800">{execution.job.message}</p>}
          </section>
        </div>
      </div>
    </div>
  </main>;
}
