'use client';

import React, { useId } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import type { ChatHistogramData } from './chatHistogram';

/** Plot existing binned sample counts; do not recompute raw fields or infer physical units. */
export function ChatHistogram({ data }: { data: ChatHistogramData }) {
  const { language } = useOptionalLanguage();
  const korean = language === 'ko';
  const titleId = useId();
  const descriptionId = useId();
  const { bins, total } = data;
  const left = 88, top = 32, width = 500, height = 210;
  const lower = bins[0].lower, upper = bins[bins.length - 1].upper;
  const maximum = Math.max(...bins.map(bin => bin.count));
  const constant = lower === upper;
  const position = (value: number): number => left + (value - lower) / (upper - lower) * width;
  const precision = lower !== upper && lower.toPrecision(5) === upper.toPrecision(5) ? 17 : 5;
  const format = (value: number): string => Number(value.toPrecision(precision)).toString();
  const yTicks = [...new Set(Array.from({ length: 5 }, (_, index) => Math.round(maximum * index / 4)))];
  const xTicks = constant ? [lower] : Array.from({ length: 5 }, (_, index) => lower + (upper - lower) * index / 4);
  const title = korean ? '값의 분포 · 히스토그램' : 'Value distribution · Histogram';

  return (
    <figure className="not-prose my-3 rounded-lg border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] p-3 text-[var(--pfm-text,#132238)]">
      <figcaption className="mb-2 text-sm font-semibold">{title}</figcaption>
      <div className="max-w-full overflow-x-auto" role="region" aria-label={title} tabIndex={0}>
      <svg viewBox="0 0 640 330" role="img" aria-labelledby={`${titleId} ${descriptionId}`} className="block h-auto w-full min-w-[28rem]">
        <title id={titleId}>{title}</title>
        <desc id={descriptionId}>{korean
          ? `${bins.length}개 구간, 표본 ${total.toLocaleString()}개. 각 막대 높이는 구간별 표본 수입니다. 정확한 값은 아래 표에서 확인하세요.`
          : `${bins.length} bins, ${total.toLocaleString()} samples. Bar heights show sample counts. Exact values are in the table below.`}</desc>
        {yTicks.map(count => {
          const y = top + height * (1 - count / maximum);
          return <g key={count}>
            <line x1={left} x2={left + width} y1={y} y2={y} stroke="currentColor" opacity="0.12" />
            <text x={left - 10} y={y + 6} textAnchor="end" fontSize="17" fill="currentColor">{count >= 1e6 ? count.toExponential(1) : count.toLocaleString()}</text>
          </g>;
        })}
        {bins.map((bin, index) => {
          const x = constant ? left + width * 0.3 : position(bin.lower);
          const barWidth = constant ? width * 0.4 : position(bin.upper) - x;
          const barHeight = height * bin.count / maximum;
          return <rect key={index} x={x} y={top + height - barHeight} width={barWidth} height={barHeight}
            fill="var(--pfm-primary,#1d4ed8)" fillOpacity="0.8" stroke="var(--pfm-surface,#fff)" strokeWidth="0.7">
            <title>{bin.label}: {bin.count.toLocaleString()} ({(bin.count / total * 100).toFixed(2)}%)</title>
          </rect>;
        })}
        <path d={`M${left},${top} V${top + height} H${left + width}`} fill="none" stroke="currentColor" />
        {xTicks.map((value, index) => <text key={index} x={constant ? left + width / 2 : position(value)}
          y={top + height + 26} textAnchor="middle" fontSize="17" fill="currentColor">{format(value)}</text>)}
        <text x={left} y="20" fontSize="17" fill="currentColor">{korean ? '표본 수' : 'Sample count'}</text>
        <text x={left + width / 2} y="305" textAnchor="middle" fontSize="19" fill="currentColor">{korean ? '원본 필드 값' : 'Original field value'}</text>
      </svg>
      </div>
      <p className="mt-1 text-xs">{korean
        ? `표본 ${total.toLocaleString()}개 · 막대 높이: 표본 수 (상분율이 아님)`
        : `${total.toLocaleString()} samples · Bar height: sample count (not phase fraction)`}</p>
      {constant && <p className="mt-1 text-xs">{korean
        ? '모든 표본 값이 같습니다. 단일 막대의 가로 폭은 표시용이며 실제 값의 범위를 뜻하지 않습니다.'
        : 'All samples have the same value. The single bar width is illustrative, not a value range.'}</p>}
    </figure>
  );
}
