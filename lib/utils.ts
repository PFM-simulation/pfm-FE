import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export type RelativeTimeLocale = 'ko' | 'en';

const REL_TIME_FORMATTERS: Record<RelativeTimeLocale, Intl.RelativeTimeFormat> = {
  ko: new Intl.RelativeTimeFormat('ko', { numeric: 'auto' }),
  en: new Intl.RelativeTimeFormat('en', { numeric: 'auto' }),
};

const REL_TIME_JUST_NOW: Record<RelativeTimeLocale, string> = {
  ko: '방금',
  en: 'just now',
};

export function formatRelativeTime(
  input: string | null | undefined,
  locale: RelativeTimeLocale = 'ko',
): string {
  if (!input) return '';
  const normalized =
    input.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(input) ? input : input + 'Z';
  const t = new Date(normalized).getTime();
  if (Number.isNaN(t)) return '';
  const diffSec = Math.floor((Date.now() - t) / 1000);
  const formatter = REL_TIME_FORMATTERS[locale];
  if (diffSec < 60) return REL_TIME_JUST_NOW[locale];
  if (diffSec < 3600) return formatter.format(-Math.floor(diffSec / 60), 'minute');
  if (diffSec < 86400) return formatter.format(-Math.floor(diffSec / 3600), 'hour');
  if (diffSec < 7 * 86400) return formatter.format(-Math.floor(diffSec / 86400), 'day');
  return new Date(normalized).toISOString().slice(0, 10);
}
