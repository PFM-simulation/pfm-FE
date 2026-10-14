'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft, Download, FileText, Folder, FolderPlus, GripVertical, Home, Loader2, Trash2, Upload, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import type { LabMeetingFile, LabMeetingFolder } from '@/lib/api/labMeetings';
import { LabMeetingSlidePreview } from './LabMeetingSlidePreview';
import { useLabMeetingWorkspace } from './useLabMeetingWorkspace';
import { useLabMeetingFileDrag } from './useLabMeetingFileDrag';

/** Folder explorer presentation; API calls and binary object lifetimes stay in the feature hook. */
export function LabMeetingPage() {
  const { language, t } = useLanguage();
  const { user } = useAuthSession();
  const workspace = useLabMeetingWorkspace();
  const selectFile = workspace.selectFile;
  const selectedPreviewFileId = workspace.selectedFile?.fileId ?? null;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const previewHeaderTimerRef = useRef<number | null>(null);
  const fullscreenRequestRef = useRef(0);
  const fullscreenOwnedRef = useRef(false);
  const [previewHeaderVisible, setPreviewHeaderVisible] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [movePickerFile, setMovePickerFile] = useState<LabMeetingFile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'folder'; item: LabMeetingFolder } | { kind: 'file'; item: LabMeetingFile } | null
  >(null);
  const canDelete = user?.role === 'admin';
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';
  const rootFolders = workspace.folders.filter((folder) => !folder.parentFolderId);
  const childFolders = workspace.folders.filter((folder) => folder.parentFolderId === workspace.selectedFolder?.folderId);
  const folderPath: LabMeetingFolder[] = [];
  let ancestor = workspace.selectedFolder;
  while (ancestor && folderPath.length < workspace.folders.length) {
    folderPath.unshift(ancestor);
    ancestor = workspace.folders.find((folder) => folder.folderId === ancestor?.parentFolderId) ?? null;
  }
  const { drag, beginDrag, cancelDrag } = useLabMeetingFileDrag(
    workspace.folders.map((folder) => folder.folderId), workspace.pendingAction, workspace.moveFile,
  );
  const movingFile = drag?.file ?? movePickerFile;
  const moveTargets = workspace.folders.filter((folder) => folder.folderId !== movingFile?.folderId);
  const folderLabel = (folder: LabMeetingFolder) => {
    const names = [folder.name];
    let parent = workspace.folders.find((item) => item.folderId === folder.parentFolderId);
    while (parent && names.length < workspace.folders.length) {
      names.unshift(parent.name);
      parent = workspace.folders.find((item) => item.folderId === parent?.parentFolderId);
    }
    return names.join(' / ');
  };

  const handleCreateFolder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await workspace.createFolder(folderName);
      setCreateOpen(false);
      setFolderName('');
    } catch {
      // The feature hook exposes the server's error in the explorer.
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'folder') await workspace.deleteFolder(deleteTarget.item);
      else await workspace.deleteFile(deleteTarget.item);
      setDeleteTarget(null);
    } catch {
      // The feature hook exposes the server's error in the dialog and explorer.
    }
  };

  const openPreview = (fileId: string) => {
    const requestId = ++fullscreenRequestRef.current;
    selectFile(fileId);
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().then(() => {
        if (fullscreenRequestRef.current === requestId) fullscreenOwnedRef.current = true;
        else if (document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => undefined);
      }).catch(() => undefined);
    }
  };

  const closePreview = () => {
    fullscreenRequestRef.current += 1;
    selectFile(null);
    if (fullscreenOwnedRef.current && document.fullscreenElement === document.documentElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    fullscreenOwnedRef.current = false;
  };

  const revealPreviewHeader = useCallback(() => {
    setPreviewHeaderVisible(true);
    if (previewHeaderTimerRef.current) window.clearTimeout(previewHeaderTimerRef.current);
    previewHeaderTimerRef.current = window.setTimeout(() => {
      if (!(document.activeElement instanceof HTMLElement)
        || !document.activeElement.closest('[data-lab-preview-header]')) {
        setPreviewHeaderVisible(false);
      }
    }, 2500);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (fullscreenOwnedRef.current && !document.fullscreenElement) {
        fullscreenOwnedRef.current = false;
        selectFile(null);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      fullscreenRequestRef.current += 1;
      if (fullscreenOwnedRef.current && document.fullscreenElement === document.documentElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
      fullscreenOwnedRef.current = false;
    };
  }, [selectFile]);

  useEffect(() => {
    if (!selectedPreviewFileId) return;
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = previousOverflow; };
  }, [selectedPreviewFileId]);

  useEffect(() => {
    if (!selectedPreviewFileId) return;
    revealPreviewHeader();
    return () => {
      if (previewHeaderTimerRef.current) window.clearTimeout(previewHeaderTimerRef.current);
      previewHeaderTimerRef.current = null;
    };
  }, [revealPreviewHeader, selectedPreviewFileId]);

  return (
    <main className="min-h-[calc(100vh-60px)] bg-slate-50 px-3 py-6 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-700">PFM Tools</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Lab Meeting</h1>
            <p className="mt-2 text-sm text-slate-600">{t('labMeeting.description')}</p>
          </div>
          <Button type="button" onClick={() => setCreateOpen(true)} className="min-h-11 gap-2">
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            {t('labMeeting.newFolder')}
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex min-h-14 flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:px-5">
            <Button type="button" variant="ghost" size="sm" onClick={() => workspace.selectFolder(workspace.selectedFolder?.parentFolderId ?? null)}
              disabled={!workspace.selectedFolder} aria-label={t('labMeeting.backToFolders')}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <button type="button" onClick={() => workspace.selectFolder(null)}
              className="flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
              <Home className="h-4 w-4 text-blue-700" aria-hidden="true" />
              {t('labMeeting.allFolders')}
            </button>
            {folderPath.map((folder, index) => (
              <span key={folder.folderId} className="flex min-w-0 items-center gap-2">
                <span className="text-slate-400" aria-hidden="true">/</span>
                {index === folderPath.length - 1 ? (
                  <span className="min-w-0 truncate px-1 text-sm font-semibold" aria-current="page">{folder.name}</span>
                ) : (
                  <button type="button" data-lab-drop-folder-id={folder.folderId} onClick={() => workspace.selectFolder(folder.folderId)}
                    className="min-w-0 truncate rounded-md px-1 text-sm hover:bg-slate-100">{folder.name}</button>
                )}
              </span>
            ))}
          </div>

          <div className="flex min-h-[32rem]">
            <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-slate-50/50 p-3 md:block" aria-label={t('labMeeting.allFolders')}>
              <button type="button" onClick={() => workspace.selectFolder(null)}
                className={`flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm ${!workspace.selectedFolder ? 'bg-blue-100 font-semibold text-blue-900' : 'hover:bg-slate-100'}`}>
                <Folder className="h-4 w-4" aria-hidden="true" /> {t('labMeeting.allFolders')}
              </button>
              <div className="mt-2 space-y-1">
                {rootFolders.map((folder) => (
                  <button key={folder.folderId} type="button" onClick={() => workspace.selectFolder(folder.folderId)}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm ${folderPath[0]?.folderId === folder.folderId ? 'bg-blue-100 font-semibold text-blue-900' : 'hover:bg-slate-100'}`}>
                    <Folder className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                    <span className="truncate">{folder.name}</span>
                  </button>
                ))}
              </div>
            </aside>

            <section className="min-w-0 flex-1 p-4 sm:p-6" aria-label={workspace.selectedFolder?.name ?? t('labMeeting.allFolders')}>
              {workspace.error && (
                <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <span>{workspace.error}</span>
                  <Button type="button" variant="outline" size="sm"
                    onClick={() => void (workspace.selectedFolder ? workspace.refreshFiles() : workspace.refreshFolders())}>
                    {t('labMeeting.retry')}
                  </Button>
                </div>
              )}

              {!workspace.selectedFolder ? (
                <>
                  <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
                    <h2 className="text-lg font-semibold">{t('labMeeting.allFolders')}</h2>
                    <span className="text-sm text-slate-500">{rootFolders.length}</span>
                  </div>
                  {workspace.loadingFolders ? <LoadingLabel label={t('common.loading')} /> : rootFolders.length === 0 ? (
                    <EmptyLabel label={t('labMeeting.noFolders')} />
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {rootFolders.map((folder) => (
                        <div key={folder.folderId} className="flex min-w-0 items-center rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50">
                          <button type="button" data-lab-drop-folder-id={folder.folderId} onClick={() => workspace.selectFolder(folder.folderId)}
                            className="flex min-h-20 min-w-0 flex-1 items-center gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                            <Folder className="h-10 w-10 shrink-0 fill-amber-300 text-amber-500" aria-hidden="true" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{folder.name}</span>
                            </span>
                          </button>
                          {canDelete && <Button type="button" variant="ghost" size="icon" className="mr-2 shrink-0 text-red-700"
                            disabled={workspace.pendingAction} aria-label={`${t('labMeeting.deleteFolder')}: ${folder.name}`}
                            onClick={() => setDeleteTarget({ kind: 'folder', item: folder })}>
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold">{workspace.selectedFolder.name}</h2>
                    </div>
                    <input ref={fileInputRef} type="file" accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                      className="sr-only" aria-label={t('labMeeting.upload')}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void workspace.uploadFile(file).catch(() => undefined);
                        event.target.value = '';
                      }} />
                    <div className="flex flex-wrap gap-2">
                      {canDelete && <Button type="button" variant="outline" className="min-h-11 gap-2 text-red-700"
                        disabled={workspace.pendingAction}
                        onClick={() => {
                          if (workspace.selectedFolder) setDeleteTarget({ kind: 'folder', item: workspace.selectedFolder });
                        }}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> {t('labMeeting.deleteFolder')}
                      </Button>}
                      <Button type="button" variant="outline" className="min-h-11 gap-2"
                        disabled={workspace.pendingAction} onClick={() => setCreateOpen(true)}>
                        <FolderPlus className="h-4 w-4" aria-hidden="true" /> {t('labMeeting.addFolderHere')}
                      </Button>
                      <Button type="button" className="min-h-11 gap-2" disabled={workspace.pendingAction}
                        onClick={() => fileInputRef.current?.click()}>
                        <Upload className="h-4 w-4" aria-hidden="true" /> {t('labMeeting.upload')}
                      </Button>
                    </div>
                  </div>
                  {childFolders.length > 0 && (
                    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {childFolders.map((folder) => (
                        <div key={folder.folderId} className="flex min-w-0 items-center rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50">
                          <button type="button" data-lab-drop-folder-id={folder.folderId} onClick={() => workspace.selectFolder(folder.folderId)}
                            className="flex min-h-20 min-w-0 flex-1 items-center gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                            <Folder className="h-10 w-10 shrink-0 fill-amber-300 text-amber-500" aria-hidden="true" />
                            <span className="min-w-0 truncate font-semibold">{folder.name}</span>
                          </button>
                          {canDelete && <Button type="button" variant="ghost" size="icon" className="mr-2 shrink-0 text-red-700"
                            disabled={workspace.pendingAction} aria-label={`${t('labMeeting.deleteFolder')}: ${folder.name}`}
                            onClick={() => setDeleteTarget({ kind: 'folder', item: folder })}>
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>}
                        </div>
                      ))}
                    </div>
                  )}
                  {workspace.loadingFiles ? <LoadingLabel label={t('common.loading')} /> : workspace.files.length === 0 ? (
                    <EmptyLabel label={t('labMeeting.noFiles')} />
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {workspace.files.map((file) => (
                        <li key={file.fileId} className="flex flex-wrap items-center gap-3 py-3 sm:flex-nowrap">
                          <button type="button" className="flex h-11 w-9 shrink-0 touch-none items-center justify-center rounded-md text-slate-500 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-40"
                            disabled={workspace.pendingAction || workspace.folders.length < 2}
                            aria-label={`${t('labMeeting.moveFile')}: ${file.fileName}`}
                            onPointerDown={(event) => { setMovePickerFile(null); beginDrag(event, file); }}
                            onClick={(event) => { if (event.detail === 0) setMovePickerFile(file); }}>
                            <GripVertical className="h-5 w-5" aria-hidden="true" />
                          </button>
                          <FileText className="h-9 w-9 shrink-0 text-red-600" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold" title={file.fileName}>{file.fileName}</p>
                            <p className="text-xs text-slate-500">{(file.sizeBytes / 1024 / 1024).toFixed(2)} MiB · {new Date(file.createdAt).toLocaleString(locale)}</p>
                          </div>
                          <div className="flex w-full flex-wrap gap-2 pl-20 sm:w-auto sm:pl-0">
                            <Button type="button" variant="outline" size="sm" onClick={() => openPreview(file.fileId)}>
                              {t('labMeeting.preview')}
                            </Button>
                            <Button type="button" variant="outline" size="sm" disabled={workspace.pendingAction}
                              onClick={() => void workspace.downloadFile(file)}>
                              <Download className="mr-1 h-4 w-4" aria-hidden="true" /> {t('labMeeting.download')}
                            </Button>
                            {canDelete && <Button type="button" variant="outline" size="sm" className="text-red-700"
                              disabled={workspace.pendingAction} onClick={() => setDeleteTarget({ kind: 'file', item: file })}>
                              <Trash2 className="mr-1 h-4 w-4" aria-hidden="true" /> {t('labMeeting.deleteFile')}
                            </Button>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>
          </div>
          <div className="border-t border-slate-200 bg-slate-50 px-5 py-2 text-xs text-slate-500">
            {workspace.selectedFolder ? `${childFolders.length} ${t('labMeeting.folders')} · ${workspace.files.length} ${t('labMeeting.files')}` : `${rootFolders.length} ${t('labMeeting.folders')}`}
          </div>
        </div>
      </div>

      {movingFile && (
        <div className="fixed inset-x-0 bottom-0 z-50 max-h-[55dvh] overflow-y-auto rounded-t-2xl border border-blue-200 bg-white p-4 shadow-2xl sm:inset-x-auto sm:right-4 sm:w-96 sm:rounded-2xl" role="region" aria-label={t('labMeeting.moveTargets')}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{t('labMeeting.moveTargets')}: {movingFile.fileName}</p>
              <p className="text-xs text-slate-500">{t('labMeeting.dragFileHint')}</p>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={t('labMeeting.cancel')}
              onClick={() => { cancelDrag(); setMovePickerFile(null); }}><X className="h-4 w-4" /></Button>
          </div>
          <div className="space-y-1">
            {moveTargets.map((folder) => (
              <button key={folder.folderId} type="button" data-lab-drop-folder-id={folder.folderId}
                className={`flex min-h-12 w-full items-center gap-2 rounded-md border px-3 text-left text-sm ${drag?.targetFolderId === folder.folderId ? 'border-blue-500 bg-blue-100 text-blue-900' : 'border-transparent hover:bg-slate-100'}`}
                onClick={() => {
                  if (!movePickerFile) return;
                  setMovePickerFile(null);
                  void workspace.moveFile(movePickerFile, folder.folderId).catch(() => undefined);
                }}>
                <Folder className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span className="min-w-0 truncate">{folderLabel(folder)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {drag && <div className="pointer-events-none fixed z-[60] max-w-[70vw] truncate rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white shadow-lg"
        style={{ left: drag.x + 12, top: drag.y + 12 }} aria-hidden="true">{drag.file.fileName}</div>}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>{t('labMeeting.newFolder')}</DialogTitle>
            <DialogDescription>{t('labMeeting.folderDescription')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void handleCreateFolder(event)} className="space-y-4">
            {workspace.error && <p role="alert" className="text-sm text-red-700">{workspace.error}</p>}
            <label className="block space-y-2 text-sm font-medium">
              <span>{t('labMeeting.folderName')}</span>
              <Input value={folderName} onChange={(event) => setFolderName(event.target.value)} maxLength={100} required autoFocus />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>{t('labMeeting.cancel')}</Button>
              <Button type="submit" disabled={workspace.pendingAction}>{t('labMeeting.create')}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !workspace.pendingAction) setDeleteTarget(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>{deleteTarget?.kind === 'folder' ? t('labMeeting.deleteFolder') : t('labMeeting.deleteFile')}</DialogTitle>
            <DialogDescription>
              <strong>{deleteTarget?.kind === 'folder' ? deleteTarget.item.name : deleteTarget?.item.fileName ?? ''}</strong>{' '}
              {deleteTarget?.kind === 'folder' ? t('labMeeting.deleteFolderWarning') : t('labMeeting.deleteFileWarning')}
            </DialogDescription>
          </DialogHeader>
          {workspace.error && <p role="alert" className="text-sm text-red-700">{workspace.error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={workspace.pendingAction} onClick={() => setDeleteTarget(null)}>
              {t('labMeeting.cancel')}
            </Button>
            <Button type="button" variant="destructive" disabled={workspace.pendingAction} onClick={() => void handleDelete()}>
              {t('labMeeting.delete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!workspace.selectedFile} onOpenChange={(open) => { if (!open) closePreview(); }}>
        <DialogContent className="left-0 top-0 flex h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 bg-slate-950 p-0 shadow-none data-[state=open]:!animate-none data-[state=closed]:!animate-none sm:rounded-none [&>button:last-child]:hidden"
          onOpenAutoFocus={(event) => { event.preventDefault(); previewStageRef.current?.focus({ preventScroll: true }); }}
          onPointerMove={(event) => { if (event.pointerType === 'mouse') revealPreviewHeader(); }}
          onPointerDown={(event) => { if (event.pointerType !== 'mouse') revealPreviewHeader(); }}
          onFocusCapture={revealPreviewHeader}>
          <DialogHeader data-lab-preview-header className={`absolute inset-x-0 top-0 z-10 flex min-h-14 min-w-0 flex-row items-center justify-between gap-2 space-y-0 border-b border-white/10 bg-slate-950/95 py-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] text-left transition-transform duration-200 sm:pl-[max(1.25rem,env(safe-area-inset-left))] sm:pr-[max(1.25rem,env(safe-area-inset-right))] ${previewHeaderVisible ? 'translate-y-0' : '-translate-y-full pointer-events-none'}`}>
            <DialogTitle className="min-w-0 flex-1 truncate text-base font-medium text-white sm:text-lg">{workspace.selectedFile?.fileName}</DialogTitle>
            <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 text-white hover:bg-white/15 hover:text-white focus-visible:ring-white" aria-label={t('labMeeting.closePreview')}
              onClick={closePreview}><X className="h-4 w-4" /></Button>
          </DialogHeader>
          <div ref={previewStageRef} tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-slate-900 outline-none">
            {workspace.loadingPreview ? (
              <div role="status" className="flex flex-1 items-center justify-center gap-2 text-sm text-white">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('labMeeting.loadingPreview')}
              </div>
            ) : workspace.previewError ? (
              <div role="alert" className="flex flex-1 items-center justify-center p-4 text-sm text-red-200">{workspace.previewError}</div>
            ) : workspace.previewUrl ? (
              <LabMeetingSlidePreview pdfUrl={workspace.previewUrl} />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function LoadingLabel({ label }: { label: string }) {
  return <div className="flex min-h-44 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />{label}</div>;
}

function EmptyLabel({ label }: { label: string }) {
  return <p className="flex min-h-44 items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500">{label}</p>;
}
