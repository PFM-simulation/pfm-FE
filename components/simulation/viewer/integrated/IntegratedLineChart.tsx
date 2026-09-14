'use client';

import type { ReactElement } from 'react';
import { AnalysisChartFrame } from '../AnalysisChartFrame';
import type { IntegratedChartView } from './IntegratedChartTypes';
import { IntegratedChartControls } from './IntegratedChartControls';
import { IntegratedChartPlot } from './IntegratedChartPlot';
import { useIntegratedChartViewport } from './useIntegratedChartViewport';
import styles from './IntegratedCharts.module.css';

/** Compose the overlaid plot, viewport controls and shared expand/PNG actions. */
export function IntegratedLineChart({ charts }: { charts: IntegratedChartView[] }): ReactElement {
  const controller = useIntegratedChartViewport(charts);
  const axis = charts[0];
  if (!axis) return <p>Y열을 선택해 주세요.</p>;

  return <section className={styles.chartCard} aria-label="Integrated CSV 그래프 결과">
    <h3>Y열 비교</h3>
    {charts.some(chart => chart.validCount > 0) ? <AnalysisChartFrame showDotToggle xAxisLabel={axis.xLabel} yAxisLabel="값" series={charts.map(chart => ({ label: chart.yLabel, color: chart.color }))}>
      {showDots => (
      <div className={styles.chartSurface}>
        <IntegratedChartControls controller={controller} />
        <ul className={styles.legend} aria-label="Y열 범례">
          {charts.map(chart => <li key={chart.column}><span className={styles.swatch} style={{ backgroundColor: chart.color }} aria-hidden="true" /><span>{chart.yLabel}</span></li>)}
        </ul>
        <IntegratedChartPlot charts={controller.charts} showDots={showDots} onPan={controller.pan} onDrag={controller.drag} />
      </div>
      )}
    </AnalysisChartFrame> : <p>선택한 X·Y열에 함께 표시할 수치가 없습니다.</p>}
    <ul className={styles.seriesSummary} aria-label="Y열 데이터 요약">{charts.map(chart => <li key={chart.column}>
      <p>{chart.yLabel} · {chart.validCount.toLocaleString()}개 유효 record{chart.omittedCount ? ` · 수치가 없는 ${chart.omittedCount.toLocaleString()}개 record는 선을 끊어 표시` : ''}{chart.reduced ? ` · 화면은 극값을 보존한 ${chart.points.length.toLocaleString()}개 점으로 축약` : ''}</p>
    </li>)}</ul>
  </section>;
}
