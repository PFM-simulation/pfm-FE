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
  showRawDetails?: boolean;
  compact?: boolean;
}

export function ApiErrorNotice({
  error,
  audience = 'user',
  title,
  showDetails = false,
  showRawDetails,
  compact = false,
}: ApiErrorNoticeProps) {
  const normalized = normalizeApiError(error);

  return (
    <Alert variant="destructive" className={compact ? 'py-2' : undefined}>
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>{title || normalized.userTitle}</AlertTitle>
      <AlertDescription className="space-y-2">
        <p className="break-words text-xs">{normalized.userMessage}</p>
        {showDetails && (
          <ApiErrorDetailsPanel
            error={error}
            audience={audience}
            showRawDetails={showRawDetails}
            compact={compact}
          />
        )}
      </AlertDescription>
    </Alert>
  );
}
