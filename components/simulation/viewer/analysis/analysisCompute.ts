import { buildCustomFieldPointCloud, parseCustomFieldExpression } from '../vtkCustomField';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { AnalysisGeometry, AnalysisInstance, AnalysisResult } from './analysisTypes';
import { computeContour } from './analysisContour';
import { buildAnalysisTopology, computeIntegral } from './analysisTopology';
import { computeProbePhaseFractions, type ProbePhaseSource } from './probePhaseFractions';

function statistics(values: Float32Array): Record<string, number | null> {
  const finite = values.filter(Number.isFinite).sort();
  let mean = 0, squared = 0, sum = 0;
  finite.forEach((value, index) => { const delta = value - mean; mean += delta / (index + 1); squared += delta * (value - mean); sum += value; });
  const quantile = (fraction: number) => {
    if (!finite.length) return null;
    const offset = (finite.length - 1) * fraction;
    return finite[Math.floor(offset)] + (finite[Math.ceil(offset)] - finite[Math.floor(offset)]) * (offset % 1);
  };
  return { count: finite.length, invalidCount: values.length - finite.length, min: finite[0] ?? null, max: finite[finite.length - 1] ?? null,
    mean: finite.length ? mean : null, median: quantile(0.5), standardDeviation: finite.length ? Math.sqrt(squared / finite.length) : null,
    variance: finite.length ? squared / finite.length : null, percentile25: quantile(0.25), percentile75: quantile(0.75), sum };
}

function pointGeometry(model: VtkRectilinearPointCloud, values: Float32Array, included: (point: number) => boolean): AnalysisGeometry {
  const selected: number[] = [];
  for (let point = 0; point < model.pointCount; point++) if (included(point) && Number.isFinite(values[point])) selected.push(point);
  const points = new Float32Array(selected.length * 3), scalars = new Float32Array(selected.length), vertices = new Uint32Array(selected.length * 2);
  selected.forEach((id, index) => { points.set(model.points.subarray(id * 3, id * 3 + 3), index * 3); scalars[index] = values[id]; vertices[index * 2] = 1; vertices[index * 2 + 1] = index; });
  return { points, scalars, vertices };
}

function gradient(model: VtkRectilinearPointCloud, values: Float32Array, component: AnalysisInstance['config']['component']): Float32Array {
  const { dimensions, offsets, pointIds } = buildAnalysisTopology(model);
  const output = new Float32Array(model.pointCount).fill(NaN);
  for (let address = 0; address < pointIds.length; address++) {
    const point = pointIds[address];
    if (point < 0) continue;
    const vector = offsets.map((offset, axis) => {
      if (dimensions[axis] === 1) return 0;
      const index = Math.floor(address / offset) % dimensions[axis];
      const before = index > 0 ? pointIds[address - offset] : point;
      const after = index + 1 < dimensions[axis] ? pointIds[address + offset] : point;
      if (before < 0 || after < 0) return NaN;
      return (values[after] - values[before]) / (model.points[after * 3 + axis] - model.points[before * 3 + axis]);
    });
    output[point] = component === 'magnitude' ? Math.hypot(...vector) : vector['xyz'.indexOf(component)];
  }
  return output;
}

function connectivity(model: VtkRectilinearPointCloud, values: Float32Array, instance: AnalysisInstance): AnalysisResult {
  if (model.sampled) throw new Error('샘플링된 격자는 연결성을 보장하지 못합니다. 뷰어 설정에서 원본 해상도를 선택하세요.');
  const { dimensions, offsets, pointIds, axes } = buildAnalysisTopology(model);
  const labels = new Int32Array(pointIds.length), queue = new Int32Array(pointIds.length), pointLabels = new Float32Array(model.pointCount);
  const rows: AnalysisResult['rows'] = [];
  const selected = (point: number) => point >= 0 && Number.isFinite(values[point]) && values[point] >= instance.config.min && values[point] <= instance.config.max;
  let region = 0;
  for (let seed = 0; seed < pointIds.length; seed++) {
    if (labels[seed] || !selected(pointIds[seed])) continue;
    region++; let head = 0, tail = 1; queue[0] = seed; labels[seed] = region;
    while (head < tail) {
      const address = queue[head++]; pointLabels[pointIds[address]] = region;
      for (let axis = 0; axis < 3; axis++) {
        const index = Math.floor(address / offsets[axis]) % dimensions[axis];
        for (const step of [-1, 1]) {
          const nextIndex = index + step;
          if (nextIndex < 0 || nextIndex >= dimensions[axis] || Math.abs(axes[axis][nextIndex] - axes[axis][index]) !== 1) continue;
          const next = address + offsets[axis] * step;
          if (!labels[next] && selected(pointIds[next])) { labels[next] = region; queue[tail++] = next; }
        }
      }
    }
    rows.push({ regionId: region, count: tail });
  }
  rows.sort((a, b) => Number(b.count) - Number(a.count));
  return { columns: ['regionId', 'count'], rows, summary: { regions: region }, geometry: pointGeometry(model, pointLabels, point => pointLabels[point] > 0 && (!instance.config.regionId || pointLabels[point] === instance.config.regionId)) };
}

/** Pure loaded-data analysis entry point. Executed in a Worker, never in a render function. */
export function computeAnalysis(model: VtkRectilinearPointCloud, instance: AnalysisInstance, phaseSources: readonly ProbePhaseSource[] = []): AnalysisResult {
  if (instance.source.kind !== 'original') throw new Error('분석 결과 연결은 아직 지원하지 않습니다. 원본 입력을 선택하세요.');
  const { config, type } = instance;
  const field = model.scalarArrays.find(array => array.name === instance.field);
  if (!field) throw new Error('이 timestep에 선택한 field가 로드되어 있지 않습니다. 다른 field를 선택하세요.');
  const values = field.values;
  if (values.length !== model.pointCount) throw new Error('field 배열과 격자 크기가 일치하지 않습니다.');
  const note = model.sampled ? `표시용 샘플 ${model.pointCount} / 원본 ${model.sourcePointCount}개 기준 (근사 분석)` : `${model.dataMode === 'cell' ? '셀 중심' : '포인트'} ${model.pointCount}개 기준`;
  if (['threshold', 'histogram', 'connectivity'].includes(type) && (!Number.isFinite(config.min) || !Number.isFinite(config.max) || config.min > config.max)) throw new Error('유한한 최소·최대값을 올바른 순서로 입력하세요.');
  if (type === 'calculator' || type === 'gradient') {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(config.outputName)) throw new Error('출력 이름은 영문/숫자/밑줄로 입력하고 숫자로 시작하지 마세요.');
    if (model.scalarArrays.some(array => array.name === config.outputName)) throw new Error('동일한 이름의 field가 이미 있습니다.');
    let calculated: Float32Array;
    if (type === 'calculator') {
      const parsed = parseCustomFieldExpression(config.expression, model.scalarArrays.map(array => array.name));
      if (parsed.ok === false) throw new Error(parsed.error);
      calculated = buildCustomFieldPointCloud(model, [], parsed.spec).scalars!;
    } else calculated = gradient(model, values, config.component);
    const summary = statistics(calculated);
    if (!summary.count) throw new Error('계산 결과가 모두 유효하지 않습니다. 식과 입력값을 확인하세요.');
    return { columns: Object.keys(summary), rows: [summary], note, derived: { name: config.outputName, values: calculated, range: [summary.min!, summary.max!] }, geometry: pointGeometry(model, calculated, () => true) };
  }
  if (type === 'probe') {
    if (!config.coordinate) return { columns: [], rows: [], note: '이 카드의 위치 지정을 누른 뒤 캔버스를 클릭하세요.' };
    let nearest = -1, distance = Infinity;
    for (let point = 0; point < model.pointCount; point++) {
      let squared = 0;
      for (let axis = 0; axis < 3; axis++) squared += (model.points[point * 3 + axis] - config.coordinate[axis]) ** 2;
      if (squared < distance) { nearest = point; distance = squared; }
    }
    if (nearest < 0) throw new Error('선택 가능한 포인트가 없습니다.');
    const row = { x: model.points[nearest * 3], y: model.points[nearest * 3 + 1], z: model.points[nearest * 3 + 2], i: model.gridIndices[nearest * 3], j: model.gridIndices[nearest * 3 + 1], k: model.gridIndices[nearest * 3 + 2], value: Number.isFinite(values[nearest]) ? values[nearest] : null };
    return { columns: Object.keys(row), rows: [row], note, phaseFractions: computeProbePhaseFractions(model, nearest, phaseSources), geometry: pointGeometry(model, values, point => point === nearest) };
  }
  if (type === 'slice') {
    if (![0, 1, 2].includes(config.axis) || !Number.isFinite(config.position)) throw new Error('단면 축과 좌표를 확인하세요.');
    const coordinates = new Set<number>();
    for (let point = 0; point < model.pointCount; point++) coordinates.add(model.points[point * 3 + config.axis]);
    if (coordinates.size <= 1) throw new Error('이 축은 한 층뿐이므로 이동 가능한 단면이 없습니다.');
    const position = [...coordinates].reduce((a, b) => Math.abs(a - config.position) < Math.abs(b - config.position) ? a : b);
    const geometry = pointGeometry(model, values, point => model.points[point * 3 + config.axis] === position);
    return { columns: ['axis', 'coordinate', 'count'], rows: [{ axis: 'XYZ'[config.axis], coordinate: position, count: geometry.points.length / 3 }], geometry, note: `${note}; 가장 가까운 격자층, 포인트 표현` };
  }
  if (type === 'threshold') {
    const geometry = pointGeometry(model, values, point => values[point] >= config.min && values[point] <= config.max);
    return { columns: ['min', 'max', 'count'], rows: [{ min: config.min, max: config.max, count: geometry.points.length / 3 }], geometry, note: `${note}; 포인트/셀 중심 추출` };
  }
  if (type === 'contour') {
    const levels = config.isoValues.split(/[,;\s]+/).filter(Boolean).map(Number);
    if (!levels.length || levels.length > 8 || levels.some(value => !Number.isFinite(value))) throw new Error('유한한 등치값을 1~8개 입력하세요.');
    const geometry = computeContour(model, values, levels);
    return { columns: ['isoValue'], rows: levels.map(isoValue => ({ isoValue })), geometry, note: `${note}; 선형 보간 (셀 데이터는 중심 사이 보간)` };
  }
  if (type === 'connectivity') return { ...connectivity(model, values, instance), note };
  if (type === 'histogram') {
    if (!Number.isInteger(config.bins) || config.bins < 1 || config.bins > 256) throw new Error('구간 수는 1~256 정수여야 합니다.');
    const bins = Array.from({ length: config.bins }, (_, index) => ({ min: config.min + (config.max - config.min) * index / config.bins, max: config.min + (config.max - config.min) * (index + 1) / config.bins, count: 0 }));
    let count = 0;
    for (const value of values) if (Number.isFinite(value) && value >= config.min && value <= config.max) {
      const index = config.min === config.max ? 0 : Math.min(config.bins - 1, Math.floor((value - config.min) / (config.max - config.min) * config.bins));
      bins[index].count++; count++;
    }
    return { columns: ['min', 'max', 'count'], rows: bins, summary: { count, total: values.length }, note };
  }
  const summary = statistics(values);
  if (type === 'integrate') {
    const dimension = model.coordinateAxes.filter(axis => axis.length > 1).length;
    const row = { sum: summary.sum, average: summary.mean, integral: computeIntegral(model, values), count: summary.count, dimension };
    return { columns: Object.keys(row), rows: [row], note: `${note}; 적분 단위: field × 좌표단위^${dimension}. 셀: 체적 가중 합, 포인트: 사다리꼴 구적. 샘플링/무효값 존재 시 적분 미제공.` };
  }
  return { columns: Object.keys(summary), rows: [summary], note };
}
