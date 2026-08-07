import databaseCatalog from '@/phase-calculator/data/thermodynamic-databases.json';

export interface PhaseCalculatorDatabase {
  familyId: string;
  databaseId: string;
  minimumComponents: number;
  maximumComponents: number;
  requiredElements: string[];
  supportedElements: string[];
  phaseCatalog: string[];
  parameterElementSymbols: Record<string, string>;
}

export const PHASE_CALCULATOR_DATABASES: PhaseCalculatorDatabase[] = (
  databaseCatalog.thermodynamic_databases
).map(database => ({
  familyId: database.family_id,
  databaseId: database.database_id,
  minimumComponents: database.minimum_components,
  maximumComponents: database.maximum_components,
  requiredElements: database.required_elements,
  supportedElements: database.supported_elements,
  phaseCatalog: database.phase_catalog,
  parameterElementSymbols: database.parameter_element_symbols,
}));

export const DEFAULT_PHASE_CALCULATOR_DATABASE = databaseCatalog.default_database_id;

export function getPhaseCalculatorDatabase(
  databaseId: string | null | undefined,
): PhaseCalculatorDatabase | null {
  const requestedId = databaseId?.trim() || DEFAULT_PHASE_CALCULATOR_DATABASE;
  return PHASE_CALCULATOR_DATABASES.find(
    database => database.databaseId.toLocaleLowerCase() === requestedId.toLocaleLowerCase(),
  ) ?? null;
}

export interface PossiblePhaseRequest {
  database: string;
  alloy_system: string;
  composition: Record<string, number>;
  composition_basis: 'weight_percent';
}

export interface PossiblePhaseItem {
  name: string;
  display_name: string;
}

export interface PossiblePhaseResponse {
  engine: 'pycalphad';
  database: string;
  alloy_system: string;
  components: string[];
  balance_component: string;
  composition_basis: 'weight_percent';
  composition_percent: Record<string, number>;
  possible_phases: PossiblePhaseItem[];
  calculation_ms: number;
}

export async function calculatePossiblePhases(
  payload: PossiblePhaseRequest,
): Promise<PossiblePhaseResponse> {
  const response = await fetch('/api/phase-calculator/possible-phases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => null) as PossiblePhaseResponse | {
    error?: { message?: string };
  } | null;
  if (!response.ok) {
    const message = body && 'error' in body
      ? body.error?.message
      : null;
    throw new Error(message || '가능한 상 계산에 실패했습니다.');
  }
  return body as PossiblePhaseResponse;
}
