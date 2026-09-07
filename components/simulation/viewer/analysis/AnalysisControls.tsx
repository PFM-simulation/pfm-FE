import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { AnalysisConfig, AnalysisInstance } from './analysisTypes';
import styles from './AnalysisWorkspace.module.css';

export function AnalysisControls({ instance, model, fields, onChange, onFieldChange, onPick }: {
  instance: AnalysisInstance; model: VtkRectilinearPointCloud | null; fields: string[];
  onChange: (config: AnalysisConfig) => void; onFieldChange: (field: string) => void; onPick: () => void;
}) {
  const { config, type } = instance;
  const change = (patch: Partial<AnalysisConfig>) => onChange({ ...config, ...patch });
  const range = model?.scalarArrays.find(field => field.name === instance.field)?.range;
  const axisUnavailable = (axis: number) => (model?.coordinateAxes[axis].length ?? 0) <= (model?.dataMode === 'cell' ? 2 : 1);
  const number = (label: string, key: 'min' | 'max' | 'bins' | 'position' | 'regionId', min?: number, max?: number) => <label>{label}<input type="number" step={key === 'bins' || key === 'regionId' ? 1 : 'any'} min={min} max={max} value={Number.isFinite(config[key]) ? config[key] : ''} onChange={event => change({ [key]: event.target.value === '' ? NaN : Number(event.target.value) })} /></label>;
  return <div className={styles.controls}>
    <label>Field<select value={instance.field} onChange={event => onFieldChange(event.target.value)}>{!fields.includes(instance.field) && <option value={instance.field}>{instance.field || '로드된 field 없음'} (미사용 가능)</option>}{fields.map(field => <option key={field} value={field}>{field}</option>)}</select></label>
    {range && <p>Field min/max: {range[0]} / {range[1]}</p>}
    {['threshold', 'histogram', 'connectivity'].includes(type) && <>
      <div className={styles.pair}>{number('최소값', 'min')}{number('최대값', 'max')}</div>
      {type === 'threshold' && range && range[0] < range[1] && <><label>최소 범위<input type="range" min={range[0]} max={range[1]} step={(range[1] - range[0]) / 1000} value={config.min} onChange={event => change({ min: Number(event.target.value) })} /></label><label>최대 범위<input type="range" min={range[0]} max={range[1]} step={(range[1] - range[0]) / 1000} value={config.max} onChange={event => change({ max: Number(event.target.value) })} /></label></>}
    </>}
    {type === 'histogram' && number('구간 수 (bins)', 'bins', 1, 256)}
    {type === 'slice' && <><label>축<select value={config.axis} onChange={event => { const axis = Number(event.target.value) as 0 | 1 | 2; change({ axis, position: model ? (model.bounds[axis * 2] + model.bounds[axis * 2 + 1]) / 2 : 0 }); }}>{[0, 1, 2].map(axis => <option key={axis} value={axis} disabled={axisUnavailable(axis)}>{'XYZ'[axis]}{axisUnavailable(axis) ? ' (단일층 · 이동 불가)' : ''}</option>)}</select></label>{number('요청 좌표 (가장 가까운 격자층)', 'position')}{model && <input aria-label="Slice 위치" type="range" min={model.bounds[config.axis * 2]} max={model.bounds[config.axis * 2 + 1]} step="any" value={config.position} onChange={event => change({ position: Number(event.target.value) })} />}</>}
    {type === 'contour' && <label>등치값 (쉼표 구분, 최대 8개)<input value={config.isoValues} onChange={event => change({ isoValues: event.target.value })} /></label>}
    {type === 'probe' && <button type="button" onClick={onPick}>캔버스에서 위치 지정</button>}
    {type === 'calculator' && <><label>수식<input value={config.expression} maxLength={512} placeholder="sqrt(VX*VX + VY*VY)" onChange={event => change({ expression: event.target.value })} /></label><p>+, −, *, /, 괄호, sqrt·abs·log·exp. 파생 생성 입력은 원본 field만 지원합니다.</p></>}
    {type === 'gradient' && <label>성분<select value={config.component} onChange={event => change({ component: event.target.value as AnalysisConfig['component'] })}><option value="magnitude">크기</option><option value="x">X</option><option value="y">Y</option><option value="z">Z</option></select></label>}
    {['calculator', 'gradient'].includes(type) && <label>출력 field 이름<input value={config.outputName} maxLength={64} onChange={event => change({ outputName: event.target.value })} /></label>}
    {type === 'connectivity' && number('강조할 영역 ID (0 = 전체)', 'regionId', 0)}
    {type === 'timePlot' && <label>시간 추적 통계<select value={config.metric} onChange={event => change({ metric: event.target.value as AnalysisConfig['metric'] })}><option value="mean">평균</option><option value="min">최솟값</option><option value="max">최댓값</option></select></label>}
  </div>;
}
