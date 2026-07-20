import type { ComponentType, CSSProperties, ReactNode } from 'react';

export const RESULT_SURFACE_STYLE: CSSProperties = {
  backgroundColor: 'var(--pfm-surface, #ffffff)',
  borderColor: 'var(--pfm-border, #e2e8f0)',
};

export const RESULT_SUBTLE_SURFACE_STYLE: CSSProperties = {
  backgroundColor: 'var(--pfm-surface-subtle, #f8fafc)',
  borderColor: 'var(--pfm-border, #e2e8f0)',
};

export type StatusTone = 'queued' | 'running' | 'success' | 'danger' | 'neutral';

const STATUS_TONE_CLASS: Record<StatusTone, string> = {
  queued: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300',
  running: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/70 dark:bg-blue-950/40 dark:text-blue-300',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300',
  danger: 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300',
  neutral: 'border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] text-[var(--pfm-text-muted,#64748b)]',
};

interface PfmStatusPillProps {
  label: string;
  tone: StatusTone;
  icon: ComponentType<{ className?: string }>;
  animated?: boolean;
}

export function PfmStatusPill({ label, tone, icon: Icon, animated = false }: PfmStatusPillProps) {
  return (
    <span
      className={`inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS_TONE_CLASS[tone]}`}
    >
      <Icon className={`h-3.5 w-3.5 ${animated ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
      {label}
    </span>
  );
}

interface PfmMetricTileProps {
  label: string;
  value: ReactNode;
  title?: string;
  className?: string;
}

export function PfmMetricTile({ label, value, title, className = '' }: PfmMetricTileProps) {
  return (
    <div
      className={`min-w-0 rounded-[var(--pfm-radius-control,8px)] border px-3 py-2.5 ${className}`}
      style={RESULT_SUBTLE_SURFACE_STYLE}
    >
      <dt className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#64748b)]">
        {label}
      </dt>
      <dd
        className="mt-1 truncate text-[13px] font-medium text-[var(--pfm-text,#0f172a)]"
        title={title}
      >
        {value}
      </dd>
    </div>
  );
}
