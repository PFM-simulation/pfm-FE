'use client';

import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/apiClient';
import { pythonIdeApi, type PythonIdeFile, type PythonIdeJob } from '@/lib/api/pythonIde';

const terminal = new Set(['succeeded', 'failed', 'timed_out', 'cancelled']);

/** 저장 revision 제출·PBS 상태 조회·선택 변경 시 늦은 응답 차단을 소유한다. */
export function usePythonIdeExecution(workspaceId: string | null, selectedFile: PythonIdeFile | null,
  dirty: boolean, save: () => Promise<boolean>) {
  const [job, setJob] = useState<PythonIdeJob | null>(null);
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshRevision, setRefreshRevision] = useState(0);
  const selection = useRef(workspaceId);
  const requestSequence = useRef(0);
  const mutationPending = useRef(false);
  selection.current = workspaceId;
  const active = !!job && !terminal.has(job.state);
  const jobId = job?.jobId;
  const jobState = job?.state;

  useEffect(() => {
    const controller = new AbortController();
    const sequence = ++requestSequence.current;
    setJob(null);
    setError(null);
    setChecking(!!workspaceId);
    if (workspaceId) {
      void pythonIdeApi.latestJob(workspaceId, controller.signal).then(result => {
        if (sequence === requestSequence.current) setJob(result);
      }).catch(cause => {
        if (!controller.signal.aborted && !(cause instanceof ApiError && cause.status === 404)) {
          setError(cause instanceof Error ? cause.message : 'Request failed');
        }
      }).finally(() => {
        if (sequence === requestSequence.current) setChecking(false);
      });
    }
    return () => { controller.abort(); requestSequence.current = sequence + 1; };
  }, [workspaceId, refreshRevision]);

  useEffect(() => {
    if (!workspaceId || !jobId || !jobState || terminal.has(jobState)) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const result = await pythonIdeApi.getJob(workspaceId, jobId, controller.signal);
        if (!controller.signal.aborted) {
          setJob(result);
          setError(null);
          if (terminal.has(result.state)) return;
        }
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Request failed');
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 1500);
    };
    timer = setTimeout(() => void poll(), 1500);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [workspaceId, jobId, jobState]);

  const run = async (mode: 'run' | 'compile') => {
    if (!workspaceId || !selectedFile || mutationPending.current || active || checking) return;
    mutationPending.current = true;
    setPending(true);
    setError(null);
    const targetWorkspace = workspaceId;
    const sequence = requestSequence.current;
    const current = () => selection.current === targetWorkspace && requestSequence.current === sequence;
    try {
      if (dirty && !await save()) return;
      if (!current()) return;
      const files = await pythonIdeApi.listFiles(targetWorkspace);
      if (!current()) return;
      const entry = files.items.find(file => file.fileId === selectedFile.fileId);
      if (!entry) return;
      const result = await pythonIdeApi.submitJob(targetWorkspace, entry, mode);
      if (current()) setJob(result);
    } catch (cause) {
      // POST는 재시도하지 않고, 수락된 실행이 있는지 안전한 GET으로 복구한다.
      if (current()) {
        setError(cause instanceof Error ? cause.message : 'Request failed');
        try {
          const recovered = await pythonIdeApi.latestJob(targetWorkspace);
          if (current()) setJob(recovered);
        } catch { /* 최초 제출 오류를 보존한다. 수동 새로고침으로 다시 조회할 수 있다. */ }
      }
    } finally {
      mutationPending.current = false;
      setPending(false);
    }
  };

  const stop = async () => {
    if (!workspaceId || !job || !active || mutationPending.current) return;
    mutationPending.current = true;
    setPending(true);
    const sequence = requestSequence.current;
    try {
      const result = await pythonIdeApi.stopJob(workspaceId, job.jobId);
      if (sequence === requestSequence.current) setJob(result);
    } catch (cause) {
      if (sequence === requestSequence.current) setError(cause instanceof Error ? cause.message : 'Request failed');
    } finally {
      mutationPending.current = false;
      setPending(false);
    }
  };

  return { job, active, pending, checking, error, run, stop,
    refresh: () => setRefreshRevision(value => value + 1) };
}
