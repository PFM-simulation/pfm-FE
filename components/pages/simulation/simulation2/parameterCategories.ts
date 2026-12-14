export type ParameterCategoryId =
  | 'elements-composition'
  | 'phases'
  | 'grains'
  | 'nucleation'
  | 'process-conditions'
  | 'domain-grid'
  | 'phase-field-parameters'
  | 'anisotropy'
  | 'thermodynamics'
  | 'diffusion'
  | 'molar-volumes'
  | 'output-configuration';

export interface ParameterCategoryDefinition {
  id: string;
  number: number | null;
  label: {
    en: string;
    ko: string;
  };
}

export interface CategorizedParameter<T> {
  parameter: T;
  originalIndex: number;
}

export interface ParameterCategoryGroup<T> extends ParameterCategoryDefinition {
  parameters: CategorizedParameter<T>[];
}

export interface ParameterNameGroup<T> {
  parameterName: string;
  parameters: CategorizedParameter<T>[];
}

type CategorizationParameter = {
  inputName: string;
  parameterLabel?: string | null;
};

const parameterCategoryEntries = [
  ['elements-composition', {
    id: 'elements-composition',
    number: 1,
    label: { en: 'Elements & Composition', ko: '합금 원소 및 조성' },
  }],
  ['phases', {
    id: 'phases',
    number: 2,
    label: { en: 'Phases', ko: '상' },
  }],
  ['grains', {
    id: 'grains',
    number: 3,
    label: { en: 'Grains', ko: '결정립' },
  }],
  ['nucleation', {
    id: 'nucleation',
    number: 4,
    label: { en: 'Nucleation', ko: '핵생성' },
  }],
  ['process-conditions', {
    id: 'process-conditions',
    number: 5,
    label: { en: 'Process Conditions', ko: '공정 조건' },
  }],
  ['domain-grid', {
    id: 'domain-grid',
    number: 6,
    label: { en: 'Domain & Grid', ko: '계산 영역 및 격자' },
  }],
  ['phase-field-parameters', {
    id: 'phase-field-parameters',
    number: 7,
    label: { en: 'Phase-Field Parameters', ko: '상장 파라미터' },
  }],
  ['anisotropy', {
    id: 'anisotropy',
    number: 8,
    label: { en: 'Anisotropy', ko: '이방성' },
  }],
  ['thermodynamics', {
    id: 'thermodynamics',
    number: 9,
    label: { en: 'Thermodynamics', ko: '열역학' },
  }],
  ['diffusion', {
    id: 'diffusion',
    number: 10,
    label: { en: 'Diffusion', ko: '확산' },
  }],
  ['molar-volumes', {
    id: 'molar-volumes',
    number: 11,
    label: { en: 'Molar Volumes', ko: '몰 부피' },
  }],
  ['output-configuration', {
    id: 'output-configuration',
    number: 12,
    label: { en: 'Output Configuration', ko: '출력 설정' },
  }],
] as const satisfies readonly (readonly [ParameterCategoryId, ParameterCategoryDefinition])[];

/**
 * Stable UI metadata for the 12 categories. Parameter arrays are deliberately
 * absent: `groupParametersByCategory` creates them from each API response.
 */
export const PARAMETER_CATEGORY_DICTIONARY: ReadonlyMap<
  ParameterCategoryId,
  ParameterCategoryDefinition
> = new Map<ParameterCategoryId, ParameterCategoryDefinition>(
  parameterCategoryEntries.map(([categoryId, category]) => [categoryId, category]),
);

const parameterFriendlyNameEntries = [
  ['RNG_SEED', 'Random seed (negative: clock seed)'],
  ['RNG_RESEED', 'Random state for an imported restart'],
  ['NUCL_MODEL', 'Nucleation model'],
  ['NUCL_SEED', 'Nucleation site random seed'],
  ['NUCL_SEED_RADIUS', 'Nucleation core radius'],
  ['NUCL_SEED_PHI_MAX', 'Maximum nucleus core phase field'],
  ['NUCL_HOLD_STEPS', 'Nucleus hold steps'],
  ['NUCL_UNDERCOOLING', 'Nucleation undercooling model'],
  ['INIT_FILL_PH', 'Initial fill phase index'],
  ['INIT_STEP_X', 'Initial composition step position'],
  ['INITIAL_CONDITION_FILE', 'Initial condition file'],
  ['BASE_DIFFUSIVITY_FILE', 'Base diffusivity file'],
  ['MSTO_ZKG', 'Mixed-stoichiometry group regularization'],
  ['MSTO_FLUX_FORM', 'Mixed-stoichiometry flux verification mode'],
  ['FCT_DIAG', 'Flux correction diagnostics'],
  ['PF_NAN_RECOVERY', 'Phase-field non-finite recovery'],
  ['KIN_RELAX_MAX', 'Maximum kinetic relaxation'],
  ['AAA2', 'Anti-trapping current parameter'],
  ['ANISOTROPY_FNAME', 'Custom anisotropy parameter file'],
  ['ANISO_999_MOB_ORDER', 'Mobility anisotropy order for custom anisotropy'],
  ['BCTYPE', 'Boundary condition type'],
  ['BMMMU100', 'Interface mobility coefficient for 100 orientation'],
  ['BMMMU111', 'Interface mobility coefficient for 111 orientation'],
  ['BMMMU2', 'Two-fold interface mobility coefficient'],
  ['BMMMU4', 'Four-fold interface mobility coefficient'],
  ['BMMMU6', 'Six-fold interface mobility coefficient'],
  ['CNOISE1', 'Interfacial concentration noise amplitude'],
  ['COOLRATE', 'Cooling rate'],
  ['CRITDF', 'Critical driving force for nucleation'],
  ['CUSP100', 'Cusp parameter for 100 orientation'],
  ['CUSP111', 'Cusp parameter for 111 orientation'],
  ['CYCLE', 'Nucleation cycle'],
  ['DIFFUSION_SLOWDOWN_FACTOR', 'Diffusion slowdown factor'],
  ['DIFFUSION_SLOWDOWN_SWITCH', 'Diffusion slowdown switch'],
  ['DIFFUSION_SLOWDOWN_TRIGGER_MODE', 'Condition for diffusion slowdown'],
  ['DIFFUSION_SLOWDOWN_TRIGGER_PFRACTION', 'Phase fraction threshold for diffusion slowdown'],
  ['DIFFUSION_SLOWDOWN_TRIGGER_PHASE', 'Phase used to trigger diffusion slowdown'],
  ['DIFFUSIVITY_FNAME', 'Diffusivity parameter file'],
  ['DXL', 'Grid spacing in X direction'],
  ['DYL', 'Grid spacing in Y direction'],
  ['DZL', 'Grid spacing in Z direction'],
  ['EEEPK', 'Interface kinetic anisotropy strength'],
  ['EPS100', 'Anisotropy strength for 100 orientation'],
  ['EPS111', 'Anisotropy strength for 111 orientation'],
  ['EPS2', 'Two-fold anisotropy strength'],
  ['EPS4', 'Four-fold anisotropy strength'],
  ['EPS6', 'Six-fold anisotropy strength'],
  ['GBMOB', 'Grain boundary mobility'],
  ['HETERO_NUCL_CRITDF_FACTOR', 'Heterogeneous nucleation driving force factor'],
  ['HETERO_NUCL_PLANE', 'Heterogeneous nucleation plane'],
  ['HETERO_NUCL_POSITION_SHIFT', 'Heterogeneous nucleation site position shift'],
  ['HETERO_NUCL_RADIUS', 'Heterogeneous nucleation site radius'],
  ['HETERO_NUCL_SPACING', 'Heterogeneous nucleation site spacing'],
  ['HETERO_NUCL_SPACING_AXIS', 'Heterogeneous nucleation spacing axis'],
  ['HETERO_NUCL_SPOT_SWITCH', 'Heterogeneous nucleation site control switch'],
  ['IDIAG', 'Diffusivity matrix calculation option'],
  ['IMORI', 'Number of grid points in X direction'],
  ['IRAD', 'Nucleus radius in grid units'],
  ['ITMAX', 'Maximum temperature for thermodynamic calculation'],
  ['ITMIN', 'Minimum temperature for thermodynamic calculation'],
  ['IWALL', 'Nucleation position constraint in X direction'],
  ['JMORI', 'Number of grid points in Y direction'],
  ['JWALL', 'Nucleation position constraint in Y direction'],
  ['KMORI', 'Number of grid points in Z direction'],
  ['KWALL', 'Nucleation position constraint in Z direction'],
  ['LATENT_HEAR_FACTOR', 'Ignored legacy spelling (use LATENT_HEAT_FACTOR)'],
  ['LATENT_HEAT_FACTOR', 'Latent heat scaling factor'],
  ['LATENT_HEAT_MODE', 'Latent heat calculation mode'],
  ['LATENT_HEAT_SWITCH', 'Latent heat calculation switch'],
  ['LSTAR', 'Thermodynamic extrapolation start step'],
  ['MATRIX', 'Initial matrix phase'],
  ['MOB_ANISO_FNAME', 'Custom mobility anisotropy parameter file'],
  ['M_BASIC', 'Basic output interval'],
  ['M_GRAPHIC', 'Field data output interval'],
  ['M_MEMORY', 'Integrated data output interval'],
  ['M_PERF', 'Performance monitoring interval'],
  ['NABT', 'Number of alloy elements'],
  ['NFOLD', 'Crystal anisotropy symmetry order'],
  ['NPERIOD', 'Nucleation check interval'],
  ['NPHAT', 'Number of phases'],
  ['NPX', 'Number of MPI partitions in X direction'],
  ['NPY', 'Number of MPI partitions in Y direction'],
  ['NPZ', 'Number of MPI partitions in Z direction'],
  ['NSPA', 'Thermodynamic calculation interval'],
  ['NUCL_BAN_RADIUS', 'Default nucleation exclusion radius'],
  ['OUTPUT_GA', 'GA output switch'],
  ['OUTPUT_PPM_IMAGE', 'PPM image output switch'],
  ['OUTPUT_RAW', 'Raw data output switch'],
  ['OUTPUT_VTK', 'VTK output switch'],
  ['OUTPUT_VTK_DBG', 'VTK debug output switch'],
  ['PERF_DISPLAY_MODE', 'Performance information display mode'],
  ['PERF_MONITOR', 'Performance monitoring switch'],
  ['PPG', 'Six-fold interface energy anisotropy coefficient'],
  ['PPK', 'Six-fold interface kinetic anisotropy coefficient'],
  ['PRIMARY', 'Primary phase'],
  ['QQG', 'Six-fold interface energy anisotropy coefficient'],
  ['QQK', 'Six-fold interface kinetic anisotropy coefficient'],
  ['ROT_NOTATION', 'Crystal orientation notation'],
  ['SIGMASL', 'Solid-liquid interface energy'],
  ['SIGMASS', 'Grain boundary energy'],
  ['TEMGRADX', 'Temperature gradient in X direction'],
  ['TEMGRADY', 'Temperature gradient in Y direction'],
  ['TEMGRADZ', 'Temperature gradient in Z direction'],
  ['TEMP_PROFILE_3_R_RADIUS', 'Radius for radial temperature profile'],
  ['TEMP_PROFILE_FILE', 'Temperature profile file'],
  ['TEMP_PROFILE_FORMAT', 'Temperature profile data format'],
  ['TEMP_PROFILE_UNIT', 'Temperature profile unit system'],
  ['TIFACTOR', 'Time integration stability factor'],
  ['TSTART', 'Forced starting temperature'],
  ['TUNDER', 'Nucleation undercooling'],
  ['VM_AL', 'Molar volume of Al'],
  ['VM_SI', 'Molar volume of Si'],
  ['VM_ZN', 'Molar volume of Zn'],
  ['VTK_DATA_LIST', 'Data included in VTK output'],
  ['VTK_FLOAT_FORMAT', 'Numeric format for VTK output'],
  ['VTK_LENGTH_UNIT', 'Length unit for VTK output'],
  ['VTK_TIME_UNIT', 'Time unit for VTK output'],
  ['WIDTHINT', 'Phase-field interface width'],
] as const satisfies readonly (readonly [string, string])[];

/**
 * Canonical API identity -> user-facing label. This dictionary affects only
 * presentation; it is never used as a field inventory or persistence key.
 */
export const PARAMETER_FRIENDLY_NAME_DICTIONARY: ReadonlyMap<string, string> = new Map(
  parameterFriendlyNameEntries,
);

const parameterFamilyFriendlyNames = [
  [/^EPS2_PH\d+$/, 'EPS2 for phase'],
  [/^EPS4_PH\d+$/, 'EPS4 for phase'],
  [/^EPS6_PH\d+$/, 'EPS6 for phase'],
  [/^EPS100_PH\d+$/, 'EPS100 for phase'],
  [/^EPS111_PH\d+$/, 'EPS111 for phase'],
  [/^CUSP100_PH\d+$/, 'CUSP100 for phase'],
  [/^CUSP111_PH\d+$/, 'CUSP111 for phase'],
  [/^EPSK2_PH\d+$/, 'EPSK2 for phase'],
  [/^EPSK4_PH\d+$/, 'EPSK4 for phase'],
  [/^EPSK6_PH\d+$/, 'EPSK6 for phase'],
  [/^EPSK100_PH\d+$/, 'EPSK100 for phase'],
  [/^EPSK111_PH\d+$/, 'EPSK111 for phase'],
  [/^PPG_PH\d+$/, 'PPG for phase'],
  [/^QQG_PH\d+$/, 'QQG for phase'],
  [/^PPK_PH\d+$/, 'PPK for phase'],
  [/^QQK_PH\d+$/, 'QQK for phase'],
  [/^INIT_STEP_WF\d+$/, 'Initial step weight fraction of element'],
  [/^NUCL_SITES_PH\d+$/, 'Number of nucleation sites for phase'],
  [/^NUCL_DT_MEAN_PH\d+$/, 'Mean activation undercooling for phase'],
  [/^NUCL_DT_SIGMA_PH\d+$/, 'Activation undercooling deviation for phase'],
  [/^ANISO_999_MOB_ORDER_PH\d+$/, 'Custom mobility order for phase'],
  [/^ANISO_999_MOB_LEGACY_PH\d+$/, 'Legacy custom mobility mode for phase'],
  [/^AB\d+$/, 'Alloy element'],
  [/^WF\d+$/, 'Weight fraction of alloy element'],
  [/^PH\d+$/, 'Phase'],
  [/^NG\d+$/, 'Number of grain orientations for phase'],
  [/^CYCLE\d+$/, 'Number of nucleation cycles for phase'],
  [/^NUCL_BAN_RADIUS_PH\d+$/, 'Nucleation exclusion radius for phase'],
  [/^NPERIOD_PH\d+$/, 'Nucleation check interval for phase'],
  [/^CRITDF_PH\d+$/, 'Critical driving force for nucleation of phase'],
  [/^NFOLD_PH\d+$/, 'Anisotropy symmetry order for phase'],
  [/^SIGMASL_PH\d+$/, 'Solid-liquid interface energy for phase'],
] as const satisfies readonly (readonly [RegExp, string])[];

export function getParameterFriendlyName(parameter: {
  inputName: string;
  actualInputName?: string | null;
  parameterLabel?: string | null;
}): string {
  if (parameter.inputName.trim().toUpperCase() === 'LATENT_HEAR_FACTOR') {
    return 'Ignored legacy spelling (use LATENT_HEAT_FACTOR)';
  }

  const parameterLabel = parameter.parameterLabel?.trim();
  if (parameterLabel) return parameterLabel;

  const inputName = parameter.inputName.trim().toUpperCase();
  const exactFriendlyName = PARAMETER_FRIENDLY_NAME_DICTIONARY.get(inputName);
  if (exactFriendlyName) return exactFriendlyName;

  const kineticPair = inputName.match(/^KIN_(SLOWDOWN|LENGTH|FACET_ONLY|FACET_AR|FACET_STRENGTH)_PH([1-9]\d*)_PH([1-9]\d*)$/);
  if (kineticPair) {
    const names: Readonly<Record<string, string>> = {
      SLOWDOWN: 'Interface kinetic slowdown',
      LENGTH: 'Interface kinetic length (m)',
      FACET_ONLY: 'Facet-only kinetics',
      FACET_AR: 'Facet kinetic aspect ratio',
      FACET_STRENGTH: 'Facet kinetic strength (DXL)',
    };
    // Keep each phase pair distinct when grouping the nullable-label dictionary.
    return `${names[kineticPair[1]]} (PH${kineticPair[2]}–PH${kineticPair[3]})`;
  }

  const familyFriendlyName = parameterFamilyFriendlyNames.find(
    ([matcher]) => matcher.test(inputName),
  )?.[1];
  return familyFriendlyName ?? parameter.actualInputName ?? parameter.inputName;
}

export const PARAMETER_CATEGORY_IDS = parameterCategoryEntries.map(([categoryId]) => categoryId);
export const UNCATEGORIZED_PARAMETER_CATEGORY_ID = 'uncategorized';

const inputNameCategoryMatchers = [
  ['elements-composition', /^(?:NABT|AB\d+|WF\d+|INIT_STEP_WF\d+)$/],
  ['phases', /^(?:INIT_FILL_PH|INITIAL_CONDITION_FILE|NPHAT|PH\d+|MATRIX|PRIMARY|LIQUID_PHASE|PHASE_TYPE_PH\d+|REFERENCE_PHASE|REGIME_|VAPOR_)/],
  ['grains', /^(?:NG\d+|CYCLE\d*|THETA\d+_[XYZ]\d+)$/],
  [
    'nucleation',
    /^(?:IRAD|[IJK]WALL|[IJK]NUCL\d+|NUCL_|NUCLPOS_|NPERIOD|CRITDF|MAX_DRVF_PH\d+|TUNDER|HETERO_NUCL_|TERMINATION_MATRIX_FRACTION)/,
  ],
  [
    'process-conditions',
    /^(?:TSTART|COOLRATE|TEMGRAD[XYZ]?|LATENT_HEA[RT]_|TEMP_PROFILE_|MSTEP_MAX|DTTIME_MAX|END_(?:TEMPERATURE|TIME)|HEAT_|THERMAL_)/,
  ],
  ['domain-grid', /^(?:[IJK]M(?:ORI)?|NP[XYZ]|D[XYZ]L|BCTYPE|INIT_STEP_X)$/],
  [
    'phase-field-parameters',
    /^(?:WIDTHINT|AAA2|ANTITRAPPING_PH\d+|SIGMASL(?:_PH\d+)?|SIGMASS|SIGMA_PH\d+_PH\d+|MOBILITY_PH\d+_PH\d+|KIN_(?:SLOWDOWN|LENGTH|FACET_ONLY|FACET_AR|FACET_STRENGTH)_PH\d+_PH\d+|GBMOB|CNOISE\d*|TIFACTOR|PF_NAN_RECOVERY|KIN_RELAX_MAX)$/,
  ],
  [
    'anisotropy',
    /^(?:ROT_NOTATION|NFOLD(?:_PH\d+)?|EPSK?(?:2|4|6|100|111)|CUSP(?:100|111)|BMMMU(?:2|4|6|100|111)|EEEPK|(?:PP|QQ)[GK]|ANISOTROPY_FNAME|MOB_ANISO_FNAME|ANISO_)/,
  ],
  ['thermodynamics', /^(?:ITMIN|ITMAX|NSPA|LSTAR|TDB_FILE|ZERO_VOLUME_SPECIES)/],
  ['diffusion', /^(?:IDIAG|DIFFUSIVITY_FNAME|DIFFUSION_|BASE_DIFFUSIVITY_|MSTO_)/],
  ['molar-volumes', /^VM_/],
  [
    'output-configuration',
    /^(?:M_(?:BASIC|GRAPHIC|MEMORY|PERF|SNAPSHOT)|OUTPUT_|VTK_|PERF_|FCT_DIAG|RESTART_|RNG_|EBSD_VIEW_DIRECTION|GB_MISORI_THRESHOLD|(?:PPM_IMAGE|RAW)_DATA_LIST)/,
  ],
] as const satisfies readonly (readonly [ParameterCategoryId, RegExp])[];

const parameterLabelCategoryMatchers = [
  ['elements-composition', /alloy element|weight fraction/i],
  ['grains', /grain orientation|euler angle|nucleation cycles/i],
  ['nucleation', /nucleation|matrix fraction.*termination|anti-trapping current control/i],
  ['process-conditions', /starting temperature|cooling rate|temperature gradient|latent heat|temperature profile/i],
  ['domain-grid', /grid|mpi partition|boundary condition/i],
  [
    'phase-field-parameters',
    /phase-field|anti-trapping current parameter|solid-liquid interface|grain boundary|concentration noise|time integration/i,
  ],
  ['anisotropy', /anisotropy|crystal orientation|crystal.*symmetry|cusp|interface mobility coefficient/i],
  ['thermodynamics', /thermodynamic/i],
  ['diffusion', /diffus/i],
  ['molar-volumes', /molar volume/i],
  ['output-configuration', /output|vtk|raw data|ppm|performance|ebsd/i],
  ['phases', /number of phases|^phase$|matrix phase|primary phase/i],
] as const satisfies readonly (readonly [ParameterCategoryId, RegExp])[];

/**
 * Classifies a backend parameter without relying on a fixed field inventory.
 * Canonical input families are authoritative while nullable labels are only a
 * compatibility fallback. Unknown fields stay visible as Uncategorized.
 */
export function resolveParameterCategoryId(
  parameter: CategorizationParameter,
): ParameterCategoryId | null {
  const inputName = parameter.inputName.trim().toUpperCase();
  const inputNameMatch = inputNameCategoryMatchers.find(([, matcher]) => matcher.test(inputName));
  if (inputNameMatch) return inputNameMatch[0];

  const parameterLabel = parameter.parameterLabel?.trim();
  if (!parameterLabel) return null;
  return parameterLabelCategoryMatchers.find(([, matcher]) => matcher.test(parameterLabel))?.[0]
    ?? null;
}

export function createParameterCategoryDictionary<T extends CategorizationParameter>(
  parameters: readonly T[],
): ReadonlyMap<string, ParameterCategoryGroup<T>> {
  const categoryDictionary = new Map<string, ParameterCategoryGroup<T>>(
    Array.from(PARAMETER_CATEGORY_DICTIONARY, ([categoryId, category]) => [
      categoryId,
      { ...category, parameters: [] },
    ]),
  );
  const uncategorizedParameters: CategorizedParameter<T>[] = [];

  parameters.forEach((parameter, originalIndex) => {
    const categoryId = resolveParameterCategoryId(parameter);
    const categorizedParameter = { parameter, originalIndex };
    if (!categoryId) {
      uncategorizedParameters.push(categorizedParameter);
      return;
    }
    categoryDictionary.get(categoryId)?.parameters.push(categorizedParameter);
  });

  if (uncategorizedParameters.length > 0) {
    categoryDictionary.set(UNCATEGORIZED_PARAMETER_CATEGORY_ID, {
      id: UNCATEGORIZED_PARAMETER_CATEGORY_ID,
      number: null,
      label: { en: 'Uncategorized', ko: '미분류' },
      parameters: uncategorizedParameters,
    });
  }
  return categoryDictionary;
}

export function groupCategorizedParametersByName<T extends { parameterName: string }>(
  parameters: readonly CategorizedParameter<T>[],
): ParameterNameGroup<T>[] {
  const groupsByParameterName = new Map<string, ParameterNameGroup<T>>();

  parameters.forEach((categorizedParameter) => {
    const { parameterName } = categorizedParameter.parameter;
    const existingGroup = groupsByParameterName.get(parameterName);
    if (existingGroup) {
      existingGroup.parameters.push(categorizedParameter);
      return;
    }
    groupsByParameterName.set(parameterName, {
      parameterName,
      parameters: [categorizedParameter],
    });
  });

  return Array.from(groupsByParameterName.values());
}
