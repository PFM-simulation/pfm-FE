'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ApiErrorDetailsPanel } from '@/components/common/ApiErrorDetailsPanel';
import { normalizeApiError } from '@/lib/api/errors';

interface ApiErrorNoticeProps {
  error: unknown;
  audience?: 'user' | 'admin';
  title?: string;
  showDetails?: boolean;
  compact?: boolean;
}

export function ApiErrorNotice({
  error,
  audience = 'user',
  title,
  showDetails = false,
  compact = false,
}: ApiErrorNoticeProps) {
  const normalized = normalizeApiError(error);
  const errorKey = JSON.stringify({
    code: normalized.code,
    status: normalized.status ?? null,
    message: normalized.userMessage,
    invalidFields: normalized.invalidFields,
    validationErrors: normalized.validationErrors,
  });

  return (
    <Alert
      variant="destructive"
      errorKey={errorKey}
      className={compact ? 'py-2' : undefined}
    >
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>{title || normalized.userTitle}</AlertTitle>
      <AlertDescription className="space-y-2">
        <p className="break-words text-xs">{normalized.userMessage}</p>
        {showDetails && (
          <ApiErrorDetailsPanel
            error={error}
            audience={audience}
            compact={compact}
          />
        )}
      </AlertDescription>
    </Alert>
  );
}
