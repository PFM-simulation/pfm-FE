'use client';

import * as SliderPrimitive from '@radix-ui/react-slider';
import { useLayoutEffect, useMemo, useRef } from 'react';

import { useVtkSliderScrub } from './useVtkSliderScrub';
import { cn } from '@/lib/utils';

import type {
  VtkPhysicalTimeCatalogEntry,
  VtkPhysicalTimeCatalogStatus,
} from './useVtkPhysicalTimeCatalog';

interface TimelineSliderProps {
  ariaLabel: string;
  disabled: boolean;
  marks: number[];
  max: number;
  min: number;
  step: number;
  value: number;
  valueText: string;
  draftValueText: (value: number) => string;
  onValueChange: (value: number) => void;
  onStep: (direction: -1 | 1) => void;
}

const TIMELINE_THUMB_SIZE_PX = 16;

function TimelineTickCanvas({ marks }: { marks: number[] }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    if (!canvas || !container) return undefined;

    const draw = () => {
      const bounds = container.getBoundingClientRect();
      const width = Math.max(1, bounds.width);
      const height = Math.max(1, bounds.height + 8);
      const pixelRatio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const context = canvas.getContext('2d');
      if (!context) return;

      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.strokeStyle = getComputedStyle(container).getPropertyValue('--pfm-text-muted').trim()
        || '#5d6b7c';
      context.globalAlpha = marks.length > 500 ? 0.42 : 0.7;
      context.lineWidth = 1;
      context.beginPath();
      const thumbCenterInset = Math.min(TIMELINE_THUMB_SIZE_PX / 2, width / 2);
      const thumbTravelWidth = Math.max(0, width - (thumbCenterInset * 2));
      marks.forEach(mark => {
        const normalizedMark = Math.min(1, Math.max(0, mark));
        const x = thumbCenterInset + (normalizedMark * thumbTravelWidth);
        context.moveTo(x, 0);
        context.lineTo(x, height);
      });
      context.stroke();
    };

    draw();
    const resizeObserver = new ResizeObserver(draw);
    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, [marks]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute -top-1 left-0 z-10"
    />
  );
}

function TimelineSlider({
  ariaLabel,
  disabled,
  marks,
  max,
  min,
  step,
  value,
  valueText,
  draftValueText,
  onValueChange,
  onStep,
}: TimelineSliderProps) {
  const scrub = useVtkSliderScrub(value, onValueChange);
  return (
    <SliderPrimitive.Root
      aria-label={ariaLabel}
      className="relative flex h-11 w-full touch-none md:h-5 select-none items-center"
      disabled={disabled}
      min={min}
      max={max}
      step={step}
      value={[scrub.value]}
      onPointerDownCapture={scrub.start}
      onPointerCancel={scrub.cancel}
      onLostPointerCapture={scrub.finish}
      onBlur={scrub.finish}
      onValueChange={nextValue => scrub.change(nextValue[0] ?? min)}
      onValueCommit={nextValue => scrub.commit(nextValue[0] ?? min)}
      onKeyDown={event => {
        if (disabled || event.defaultPrevented || event.nativeEvent.isComposing) return;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        // A physical-time increment can round back to the same output; arrows use catalog entries.
        event.preventDefault();
        onStep(event.key === 'ArrowLeft' ? -1 : 1);
      }}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow rounded-full bg-[var(--pfm-border,#d9e2ec)]">
        <SliderPrimitive.Range className="absolute h-full rounded-full bg-primary/35" />
        <TimelineTickCanvas marks={marks} />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-valuetext={scrub.value === value ? valueText : draftValueText(scrub.value)}
        className="relative z-20 block h-4 w-4 rounded-full border-2 border-primary bg-background shadow-sm ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45"
      />
    </SliderPrimitive.Root>
  );
}

function formatPhysicalTime(value: number): string {
  if (value === 0) return '0 s';
  const absoluteValue = Math.abs(value);
  if (absoluteValue >= 1_000 || absoluteValue < 0.001) {
    return `${value.toExponential(3)} s`;
  }
  return `${Number(value.toPrecision(6))} s`;
}

function findNearestPhysicalEntry(
  entriesByPhysicalTime: VtkPhysicalTimeCatalogEntry[],
  physicalTime: number,
): VtkPhysicalTimeCatalogEntry | null {
  if (entriesByPhysicalTime.length === 0) return null;

  let lowerIndex = 0;
  let upperIndex = entriesByPhysicalTime.length - 1;
  while (lowerIndex < upperIndex) {
    const middleIndex = Math.floor((lowerIndex + upperIndex) / 2);
    if (entriesByPhysicalTime[middleIndex].physicalTime < physicalTime) {
      lowerIndex = middleIndex + 1;
    } else {
      upperIndex = middleIndex;
    }
  }

  const upperEntry = entriesByPhysicalTime[lowerIndex];
  const lowerEntry = entriesByPhysicalTime[Math.max(0, lowerIndex - 1)];
  return Math.abs(lowerEntry.physicalTime - physicalTime)
    <= Math.abs(upperEntry.physicalTime - physicalTime)
    ? lowerEntry
    : upperEntry;
}

export function VtkTimestepTimeline({
  className,
  showPhysicalTime = true,
  currentTimestep,
  physicalTimeEntries,
  physicalTimeStatus,
  physicalTimeProgressLabel,
  physicalTimeUnavailableLabel,
  physicalTimeLabel,
  timestepLabel,
  timesteps,
  onTimestepChange,
}: {
  className?: string;
  showPhysicalTime?: boolean;
  currentTimestep: number | null;
  physicalTimeEntries: VtkPhysicalTimeCatalogEntry[];
  physicalTimeStatus: VtkPhysicalTimeCatalogStatus;
  physicalTimeProgressLabel: string;
  physicalTimeUnavailableLabel: string;
  physicalTimeLabel: string;
  timestepLabel: string;
  timesteps: number[];
  onTimestepChange: (timestep: number) => void;
}) {
  // A lone result uses a presentation-only 0..1 range, independent of its real labels.
  const isSingleTimestep = timesteps.length === 1;
  const currentTimestepIndex = Math.max(0, timesteps.indexOf(currentTimestep ?? timesteps[0]));
  const timestepCoordinateMax = isSingleTimestep ? 1 : Math.max(1, timesteps[timesteps.length - 1] ?? 0);
  const timestepCoordinateStep = timesteps.length <= 1
    ? 1
    : timestepCoordinateMax / (timesteps.length - 1);
  const currentTimestepCoordinate = isSingleTimestep ? 1 : currentTimestepIndex * timestepCoordinateStep;
  const timestepMarks = useMemo(() => (
    timesteps.length <= 1
      ? [isSingleTimestep ? 1 : 0]
      : timesteps.map((_, index) => index / (timesteps.length - 1))
  ), [timesteps, isSingleTimestep]);
  const physicalTimeEntriesByTime = useMemo(() => (
    [...physicalTimeEntries].sort((left, right) => (
      left.physicalTime - right.physicalTime || left.timestep - right.timestep
    ))
  ), [physicalTimeEntries]);
  const physicalTimeRange = useMemo(() => (
    physicalTimeEntriesByTime.length === 0
      ? null
      : {
        min: physicalTimeEntriesByTime[0].physicalTime,
        max: physicalTimeEntriesByTime[physicalTimeEntriesByTime.length - 1].physicalTime,
      }
  ), [physicalTimeEntriesByTime]);
  const physicalTimeMarks = useMemo(() => {
    if (!physicalTimeRange) return [];
    const span = physicalTimeRange.max - physicalTimeRange.min;
    if (span === 0) return [0.5];
    return physicalTimeEntries.map(entry => (
      (entry.physicalTime - physicalTimeRange.min) / span
    ));
  }, [physicalTimeEntries, physicalTimeRange]);
  const currentPhysicalTimeEntry = currentTimestep === null
    ? null
    : physicalTimeEntries.find(entry => entry.timestep === currentTimestep) ?? null;
  const hasPhysicalTimeRange = physicalTimeRange !== null
    && physicalTimeRange.max > physicalTimeRange.min;
  const physicalTimeValue = currentPhysicalTimeEntry?.physicalTime
    ?? physicalTimeRange?.min
    ?? 0;
  const physicalTimeValueLabel = physicalTimeStatus === 'loading'
    ? `${currentPhysicalTimeEntry ? formatPhysicalTime(currentPhysicalTimeEntry.physicalTime) + ' · ' : ''}${physicalTimeProgressLabel}`
    : currentPhysicalTimeEntry
      ? formatPhysicalTime(currentPhysicalTimeEntry.physicalTime)
      : physicalTimeUnavailableLabel;

  const moveToAdjacentTimestep = (direction: -1 | 1) => {
    const nextIndex = currentTimestepIndex + direction;
    if (nextIndex < 0 || nextIndex >= timesteps.length) return;
    onTimestepChange(timesteps[nextIndex]);
  };

  return (
    <div
      className={cn(
        'grid min-w-[min(100%,240px)] flex-[1_1_300px] grid-cols-[56px_minmax(0,1fr)_80px] items-center gap-x-2 gap-y-0.5',
        className,
      )}
    >
      <span className="truncate text-[0.625rem] font-medium text-[var(--pfm-text-muted,#5d6b7c)]">
        {timestepLabel}
      </span>
      <TimelineSlider
        ariaLabel={timestepLabel}
        disabled={timesteps.length <= 1}
        marks={timestepMarks}
        min={0}
        max={timestepCoordinateMax}
        step={timestepCoordinateStep}
        value={currentTimestepCoordinate}
        valueText={String(currentTimestep ?? timesteps[0] ?? 0)}
        draftValueText={coordinate => String(timesteps[Math.round(coordinate / timestepCoordinateStep)] ?? 0)}
        onStep={moveToAdjacentTimestep}
        onValueChange={coordinate => {
          if (isSingleTimestep) return;
          const index = timesteps.length <= 1
            ? 0
            : Math.round((coordinate / timestepCoordinateMax) * (timesteps.length - 1));
          const timestep = timesteps[index];
          if (timestep !== undefined) onTimestepChange(timestep);
        }}
      />
      <span className="truncate text-right font-mono text-[0.625rem] tabular-nums text-[var(--pfm-text,#132238)]">
        {currentTimestep ?? timesteps[0] ?? 0}
      </span>

      {showPhysicalTime && <>
      <span className="truncate text-[0.625rem] font-medium text-[var(--pfm-text-muted,#5d6b7c)]">
        {physicalTimeLabel}
      </span>
      <TimelineSlider
        ariaLabel={physicalTimeLabel}
        disabled={isSingleTimestep || !hasPhysicalTimeRange || currentPhysicalTimeEntry === null}
        marks={isSingleTimestep ? timestepMarks : physicalTimeMarks}
        min={isSingleTimestep ? 0 : physicalTimeRange?.min ?? 0}
        max={!isSingleTimestep && hasPhysicalTimeRange ? physicalTimeRange.max : 1}
        step={!isSingleTimestep && hasPhysicalTimeRange
          ? Math.max(Number.EPSILON, (physicalTimeRange.max - physicalTimeRange.min) / 10_000)
          : 1}
        value={isSingleTimestep ? 1 : physicalTimeValue}
        valueText={physicalTimeValueLabel}
        draftValueText={formatPhysicalTime}
        onStep={moveToAdjacentTimestep}
        onValueChange={physicalTime => {
          if (isSingleTimestep) return;
          const entry = findNearestPhysicalEntry(physicalTimeEntriesByTime, physicalTime);
          if (entry) onTimestepChange(entry.timestep);
        }}
      />
      <span
        className="truncate text-right font-mono text-[0.625rem] tabular-nums text-[var(--pfm-text,#132238)]"
        title={physicalTimeValueLabel}
      >
        {physicalTimeValueLabel}
      </span>
      </>}
    </div>
  );
}
