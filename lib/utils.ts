import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const REL_TIME_FORMATTER = new Intl.RelativeTimeFormat('ko', { numeric: 'auto' });

export function formatRelativeTime(input: string | null | undefined): string {
  if (!input) return '';
  const normalized =
    input.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(input) ? input : input + 'Z';
  const t = new Date(normalized).getTime();
  if (Number.isNaN(t)) return '';
  const diffSec = Math.floor((Date.now() - t) / 1000);
  if (diffSec < 60) return '방금';
  if (diffSec < 3600) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 60), 'minute');
  if (diffSec < 86400) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 3600), 'hour');
  if (diffSec < 7 * 86400) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 86400), 'day');
  return new Date(normalized).toISOString().slice(0, 10);
}
