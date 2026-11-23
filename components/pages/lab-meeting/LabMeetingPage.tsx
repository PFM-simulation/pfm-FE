'use client';

import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft, Download, ExternalLink, FileText, Folder, FolderPlus, GripVertical, Home, Loader2, Trash2, Upload, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import { canPreviewLabMeetingFile, type LabMeetingFile, type LabMeetingFolder } from '@/lib/api/labMeetings';
import { useLabMeetingWorkspace } from './useLabMeetingWorkspace';
import { useLabMeetingFileDrag } from './useLabMeetingFileDrag';
import { useLabMeetingUploadDrop } from './useLabMeetingUploadDrop';
import { openLabMeetingPreviewWindow } from './openLabMeetingPreviewWindow';
import { LabMeetingSharedBoardCard } from './LabMeetingSharedBoardCard';
import fileListStyles from './LabMeetingFileList.module.css';

/** Folder explorer presentation; API calls and binary object lifetimes stay in the feature hook. */
export function LabMeetingPage() {
  const { language, t } = useLanguage();
  const { user } = useAuthSession();
  const workspace = useLabMeetingWorkspace();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [previewWindowBlocked, setPreviewWindowBlocked] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [movePickerFile, setMovePickerFile] = useState<LabMeetingFile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'folder'; item: LabMeetingFolder } | { kind: 'file'; item: LabMeetingFile } | null
  >(null);
  const canDelete = user?.role === 'admin';
  const uploadDrop = useLabMeetingUploadDrop({
    folderId: workspace.selectedFolder?.folderId ?? null,
    disabled: workspace.pendingAction || createOpen || !!deleteTarget || !!movePickerFile,
    uploadFile: workspace.uploadFile,
  });
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';
  const rootFolders = workspace.folders.filter((folder) => !folder.parentFolderId && !folder.isSharedBoard);
  const displayFolderName = (folder: LabMeetingFolder) => folder.isSharedBoard ? t('labMeeting.sharedBoard') : folder.name;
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
    const names = [displayFolderName(folder)];
    let parent = workspace.folders.find((item) => item.folderId === folder.parentFolderId);
    while (parent && names.length < workspace.folders.length) {
      names.unshift(displayFolderName(parent));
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

  return (
    <main className="min-h-[calc(100vh-60px)] bg-slate-50 px-3 py-6 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-7xl">
        {previewWindowBlocked && <p role="alert" className="mb-4 text-sm text-red-700">{t('labMeeting.previewWindowBlocked')}</p>}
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

        <LabMeetingSharedBoardCard folder={workspace.sharedBoard} loading={workspace.loadingFolders}
          pending={workspace.pendingAction} selected={!!workspace.selectedFolder?.isSharedBoard}
          onOpen={workspace.selectFolder} />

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
                  <span className="min-w-0 truncate px-1 text-sm font-semibold" aria-current="page">{displayFolderName(folder)}</span>
                ) : (
                  <button type="button" data-lab-drop-folder-id={folder.folderId} onClick={() => workspace.selectFolder(folder.folderId)}
                    className="min-w-0 truncate rounded-md px-1 text-sm hover:bg-slate-100">{displayFolderName(folder)}</button>
                )}
              </span>
            ))}
          </div>

          <div className="flex min-h-[32rem]">
            <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-slate-50/50 p-3 lg:block" aria-label={t('labMeeting.allFolders')}>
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

            <section className={`min-w-0 flex-1 p-4 sm:p-6 ${uploadDrop.isDragging ? 'bg-blue-50 ring-2 ring-inset ring-blue-500' : ''}`}
              aria-label={workspace.selectedFolder ? displayFolderName(workspace.selectedFolder) : t('labMeeting.allFolders')}
              onDragEnter={uploadDrop.onDragEnter} onDragOver={uploadDrop.onDragOver}
              onDragLeave={uploadDrop.onDragLeave} onDrop={uploadDrop.onDrop}>
              {uploadDrop.errorKey && <p role="alert" className="mb-4 text-sm text-red-700">{t(uploadDrop.errorKey)}</p>}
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
                      <h2 className="truncate text-lg font-semibold">{displayFolderName(workspace.selectedFolder)}</h2>
                    </div>
                    <input ref={fileInputRef} type="file"
                      className="sr-only" aria-label={t('labMeeting.upload')}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void workspace.uploadFile(file).catch(() => undefined);
                        event.target.value = '';
                      }} />
                    <div className="flex flex-wrap gap-2">
                      {canDelete && !workspace.selectedFolder.isSharedBoard && <Button type="button" variant="outline" className="min-h-11 gap-2 text-red-700"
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
                  {uploadDrop.isDesktop && (
                    <p role="status" className={`mb-5 rounded-lg border border-dashed px-4 py-3 text-sm ${uploadDrop.isDragging ? 'border-blue-500 bg-blue-100 text-blue-900' : 'border-slate-300 text-slate-600'}`}>
                      {workspace.pendingAction ? t('common.loading') : t(uploadDrop.isDragging ? 'labMeeting.dropFileHere' : 'labMeeting.externalDropHint')}
                      {' '}<span className="font-semibold">{workspace.selectedFolder.name}</span>
                    </p>
                  )}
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
                    <ul className={`${fileListStyles.fileList} divide-y divide-slate-100`}>
                      {workspace.files.map((file) => (
                        <li key={file.fileId} className={fileListStyles.fileRow}>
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
                            <p className="break-words text-xs leading-5 text-slate-500">{(file.sizeBytes / 1024 / 1024).toFixed(2)} MiB · {new Date(file.createdAt).toLocaleString(locale)}</p>
                          </div>
                          <div className={fileListStyles.fileActions}>
                            {canPreviewLabMeetingFile(file) && <Button type="button" variant="outline" size="sm"
                              onClick={() => setPreviewWindowBlocked(!openLabMeetingPreviewWindow(file.fileId))}>
                              <ExternalLink className="h-4 w-4" aria-hidden="true" />{t('labMeeting.openPreviewWindow')}
                            </Button>}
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

    </main>
  );
}

function LoadingLabel({ label }: { label: string }) {
  return <div className="flex min-h-44 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />{label}</div>;
}

function EmptyLabel({ label }: { label: string }) {
  return <p className="flex min-h-44 items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500">{label}</p>;
}
