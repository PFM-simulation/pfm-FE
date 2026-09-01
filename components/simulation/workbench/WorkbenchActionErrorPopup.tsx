'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';

import { ApiErrorDetailsPanel } from '@/components/common/ApiErrorDetailsPanel';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { normalizeApiError } from '@/lib/api/errors';

interface WorkbenchActionErrorPopupProps {
  error: unknown | null;
}

/**
 * Presents save/run failures outside the resizable ContextPanel so the error
 * remains visible while the user reviews parameters or changes workbench tabs.
 */
export function WorkbenchActionErrorPopup({ error }: WorkbenchActionErrorPopupProps) {
  const { language } = useOptionalLanguage();
  const normalized = useMemo(() => normalizeApiError(error), [error]);
  const errorKey = error
    ? JSON.stringify({
        code: normalized.code,
        status: normalized.status ?? null,
        message: normalized.userMessage,
        invalidFields: normalized.invalidFields,
        validationErrors: normalized.validationErrors,
      })
    : null;
  const [dismissedErrorKey, setDismissedErrorKey] = useState<string | null>(null);

  useEffect(() => {
    setDismissedErrorKey(null);
  }, [errorKey]);

  if (!error || dismissedErrorKey === errorKey) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-[calc(1rem+env(safe-area-inset-right))] z-[70] w-[min(28rem,calc(100vw-2rem))] animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
      aria-live="assertive"
    >
      <Alert
        variant="destructive"
        className="pointer-events-auto flex max-h-[min(26rem,50dvh)] flex-col overflow-hidden border-[color:color-mix(in_srgb,var(--pfm-status-danger,#b23b47)_38%,var(--pfm-border,#e2e8f0))] bg-[var(--pfm-surface,#fff)] pr-12 shadow-[0_18px_52px_rgba(15,35,58,0.22)]"
      >
        <span
          className="absolute inset-y-0 left-0 w-1 bg-[var(--pfm-status-danger,#b23b47)]"
          aria-hidden="true"
        />
        <AlertCircle className="h-4 w-4" aria-hidden="true" />
        <AlertTitle className="shrink-0">{normalized.userTitle}</AlertTitle>
        <AlertDescription className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
          <p className="break-words text-xs">{normalized.userMessage}</p>
          <ApiErrorDetailsPanel error={error} audience="user" compact />
        </AlertDescription>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-2 top-2 z-10 h-8 w-8 rounded-full text-[var(--pfm-text-muted,#64748b)] hover:bg-[var(--pfm-surface-subtle,#f8fafc)] hover:text-[var(--pfm-text,#132238)] focus-visible:ring-2 focus-visible:ring-[var(--pfm-focus-ring-color,#07539a)]"
          aria-label={language === 'ko' ? '오류 알림 닫기' : 'Dismiss error notification'}
          onClick={() => setDismissedErrorKey(errorKey)}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </Alert>
    </div>
  );
}
