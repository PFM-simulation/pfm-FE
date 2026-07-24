'use client';

import React from 'react';

import { Badge } from '@/components/ui/badge';
import {
  normalizeApiError,
  type NormalizedApiError,
} from '@/lib/api/errors';

interface ApiErrorDetailsPanelProps {
  error: unknown;
  audience?: 'user' | 'admin';
  compact?: boolean;
}

const USER_DIAGNOSTIC_KEYS = new Set([
  'operation',
  'retryable',
  'failureCategory',
  'actionGuide',
  'closeCode',
]);
const ADMIN_DIAGNOSTIC_KEYS = new Set([
  ...USER_DIAGNOSTIC_KEYS,
  'upstreamStatus',
  'upstreamErrorType',
  'source',
]);

function ValueLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase text-muted-foreground">{label}</p>
      <p className="break-words font-mono text-xs">{value}</p>
    </div>
  );
}

function ValidationSection({ normalized }: { normalized: NormalizedApiError }) {
  if (
    normalized.category !== 'validation'
    || (normalized.invalidFields.length === 0 && normalized.validationErrors.length === 0)
  ) {
    return null;
  }

  return (
    <div className="space-y-2">
      {normalized.invalidFields.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] font-medium uppercase text-muted-foreground">수정 필요 필드</p>
          <div className="flex flex-wrap gap-1">
            {normalized.invalidFields.map(field => (
              <Badge key={field} variant="outline">{field}</Badge>
            ))}
          </div>
        </div>
      )}

      {normalized.validationErrors.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase text-muted-foreground">수정 필요 항목</p>
          <div className="max-h-48 space-y-2 overflow-auto">
            {normalized.validationErrors.map((item, index) => (
              <div key={`${item.field}-${index}`} className="rounded-md border p-2">
                <p className="font-mono text-xs font-medium">{item.field}</p>
                <p className="mt-1 break-words text-xs text-muted-foreground">{item.message}</p>
                {(item.reason || item.sourceField) && (
                  <p className="mt-1 break-words font-mono text-[11px] text-muted-foreground">
                    {[item.reason, item.sourceField ? `source=${item.sourceField}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                {(item.actual !== undefined || item.minimum !== undefined || item.maximum !== undefined) && (
                  <p className="mt-1 break-words font-mono text-[11px] text-muted-foreground">
                    actual={String(item.actual ?? '-')} min={String(item.minimum ?? '-')} max={String(item.maximum ?? '-')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ApiErrorDetailsPanel({
  error,
  audience = 'user',
  compact = false,
}: ApiErrorDetailsPanelProps) {
  const normalized = normalizeApiError(error);
  const diagnosticKeys = audience === 'admin'
    ? ADMIN_DIAGNOSTIC_KEYS
    : USER_DIAGNOSTIC_KEYS;
  const visibleDiagnostics = normalized.diagnostics.filter(item => (
    diagnosticKeys.has(item.key)
  ));

  return (
    <div className={`space-y-3 rounded-md border bg-background/70 ${compact ? 'p-2' : 'p-3'}`}>
      <div className="space-y-1">
        <p className="text-xs font-medium">{normalized.userTitle}</p>
        <p className="break-words text-xs text-muted-foreground">{normalized.userMessage}</p>
        <p className="font-mono text-[11px] text-muted-foreground">
          {normalized.code}
          {normalized.status ? ` · HTTP ${normalized.status}` : ''}
        </p>
      </div>

      <ValidationSection normalized={normalized} />

      {visibleDiagnostics.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {visibleDiagnostics.map(item => (
            <ValueLine key={item.key} label={item.label} value={item.value} />
          ))}
        </div>
      )}
    </div>
  );
}
