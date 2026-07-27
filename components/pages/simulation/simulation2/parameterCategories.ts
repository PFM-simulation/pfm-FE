interface ParameterCategoryDefinition {
  id: string;
  number: number | null;
  label: {
    en: string;
    ko: string;
  };
  parameterNames: readonly string[];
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

export const PARAMETER_CATEGORY_DEFINITIONS = [
  {
    id: 'elements-composition',
    number: 1,
    label: {
      en: 'Elements & Composition',
      ko: '합금 원소 및 조성',
    },
    parameterNames: [
      'Number of alloy elements',
      'Alloy element',
      'Weight fraction of alloy element',
    ],
  },
  {
    id: 'phases',
    number: 2,
    label: {
      en: 'Phases',
      ko: '상',
    },
    parameterNames: [
      'Number of phases',
      'Phase',
      'Initial matrix phase',
      'Primary phase',
    ],
  },
  {
    id: 'grains',
    number: 3,
    label: {
      en: 'Grains',
      ko: '결정립',
    },
    parameterNames: [
      'Number of grain orientations for phase',
      'Number of nucleation cycles for phase',
      'X Euler angle of grain orientation',
      'Y Euler angle of grain orientation',
      'Z Euler angle of grain orientation',
    ],
  },
  {
    id: 'nucleation',
    number: 4,
    label: {
      en: 'Nucleation',
      ko: '핵생성',
    },
    parameterNames: [
      'Nucleus radius in grid units',
      'Nucleation position constraint in X direction',
      'Nucleation position constraint in Y direction',
      'Nucleation position constraint in Z direction',
      'Default nucleation exclusion radius',
      'Nucleation exclusion radius for phase',
      'Nucleation check interval',
      'Nucleation check interval for phase',
      'Critical driving force for nucleation',
      'Critical driving force for nucleation of phase',
      'Nucleation undercooling',
      'Nucleation step file for phase',
      'Heterogeneous nucleation site control switch',
      'Heterogeneous nucleation plane',
      'Heterogeneous nucleation site spacing',
      'Heterogeneous nucleation site position shift',
      'Heterogeneous nucleation site radius',
      'Heterogeneous nucleation driving force factor',
      'Matrix fraction for simulation termination',
      'Anti-trapping current control for phase',
    ],
  },
  {
    id: 'process-conditions',
    number: 5,
    label: {
      en: 'Process Conditions',
      ko: '공정 조건',
    },
    parameterNames: [
      'Forced starting temperature',
      'Cooling rate',
      'Temperature gradient',
      'Temperature gradient in X direction',
      'Temperature gradient in Y direction',
      'Temperature gradient in Z direction',
      'Latent heat calculation switch',
      'Latent heat calculation mode',
      'Latent heat scaling factor',
      'Temperature profile file',
      'Temperature profile data format',
      'Temperature profile unit system',
      'Radius for radial temperature profile',
    ],
  },
  {
    id: 'domain-grid',
    number: 6,
    label: {
      en: 'Domain & Grid',
      ko: '계산 영역 및 격자',
    },
    parameterNames: [
      'Number of grid points in X direction',
      'Number of grid points in Y direction',
      'Number of grid points in Z direction',
      'Number of MPI partitions in X direction',
      'Number of MPI partitions in Y direction',
      'Number of MPI partitions in Z direction',
      'Grid spacing in X direction',
      'Grid spacing in Y direction',
      'Grid spacing in Z direction',
      'Boundary condition type',
    ],
  },
  {
    id: 'phase-field-parameters',
    number: 7,
    label: {
      en: 'Phase-Field Parameters',
      ko: '상장 파라미터',
    },
    parameterNames: [
      'Phase-field interface width',
      'Anti-trapping current parameter',
      'Solid-liquid interface energy',
      'Solid-liquid interface energy for phase',
      'Grain boundary energy',
      'Grain boundary mobility',
      'Interfacial concentration noise amplitude',
      'Time integration stability factor',
    ],
  },
  {
    id: 'anisotropy',
    number: 8,
    label: {
      en: 'Anisotropy',
      ko: '이방성',
    },
    parameterNames: [
      'Crystal orientation notation',
      'Crystal anisotropy symmetry order',
      'Anisotropy symmetry order for phase',
      'Two-fold anisotropy strength',
      'Four-fold anisotropy strength',
      'Six-fold anisotropy strength',
      'Anisotropy strength for 111 orientation',
      'Cusp parameter for 111 orientation',
      'Anisotropy strength for 100 orientation',
      'Cusp parameter for 100 orientation',
      'Six-fold interface energy anisotropy coefficient',
      'Interface kinetic anisotropy strength',
      'Six-fold interface kinetic anisotropy coefficient',
      'Two-fold interface mobility coefficient',
      'Four-fold interface mobility coefficient',
      'Six-fold interface mobility coefficient',
      'Interface mobility coefficient for 111 orientation',
      'Interface mobility coefficient for 100 orientation',
      'Custom anisotropy parameter file',
      'Custom mobility anisotropy parameter file',
      'Mobility anisotropy order for custom anisotropy',
    ],
  },
  {
    id: 'thermodynamics',
    number: 9,
    label: {
      en: 'Thermodynamics',
      ko: '열역학',
    },
    parameterNames: [
      'Minimum temperature for thermodynamic calculation',
      'Maximum temperature for thermodynamic calculation',
      'Thermodynamic calculation interval',
      'Thermodynamic extrapolation start step',
    ],
  },
  {
    id: 'diffusion',
    number: 10,
    label: {
      en: 'Diffusion',
      ko: '확산',
    },
    parameterNames: [
      'Diagonal diffusivity calculation option',
      'Diffusivity parameter file',
      'Diffusion slowdown switch',
      'Phase used to trigger diffusion slowdown',
      'Condition for diffusion slowdown',
      'Phase fraction threshold for diffusion slowdown',
      'Diffusion slowdown factor',
    ],
  },
  {
    id: 'molar-volumes',
    number: 11,
    label: {
      en: 'Molar Volumes',
      ko: '몰 부피',
    },
    parameterNames: [
      'Molar volume of Al',
      'Molar volume of Si',
      'Molar volume of Zn',
    ],
  },
  {
    id: 'output-configuration',
    number: 12,
    label: {
      en: 'Output Configuration',
      ko: '출력 설정',
    },
    parameterNames: [
      'Basic output interval',
      'Field data output interval',
      'Integrated data output interval',
      'VTK output switch',
      'Data included in VTK output',
      'Length unit for VTK output',
      'Time unit for VTK output',
      'Numeric format for VTK output',
      'VTK debug output switch',
      'Raw data output switch',
      'Data included in raw output',
      'GA output switch',
      'PPM image output switch',
      'Data included in PPM image output',
      'Viewing direction for EBSD image',
      'Grain boundary misorientation threshold',
      'Performance monitoring switch',
      'Performance monitoring interval',
      'Performance information display mode',
    ],
  },
] as const satisfies readonly ParameterCategoryDefinition[];

export const UNCATEGORIZED_PARAMETER_CATEGORY_ID = 'uncategorized';

export const REPEATABLE_PARAMETER_NAMES = new Set<string>([
  'Alloy element',
  'Weight fraction of alloy element',
  'Phase',
  'Number of grain orientations for phase',
  'Number of nucleation cycles for phase',
  'X Euler angle of grain orientation',
  'Y Euler angle of grain orientation',
  'Z Euler angle of grain orientation',
  'Nucleation exclusion radius for phase',
  'Nucleation check interval for phase',
  'Critical driving force for nucleation of phase',
  'Nucleation step file for phase',
  'Anti-trapping current control for phase',
  'Solid-liquid interface energy for phase',
  'Anisotropy symmetry order for phase',
]);

const uncategorizedParameterCategory: ParameterCategoryDefinition = {
  id: UNCATEGORIZED_PARAMETER_CATEGORY_ID,
  number: null,
  label: {
    en: 'Uncategorized',
    ko: '미분류',
  },
  parameterNames: [],
};

const categoryByParameterName = new Map<string, ParameterCategoryDefinition>(
  PARAMETER_CATEGORY_DEFINITIONS.flatMap(category => (
    category.parameterNames.map(parameterName => [parameterName, category] as const)
  )),
);

export function groupParametersByCategory<T extends { parameterName: string }>(
  parameters: readonly T[],
): ParameterCategoryGroup<T>[] {
  const parametersByCategoryId = new Map<string, CategorizedParameter<T>[]>(
    PARAMETER_CATEGORY_DEFINITIONS.map(category => [category.id, []]),
  );
  const uncategorizedParameters: CategorizedParameter<T>[] = [];

  parameters.forEach((parameter, originalIndex) => {
    const category = categoryByParameterName.get(parameter.parameterName);
    const categorizedParameter = { parameter, originalIndex };

    if (!category) {
      uncategorizedParameters.push(categorizedParameter);
      return;
    }

    parametersByCategoryId.get(category.id)?.push(categorizedParameter);
  });

  const groups: ParameterCategoryGroup<T>[] = PARAMETER_CATEGORY_DEFINITIONS.flatMap((category) => {
    const categorizedParameters = parametersByCategoryId.get(category.id) ?? [];
    if (categorizedParameters.length === 0) return [];

    return [{
      ...category,
      parameters: categorizedParameters,
    }];
  });

  if (uncategorizedParameters.length > 0) {
    groups.push({
      ...uncategorizedParameterCategory,
      parameters: uncategorizedParameters,
    });
  }

  return groups;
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
