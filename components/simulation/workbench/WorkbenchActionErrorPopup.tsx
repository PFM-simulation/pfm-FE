'use client';

import { useMemo } from 'react';
import { AlertCircle } from 'lucide-react';

import { ApiErrorDetailsPanel } from '@/components/common/ApiErrorDetailsPanel';
import { ErrorModal } from '@/components/common/ErrorModal';
import { AlertDescription, AlertTitle } from '@/components/ui/alert';
import { normalizeApiError } from '@/lib/api/errors';

interface WorkbenchActionErrorPopupProps {
  error: unknown | null;
}

/**
 * Presents save/run failures outside the resizable ContextPanel so the error
 * remains visible while the user reviews parameters or changes workbench tabs.
 */
export function WorkbenchActionErrorPopup({ error }: WorkbenchActionErrorPopupProps) {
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
  if (!error) return null;

  return (
    <ErrorModal
      errorKey={errorKey}
      className="flex max-h-[min(26rem,50dvh)] flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
    >
      <AlertCircle className="h-4 w-4" aria-hidden="true" />
      <AlertTitle className="shrink-0 pr-1 text-sm">{normalized.userTitle}</AlertTitle>
      <AlertDescription className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
        <p className="break-words text-xs [overflow-wrap:anywhere]">{normalized.userMessage}</p>
        <ApiErrorDetailsPanel error={error} audience="user" compact />
      </AlertDescription>
    </ErrorModal>
  );
}
