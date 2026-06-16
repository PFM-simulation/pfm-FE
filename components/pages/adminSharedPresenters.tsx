'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
} from 'lucide-react';

import { ApiErrorDetailsPanel } from '@/components/common/ApiErrorDetailsPanel';
import { AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatApiError } from '@/lib/api/errors';

export function formatAdminError(error: unknown) {
  return formatApiError(error);
}

export function AdminErrorDescription({ error }: { error: unknown }) {
  return (
    <AlertDescription className="space-y-2">
      <p>{formatAdminError(error)}</p>
      <ApiErrorDetailsPanel error={error} audience="admin" showRawDetails />
    </AlertDescription>
  );
}

export function statusBadgeVariant(status: string) {
  if (
    status === 'active'
    || status === 'approved'
    || status === 'up'
    || status === 'ready'
    || status === 'completed'
  ) return 'default';
  if (
    status === 'pending'
    || status === 'degraded'
    || status === 'draft'
    || status === 'queued'
    || status === 'running'
  ) return 'secondary';
  return 'outline';
}

export function StatusBadge({ status }: { status?: string | null }) {
  const text = status || 'unknown';
  return <Badge variant={statusBadgeVariant(text)}>{text}</Badge>;
}

export function CopyableText({
  value,
  className = '',
  buttonLabel = 'Copy',
}: {
  value?: string | null;
  className?: string;
  buttonLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const text = value || '-';
  const canCopy = !!value;

  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1 align-middle">
      <span className={`min-w-0 break-all font-mono text-xs ${className}`}>{text}</span>
      {canCopy && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0"
          aria-label={buttonLabel}
          title={buttonLabel}
          onClick={(event) => {
            event.stopPropagation();
            copy();
          }}
        >
          {copied ? <ClipboardCheck className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </Button>
      )}
    </span>
  );
}

export function ServiceCard({
  label,
  value,
}: {
  label: string;
  value: string | boolean | undefined;
}) {
  const text = value === undefined ? 'unknown' : String(value);
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="mt-2 flex items-center gap-2">
        {text === 'up' || text === 'true' ? (
          <CheckCircle2 className="h-4 w-4 text-green-600" />
        ) : (
          <AlertCircle className="h-4 w-4 text-amber-600" />
        )}
        <span className="font-medium">{text}</span>
      </div>
    </div>
  );
}
