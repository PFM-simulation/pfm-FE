import { AnalysisChartFrame } from '../AnalysisChartFrame';
import type { AnalysisInstance, AnalysisResult } from './analysisTypes';
import { downloadAnalysis } from './analysisExport';
import { ProbePhaseResults } from './ProbePhaseResults';
import { useVisualizationDownloadAvailability } from '../downloads/VisualizationDownloadAvailability';
import styles from './AnalysisWorkspace.module.css';

export function AnalysisResults({ instance, result, onDownload }: { instance: AnalysisInstance; result: AnalysisResult; onDownload?: (format: 'csv' | 'json') => void }) {
  const downloadsEnabled = useVisualizationDownloadAvailability();
  const histogram = instance.type === 'histogram';
  const time = instance.type === 'timePlot';
  const chartRows = time ? result.rows.filter(row => typeof row.value === 'number' && Number.isFinite(row.value)) : result.rows;
  const firstTimestep = Number(chartRows[0]?.timestep ?? 0);
  const timestepSpan = Number(chartRows.at(-1)?.timestep ?? firstTimestep) - firstTimestep;
  const timeX = (row: AnalysisResult['rows'][number]) => 35 + (Number(row.timestep) - firstTimestep) / (timestepSpan || 1) * 355;
  const numbers = histogram || time ? result.rows.map(row => Number(histogram ? row.count : row.value)) : [];
  const min = time ? numbers.reduce((min, value) => Number.isFinite(value) ? Math.min(min, value) : min, 0) : 0;
  const max = numbers.reduce((max, value) => Number.isFinite(value) ? Math.max(max, value) : max, 1);
  return <div className={styles.results}>
    {result.note && <p>{result.note}</p>}
    {result.summary && <p>{Object.entries(result.summary).map(([key, value]) => `${key}: ${value}`).join(' · ')}</p>}
    {(histogram || time) && result.rows.length > 0 && <AnalysisChartFrame showDotToggle={time} xAxisLabel={histogram ? instance.field : 'Timestep'} yAxisLabel={histogram ? 'Count' : instance.config.metric}>
      {showDots => (
      <svg role="img" aria-label={`${instance.type} · ${instance.field}`} viewBox="0 0 400 200" className={styles.chart}>
        <line x1="35" y1="170" x2="390" y2="170" stroke="currentColor" />
        <text x="3" y="16" fill="currentColor" fontSize="14">{max.toPrecision(4)}</text>
        <text x="3" y="170" fill="currentColor" fontSize="14">{min.toPrecision(4)}</text>
        {histogram ? result.rows.map((row, index) => {
          const height = Number(row.count) / max * 145;
          return <rect key={index} x={35 + index * 355 / result.rows.length} y={170 - height} width={Math.max(1, 355 / result.rows.length - 1)} height={height} fill="var(--pfm-primary,#07539a)"><title>{`${row.min} ~ ${row.max}: ${row.count}`}</title></rect>;
        }) : <>
          <polyline fill="none" stroke="var(--pfm-primary,#07539a)" strokeWidth="2" points={chartRows.map(row => `${timeX(row)},${170 - (Number(row.value) - min) / (max - min || 1) * 145}`).join(' ')} />
          {showDots && chartRows.map((row, index) => <circle key={index} cx={timeX(row)} cy={170 - (Number(row.value) - min) / (max - min || 1) * 145} r="3" fill="var(--pfm-primary,#07539a)"><title>{`${row.timestep}: ${row.value}`}</title></circle>)}
        </>}
        <text x="35" y="190" fill="currentColor" fontSize="14">{String(histogram ? result.rows[0]?.min : result.rows[0]?.timestep)}</text>
        <text x="390" y="190" textAnchor="end" fill="currentColor" fontSize="14">{String(histogram ? result.rows.at(-1)?.max : result.rows.at(-1)?.timestep)}</text>
      </svg>
      )}
    </AnalysisChartFrame>}
    {result.rows.length === 1 ? <dl className={styles.metrics}>{result.columns.map(column => <div key={column}><dt>{column}</dt><dd>{result.rows[0][column] ?? '—'}</dd></div>)}</dl>
      : result.rows.length > 0 && <div className={styles.table}><table><thead><tr>{result.columns.map(column => <th key={column}>{column}</th>)}</tr></thead><tbody>{result.rows.slice(0, 200).map((row, index) => <tr key={index}>{result.columns.map(column => <td key={column}>{row[column] ?? '—'}</td>)}</tr>)}</tbody></table>{result.rows.length > 200 && <p>{downloadsEnabled ? '상위 200행 표시 · 전체 결과는 CSV/JSON 저장' : '상위 200행 표시'}</p>}</div>}
    {instance.type === 'probe' && result.rows.length > 0 && <ProbePhaseResults phases={result.phaseFractions ?? []} />}
    {downloadsEnabled && result.rows.length > 0 && <div className={styles.actions}><button type="button" onClick={() => onDownload ? onDownload('csv') : downloadAnalysis(instance, result, 'csv')}>CSV</button><button type="button" onClick={() => onDownload ? onDownload('json') : downloadAnalysis(instance, result, 'json')}>JSON</button></div>}
  </div>;
}
