'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pythonIdeApi, type PythonIdeFile, type PythonIdeWorkspace } from '@/lib/api/pythonIde';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Request failed';
}

/** 인증된 API의 프로젝트·파일 상태와 편집 중인 초안을 분리해 관리한다. */
export function usePythonIdeWorkspace() {
  const [workspaces, setWorkspaces] = useState<PythonIdeWorkspace[]>([]);
  const [files, setFiles] = useState<PythonIdeFile[]>([]);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileLoadSequence = useRef(0);

  const selectedFile = useMemo(() => files.find((file) => file.fileId === fileId) ?? null, [files, fileId]);
  const dirty = selectedFile !== null && draft !== selectedFile.content;

  const openWorkspace = useCallback(async (nextId: string) => {
    const sequence = ++fileLoadSequence.current;
    setError(null);
    setNotice(null);
    setWorkspaceId(nextId);
    setFileId(null);
    setDraft('');
    try {
      const result = await pythonIdeApi.listFiles(nextId);
      if (sequence !== fileLoadSequence.current) return false;
      const ordered = result.items;
      setFiles(ordered);
      setFileId(ordered[0]?.fileId ?? null);
      setDraft(ordered[0]?.content ?? '');
      return true;
    } catch (cause) {
      if (sequence !== fileLoadSequence.current) return false;
      setFiles([]);
      setError(messageOf(cause));
      return false;
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await pythonIdeApi.listWorkspaces();
      setWorkspaces(result.items);
      if (result.items[0]) await openWorkspace(result.items[0].workspaceId);
      else {
        ++fileLoadSequence.current;
        setWorkspaceId(null);
        setFileId(null);
        setFiles([]);
        setDraft('');
      }
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setLoading(false);
    }
  }, [openWorkspace]);

  useEffect(() => { void refresh(); }, [refresh]);

  const openFile = (file: PythonIdeFile) => {
    setFileId(file.fileId);
    setDraft(file.content);
    setError(null);
    setNotice(null);
  };

  const createWorkspace = async (name: string) => {
    setBusy(true);
    setError(null);
    try {
      const created = await pythonIdeApi.createWorkspace(name);
      setWorkspaces((current) => [created, ...current]);
      if (!await openWorkspace(created.workspaceId)) return false;
      setNotice(null);
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const deleteWorkspace = async () => {
    if (!workspaceId) return false;
    setBusy(true);
    setError(null);
    try {
      await pythonIdeApi.deleteWorkspace(workspaceId);
      const remaining = workspaces.filter((item) => item.workspaceId !== workspaceId);
      setWorkspaces(remaining);
      if (remaining[0]) await openWorkspace(remaining[0].workspaceId);
      else {
        ++fileLoadSequence.current;
        setWorkspaceId(null);
        setFiles([]);
        setFileId(null);
        setDraft('');
      }
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createFile = async (path: string) => {
    if (!workspaceId) return false;
    setBusy(true);
    setError(null);
    try {
      const created = await pythonIdeApi.createFile(workspaceId, path);
      setFiles((current) => [...current, created].sort((a, b) => a.path.localeCompare(b.path)));
      setFileId(created.fileId);
      setDraft(created.content);
      setNotice(null);
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveFile = async () => {
    if (!workspaceId || !selectedFile) return false;
    setBusy(true);
    setError(null);
    try {
      const saved = await pythonIdeApi.saveFile(workspaceId, selectedFile, draft);
      setFiles((current) => current.map((item) => item.fileId === saved.fileId ? saved : item));
      setNotice('saved');
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const deleteFile = async () => {
    if (!workspaceId || !selectedFile) return false;
    setBusy(true);
    setError(null);
    try {
      await pythonIdeApi.deleteFile(workspaceId, selectedFile.fileId);
      const remaining = files.filter((item) => item.fileId !== selectedFile.fileId);
      setFiles(remaining);
      setFileId(remaining[0]?.fileId ?? null);
      setDraft(remaining[0]?.content ?? '');
      setNotice(null);
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { workspaces, files, workspaceId, selectedFile, draft, setDraft, dirty,
    loading, busy, error, notice, refresh, openWorkspace, openFile,
    createWorkspace, deleteWorkspace, createFile, saveFile, deleteFile };
}
