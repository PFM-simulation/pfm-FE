'use client';

import React, { useCallback, useRef } from 'react';

import { cn } from '@/lib/utils';

import {
  moveColorLegendLayout,
  resizeColorLegendLayoutFromEdges,
  type VtkColorLegendLayout,
  type VtkColorLegendResizeEdges,
  type VtkScalarBarTextSettings,
} from './vtkColorMaps';
import { VtkScalarBarSettingsPanel } from './VtkScalarBarSettingsPanel';

export type VtkColorLegendEdge = 'left' | 'right' | 'top' | 'bottom';
type VtkColorLegendCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
type VtkScalarBarPointerMode = 'move' | VtkColorLegendEdge | VtkColorLegendCorner;

interface VtkScalarBarPointerInteraction {
  pointerId: number;
  mode: VtkScalarBarPointerMode;
  startClientX: number;
  startClientY: number;
  startLayout: VtkColorLegendLayout;
}

const RESIZE_EDGES_BY_MODE: Record<Exclude<VtkScalarBarPointerMode, 'move'>, VtkColorLegendResizeEdges> = {
  left: { left: true },
  right: { right: true },
  top: { top: true },
  bottom: { bottom: true },
  'top-left': { top: true, left: true },
  'top-right': { top: true, right: true },
  'bottom-left': { bottom: true, left: true },
  'bottom-right': { bottom: true, right: true },
};

const EDGE_CLASS_NAMES: Record<VtkColorLegendEdge, string> = {
  left: '-left-1.5 bottom-3 top-3 w-3 cursor-ew-resize border-l',
  right: '-right-1.5 bottom-3 top-3 w-3 cursor-ew-resize border-r',
  top: '-top-1.5 left-3 right-3 h-3 cursor-ns-resize border-t',
  bottom: '-bottom-1.5 left-3 right-3 h-3 cursor-ns-resize border-b',
};

const CORNER_CLASS_NAMES: Record<VtkColorLegendCorner, string> = {
  'top-left': '-left-2 -top-2 cursor-nwse-resize',
  'top-right': '-right-2 -top-2 cursor-nesw-resize',
  'bottom-left': '-bottom-2 -left-2 cursor-nesw-resize',
  'bottom-right': '-bottom-2 -right-2 cursor-nwse-resize',
};

const EDGE_ORIENTATIONS: Record<VtkColorLegendEdge, 'horizontal' | 'vertical'> = {
  left: 'vertical',
  right: 'vertical',
  top: 'horizontal',
  bottom: 'horizontal',
};

const EDGES = Object.keys(EDGE_CLASS_NAMES) as VtkColorLegendEdge[];
const CORNERS = Object.keys(CORNER_CLASS_NAMES) as VtkColorLegendCorner[];

export interface VtkScalarBarInteractionOverlayProps {
  avoidRightCanvasControls?: boolean;
  fixedHorizontal?: boolean;
  automaticTextColor: string;
  descriptionId: string;
  fieldName: string;
  layout: VtkColorLegendLayout;
  moveLabel: string;
  resizeLabels: Record<VtkColorLegendEdge, string>;
  textSettings: VtkScalarBarTextSettings;
  instructions: string;
  onLayoutChange: (layout: VtkColorLegendLayout) => void;
  onTextSettingsChange: (settings: VtkScalarBarTextSettings) => void;
}

export function VtkScalarBarInteractionOverlay({
  avoidRightCanvasControls = false,
  fixedHorizontal = false,
  automaticTextColor,
  descriptionId,
  fieldName,
  layout,
  moveLabel,
  resizeLabels,
  textSettings,
  instructions,
  onLayoutChange,
  onTextSettingsChange,
}: VtkScalarBarInteractionOverlayProps) {
  const boundsRef = useRef<HTMLDivElement | null>(null);
  const pointerInteractionRef = useRef<VtkScalarBarPointerInteraction | null>(null);

  const beginPointerInteraction = useCallback((
    event: React.PointerEvent<HTMLElement>,
    mode: VtkScalarBarPointerMode,
  ) => {
    if (event.button !== 0) return;

    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointerInteractionRef.current = {
      pointerId: event.pointerId,
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startLayout: layout,
    };
  }, [layout]);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const interaction = pointerInteractionRef.current;
    const bounds = boundsRef.current?.getBoundingClientRect();
    if (!interaction || interaction.pointerId !== event.pointerId || !bounds?.width || !bounds.height) return;

    event.preventDefault();
    event.stopPropagation();
    const deltaX = (event.clientX - interaction.startClientX) / bounds.width;
    const deltaY = (event.clientY - interaction.startClientY) / bounds.height;

    onLayoutChange(interaction.mode === 'move'
      ? moveColorLegendLayout(interaction.startLayout, deltaX, deltaY)
      : resizeColorLegendLayoutFromEdges(
        interaction.startLayout,
        RESIZE_EDGES_BY_MODE[interaction.mode],
        deltaX,
        deltaY,
      ));
  }, [onLayoutChange]);

  const finishPointerInteraction = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (pointerInteractionRef.current?.pointerId !== event.pointerId) return;

    event.preventDefault();
    event.stopPropagation();
    pointerInteractionRef.current = null;
  }, []);

  const handleMoveKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const deltaByKey: Partial<Record<string, [number, number]>> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const delta = deltaByKey[event.key];
    if (!delta) return;

    event.preventDefault();
    event.stopPropagation();
    onLayoutChange(moveColorLegendLayout(layout, delta[0], delta[1]));
  }, [layout, onLayoutChange]);

  const handleResizeKeyDown = useCallback((
    event: React.KeyboardEvent<HTMLDivElement>,
    edge: VtkColorLegendEdge,
  ) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const deltaByKey: Partial<Record<string, [number, number]>> = edge === 'left' || edge === 'right'
      ? {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
      }
      : {
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
    const delta = deltaByKey[event.key];
    if (!delta) return;

    event.preventDefault();
    event.stopPropagation();
    onLayoutChange(resizeColorLegendLayoutFromEdges(
      layout,
      RESIZE_EDGES_BY_MODE[edge],
      delta[0],
      delta[1],
    ));
  }, [layout, onLayoutChange]);

  const scalarBarCenterX = layout.left + (layout.width / 2);
  const scalarBarCenterY = layout.top + (layout.height / 2);
  const settingsHorizontalPlacement = scalarBarCenterX <= 0.5 ? 'right' : 'left';
  const settingsVerticalAlignment = scalarBarCenterY <= 0.5 ? 'top' : 'bottom';

  return (
    <div ref={boundsRef} className="pointer-events-none absolute inset-0 z-20">
      <div
        role="group"
        tabIndex={fixedHorizontal ? undefined : 0}
        aria-label={`${fieldName}: ${moveLabel}`}
        aria-describedby={descriptionId}
        title={moveLabel}
        data-vtk-scalar-bar-frame="true"
        data-vtk-scalar-bar-field={fieldName}
        data-vtk-scalar-bar-orientation={fixedHorizontal ? 'horizontal' : 'vertical'}
        data-vtk-scalar-bar-action="move"
        className={cn(
          'group pointer-events-auto absolute select-none rounded-sm border',
          !fixedHorizontal && 'cursor-move touch-none',
          'border-transparent transition-colors hover:border-[var(--pfm-border-strong,#c3cfdd)]',
          'focus-visible:outline-none focus-visible:ring-2',
          'focus-visible:ring-[var(--pfm-focus-ring-color,#07539a)] focus-visible:ring-offset-1',
          'focus-within:border-[var(--pfm-primary,#07539a)] active:cursor-grabbing',
        )}
        style={{
          left: `${layout.left * 100}%`,
          top: `${layout.top * 100}%`,
          width: `${layout.width * 100}%`,
          height: `${layout.height * 100}%`,
        }}
        onKeyDown={fixedHorizontal ? undefined : handleMoveKeyDown}
        onPointerDown={fixedHorizontal ? undefined : event => beginPointerInteraction(event, 'move')}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerInteraction}
        onPointerCancel={finishPointerInteraction}
      >
        {!fixedHorizontal && EDGES.map(edge => (
          <div
            key={edge}
            role="separator"
            tabIndex={0}
            aria-label={resizeLabels[edge]}
            aria-orientation={EDGE_ORIENTATIONS[edge]}
            aria-describedby={descriptionId}
            data-vtk-scalar-bar-action={`resize-${edge}`}
            className={cn(
              'absolute z-20 touch-none border-transparent focus-visible:outline-none',
              'hover:border-[var(--pfm-primary,#07539a)]',
              'focus-visible:border-[var(--pfm-focus-ring-color,#07539a)]',
              EDGE_CLASS_NAMES[edge],
            )}
            onKeyDown={event => handleResizeKeyDown(event, edge)}
            onPointerDown={event => beginPointerInteraction(event, edge)}
          />
        ))}
        {!fixedHorizontal && CORNERS.map(corner => (
          <div
            key={corner}
            aria-hidden="true"
            data-vtk-scalar-bar-action={`resize-${corner}`}
            className={cn(
              'absolute z-30 h-4 w-4 touch-none',
              CORNER_CLASS_NAMES[corner],
            )}
            onPointerDown={event => beginPointerInteraction(event, corner)}
          />
        ))}
        <VtkScalarBarSettingsPanel
          triggerSide={avoidRightCanvasControls && scalarBarCenterX > 0.5 ? 'left' : 'right'}
          automaticColor={automaticTextColor}
          horizontalPlacement={settingsHorizontalPlacement}
          settings={textSettings}
          verticalAlignment={settingsVerticalAlignment}
          onSettingsChange={onTextSettingsChange}
        />
      </div>
      <span id={descriptionId} className="sr-only">{instructions}</span>
    </div>
  );
}
