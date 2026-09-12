'use client';

import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { ReactElement } from 'react';
import { INTEGRATED_ZOOM_MIN, INTEGRATED_ZOOM_MAX } from './integratedChartViewport';
import type { IntegratedViewportController } from './useIntegratedChartViewport';
import styles from './IntegratedCharts.module.css';

/** Independent native range controls expose the current magnification to pointer, touch and keyboard users. */
export function IntegratedChartControls({ controller }: { controller: IntegratedViewportController }): ReactElement {
  const { viewport } = controller;
  return <div className={styles.viewportControls} role="group" aria-label="그래프 배율과 이동">
    <div className={styles.range}>{(['x', 'y'] as const).map(axis => <label key={axis}>
      <span className={styles.scaleHeading}><span>{axis.toUpperCase()}축 배율</span><output>{Number(viewport[axis].scale.toPrecision(5))}×</output></span>
      <input className={styles.scaleSlider} type="range" min={INTEGRATED_ZOOM_MIN} max={INTEGRATED_ZOOM_MAX} step="any"
        aria-label={`${axis.toUpperCase()}축 배율`} aria-valuetext={`${Number(viewport[axis].scale.toPrecision(5))}배`}
        value={viewport[axis].scale} onChange={event => controller.setScale(axis, Number(event.target.value))} />
      <span className={styles.scaleLimits} aria-hidden="true"><span>{INTEGRATED_ZOOM_MIN}×</span><span>{INTEGRATED_ZOOM_MAX}×</span></span>
    </label>)}</div>
    <div className={styles.viewportActions}>
      <div role="group" aria-label="그래프 확대와 축소">
        <button type="button" aria-label="그래프 확대" disabled={viewport.x.scale === INTEGRATED_ZOOM_MAX && viewport.y.scale === INTEGRATED_ZOOM_MAX} onClick={() => controller.zoom(2)}><Plus size={16} aria-hidden="true" />확대</button>
        <button type="button" aria-label="그래프 축소" disabled={viewport.x.scale === INTEGRATED_ZOOM_MIN && viewport.y.scale === INTEGRATED_ZOOM_MIN} onClick={() => controller.zoom(0.5)}><Minus size={16} aria-hidden="true" />축소</button>
        <button type="button" onClick={controller.reset}><RotateCcw size={16} aria-hidden="true" />보기 초기화</button>
      </div>
    </div>
    <p>Space + 드래그: 이동 · 휠: Y축 · Shift + 휠: X축 · 터치 화면에서는 그래프를 드래그하세요.</p>
  </div>;
}
