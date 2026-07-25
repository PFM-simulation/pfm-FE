export const LAB_SIMULATION_PARAMETER_CATEGORIES = [
  {
    id: 'elements-composition',
    label: 'Elements & Composition',
    parameters: [
      { key: 'nABT', label: 'Number of alloy elements' },
      { key: 'AB1', label: 'Alloy element' },
      { key: 'AB2', label: 'Alloy element' },
      { key: 'WFi', label: 'Weight fraction of alloy element' },
    ],
  },
  {
    id: 'phases',
    label: 'Phases',
    parameters: [
      { key: 'nPHAT', label: 'Number of phases' },
      { key: 'PH1', label: 'Phase' },
      { key: 'PH2', label: 'Phase' },
      { key: 'PH3', label: 'Phase' },
      { key: 'Matrix', label: 'Initial matrix phase' },
      { key: 'Primary', label: 'Primary phase' },
    ],
  },
  {
    id: 'grains',
    label: 'Grains',
    parameters: [
      { key: 'NG1', label: 'Number of grain orientations for phase' },
      { key: 'NG2', label: 'Number of grain orientations for phase' },
      { key: 'NG3', label: 'Number of grain orientations for phase' },
      { key: 'CYCLE1', label: 'Number of nucleation cycles for phase' },
      { key: 'CYCLE2', label: 'Number of nucleation cycles for phase' },
      { key: 'CYCLE3', label: 'Number of nucleation cycles for phase' },
      { key: 'THETA1_X1', label: 'X Euler angle of grain orientation' },
      { key: 'THETA1_Y1', label: 'Y Euler angle of grain orientation' },
      { key: 'THETA1_Z1', label: 'Z Euler angle of grain orientation' },
      { key: 'THETA2_X1', label: 'X Euler angle of grain orientation' },
      { key: 'THETA2_Y1', label: 'Y Euler angle of grain orientation' },
      { key: 'THETA2_Z1', label: 'Z Euler angle of grain orientation' },
      { key: 'THETA3_X1', label: 'X Euler angle of grain orientation' },
      { key: 'THETA3_Y1', label: 'Y Euler angle of grain orientation' },
      { key: 'THETA3_Z1', label: 'Z Euler angle of grain orientation' },
    ],
  },
  {
    id: 'nucleation',
    label: 'Nucleation',
    parameters: [
      { key: 'IRAD', label: 'Nucleus radius in grid units' },
      { key: 'IWALL', label: 'Nucleation position constraint in X direction' },
      { key: 'JWALL', label: 'Nucleation position constraint in Y direction' },
      { key: 'KWALL', label: 'Nucleation position constraint in Z direction' },
      { key: 'NUCL_BAN_RADIUS', label: 'Default nucleation exclusion radius' },
      { key: 'NUCL_BAN_RADIUS_PHi', label: 'Nucleation exclusion radius for phase' },
      { key: 'NPERIOD', label: 'Nucleation check interval' },
      { key: 'NPERIOD_PHi', label: 'Nucleation check interval for phase' },
      { key: 'CRITDF', label: 'Critical driving force for nucleation' },
      { key: 'CRITDF_PHi', label: 'Critical driving force for nucleation of phase' },
      { key: 'TUNDER', label: 'Nucleation undercooling' },
      { key: 'NUCL_STEPS_FNAME_PHi', label: 'Nucleation step file for phase' },
      { key: 'HETERO_NUCL_SPOT_SWITCH', label: 'Heterogeneous nucleation site control switch' },
      { key: 'HETERO_NUCL_PLANE', label: 'Heterogeneous nucleation plane' },
      { key: 'HETERO_NUCL_SPACING', label: 'Heterogeneous nucleation site spacing' },
      { key: 'HETERO_NUCL_POSITION_SHIFT', label: 'Heterogeneous nucleation site position shift' },
      { key: 'HETERO_NUCL_RADIUS', label: 'Heterogeneous nucleation site radius' },
      { key: 'HETERO_NUCL_CRITDF_FACTOR', label: 'Heterogeneous nucleation driving force factor' },
      { key: 'TERMINATION_MATRIX_FRACTION', label: 'Matrix fraction for simulation termination' },
      { key: 'ANTITRAPPING_PHi', label: 'Anti-trapping current control for phase' },
    ],
  },
  {
    id: 'process-conditions',
    label: 'Process Conditions',
    parameters: [
      { key: 'TSTART', label: 'Forced starting temperature' },
      { key: 'COOLRATE', label: 'Cooling rate' },
      { key: 'TEMGRAD', label: 'Temperature gradient' },
      { key: 'TEMGRADX', label: 'Temperature gradient in X direction' },
      { key: 'TEMGRADY', label: 'Temperature gradient in Y direction' },
      { key: 'TEMGRADZ', label: 'Temperature gradient in Z direction' },
      { key: 'LATENT_HEAT_SWITCH', label: 'Latent heat calculation switch' },
      { key: 'LATENT_HEAT_MODE', label: 'Latent heat calculation mode' },
      { key: 'LATENT_HEAR_FACTOR', label: 'Latent heat scaling factor' },
      { key: 'TEMP_PROFILE_FILE', label: 'Temperature profile file' },
      { key: 'TEMP_PROFILE_FORMAT', label: 'Temperature profile data format' },
      { key: 'TEMP_PROFILE_UNIT', label: 'Temperature profile unit system' },
      { key: 'TEMP_PROFILE_3_R_RADIUS', label: 'Radius for radial temperature profile' },
    ],
  },
  {
    id: 'domain-grid',
    label: 'Domain & Grid',
    parameters: [
      { key: 'IMORI', label: 'Number of grid points in X direction' },
      { key: 'JMORI', label: 'Number of grid points in Y direction' },
      { key: 'KMORI', label: 'Number of grid points in Z direction' },
      { key: 'NPX', label: 'Number of MPI partitions in X direction' },
      { key: 'NPY', label: 'Number of MPI partitions in Y direction' },
      { key: 'NPZ', label: 'Number of MPI partitions in Z direction' },
      { key: 'DXL', label: 'Grid spacing in X direction' },
      { key: 'DYL', label: 'Grid spacing in Y direction' },
      { key: 'DZL', label: 'Grid spacing in Z direction' },
      { key: 'BCTYPE', label: 'Boundary condition type' },
    ],
  },
  {
    id: 'phase-field-parameters',
    label: 'Phase-Field Parameters',
    parameters: [
      { key: 'WIDTHINT', label: 'Phase-field interface width' },
      { key: 'AAA2', label: 'Anti-trapping current parameter' },
      { key: 'SIGMASL', label: 'Solid-liquid interface energy' },
      { key: 'SIGMASL_PHi', label: 'Solid-liquid interface energy for phase' },
      { key: 'SIGMASS', label: 'Grain boundary energy' },
      { key: 'GBMOB', label: 'Grain boundary mobility' },
      { key: 'CNOISE1', label: 'Interfacial concentration noise amplitude' },
      { key: 'TIFACTOR', label: 'Time integration stability factor' },
    ],
  },
  {
    id: 'anisotropy',
    label: 'Anisotropy',
    parameters: [
      { key: 'ROT_NOTATION', label: 'Crystal orientation notation' },
      { key: 'NFOLD', label: 'Crystal anisotropy symmetry order' },
      { key: 'NFOLD_PHi', label: 'Anisotropy symmetry order for phase' },
      { key: 'EPS2', label: 'Two-fold anisotropy strength' },
      { key: 'EPS4', label: 'Four-fold anisotropy strength' },
      { key: 'EPS6', label: 'Six-fold anisotropy strength' },
      { key: 'EPS111', label: 'Anisotropy strength for 111 orientation' },
      { key: 'CUSP111', label: 'Cusp parameter for 111 orientation' },
      { key: 'EPS100', label: 'Anisotropy strength for 100 orientation' },
      { key: 'CUSP100', label: 'Cusp parameter for 100 orientation' },
      { key: 'PPG', label: 'Six-fold interface energy anisotropy coefficient' },
      { key: 'QQG', label: 'Six-fold interface energy anisotropy coefficient' },
      { key: 'EEEPK', label: 'Interface kinetic anisotropy strength' },
      { key: 'PPK', label: 'Six-fold interface kinetic anisotropy coefficient' },
      { key: 'QQK', label: 'Six-fold interface kinetic anisotropy coefficient' },
      { key: 'BMMMU2', label: 'Two-fold interface mobility coefficient' },
      { key: 'BMMMU4', label: 'Four-fold interface mobility coefficient' },
      { key: 'BMMMU6', label: 'Six-fold interface mobility coefficient' },
      { key: 'BMMMU111', label: 'Interface mobility coefficient for 111 orientation' },
      { key: 'BMMMU100', label: 'Interface mobility coefficient for 100 orientation' },
      { key: 'ANISOTROPY_FNAME', label: 'Custom anisotropy parameter file' },
      { key: 'MOB_ANISO_FNAME', label: 'Custom mobility anisotropy parameter file' },
      { key: 'ANISO_999_MOB_ORDER', label: 'Mobility anisotropy order for custom anisotropy' },
    ],
  },
  {
    id: 'thermodynamics',
    label: 'Thermodynamics',
    parameters: [
      { key: 'ITMIN', label: 'Minimum temperature for thermodynamic calculation' },
      { key: 'ITMAX', label: 'Maximum temperature for thermodynamic calculation' },
      { key: 'NSPA', label: 'Thermodynamic calculation interval' },
      { key: 'LSTAR', label: 'Thermodynamic extrapolation start step' },
    ],
  },
  {
    id: 'diffusion',
    label: 'Diffusion',
    parameters: [
      { key: 'IDIAG', label: 'Diagonal diffusivity calculation option' },
      { key: 'DIFFUSIVITY_FNAME', label: 'Diffusivity parameter file' },
      { key: 'DIFFUSION_SLOWDOWN_SWITCH', label: 'Diffusion slowdown switch' },
      { key: 'DIFFUSION_SLOWDOWN_TRIGGER_PHASE', label: 'Phase used to trigger diffusion slowdown' },
      { key: 'DIFFUSION_SLOWDOWN_TRIGGER_MODE', label: 'Condition for diffusion slowdown' },
      { key: 'DIFFUSION_SLOWDOWN_TRIGGER_PFRACTION', label: 'Phase fraction threshold for diffusion slowdown' },
      { key: 'DIFFUSION_SLOWDOWN_FACTOR', label: 'Diffusion slowdown factor' },
    ],
  },
  {
    id: 'molar-volumes',
    label: 'Molar Volumes',
    parameters: [
      { key: 'Vm_AL', label: 'Molar volume of Al' },
      { key: 'Vm_SI', label: 'Molar volume of Si' },
      { key: 'VM_Zn', label: 'Molar volume of Zn' },
      { key: 'VM_Al', label: 'Molar volume of Al' },
    ],
  },
  {
    id: 'output-configuration',
    label: 'Output Configuration',
    parameters: [
      { key: 'M_BASIC', label: 'Basic output interval' },
      { key: 'M_GRAPHIC', label: 'Field data output interval' },
      { key: 'M_MEMORY', label: 'Integrated data output interval' },
      { key: 'OUTPUT_VTK', label: 'VTK output switch' },
      { key: 'VTK_DATA_LIST', label: 'Data included in VTK output' },
      { key: 'VTK_LENGTH_UNIT', label: 'Length unit for VTK output' },
      { key: 'VTK_TIME_UNIT', label: 'Time unit for VTK output' },
      { key: 'VTK_FLOAT_FORMAT', label: 'Numeric format for VTK output' },
      { key: 'OUTPUT_VTK_DBG', label: 'VTK debug output switch' },
      { key: 'OUTPUT_RAW', label: 'Raw data output switch' },
      { key: 'RAW_DATA_LIST', label: 'Data included in raw output' },
      { key: 'OUTPUT_GA', label: 'GA output switch' },
      { key: 'OUTPUT_PPM_IMAGE', label: 'PPM image output switch' },
      { key: 'PPM_IMAGE_DATA_LIST', label: 'Data included in PPM image output' },
      { key: 'EBSD_VIEW_DIRECTION', label: 'Viewing direction for EBSD image' },
      { key: 'GB_MISORI_THRESHOLD', label: 'Grain boundary misorientation threshold' },
      { key: 'PERF_MONITOR', label: 'Performance monitoring switch' },
      { key: 'M_PERF', label: 'Performance monitoring interval' },
      { key: 'PERF_DISPLAY_MODE', label: 'Performance information display mode' },
    ],
  },
] as const;

export type LabSimulationParameterCategory =
  (typeof LAB_SIMULATION_PARAMETER_CATEGORIES)[number];
export type LabSimulationParameterCategoryId =
  LabSimulationParameterCategory['id'];
export type LabSimulationParameterCategoryLabel =
  LabSimulationParameterCategory['label'];
export type LabSimulationParameterCatalogEntry =
  LabSimulationParameterCategory['parameters'][number];
export type LabSimulationParameterKey =
  LabSimulationParameterCatalogEntry['key'];
export type LabSimulationParameterLabel =
  LabSimulationParameterCatalogEntry['label'];
export type LabSimulationParameterValue =
  | string
  | number
  | boolean
  | null
  | LabSimulationParameterValue[]
  | { [key: string]: LabSimulationParameterValue };
export type LabSimulationParameterValues = Partial<
  Record<LabSimulationParameterKey, LabSimulationParameterValue>
>;

export interface LabSimulationParameterDefinition {
  readonly categoryId: LabSimulationParameterCategoryId;
  readonly categoryLabel: LabSimulationParameterCategoryLabel;
  readonly key: LabSimulationParameterKey;
  readonly label: LabSimulationParameterLabel;
}

export const LAB_SIMULATION_PARAMETER_DEFINITIONS:
  readonly LabSimulationParameterDefinition[] =
  LAB_SIMULATION_PARAMETER_CATEGORIES.flatMap(category => (
    category.parameters.map(parameter => ({
      categoryId: category.id,
      categoryLabel: category.label,
      key: parameter.key,
      label: parameter.label,
    }))
  ));

const categoryById = new Map<string, LabSimulationParameterCategory>(
  LAB_SIMULATION_PARAMETER_CATEGORIES.map(category => [category.id, category]),
);
const definitionByKey = new Map<string, LabSimulationParameterDefinition>(
  LAB_SIMULATION_PARAMETER_DEFINITIONS.map(definition => [definition.key, definition]),
);

const LEGACY_PARAMETER_ALIASES = {
  matrixPhase: 'Matrix',
  primaryPhase: 'Primary',
  nucleationUndercooling: 'TUNDER',
  interfaceWidth: 'WIDTHINT',
  nucleationCheckInterval: 'NPERIOD',
  criticalDrivingForce: 'CRITDF',
  tempMin: 'ITMIN',
  tempMax: 'ITMAX',
  thermoCalcInterval: 'NSPA',
} satisfies Record<string, LabSimulationParameterKey>;

const LEGACY_GRID_KEYS = ['IMORI', 'JMORI', 'KMORI'] as const;
const LEGACY_MPI_KEYS = ['NPX', 'NPY', 'NPZ'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isLabSimulationParameterValue(
  value: unknown,
): value is LabSimulationParameterValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isLabSimulationParameterValue);
  return isRecord(value) && Object.values(value).every(isLabSimulationParameterValue);
}

function copyCatalogEntries(
  target: LabSimulationParameterValues,
  source: Record<string, unknown>,
): void {
  Object.entries(source).forEach(([key, value]) => {
    if (isLabSimulationParameterKey(key) && isLabSimulationParameterValue(value)) {
      target[key] = value;
    }
  });
}

function copyCurrentParameterEntries(
  target: LabSimulationParameterValues,
  source: Record<string, unknown>,
): void {
  const legacyExtraParameters = isRecord(source.extraParameters)
    ? source.extraParameters
    : null;
  const nestedValues = isRecord(source.values) ? source.values : null;

  if (legacyExtraParameters) copyCatalogEntries(target, legacyExtraParameters);
  copyCatalogEntries(target, source);
  if (nestedValues) copyCatalogEntries(target, nestedValues);
}

function setConvertedValue(
  target: LabSimulationParameterValues,
  key: LabSimulationParameterKey,
  value: unknown,
): void {
  if (target[key] === undefined && isLabSimulationParameterValue(value)) {
    target[key] = value;
  }
}

function convertLegacyComposition(
  target: LabSimulationParameterValues,
  composition: unknown,
): void {
  if (!isRecord(composition)) return;

  const solvent = typeof composition.solvent === 'string'
    ? composition.solvent.trim()
    : '';
  const solutes = isRecord(composition.solutes)
    ? Object.entries(composition.solutes).filter(
      (entry): entry is [string, LabSimulationParameterValue] => (
        entry[0].trim().length > 0 && isLabSimulationParameterValue(entry[1])
      ),
    )
    : [];
  const firstSolute = solutes[0];

  if (solvent) {
    setConvertedValue(target, 'AB1', solvent);
    setConvertedValue(target, 'nABT', firstSolute ? 2 : 1);
  }
  if (firstSolute) {
    setConvertedValue(target, 'AB2', firstSolute[0].trim());
    setConvertedValue(target, 'WFi', firstSolute[1]);
  }
}

function convertLegacyParameterEntries(
  target: LabSimulationParameterValues,
  source: Record<string, unknown>,
): void {
  const legacyExtraParameters = isRecord(source.extraParameters)
    ? source.extraParameters
    : null;

  Object.entries(LEGACY_PARAMETER_ALIASES).forEach(([legacyKey, catalogKey]) => {
    setConvertedValue(target, catalogKey, source[legacyKey]);
    if (legacyExtraParameters) {
      setConvertedValue(target, catalogKey, legacyExtraParameters[legacyKey]);
    }
  });

  setConvertedValue(target, 'COOLRATE', source.coolingRate);

  if (Array.isArray(source.gridSize)) {
    const gridSize = source.gridSize;
    LEGACY_GRID_KEYS.forEach((key, index) => {
      setConvertedValue(target, key, gridSize[index]);
    });
  }
  if (Array.isArray(source.mpiPartition)) {
    const mpiPartition = source.mpiPartition;
    LEGACY_MPI_KEYS.forEach((key, index) => {
      setConvertedValue(target, key, mpiPartition[index]);
    });
  }

  convertLegacyComposition(target, source.composition);
}

/**
 * Converts read-only legacy parameter shapes to the current dictionary.
 * Exact current keys win, and values without a confirmed catalog mapping are dropped.
 */
export function normalizeLabSimulationParameterValues(
  source: unknown,
  legacyFallback?: unknown,
): LabSimulationParameterValues {
  const sourceRecord = isRecord(source) ? source : null;
  const fallbackRecord = isRecord(legacyFallback) ? legacyFallback : null;
  const values: LabSimulationParameterValues = {};

  if (fallbackRecord) copyCurrentParameterEntries(values, fallbackRecord);
  if (sourceRecord) copyCurrentParameterEntries(values, sourceRecord);
  if (sourceRecord) convertLegacyParameterEntries(values, sourceRecord);
  if (fallbackRecord) convertLegacyParameterEntries(values, fallbackRecord);

  return values;
}

/**
 * Builds the current wire dictionary without converting legacy input names.
 * This is the final transport guard for simulation PATCH requests.
 * An empty result becomes null so the backend clears any stored legacy payload.
 */
export function sanitizeLabSimulationParameterValues(
  source: unknown,
): LabSimulationParameterValues | null {
  if (!isRecord(source)) return null;

  const entries = Object.entries(source).filter(([key, value]) => (
    isLabSimulationParameterKey(key)
    && isLabSimulationParameterValue(value)
    && value !== null
    && !(typeof value === 'string' && value.trim() === '')
    && !(Array.isArray(value) && value.length === 0)
    && !(isRecord(value) && Object.keys(value).length === 0)
  ));

  return entries.length > 0
    ? Object.fromEntries(entries) as LabSimulationParameterValues
    : null;
}

export function isLabSimulationParameterCategoryId(
  value: unknown,
): value is LabSimulationParameterCategoryId {
  return typeof value === 'string' && categoryById.has(value);
}

export function getLabSimulationParameterCategory(
  value: unknown,
): LabSimulationParameterCategory | null {
  if (!isLabSimulationParameterCategoryId(value)) return null;

  return categoryById.get(value) ?? null;
}

export function isLabSimulationParameterCategory(
  value: unknown,
): value is LabSimulationParameterCategory {
  if (!isRecord(value)) return false;
  const category = getLabSimulationParameterCategory(value.id);

  return category !== null
    && value.label === category.label
    && value.parameters === category.parameters;
}

export function isLabSimulationParameterKey(
  value: unknown,
): value is LabSimulationParameterKey {
  return typeof value === 'string' && definitionByKey.has(value);
}

export function getLabSimulationParameterDefinition(
  value: unknown,
): LabSimulationParameterDefinition | null {
  if (!isLabSimulationParameterKey(value)) return null;

  return definitionByKey.get(value) ?? null;
}

export function isLabSimulationParameterDefinition(
  value: unknown,
): value is LabSimulationParameterDefinition {
  if (!isRecord(value)) return false;
  const definition = getLabSimulationParameterDefinition(value.key);

  return definition !== null
    && value.categoryId === definition.categoryId
    && value.categoryLabel === definition.categoryLabel
    && value.label === definition.label;
}

export function extractLabSimulationParameterKeyFromValidationPath(
  path: unknown,
): LabSimulationParameterKey | null {
  if (typeof path !== 'string') return null;

  const segments = path
    .split('.')
    .map(segment => segment.trim())
    .filter(Boolean);

  const parametersIndex = segments.indexOf('parameters');
  if (parametersIndex >= 0) {
    const parameterKey = segments[parametersIndex + 1];
    return isLabSimulationParameterKey(parameterKey) ? parameterKey : null;
  }

  return segments.length === 1 && isLabSimulationParameterKey(segments[0])
    ? segments[0]
    : null;
}
