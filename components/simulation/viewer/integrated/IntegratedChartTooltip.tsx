'use client';

import { useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { INTEGRATED_CHART_GEOMETRY as geometry } from './IntegratedChartTypes';
import { formatIntegratedHoverValue, type IntegratedChartHover } from './integratedChartHover';
import styles from './IntegratedCharts.module.css';

/** Position the non-interactive value card inside the plot, including narrow/mobile and expanded views. */
export function IntegratedChartTooltip({ hit, id }: { hit: IntegratedChartHover; id: string }): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 8, top: 8 });
  useLayoutEffect(() => {
    const tooltip = ref.current, container = tooltip?.parentElement;
    if (!tooltip || !container) return;
    const place = (): void => {
      const width = container.clientWidth, height = container.clientHeight;
      const x = hit.plotX / geometry.width * width, y = hit.plotY / geometry.height * height;
      const left = Math.max(8, Math.min(width - tooltip.offsetWidth - 8, x + tooltip.offsetWidth + 12 <= width ? x + 12 : x - tooltip.offsetWidth - 12));
      const top = Math.max(8, Math.min(height - tooltip.offsetHeight - 8, y >= tooltip.offsetHeight + 12 ? y - tooltip.offsetHeight - 12 : y + 12));
      setPosition(previous => previous.left === left && previous.top === top ? previous : { left, top });
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(container); observer?.observe(tooltip);
    return () => observer?.disconnect();
  }, [hit]);

  return <div ref={ref} id={id} role="tooltip" className={styles.valueTooltip} style={position}>
    <div className={styles.tooltipTitle}><span className={styles.swatch} style={{ backgroundColor: hit.color }} /><strong title={hit.label}>{hit.label}</strong></div>
    <div className={styles.tooltipRow}><span title={hit.xLabel}>X · {hit.xLabel}</span><b>{formatIntegratedHoverValue(hit.x)}</b></div>
    <div className={styles.tooltipRow}><span title={hit.label}>Y · {hit.label}</span><b>{formatIntegratedHoverValue(hit.y)}</b></div>
    <p>{hit.interpolated ? `선형 보간 · record ${hit.fromRow + 1}–${hit.toRow + 1}` : `원본 데이터 · record ${hit.fromRow + 1}`}</p>
  </div>;
}
