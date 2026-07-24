'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { CreateChatSessionDialog } from '@/components/simulation/sessions/CreateChatSessionDialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  createChatSession,
  listChatSessions,
} from '@/lib/api/chatSessions';
import { normalizeApiError } from '@/lib/api/errors';

type EntryState = 'loading' | 'empty' | 'error' | 'redirecting';

export function ChatSessionEntryGate() {
  const { replace } = useRouter();
  const { t } = useOptionalLanguage();
  const [entryState, setEntryState] = useState<EntryState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const createButtonRef = useRef<HTMLButtonElement>(null);

  const loadLatestSession = useCallback(async () => {
    setEntryState('loading');
    setLoadError(null);

    try {
      const response = await listChatSessions({ page: 1, size: 1 });
      const latestSession = response.items[0];

      if (!latestSession) {
        setEntryState('empty');
        return;
      }

      setEntryState('redirecting');
      replace(`/simulation2?session=${encodeURIComponent(latestSession.sessionId)}`);
    } catch (error) {
      setLoadError(normalizeApiError(error).userMessage);
      setEntryState('error');
    }
  }, [replace]);

  useEffect(() => {
    void loadLatestSession();
  }, [loadLatestSession]);

  const createAndOpenSession = useCallback(async (title: string) => {
    setIsCreating(true);
    setCreateError(null);

    try {
      const session = await createChatSession({ title });
      setEntryState('redirecting');
      setIsDialogOpen(false);
      replace(`/simulation2?session=${encodeURIComponent(session.sessionId)}`);
    } catch (error) {
      setCreateError(normalizeApiError(error).userMessage);
    } finally {
      setIsCreating(false);
    }
  }, [replace]);

  return (
    <main className="pfm-app flex min-h-[calc(100dvh-3rem)] items-center justify-center bg-[var(--pfm-background,#f4f7fb)] p-4 text-[var(--pfm-text,#132238)] sm:min-h-[calc(100dvh-3.5rem)]">
      {entryState === 'empty' && (
        <div
          data-testid="chat-session-empty-state"
          className="flex items-center justify-center"
        >
          <Button
            ref={createButtonRef}
            type="button"
            size="lg"
            className="min-h-12 gap-2 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary,#07539a)] px-6 text-white hover:bg-[var(--pfm-primary-strong,#053f75)]"
            onClick={() => {
              setCreateError(null);
              setIsDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('simulation2.sessionEntry.create')}
          </Button>
        </div>
      )}

      {(entryState === 'loading' || entryState === 'redirecting') && (
        <div role="status" className="flex items-center gap-2 text-sm text-[var(--pfm-text-muted,#5d6b7c)]">
          <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t('simulation2.sessionEntry.loading')}
        </div>
      )}

      {entryState === 'error' && (
        <div className="grid w-full max-w-md gap-3">
          <Alert variant="destructive">
            <AlertDescription>
              {loadError || t('simulation2.sessionEntry.loadError')}
            </AlertDescription>
          </Alert>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 border-[var(--pfm-border,#d9e2ec)]"
            onClick={() => void loadLatestSession()}
          >
            {t('simulation2.sessionEntry.retry')}
          </Button>
        </div>
      )}

      <CreateChatSessionDialog
        open={isDialogOpen}
        creating={isCreating}
        error={createError}
        onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) setCreateError(null);
        }}
        onCreate={createAndOpenSession}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (createButtonRef.current?.isConnected) createButtonRef.current.focus();
        }}
      />
    </main>
  );
}
