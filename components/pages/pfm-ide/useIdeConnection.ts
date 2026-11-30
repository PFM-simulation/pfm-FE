'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  attemptIdeConnection,
  getIdeConnection,
  getIdeHostKey,
  saveIdeConnection,
  trustIdeHostKey,
  type IdeConnectionAttemptDto,
  type IdeConnectionDto,
  type IdeConnectionSettingsDto,
  type IdeHostKeyDto,
} from '@/lib/api/pfmIde';

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : 'SSH 연결 요청을 완료하지 못했습니다.';
}

export function useIdeConnection() {
  const [profile, setProfile] = useState<IdeConnectionDto | null>(null);
  const [attempt, setAttempt] = useState<IdeConnectionAttemptDto | null>(null);
  const [hostKey, setHostKey] = useState<IdeHostKeyDto | null>(null);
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

  const save = useCallback(async (draft: IdeConnectionSettingsDto) => {
    setPending(true);
    setError(null);
    setAttempt(null);
    setHostKey(null);
    try {
      setProfile(await saveIdeConnection(draft));
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, []);

  const inspectHostKey = useCallback(async () => {
    setPending(true);
    setError(null);
    setHostKey(null);
    try {
      setHostKey(await getIdeHostKey());
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, []);

  const trustHostKey = useCallback(async () => {
    if (!profile || !hostKey) return;
    setPending(true);
    setError(null);
    try {
      setProfile(await trustIdeHostKey(profile.revision, hostKey.publicKey));
      setHostKey(null);
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setPending(false);
    }
  }, [profile, hostKey]);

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

  return { profile, attempt, hostKey, loading, pending, error,
    save, connect, inspectHostKey, trustHostKey };
}
