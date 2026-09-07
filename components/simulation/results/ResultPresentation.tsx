import type { ComponentType, CSSProperties, ReactNode } from 'react';

import type { JobStatus } from '@/lib/api/jobs';
import type { ResultSummary } from '@/lib/api/results';

export const RESULT_SURFACE_STYLE: CSSProperties = {
  backgroundColor: 'var(--pfm-surface, #ffffff)',
  borderColor: 'var(--pfm-border, #e2e8f0)',
};

export const RESULT_SUBTLE_SURFACE_STYLE: CSSProperties = {
  backgroundColor: 'var(--pfm-surface-subtle, #f8fafc)',
  borderColor: 'var(--pfm-border, #e2e8f0)',
};

export type StatusTone = 'queued' | 'running' | 'success' | 'danger' | 'warning' | 'neutral';

// Tone → PFM status tokens. Text uses the status token, background its `-soft`
// companion, and the border is derived from the status token so we never invent
// a separate border value. Kept as inline style (matching RESULT_SURFACE_STYLE
// above) because the values are complete `--pfm-*` CSS colors, not HSL channels.
const WARNING_TONE_STYLE: CSSProperties = {
  color: 'var(--pfm-status-warning, #a15c07)',
  backgroundColor: 'var(--pfm-status-warning-soft, #fef3c7)',
  borderColor: 'color-mix(in srgb, var(--pfm-status-warning, #a15c07) 30%, transparent)',
};

const STATUS_TONE_STYLE: Record<StatusTone, CSSProperties> = {
  // `queued` is the job-lifecycle state; `warning` is the generic
  // needs-attention severity. They share the amber palette but stay distinct
  // at call sites (a queued job vs. a blocked/invalid form).
  queued: WARNING_TONE_STYLE,
  warning: WARNING_TONE_STYLE,
  running: {
    color: 'var(--pfm-status-info, #1170bd)',
    backgroundColor: 'var(--pfm-status-info-soft, #e8f2fc)',
    borderColor: 'color-mix(in srgb, var(--pfm-status-info, #1170bd) 30%, transparent)',
  },
  success: {
    color: 'var(--pfm-status-success, #166a4f)',
    backgroundColor: 'var(--pfm-status-success-soft, #e7f6ef)',
    borderColor: 'color-mix(in srgb, var(--pfm-status-success, #166a4f) 30%, transparent)',
  },
  danger: {
    color: 'var(--pfm-status-danger, #b23b47)',
    backgroundColor: 'var(--pfm-status-danger-soft, #fff0f1)',
    borderColor: 'color-mix(in srgb, var(--pfm-status-danger, #b23b47) 30%, transparent)',
  },
  neutral: {
    color: 'var(--pfm-text-muted, #64748b)',
    backgroundColor: 'var(--pfm-surface-subtle, #f8fafc)',
    borderColor: 'var(--pfm-border, #e2e8f0)',
  },
};

export function getStatusToneStyle(tone: StatusTone): CSSProperties {
  return STATUS_TONE_STYLE[tone];
}

// Canonical status → tone mappers. Kept here next to StatusTone so the job list,
// result explorer, and any future status surface share one mapping instead of
// re-deriving it per file.
export function getJobStatusTone(status: JobStatus): StatusTone {
  if (status === 'running') return 'running';
  if (status === 'submitted' || status === 'pending') return 'queued';
  if (status === 'completed') return 'success';
  if (status === 'failed') return 'danger';
  return 'neutral';
}

export function getResultStatusTone(status: ResultSummary['status']): StatusTone {
  return status === 'completed' ? 'success' : 'danger';
}

interface PfmStatusPillProps {
  label: string;
  tone: StatusTone;
  icon: ComponentType<{ className?: string }>;
  animated?: boolean;
}

export function PfmStatusPill({ label, tone, icon: Icon, animated = false }: PfmStatusPillProps) {
  return (
    <span
      className="inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold"
      style={STATUS_TONE_STYLE[tone]}
    >
      <Icon className={`h-3.5 w-3.5 ${tone === 'running' ? 'text-primary' : ''} ${animated ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
      {label}
    </span>
  );
}

interface PfmStatusCalloutProps {
  tone: StatusTone;
  icon: ComponentType<{ className?: string }>;
  title: string;
  description?: ReactNode;
  /** `status` for non-urgent state, `alert` for blocking errors. */
  role?: 'status' | 'alert';
  className?: string;
}

/**
 * Banner-scale companion to {@link PfmStatusPill}. Same tokenized tone system,
 * always icon + text (never colour alone), for ready/blocked/error surfaces.
 */
export function PfmStatusCallout({
  tone,
  icon: Icon,
  title,
  description,
  role = 'status',
  className = '',
}: PfmStatusCalloutProps) {
  return (
    <div
      role={role}
      className={`flex items-start gap-2 rounded-[var(--pfm-radius-panel,12px)] border px-3 py-2.5 text-sm ${className}`}
      style={STATUS_TONE_STYLE[tone]}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone === 'running' ? 'text-primary' : ''}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {description ? <p className="mt-0.5 break-words text-xs leading-5">{description}</p> : null}
      </div>
    </div>
  );
}

interface PfmMetricTileProps {
  label: string;
  value: ReactNode;
  title?: string;
  className?: string;
  borderless?: boolean;
  wrapValue?: boolean;
}

export function PfmMetricTile({
  label,
  value,
  title,
  className = '',
  borderless = false,
  wrapValue = false,
}: PfmMetricTileProps) {
  return (
    <div
      className={`min-w-0 rounded-[var(--pfm-radius-control,8px)] px-3 py-2.5 ${borderless ? '' : 'border'} ${className}`.trim()}
      style={RESULT_SUBTLE_SURFACE_STYLE}
    >
      <dt className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#64748b)]">
        {label}
      </dt>
      <dd
        className={`mt-1 text-[0.8125rem] font-medium text-[var(--pfm-text,#0f172a)] ${wrapValue ? 'break-all whitespace-normal' : 'truncate'}`}
        title={title}
      >
        {value}
      </dd>
    </div>
  );
}
