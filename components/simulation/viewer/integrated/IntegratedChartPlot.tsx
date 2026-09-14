'use client';

import { useId, useMemo, useState, type PointerEvent, type ReactElement } from 'react';
import { INTEGRATED_CHART_GEOMETRY as geometry, type IntegratedChartView } from './IntegratedChartTypes';
import { formatIntegratedValue } from './integratedChartModel';
import { isIntegratedPointVisible, type IntegratedViewportAxis } from './integratedChartViewport';
import { useIntegratedPlotNavigation } from './useIntegratedPlotNavigation';
import { findIntegratedChartHover, integratedPointHover, type IntegratedChartHover } from './integratedChartHover';
import { IntegratedChartTooltip } from './IntegratedChartTooltip';
import styles from './IntegratedCharts.module.css';

interface IntegratedChartPlotProps {
  charts: IntegratedChartView[];
  showDots?: boolean;
  onPan: (axis: IntegratedViewportAxis, fraction: number) => void;
  onDrag: (xFraction: number, yFraction: number) => void;
}

/** Each inline/expanded SVG owns its wheel listener and clip ID while sharing the parent's viewport. */
export function IntegratedChartPlot({ charts, showDots = true, onPan, onDrag }: IntegratedChartPlotProps): ReactElement {
  const navigation = useIntegratedPlotNavigation(onPan, onDrag);
  const clipId = `integrated-plot-${useId().replace(/:/g, '')}`;
  const tooltipId = `${clipId}-tooltip`;
  const [hovered, setHovered] = useState<{ charts: IntegratedChartView[]; hit: IntegratedChartHover; index?: number } | null>(null);
  const candidates = useMemo(() => charts.flatMap(chart => chart.points.filter(isIntegratedPointVisible).map(point => ({ chart, point }))), [charts]);
  const selected = hovered?.charts === charts && !navigation.panReady && !navigation.dragging ? hovered.hit : null;
  const axis = charts[0];

  const showNearest = (event: PointerEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) { setHovered(null); return; }
    const x = (event.clientX - box.left) / box.width * geometry.width;
    const y = (event.clientY - box.top) / box.height * geometry.height;
    const hit = findIntegratedChartHover(charts, x, y, (event.pointerType === 'touch' ? 20 : 12) * geometry.width / box.width);
    setHovered(hit ? { charts, hit } : null);
  };

  return <>
    <div className={styles.plotArea}>
    <svg ref={navigation.svgRef} role="img" aria-label={`Y열 비교 / ${axis.xLabel} 그래프`} tabIndex={0} viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      aria-describedby={selected ? tooltipId : undefined}
      data-pan-ready={navigation.panReady} data-dragging={navigation.dragging}
      data-x-min={axis.xDomain[0]} data-x-max={axis.xDomain[1]} data-y-min={axis.yDomain[0]} data-y-max={axis.yDomain[1]}
      width={geometry.width} height={geometry.height} className={styles.chart}
      onPointerMove={event => { if (navigation.moveDrag(event)) setHovered(null); else showNearest(event); }}
      onPointerDown={event => { const started = navigation.beginDrag(event); if (started && event.pointerType !== 'touch') setHovered(null); else showNearest(event); }}
      onPointerUp={navigation.endDrag} onPointerCancel={event => { navigation.endDrag(event); setHovered(null); }} onLostPointerCapture={navigation.endDrag}
      onPointerLeave={event => { if (event.pointerType !== 'touch') setHovered(null); }} onBlur={() => { setHovered(null); navigation.cancelDrag(); }}
      onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || !candidates.length) return;
        event.preventDefault();
        setHovered(previous => {
          const index = Math.max(0, Math.min(candidates.length - 1, (previous?.charts === charts ? previous.index ?? -1 : -1) + (event.key === 'ArrowRight' ? 1 : -1)));
          return { charts, index, hit: integratedPointHover(candidates[index].chart, candidates[index].point) };
        });
      }}>
      <title>{`Y열 비교 / ${axis.xLabel}`}</title>
      <defs><clipPath id={clipId}><rect x={geometry.left} y={geometry.top} width={geometry.width - geometry.left - geometry.right} height={geometry.height - geometry.top - geometry.bottom} /></clipPath></defs>
      {axis.yTicks.map(tick => <g key={tick.position}>
        <line x1={geometry.left} x2={geometry.width - geometry.right} y1={tick.position} y2={tick.position} stroke="#e2e8f0" />
        <text x={geometry.left - 8} y={tick.position + 4} textAnchor="end">{tick.label}</text>
      </g>)}
      <line x1={geometry.left} x2={geometry.left} y1={geometry.top} y2={geometry.height - geometry.bottom} stroke="#64748b" />
      <line x1={geometry.left} x2={geometry.width - geometry.right} y1={geometry.height - geometry.bottom} y2={geometry.height - geometry.bottom} stroke="#64748b" />
      {axis.xTicks.map((tick, index) => <text key={tick.position} x={tick.position} y={geometry.height - 12} textAnchor={index === 0 ? 'start' : index === axis.xTicks.length - 1 ? 'end' : 'middle'}>{tick.label}</text>)}
      <g clipPath={`url(#${clipId})`} data-integrated-plot="true">
        {charts.map(chart => <g key={chart.column}>
          <path data-integrated-series="true" data-series-column={chart.column} data-series-label={chart.yLabel} d={chart.path} fill="none" stroke={chart.color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
          {showDots && chart.points.filter(point => isIntegratedPointVisible(point) && (point.isolated || chart.points.length <= 100)).map(point => <circle key={point.row} cx={point.plotX} cy={point.plotY} r="2.5" fill={chart.color}><title>{`${chart.yLabel} · ${point.x}: ${point.y}`}</title></circle>)}
        </g>)}
        {selected && <g data-analysis-chart-transient="true">
          <line x1={selected.plotX} x2={selected.plotX} y1={geometry.top} y2={geometry.height - geometry.bottom} stroke={selected.color} strokeDasharray="4 3" />
          {showDots && <circle cx={selected.plotX} cy={selected.plotY} r="4" fill={selected.color} stroke="#fff" />}
        </g>}
      </g>
    </svg>
    {selected && <IntegratedChartTooltip hit={selected} id={tooltipId} />}
    </div>
    <div className={styles.axisCaption}><span>X: {axis.xLabel}</span><span>Y: 값 (공통 눈금)</span></div>
    <p className={styles.hoverValue} aria-live="polite">{selected ? `${selected.label} · ${selected.interpolated ? `선형 보간 · record ${selected.fromRow + 1}–${selected.toRow + 1}` : `record ${selected.fromRow + 1}`} · X: ${formatIntegratedValue(selected.x)} · Y: ${formatIntegratedValue(selected.y)}` : '그래프 선을 가리키거나 터치하면 값을 확인할 수 있습니다. 방향키로도 탐색할 수 있습니다.'}</p>
  </>;
}
