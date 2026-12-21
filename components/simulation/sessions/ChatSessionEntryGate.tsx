'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LogOut, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { CreateChatSessionDialog } from '@/components/simulation/sessions/CreateChatSessionDialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  listChatSessions,
} from '@/lib/api/chatSessions';
import { normalizeApiError } from '@/lib/api/errors';
import { getViewerWorkspace } from '@/lib/api/workbenchState';
import { logout } from '@/lib/auth';
import { useToast } from '@/hooks/use-toast';
import { createNamedChatSession } from './sessionCreationService';
import { markNewEmptyChatSession } from '@/lib/newEmptyChatSessionMarker';

type EntryState = 'loading' | 'empty' | 'error' | 'redirecting';

export function ChatSessionEntryGate() {
  const { replace } = useRouter();
  const { toast } = useToast();
  const { t } = useOptionalLanguage();
  const [entryState, setEntryState] = useState<EntryState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const mountedRef = useRef(true);
  const loadLatestSessionRequestRef = useRef<ReturnType<typeof listChatSessions> | null>(null);

  const loadLatestSession = useCallback(async (
    isCancelled: () => boolean = () => !mountedRef.current,
  ) => {
    setEntryState('loading');
    setLoadError(null);

    try {
      let request = loadLatestSessionRequestRef.current;
      if (!request) {
        request = listChatSessions({ page: 1, size: 1 });
        loadLatestSessionRequestRef.current = request;
        const clearRequest = () => {
          if (loadLatestSessionRequestRef.current === request) {
            loadLatestSessionRequestRef.current = null;
          }
        };
        void request.then(clearRequest, clearRequest);
      }

      const [response, saved] = await Promise.all([request, getViewerWorkspace(undefined, 5_000).catch(() => null)]);
      if (isCancelled()) return;
      if (saved?.status === 'current' && saved.selection) {
        setEntryState('redirecting');
        replace(`/simulation2?session=${encodeURIComponent(saved.selection.sessionId)}`);
        return;
      }
      if (isCancelled()) return;
      const latestSession = response.items[0];

      if (!latestSession) {
        setEntryState('empty');
        return;
      }

      setEntryState('redirecting');
      replace(`/simulation2?session=${encodeURIComponent(latestSession.sessionId)}`);
    } catch (error) {
      if (isCancelled()) return;
      setLoadError(normalizeApiError(error).userMessage);
      setEntryState('error');
    }
  }, [replace]);

  useEffect(() => {
    let cancelled = false;
    mountedRef.current = true;
    void loadLatestSession(() => cancelled);
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [loadLatestSession]);

  const createAndOpenSession = useCallback(async (title: string, publishExperiment: boolean) => {
    setIsCreating(true);
    setCreateError(null);

    try {
      const result = await createNamedChatSession(title, publishExperiment, window.location.origin, () => mountedRef.current);
      if (!result || !mountedRef.current) return;
      const { session } = result;
      if (result.publication === 'unconfirmed' || result.publication === 'legacy') toast({
        title: t('simulation2.sessionCreate.publicationWarningTitle'),
        description: t(result.publication === 'legacy' ? 'simulation2.sessionCreate.automationUnavailable' : 'simulation2.sessionCreate.publicationWarning'),
        variant: 'destructive',
      });
      markNewEmptyChatSession(session.sessionId);
      setEntryState('redirecting');
      setIsDialogOpen(false);
      replace(`/simulation2?session=${encodeURIComponent(session.sessionId)}`);
    } catch (error) {
      if (!mountedRef.current) return;
      setCreateError(normalizeApiError(error).userMessage);
    } finally {
      if (mountedRef.current) setIsCreating(false);
    }
  }, [replace, t, toast]);

  if (entryState === 'loading' || entryState === 'redirecting') return null;

  return (
    <main className="pfm-app relative flex min-h-dvh items-center justify-center bg-[var(--pfm-canvas,#edf2f7)] p-4 text-[var(--pfm-text,#132238)]">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="absolute right-4 top-4 h-9 gap-1.5 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs font-medium text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary [@media(pointer:coarse)]:h-11"
        onClick={() => void logout()}
      >
        <LogOut className="h-3.5 w-3.5" />
        {t('logout')}
      </Button>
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
