'use client';
import type { ResultScaleBar as ScaleBar } from '@/lib/resultScaleBar';

export function ResultScaleBar({ bar }: { bar: ScaleBar | null }) {
  if (!bar) return null;
  return <div data-testid="result-scale-bar" data-coordinate-length={bar.coordinateLength} aria-label={`물리 길이 스케일 ${bar.label}`} className="pointer-events-none absolute bottom-4 left-4 z-20 rounded bg-white/90 px-3 py-2 text-xs text-slate-900 shadow-sm">
    <span className="mb-1 block font-medium">{bar.label}</span><svg role="presentation" width={bar.pixels + 2} height="12" viewBox={`0 0 ${bar.pixels + 2} 12`}><path d={`M1 1 V11 M1 6 H${bar.pixels + 1} M${bar.pixels + 1} 1 V11`} fill="none" stroke="currentColor" strokeWidth="2" /></svg>
  </div>;
}
