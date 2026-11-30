'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  attemptIdeConnection,
  getIdeConnection,
  saveIdeConnection,
  type IdeConnectionAttemptDto,
  type IdeConnectionDto,
} from '@/lib/api/pfmIde';

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : 'SSH 연결 요청을 완료하지 못했습니다.';
}

export function useIdeConnection() {
  const [profile, setProfile] = useState<IdeConnectionDto | null>(null);
  const [attempt, setAttempt] = useState<IdeConnectionAttemptDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getIdeConnection().then((result) => {
      if (active) setProfile(result);
    }).catch((cause) => {
      if (active) setError(messageFrom(cause));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const save = useCallback(async (draft: Omit<IdeConnectionDto, 'configured'>) => {
    setPending(true);
    setError(null);
    setAttempt(null);
    try {
      setProfile(await saveIdeConnection(draft));
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, []);

  const connect = useCallback(async (password: string) => {
    setPending(true);
    setError(null);
    setAttempt(null);
    try {
      setAttempt(await attemptIdeConnection(password));
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, []);

  return { profile, attempt, loading, pending, error, save, connect };
}
