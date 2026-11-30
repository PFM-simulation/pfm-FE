'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  closeIdeSession, createIdeSession, listIdeEntries, readIdeFile,
  runIdeCommand, saveIdeFile, uploadIdeFile,
  type IdeCommandDto, type IdeEntryDto, type IdeFileDto, type IdeSessionDto,
} from '@/lib/api/pfmIde';

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : '원격 작업을 완료하지 못했습니다.';
}

export function useIdeWorkspace() {
  const [session, setSession] = useState<IdeSessionDto | null>(null);
  const [directory, setDirectory] = useState('');
  const [entries, setEntries] = useState<IdeEntryDto[]>([]);
  const [file, setFile] = useState<IdeFileDto | null>(null);
  const [draft, setDraft] = useState('');
  const [commandResult, setCommandResult] = useState<IdeCommandDto | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => { if (session) void closeIdeSession(session.sessionId).catch(() => undefined); };
  }, [session]);

  const enter = useCallback(async (password: string) => {
    setPending(true);
    setError(null);
    let opened: IdeSessionDto | null = null;
    try {
      opened = await createIdeSession(password);
      const listing = await listIdeEntries(opened.sessionId, '');
      setSession(opened);
      setDirectory('');
      setEntries(listing.entries);
      setFile(null);
      setDraft('');
      setCommandResult(null);
    } catch (cause) {
      if (opened) await closeIdeSession(opened.sessionId).catch(() => undefined);
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, []);

  const leave = useCallback(async () => {
    if (!session) return;
    setSession(null);
    setFile(null);
    setEntries([]);
    setDraft('');
    setCommandResult(null);
    await closeIdeSession(session.sessionId).catch(() => undefined);
  }, [session]);

  const browse = useCallback(async (path: string) => {
    if (!session) return;
    setPending(true);
    setError(null);
    try {
      const listing = await listIdeEntries(session.sessionId, path);
      setDirectory(path);
      setEntries(listing.entries);
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, [session]);

  const open = useCallback(async (path: string) => {
    if (!session) return;
    if (file && draft !== file.content && !window.confirm('저장하지 않은 변경 사항을 버리고 다른 파일을 열까요?')) return;
    setPending(true);
    setError(null);
    try {
      const opened = await readIdeFile(session.sessionId, path);
      setFile(opened);
      setDraft(opened.content);
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, [session, file, draft]);

  const save = useCallback(async () => {
    if (!session || !file) return;
    setPending(true);
    setError(null);
    try {
      const saved = await saveIdeFile(session.sessionId, { ...file, content: draft });
      setFile(saved);
      setDraft(saved.content);
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, [session, file, draft]);

  const run = useCallback(async (command: string) => {
    if (!session) return;
    setPending(true);
    setError(null);
    setCommandResult(null);
    try {
      setCommandResult(await runIdeCommand(session.sessionId, command));
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, [session]);

  const upload = useCallback(async (localFile: File) => {
    if (!session) return;
    if (localFile.size > 1048576) {
      setError('1 MiB 이하의 UTF-8 소스 파일만 올릴 수 있습니다.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      const content = await localFile.text();
      if (content.includes('\uFFFD') || content.includes('\u0000')) throw new Error('UTF-8 텍스트 파일을 선택해 주세요.');
      const path = [directory, localFile.name].filter(Boolean).join('/');
      const uploaded = await uploadIdeFile(session.sessionId, path, content);
      const listing = await listIdeEntries(session.sessionId, directory);
      setEntries(listing.entries);
      setFile(uploaded);
      setDraft(uploaded.content);
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, [session, directory]);

  return {
    session, directory, entries, file, draft, setDraft, commandResult,
    pending, error, enter, leave, browse, open, save, run, upload,
    dirty: file !== null && draft !== file.content,
  };
}
