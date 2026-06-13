import { isCmsRecord } from '@/lib/cmsUtils';

export type LegacySimulationType = 'grain_shrinkage' | 'dendrite_growth';

export interface GrainShrinkageParams {
  im: number;
  nnn_ed: number;
  Nout: number;
  driv: number;
  mobility: number;
  gb_energy: number;
  init_radius: number;
  noise_level: number;
  aniso_strength: number;
  symmetry_mode: number;
  nuclei_count: number;
  nucleation_mode: string;
}

export interface DendriteGrowthParams {
  n: number;
  steps: number;
  n_fold_symmetry: number;
  aniso_magnitude: number;
  latent_heat_coef: number;
  noise_level: number;
  nuclei_count: number;
  nucleation_mode: string;
}

export type LegacySimulationBody = Record<string, unknown> & (
  | ({ simulation_type: 'grain_shrinkage'; jm: number } & GrainShrinkageParams)
  | ({ simulation_type: 'dendrite_growth' } & DendriteGrowthParams)
);

const grainNumberFields = [
  'im',
  'nnn_ed',
  'Nout',
  'driv',
  'mobility',
  'gb_energy',
  'init_radius',
  'noise_level',
  'aniso_strength',
  'symmetry_mode',
  'nuclei_count',
] as const;

const dendriteNumberFields = [
  'n',
  'steps',
  'n_fold_symmetry',
  'aniso_magnitude',
  'latent_heat_coef',
  'noise_level',
  'nuclei_count',
] as const;

function readFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function parseGrainShrinkageParams(value: unknown): Partial<GrainShrinkageParams> {
  if (!isCmsRecord(value)) {
    return {};
  }

  const params: Partial<GrainShrinkageParams> = {};

  grainNumberFields.forEach((field) => {
    const numberValue = readFiniteNumber(value[field]);
    if (numberValue !== undefined) {
      params[field] = numberValue;
    }
  });

  const nucleationMode = readString(value.nucleation_mode);
  if (nucleationMode !== undefined) {
    params.nucleation_mode = nucleationMode;
  }

  return params;
}

export function parseDendriteGrowthParams(value: unknown): Partial<DendriteGrowthParams> {
  if (!isCmsRecord(value)) {
    return {};
  }

  const params: Partial<DendriteGrowthParams> = {};

  dendriteNumberFields.forEach((field) => {
    const numberValue = readFiniteNumber(value[field]);
    if (numberValue !== undefined) {
      params[field] = numberValue;
    }
  });

  const nucleationMode = readString(value.nucleation_mode);
  if (nucleationMode !== undefined) {
    params.nucleation_mode = nucleationMode;
  }

  return params;
}

export function toLegacySimulationBody(
  simulationType: LegacySimulationType,
  grainParams: GrainShrinkageParams,
  dendriteParams: DendriteGrowthParams,
): LegacySimulationBody {
  if (simulationType === 'grain_shrinkage') {
    return {
      simulation_type: 'grain_shrinkage',
      ...grainParams,
      jm: grainParams.im,
    };
  }

  return {
    simulation_type: 'dendrite_growth',
    ...dendriteParams,
  };
}
