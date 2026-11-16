type Labels = readonly [ko: string, en: string];
interface ProfileCondition { inputName: string; resolvedValue: string }
interface SummarySection { title: string; lines: Array<{ label: string; value: string }> }

/** Explicit physical-condition selection: unknown/runtime/performance fields are never dumped. */
export function summarizePhysicalConditions(parameters: readonly ProfileCondition[], language: 'ko' | 'en') {
  const index = language === 'ko' ? 0 : 1;
  const values = new Map(parameters.map(parameter => [parameter.inputName, parameter.resolvedValue]));
  // Counts define active slots. A present invalid count must not imply every slot is active.
  const activeCount = (name: string) => {
    const raw = values.get(name);
    if (raw === undefined) return Infinity;
    const count = Number(raw.replace(/[dD]/, 'e'));
    return Number.isInteger(count) && count >= 0 ? count : 0;
  };
  const componentCount = activeCount('NABT');
  const phaseCount = activeCount('NPHAT');
  const used = new Set<string>();
  const read = (name: string) => { const value = values.get(name); if (value !== undefined) used.add(name); return value; };
  const text = (labels: Labels) => labels[index];
  const family = (pattern: RegExp, count = Infinity) => [...values.keys()]
    .filter(name => pattern.test(name) && Number(name.match(/\d+$/)?.[0] ?? 0) <= count)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const sections: SummarySection[] = [];
  const section = (title: Labels) => {
    const result: SummarySection = { title: text(title), lines: [] }; sections.push(result); return result;
  };
  const row = (target: SummarySection, label: Labels, value: string | undefined) => {
    if (value !== undefined) target.lines.push({ label: text(label), value });
  };
  const field = (target: SummarySection, label: Labels, name: string) => row(target, label, read(name));
  const phaseName = (number: string) => values.get(`PH${number}`) ?? `${text(['상', 'Phase'])} ${number}`;
  const phaseRows = (target: SummarySection, pattern: RegExp, label: Labels) => {
    for (const name of family(pattern, phaseCount)) {
      const number = name.match(/\d+$/)?.[0];
      row(target, label, `${number ? phaseName(number) : text(['공통', 'Default'])}: ${read(name)}`);
    }
  };

  const alloy = section(['합금계', 'Alloy System']);
  const elements = family(/^AB\d+$/, componentCount);
  row(alloy, ['원소', 'Elements'], elements.length ? `(${elements.length}) ${elements.map(name => read(name)).join(', ')}` : undefined);
  const composition = family(/^WF\d+$/, componentCount).map(name => `${values.get(`AB${name.slice(2)}`) ?? `${text(['원소', 'Element'])} ${name.slice(2)}`}: ${read(name)}`);
  row(alloy, ['중량 분율', 'Weight fractions'], composition.length ? composition.join('; ') : undefined);

  const phases = section(['상', 'Phases']);
  const phaseKeys = family(/^PH\d+$/, phaseCount);
  row(phases, ['고려하는 상', 'Phases considered'], phaseKeys.length ? `(${phaseKeys.length}) ${phaseKeys.map(name => read(name)).join(', ')}` : undefined);
  const matrix = read('MATRIX');
  row(phases, ['초기 모상', 'Initial matrix phase'], matrix ? values.get(matrix) ?? matrix : undefined);
  const primary = read('PRIMARY');
  row(phases, ['PRIMARY 상', 'Primary phase'], primary ? values.get(primary) ?? primary : undefined);
  phaseRows(phases, /^NG\d+$/, ['결정방향 수', 'Grain orientation counts']);
  phaseRows(phases, /^CYCLE\d*$/, ['배향 반복 수', 'Orientation repetitions']);

  const domain = section(['시뮬레이션 영역', 'Simulation Domain']);
  const grid = ['I', 'J', 'K'].map(axis => read(`${axis}MORI`) ?? read(`${axis}M`));
  if (grid.every(value => value !== undefined)) {
    const activeAxes = ['X', 'Y', 'Z'].filter((_, axis) => Number(grid[axis]) > 1);
    row(domain, ['격자', 'Grid'], `${grid.join(' × ')} (${activeAxes.length}D: ${activeAxes.join('-')})`);
  } else grid.forEach((value, axis) => row(domain, [`${['X', 'Y', 'Z'][axis]} 격자점 수`, `Grid points (${['X', 'Y', 'Z'][axis]})`], value));
  const spacing = ['X', 'Y', 'Z'].flatMap(axis => { const value = read(`D${axis}L`); return value === undefined ? [] : [`${axis}: ${value}`]; });
  row(domain, ['격자 간격', 'Grid spacing'], spacing.length ? spacing.join('; ') : undefined);
  field(domain, ['경계 조건', 'Boundary condition'], 'BCTYPE');

  const process = section(['공정 조건', 'Process Conditions']);
  field(process, ['초기 온도', 'Starting temperature'], 'TSTART');
  field(process, ['과냉도', 'Undercooling'], 'TUNDER');
  field(process, ['냉각 속도', 'Cooling rate'], 'COOLRATE');
  for (const axis of ['X', 'Y', 'Z']) field(process, [`온도 구배 (${axis})`, `Temperature gradient (${axis})`], `TEMGRAD${axis}`);
  field(process, ['온도 상한', 'Maximum temperature'], 'ITMAX');
  field(process, ['온도 하한', 'Minimum temperature'], 'ITMIN');

  const energy = section(['계면 에너지', 'Interfacial Energy']);
  phaseRows(energy, /^SIGMASL(?:_PH\d+)?$/, ['고상–액상', 'Solid–liquid']);
  field(energy, ['고상–고상 / 결정립계', 'Solid–solid / grain boundary'], 'SIGMASS');

  const nucleation = section(['핵생성', 'Nucleation']);
  field(nucleation, ['핵 반경 (격자 단위)', 'Nucleus radius (grid units)'], 'IRAD');
  phaseRows(nucleation, /^NUCL_BAN_RADIUS(?:_PH\d+)?$/, ['핵 사이 최소 간격 (격자 단위)', 'Minimum nucleus spacing (grid units)']);
  phaseRows(nucleation, /^NPERIOD(?:_PH\d+)?$/, ['핵생성 확인 간격 (스텝)', 'Nucleation check interval (steps)']);
  phaseRows(nucleation, /^CRITDF(?:_PH\d+)?$/, ['핵생성 임계 구동력', 'Critical driving force for nucleation']);
  // Display the stored constraints; their activation/index convention belongs
  // to the solver contract and is not inferred from the numeric value here.
  for (const [index, axis] of ['X', 'Y', 'Z'].entries()) {
    field(nucleation, [`핵생성 위치 제약 (${axis})`, `Nucleation position constraint (${axis})`], `${['I', 'J', 'K'][index]}WALL`);
  }
  for (const name of family(/^[IJK]NUCL\d+$/)) {
    field(nucleation, [`핵생성 위치 입력 (${name})`, `Nucleation position input (${name})`], name);
  }

  const diffusion = section(['확산', 'Diffusion']);
  field(diffusion, ['대각 확산계수 옵션', 'Diagonal diffusivity option'], 'IDIAG');
  field(diffusion, ['확산 감속 스위치', 'Diffusion slowdown switch'], 'DIFFUSION_SLOWDOWN_SWITCH');
  field(diffusion, ['감속 조건', 'Slowdown trigger mode'], 'DIFFUSION_SLOWDOWN_TRIGGER_MODE');
  const triggerPhase = read('DIFFUSION_SLOWDOWN_TRIGGER_PHASE');
  row(diffusion, ['감속 기준 상', 'Trigger phase'], triggerPhase ? values.get(triggerPhase) ?? triggerPhase : undefined);
  field(diffusion, ['감속 기준 상분율', 'Trigger phase fraction'], 'DIFFUSION_SLOWDOWN_TRIGGER_PFRACTION');
  field(diffusion, ['감속 계수', 'Slowdown factor'], 'DIFFUSION_SLOWDOWN_FACTOR');

  const anisotropy = section(['계면 이방성', 'Interfacial Anisotropy']);
  phaseRows(anisotropy, /^NFOLD(?:_PH\d+)?$/, ['대칭 차수', 'Symmetry order']);
  for (const order of ['2', '4', '6', '100', '111']) field(anisotropy, [`이방성 강도 (${order})`, `Anisotropy strength (${order})`], `EPS${order}`);
  for (const order of ['2', '4', '6', '100', '111']) field(anisotropy, [`이방성 입력 (EPSK${order})`, `Anisotropy input (EPSK${order})`], `EPSK${order}`);

  const kinetics = section(['계면 동역학', 'Interface Kinetics']);
  const kineticLabels: Readonly<Record<string, Labels>> = {
    SLOWDOWN: ['계면 동역학 감속', 'Interface kinetic slowdown'],
    LENGTH: ['동역학 길이 (m)', 'Kinetic length (m)'],
    FACET_ONLY: ['Facet 전용 동역학', 'Facet-only kinetics'],
    FACET_AR: ['Facet 동역학 종횡비', 'Facet kinetic aspect ratio'],
    FACET_STRENGTH: ['Facet 동역학 강도 (DXL)', 'Facet kinetic strength (DXL)'],
  };
  for (const name of [...values.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
    const pair = name.match(/^KIN_(SLOWDOWN|LENGTH|FACET_ONLY|FACET_AR|FACET_STRENGTH)_PH([1-9]\d*)_PH([1-9]\d*)$/);
    if (!pair || Number(pair[2]) > phaseCount || Number(pair[3]) > phaseCount) continue;
    const labels = kineticLabels[pair[1]];
    const phases = `PH${pair[2]} (${phaseName(pair[2])}) – PH${pair[3]} (${phaseName(pair[3])})`;
    row(kinetics, [`${labels[0]} · ${phases}`, `${labels[1]} · ${phases}`], read(name));
  }
  field(kinetics, ['최대 동역학 완화 배수', 'Maximum kinetic relaxation factor'], 'KIN_RELAX_MAX');
  return { sections: sections.filter(item => item.lines.length > 0), summarizedParameterCount: used.size };
}
