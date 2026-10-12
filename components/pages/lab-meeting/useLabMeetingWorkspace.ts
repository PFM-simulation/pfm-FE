'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createLabMeetingFolder,
  deleteLabMeetingFile,
  deleteLabMeetingFolder,
  downloadLabMeetingFile,
  listLabMeetingFiles,
  listLabMeetingFolders,
  previewLabMeetingFile,
  uploadLabMeetingFile,
  type LabMeetingFile,
  type LabMeetingFolder,
} from '@/lib/api/labMeetings';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '요청을 완료하지 못했습니다.';
}

/** Keep paging inside the feature boundary so the explorer sees a complete folder list. */
async function loadAllFolders(): Promise<LabMeetingFolder[]> {
  const folders: LabMeetingFolder[] = [];
  let page = 1;
  let total = 0;

  do {
    const result = await listLabMeetingFolders(page);
    folders.push(...result.items);
    total = result.total;
    page += 1;
    if (result.items.length === 0) break;
  } while (folders.length < total);

  return folders;
}

async function loadAllFiles(meetingDate: string): Promise<LabMeetingFile[]> {
  const files: LabMeetingFile[] = [];
  let page = 1;
  let total = 0;

  do {
    const result = await listLabMeetingFiles(page, meetingDate);
    files.push(...result.items);
    total = result.total;
    page += 1;
    if (result.items.length === 0) break;
  } while (files.length < total);

  return files;
}

/** Owns authenticated data, folder selection, upload, download, and preview lifetimes. */
export function useLabMeetingWorkspace() {
  const [folders, setFolders] = useState<LabMeetingFolder[]>([]);
  const [files, setFiles] = useState<LabMeetingFile[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [pendingAction, setPendingAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const folderSelectionGeneration = useRef(0);
  const selectedFolder = folders.find((folder) => folder.folderId === selectedFolderId) ?? null;
  const selectedFile = files.find((file) => file.fileId === selectedFileId) ?? null;

  const refreshFolders = useCallback(async () => {
    setLoadingFolders(true);
    setError(null);
    try {
      setFolders(await loadAllFolders());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  useEffect(() => {
    void refreshFolders();
  }, [refreshFolders]);

  const refreshFiles = useCallback(async (meetingDate: string) => {
    const generation = folderSelectionGeneration.current;
    setLoadingFiles(true);
    setError(null);
    try {
      const result = await loadAllFiles(meetingDate);
      if (folderSelectionGeneration.current === generation) setFiles(result);
    } catch (cause) {
      if (folderSelectionGeneration.current === generation) setError(errorMessage(cause));
    } finally {
      if (folderSelectionGeneration.current === generation) setLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedFolder) {
      setFiles([]);
      return;
    }
    let current = true;
    setLoadingFiles(true);
    setFiles([]);
    setError(null);
    void loadAllFiles(selectedFolder.meetingDate).then((result) => {
      if (current) setFiles(result);
    }).catch((cause: unknown) => {
      if (current) setError(errorMessage(cause));
    }).finally(() => {
      if (current) setLoadingFiles(false);
    });
    return () => { current = false; };
  }, [selectedFolder]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      setPreviewError(null);
      return;
    }
    let current = true;
    let objectUrl: string | null = null;
    setLoadingPreview(true);
    setPreviewUrl(null);
    setPreviewError(null);
    void previewLabMeetingFile(selectedFile).then((download) => {
      if (!current) return;
      if (!download.contentType.toLowerCase().startsWith('application/pdf')) {
        throw new Error('PDF 미리보기 응답이 올바르지 않습니다.');
      }
      objectUrl = URL.createObjectURL(download.blob);
      setPreviewUrl(objectUrl);
    }).catch((cause: unknown) => {
      if (current) setPreviewError(errorMessage(cause));
    }).finally(() => {
      if (current) setLoadingPreview(false);
    });
    return () => {
      current = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const selectFolder = useCallback((folderId: string | null) => {
    folderSelectionGeneration.current += 1;
    setSelectedFileId(null);
    setSelectedFolderId(folderId);
    setError(null);
  }, []);

  const createFolder = useCallback(async (name: string, meetingDate: string) => {
    setPendingAction(true);
    setError(null);
    try {
      const folder = await createLabMeetingFolder(name, meetingDate);
      setFolders((current) => [folder, ...current].sort((left, right) => right.meetingDate.localeCompare(left.meetingDate)));
      selectFolder(folder.folderId);
    } catch (cause) {
      setError(errorMessage(cause));
      throw cause;
    } finally {
      setPendingAction(false);
    }
  }, [selectFolder]);

  const uploadFile = useCallback(async (file: File) => {
    if (!selectedFolder) return;
    setPendingAction(true);
    setError(null);
    try {
      await uploadLabMeetingFile(selectedFolder.meetingDate, file);
      await refreshFiles(selectedFolder.meetingDate);
    } catch (cause) {
      setError(errorMessage(cause));
      throw cause;
    } finally {
      setPendingAction(false);
    }
  }, [refreshFiles, selectedFolder]);

  const deleteFolder = useCallback(async (folder: LabMeetingFolder) => {
    setPendingAction(true);
    setError(null);
    try {
      await deleteLabMeetingFolder(folder.folderId);
      if (selectedFolderId === folder.folderId) selectFolder(null);
      setFolders((current) => current.filter((item) => item.folderId !== folder.folderId));
    } catch (cause) {
      setError(errorMessage(cause));
      throw cause;
    } finally {
      setPendingAction(false);
    }
  }, [selectFolder, selectedFolderId]);

  const deleteFile = useCallback(async (file: LabMeetingFile) => {
    if (!selectedFolder) return;
    setPendingAction(true);
    setError(null);
    try {
      await deleteLabMeetingFile(file.fileId);
      if (selectedFileId === file.fileId) setSelectedFileId(null);
      await refreshFiles(selectedFolder.meetingDate);
    } catch (cause) {
      setError(errorMessage(cause));
      throw cause;
    } finally {
      setPendingAction(false);
    }
  }, [refreshFiles, selectedFileId, selectedFolder]);

  const downloadFile = useCallback(async (file: LabMeetingFile) => {
    setPendingAction(true);
    setError(null);
    try {
      const download = await downloadLabMeetingFile(file);
      const url = URL.createObjectURL(download.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = download.filename;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPendingAction(false);
    }
  }, []);

  return {
    folders, files, selectedFolder, selectedFile, previewUrl, previewError,
    loadingFolders, loadingFiles, loadingPreview, pendingAction, error,
    refreshFolders, refreshFiles: () => selectedFolder && refreshFiles(selectedFolder.meetingDate),
    selectFolder, selectFile: setSelectedFileId, createFolder, uploadFile, downloadFile,
    deleteFolder, deleteFile,
  };
}
